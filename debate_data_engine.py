import os
import uuid
import hashlib
import threading
from datetime import datetime, timezone, timedelta
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("SUPABASE_URL and SUPABASE_KEY must be set in environmental variables or .env file.")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

TURN_DURATION_SECONDS = 210  # 3 分半
_matchmaking_lock = threading.Lock()


def room_id_to_invite_code(room_id):
    """Convert any room_id to a 9-letter uppercase code formatted as 'ABC-DEF-GHI'."""
    if not room_id:
        return ""
    clean_id = str(room_id).replace("-", "").lower()
    ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"  # 24 clear uppercase letters
    h = hashlib.sha256(clean_id.encode('utf-8')).hexdigest()
    code_chars = []
    for i in range(9):
        val = int(h[i*2:(i*2)+2], 16)
        code_chars.append(ALPHABET[val % len(ALPHABET)])
    c = "".join(code_chars)
    return f"{c[:3]}-{c[3:6]}-{c[6:]}"


def join_matchmaking_queue(user_id, topic_id):
    with _matchmaking_lock:
        try:
            supabase.table("matchmaking_queue") \
                .upsert({
                    "user_id": user_id,
                    "topic_id": topic_id,
                    "status": "waiting"
                }, on_conflict="user_id") \
                .execute()

            opponents = supabase.table("matchmaking_queue") \
                .select("*") \
                .eq("topic_id", topic_id) \
                .eq("status", "waiting") \
                .neq("user_id", user_id) \
                .execute()

            if opponents.data and len(opponents.data) > 0:
                opponent = opponents.data[0]
                opponent_id = opponent["user_id"]

                # Delete both queue entries atomically before creating room
                del_res = supabase.table("matchmaking_queue") \
                    .delete() \
                    .in_("user_id", [user_id, opponent_id]) \
                    .execute()

                # Verify both entries were successfully deleted
                if not del_res.data or len(del_res.data) < 2:
                    return False, {"matched": False}

                now_utc = datetime.now(timezone.utc)
                turn_end = now_utc + timedelta(seconds=TURN_DURATION_SECONDS)

                room_data = {
                    "id": str(uuid.uuid4()),
                    "topic_id": topic_id,
                    "pro_user_id": user_id,
                    "con_user_id": opponent_id,
                    "status": "active",
                    "current_turn": "pro",
                    "turn_end_at": turn_end.isoformat(),
                    "phase": "opening",
                    "winner": None
                }

                supabase.table("debate_rooms").insert(room_data).execute()

                return True, {
                    "matched": True,
                    "room_id": room_data["id"],
                    "opponent": opponent_id,
                    "role": "pro",
                    "current_turn": "pro"
                }

            return False, {"matched": False}

        except Exception as e:
            print(f"join_matchmaking_queue error: {e}")
            return False, {"matched": False, "error": str(e)}


def leave_matchmaking_queue(user_id):
    try:
        supabase.table("matchmaking_queue") \
            .delete() \
            .eq("user_id", user_id) \
            .execute()
        return True
    except Exception as e:
        print(f"leave_matchmaking_queue error: {e}")
        return False


def get_room(room_id):
    try:
        result = supabase.table("debate_rooms") \
            .select("*") \
            .eq("id", room_id) \
            .single() \
            .execute()
        if result.data:
            if not result.data.get("invite_code"):
                result.data["invite_code"] = room_id_to_invite_code(result.data["id"])
            result.data["questioner"] = _get_questioner(room_id)
            cached_votes = _spectator_votes.get(room_id, {})
            db_pro = result.data.get("spectator_pro_votes")
            db_con = result.data.get("spectator_con_votes")
            result.data["spectator_pro_votes"] = db_pro if db_pro is not None else cached_votes.get("pro", 0)
            result.data["spectator_con_votes"] = db_con if db_con is not None else cached_votes.get("con", 0)
        return result.data
    except Exception as e:
        print(f"get_room error: {e}")
        return None


def get_messages(room_id):
    try:
        result = supabase.table("debate_messages") \
            .select("*") \
            .eq("room_id", room_id) \
            .order("id") \
            .execute()
        return result.data if result.data else []
    except Exception as e:
        print(f"get_messages error: {e}")
        return []


MAX_CROSS_QUESTIONS = 10

# 記憶體質詢階段追蹤 — 記錄當前誰是「質詢人」，以及階段切換時的訊息筆數
_cross_exam_session: dict[str, dict] = {}


def _get_questioner(room_id):
    """回傳當前質詢人，優先查閱 DB 或記憶體快取，若無紀錄則從訊息歷史解析。"""
    if room_id in _cross_exam_session and "questioner" in _cross_exam_session[room_id]:
        return _cross_exam_session[room_id]["questioner"]
    try:
        res = supabase.table("debate_rooms").select("questioner").eq("id", room_id).maybe_single().execute()
        if res and res.data and res.data.get("questioner"):
            return res.data["questioner"]
    except Exception:
        pass
    messages = get_messages(room_id)
    _, counts = _parse_message_badges(messages)
    return counts.get('cross_questioner', 'pro')


def _set_questioner(room_id, questioner, con_at_switch=None, pro_at_switch=None):
    """設定下一階段質詢人，並紀錄切換時的各角色訊息數與 DB 欄位。"""
    data = {"questioner": questioner}
    if con_at_switch is not None:
        data["con_at_switch"] = con_at_switch
    if pro_at_switch is not None:
        data["pro_at_switch"] = pro_at_switch
    _cross_exam_session[room_id] = data
    try:
        supabase.table("debate_rooms").update({"questioner": questioner}).eq("id", room_id).execute()
    except Exception:
        pass  # Gracefully ignore if questioner column does not exist on DB schema


def _clear_session(room_id):
    _cross_exam_session.pop(room_id, None)


def _parse_message_badges(messages):
    """解析所有訊息對應的階段與 badge 標籤與次數 count。"""
    current_phase = 'opening'
    opening_pro_done = False
    opening_con_done = False
    cross_questioner = 'pro'
    pro_q_count = 0
    con_a_count = 0
    con_q_count = 0
    pro_a_count = 0

    parsed = []

    for msg in messages:
        role = msg.get('role')
        content = msg.get('content', '')

        if role == 'system':
            if current_phase == 'opening':
                if '正方已超時' in content: opening_pro_done = True
                if '反方已超時' in content: opening_con_done = True
                if '質詢' in content or (opening_pro_done and opening_con_done):
                    current_phase = 'cross_exam'
                    cross_questioner = 'pro'
            elif current_phase == 'cross_exam':
                if '反方質詢' in content or '正方已結束質詢' in content or ('正方已超時' in content and cross_questioner == 'pro'):
                    cross_questioner = 'con'
                elif '結論' in content or '反方已結束質詢' in content or ('反方已超時' in content and cross_questioner == 'con'):
                    current_phase = 'closing'
            parsed.append({'msg': msg, 'phase': current_phase, 'badge_type': 'system'})
            continue

        if current_phase == 'opening':
            if role == 'pro':
                if not opening_pro_done:
                    opening_pro_done = True
                    parsed.append({'msg': msg, 'phase': 'opening', 'badge_type': 'pro_opening', 'badge_text': '正方申論'})
                else:
                    current_phase = 'cross_exam'
                    cross_questioner = 'pro'
            elif role == 'con':
                if not opening_con_done:
                    opening_con_done = True
                    parsed.append({'msg': msg, 'phase': 'opening', 'badge_type': 'con_opening', 'badge_text': '反方申論'})
                else:
                    current_phase = 'cross_exam'
            if opening_pro_done and opening_con_done and current_phase == 'opening':
                current_phase = 'cross_exam'
                cross_questioner = 'pro'
            continue

        if current_phase == 'cross_exam':
            if cross_questioner == 'pro':
                if role == 'pro':
                    pro_q_count += 1
                    parsed.append({'msg': msg, 'phase': 'cross_exam', 'badge_type': 'pro_q', 'badge_text': f'正方質詢 Q{pro_q_count}', 'q_num': pro_q_count})
                elif role == 'con':
                    if pro_q_count == 0:
                        cross_questioner = 'con'
                        con_q_count += 1
                        parsed.append({'msg': msg, 'phase': 'cross_exam', 'badge_type': 'con_q', 'badge_text': f'反方質詢 Q{con_q_count}', 'q_num': con_q_count})
                    else:
                        con_a_count += 1
                        parsed.append({'msg': msg, 'phase': 'cross_exam', 'badge_type': 'con_a', 'badge_text': f'反方答辯 A{con_a_count}', 'a_num': con_a_count})
                        if con_a_count >= 10:
                            cross_questioner = 'con'
            else:  # cross_questioner == 'con'
                if role == 'con':
                    con_q_count += 1
                    parsed.append({'msg': msg, 'phase': 'cross_exam', 'badge_type': 'con_q', 'badge_text': f'反方質詢 Q{con_q_count}', 'q_num': con_q_count})
                elif role == 'pro':
                    if con_q_count == 0:
                        current_phase = 'closing'
                        parsed.append({'msg': msg, 'phase': 'closing', 'badge_type': 'pro_closing', 'badge_text': '正方結論'})
                    else:
                        pro_a_count += 1
                        parsed.append({'msg': msg, 'phase': 'cross_exam', 'badge_type': 'pro_a', 'badge_text': f'正方答辯 A{pro_a_count}', 'a_num': pro_a_count})
                        if pro_a_count >= 10:
                            current_phase = 'closing'
            continue

        if current_phase == 'closing':
            if role == 'pro':
                parsed.append({'msg': msg, 'phase': 'closing', 'badge_type': 'pro_closing', 'badge_text': '正方結論'})
            elif role == 'con':
                parsed.append({'msg': msg, 'phase': 'closing', 'badge_type': 'con_closing', 'badge_text': '反方結論'})
            continue

    return parsed, {
        'pro_q_count': pro_q_count,
        'con_a_count': con_a_count,
        'con_q_count': con_q_count,
        'pro_a_count': pro_a_count,
        'cross_questioner': cross_questioner,
        'current_phase': current_phase
    }


def _complete_room(room_id):
    supabase.table("debate_rooms") \
        .update({
            "status": "completed",
            "current_turn": None,
            "turn_end_at": None,
            "phase": "closing"
        }) \
        .eq("id", room_id) \
        .execute()

    import threading
    t = threading.Thread(target=_auto_judge_completed_room, args=(room_id,), daemon=True)
    t.start()


def _advance_turn(room_id, current_role, is_end_turn=False, is_timeout=False):
    """根據當前階段與發言數決定下一階段、回合與是否結束。

    流程：
      申論 (opening)：正方1次 → 反方1次（不允許結束回合）
      質詢 (cross_exam)：
        正方質詢回合（最多10組 Q&A）: 正問 → 反答 → 正問 → 反答 → ...
        反方質詢回合（最多10組 Q&A）: 反問 → 正答 → 反問 → 正答 → ...
      結論 (closing)：正方1次 → 反方1次（不允許結束回合）
    """

    messages = get_messages(room_id)
    parsed_msgs, counts = _parse_message_badges(messages)
    pro_cross = counts['pro_q_count']
    con_questions = counts['con_q_count']

    room = get_room(room_id)
    current_phase = room['phase']
    now_utc = datetime.now(timezone.utc)

    system_msg_to_insert = None

    if current_phase == "opening":
        if current_role == "pro":
            new_phase = "opening"
            new_turn = "con"
        else:
            new_phase = "cross_exam"
            new_turn = "pro"
            _set_questioner(room_id, "pro")
            system_msg_to_insert = "申論階段結束，進入質詢階段。請正方進行質詢。"

    elif current_phase == "cross_exam":
        questioner = _get_questioner(room_id)
        effective_end_turn = is_end_turn or is_timeout

        if questioner == "pro":
            # ── 正方質詢回合 ──
            if effective_end_turn and current_role == "pro":
                # 正方提前結束／超時 → 切換給反方質詢
                _set_questioner(room_id, "con")
                new_turn = "con"
                new_phase = "cross_exam"
                system_msg_to_insert = "正方已結束質詢，換反方質詢。"
            elif current_role == "pro":
                # 正方發問 → 換反方回答
                new_turn = "con"
                new_phase = "cross_exam"
            else:
                # 反方回答完／超時 → 檢查正方是否問完
                if pro_cross >= MAX_CROSS_QUESTIONS:
                    _set_questioner(room_id, "con")
                    new_turn = "con"
                    new_phase = "cross_exam"
                    system_msg_to_insert = "正方已結束質詢，換反方質詢。"
                else:
                    new_turn = "pro"
                    new_phase = "cross_exam"

        else:  # questioner == "con"
            # ── 反方質詢回合 ──
            if effective_end_turn and current_role == "con":
                # 反方提前結束／超時 → 進結論（由正方先結）
                _clear_session(room_id)
                new_turn = "pro"
                new_phase = "closing"
                system_msg_to_insert = "反方已結束質詢，進入結論階段。請正方進行結論。"
            elif current_role == "con":
                # 反方發問 → 換正方回答
                new_turn = "pro"
                new_phase = "cross_exam"
            else:
                # 正方回答完／超時 → 檢查反方是否問完
                if con_questions >= MAX_CROSS_QUESTIONS:
                    _clear_session(room_id)
                    # 正方剛回答完 → 由反方先結，避免正方連講兩次
                    new_turn = "con"
                    new_phase = "closing"
                    system_msg_to_insert = "反方已結束質詢，進入結論階段。請反方進行結論。"
                else:
                    new_turn = "con"
                    new_phase = "cross_exam"

    elif current_phase == "closing":
        if current_role == "pro":
            con_closed = any(m['badge_type'] == 'con_closing' for m in parsed_msgs if m.get('badge_type'))
            if con_closed:
                return _complete_room(room_id)
            else:
                new_turn = "con"
                new_phase = "closing"
        else:
            pro_closed = any(m['badge_type'] == 'pro_closing' for m in parsed_msgs if m.get('badge_type'))
            if pro_closed:
                return _complete_room(room_id)
            else:
                new_turn = "pro"
                new_phase = "closing"

    if system_msg_to_insert:
        supabase.table("debate_messages") \
            .insert({
                "room_id": room_id,
                "sender_id": None,
                "role": "system",
                "content": system_msg_to_insert
            }) \
            .execute()

    new_turn_end = now_utc + timedelta(seconds=TURN_DURATION_SECONDS)
    supabase.table("debate_rooms") \
        .update({
            "current_turn": new_turn,
            "phase": new_phase,
            "turn_end_at": new_turn_end.isoformat()
        }) \
        .eq("id", room_id) \
        .execute()


def calculate_elo_change(rating_a, rating_b, score_a, k=320):
    """Calculate ELO rating change for Player A and Player B.
    score_a: 1.0 (A wins), 0.5 (draw), 0.0 (B wins)
    Returns: (delta_a, delta_b)
    """
    expected_a = 1.0 / (1.0 + 10.0 ** ((rating_b - rating_a) / 4000.0))
    expected_b = 1.0 - expected_a
    score_b = 1.0 - score_a

    delta_a = round(k * (score_a - expected_a))
    delta_b = round(k * (score_b - expected_b))
    return delta_a, delta_b


def _is_valid_uuid(val):
    if not val or not isinstance(val, str):
        return False
    try:
        uuid.UUID(val)
        return True
    except ValueError:
        return False


def get_user_win_streak(user_id):
    """Retrieve the current consecutive win streak of a user from debate_participants."""
    if not user_id:
        return 0

    target_uuid = user_id
    if not _is_valid_uuid(target_uuid):
        try:
            import account_data_engine
            info = account_data_engine.get_user_info_by_id(user_id) or account_data_engine.get_user_info(user_id)
            if info:
                candidate = info.get("id") or info.get("user_id")
                if _is_valid_uuid(candidate):
                    target_uuid = candidate
                else:
                    return 0
            else:
                return 0
        except Exception:
            return 0

    try:
        res = supabase.table("debate_participants") \
            .select("result") \
            .eq("user_id", target_uuid) \
            .order("judged_at", desc=True) \
            .limit(15) \
            .execute()
        if res.data:
            streak = 0
            for item in res.data:
                if item.get("result") == "win":
                    streak += 1
                else:
                    break
            return streak
    except Exception as e:
        print(f"Error fetching win streak: {e}")
    return 0


def get_rank_badge(elo_rating):
    """Return rank badge info based on ELO rating."""
    rating = int(elo_rating) if elo_rating is not None else 1200
    if rating <= 1200:
        return {"title": "拍桌有用嗎", "icon": "military_tech", "color": "text-slate-400", "bg": "bg-slate-500/10"}
    elif rating <= 1400:
        return {"title": "禿子的月亮", "icon": "military_tech", "color": "text-emerald-500", "bg": "bg-emerald-500/10"}
    elif rating <= 1600:
        return {"title": "主席的暫停", "icon": "workspace_premium", "color": "text-blue-500", "bg": "bg-blue-500/10"}
    elif rating <= 1800:
        return {"title": "無敵垃圾桶", "icon": "emoji_events", "color": "text-amber-500", "bg": "bg-amber-500/10"}
    else:
        return {"title": "倚天答辯", "icon": "crown", "color": "text-purple-500", "bg": "bg-purple-500/10"}


def get_user_debate_stats(user_id):
    """Fetch user's ELO rating and debate record."""
    if not user_id:
        return {"elo": 1200, "wins": 0, "losses": 0, "draws": 0, "streak": 0, "rank": get_rank_badge(1200)}

    try:
        import account_data_engine
        info = account_data_engine.get_user_info_by_id(user_id) or account_data_engine.get_user_info(user_id)
        if info:
            elo = info.get("elo_rating", 1200)
            wins = info.get("debate_wins", 0)
            losses = info.get("debate_losses", 0)
            draws = info.get("debate_draws", 0)
            target_id = info.get("id") or info.get("user_id") or user_id
            return {
                "elo": elo,
                "wins": wins,
                "losses": losses,
                "draws": draws,
                "streak": get_user_win_streak(target_id),
                "rank": get_rank_badge(elo)
            }
    except Exception as e:
        print(f"get_user_debate_stats error: {e}")

    return {"elo": 1200, "wins": 0, "losses": 0, "draws": 0, "streak": 0, "rank": get_rank_badge(1200)}


def get_top_elo_leaderboard(limit=5):
    """Fetch top ELO debaters from database safely handling missing columns."""
    try:
        # Fetch all users and sort in Python to avoid SQL 42703 column missing error
        res = supabase.table("users").select("*").execute()
        if res.data:
            # Filter out users with 0 wins, 0 losses, and 0 draws
            filtered_users = [
                u for u in res.data
                if (u.get("debate_wins") or 0) != 0 or (u.get("debate_losses") or 0) != 0 or (u.get("debate_draws") or 0) != 0
            ]
            sorted_users = sorted(
                filtered_users,
                key=lambda x: (x.get("elo_rating") if x.get("elo_rating") is not None else 1200),
                reverse=True
            )[:limit]

            leaderboard = []
            for item in sorted_users:
                elo = item.get("elo_rating") if item.get("elo_rating") is not None else 1200
                name = item.get("display_name") or item.get("username") or "未知辯手"
                rank = get_rank_badge(elo)
                leaderboard.append({
                    "username": name,
                    "elo": elo,
                    "wins": item.get("debate_wins", 0),
                    "losses": item.get("debate_losses", 0),
                    "draws": item.get("debate_draws", 0),
                    "rank": rank
                })
            return leaderboard
    except Exception as e:
        print(f"get_top_elo_leaderboard primary error: {e}")
        try:
            # Fallback if select * fails
            res = supabase.table("users").select("username, display_name").limit(limit).execute()
            if res.data:
                leaderboard = []
                for item in res.data:
                    name = item.get("display_name") or item.get("username") or "未知辯手"
                    rank = get_rank_badge(1200)
                    leaderboard.append({
                        "username": name,
                        "elo": 1200,
                        "wins": 0,
                        "losses": 0,
                        "draws": 0,
                        "rank": rank
                    })
                return leaderboard
        except Exception as e2:
            print(f"get_top_elo_leaderboard fallback error: {e2}")

    return []


def process_debate_elo_result(room_id, winner):
    """Update ELO ratings for both debaters when a room judgment completes."""
    try:
        # Check idempotency: if participants already inserted for this room, skip duplicate ELO update!
        existing_p = supabase.table("debate_participants").select("*").eq("room_id", room_id).execute()
        if existing_p and existing_p.data and len(existing_p.data) > 0:
            print(f"[ELO] Room {room_id} ELO result already processed. Skipping duplicate update.")
            return

        room = get_room(room_id)
        if not room:
            return
        pro_user = room.get("pro_user_id")
        con_user = room.get("con_user_id")
        if not pro_user or not con_user:
            return

        import account_data_engine
        pro_stats = get_user_debate_stats(pro_user)
        con_stats = get_user_debate_stats(con_user)

        pro_elo = pro_stats["elo"]
        con_elo = con_stats["elo"]

        if winner == "pro":
            score_pro = 1.0
        elif winner == "con":
            score_pro = 0.0
        else:
            score_pro = 0.5

        delta_pro, delta_con = calculate_elo_change(pro_elo, con_elo, score_pro)

        # Apply win-streak bonus if applicable (streak includes the current win)
        pro_streak = get_user_win_streak(pro_user)
        con_streak = get_user_win_streak(con_user)

        pro_bonus = 0
        con_bonus = 0
        if winner == "pro" and pro_streak >= 2:
            pro_bonus = min(100, (pro_streak - 1) * 15)
            delta_pro += pro_bonus
            print(f"[ELO] Pro user {pro_user} is on a {pro_streak}-win streak! Added ELO bonus: +{pro_bonus}")
        elif winner == "con" and con_streak >= 2:
            con_bonus = min(100, (con_streak - 1) * 15)
            delta_con += con_bonus
            print(f"[ELO] Con user {con_user} is on a {con_streak}-win streak! Added ELO bonus: +{con_bonus}")

        new_pro_elo = max(800, pro_elo + delta_pro)
        new_con_elo = max(800, con_elo + delta_con)

        pro_win_inc = 1 if winner == "pro" else 0
        pro_loss_inc = 1 if winner == "con" else 0
        pro_draw_inc = 1 if winner not in ("pro", "con") else 0

        con_win_inc = 1 if winner == "con" else 0
        con_loss_inc = 1 if winner == "pro" else 0
        con_draw_inc = 1 if winner not in ("pro", "con") else 0

        account_data_engine.update_user_debate_stats(
            pro_user, new_pro_elo,
            pro_stats["wins"] + pro_win_inc,
            pro_stats["losses"] + pro_loss_inc,
            pro_stats["draws"] + pro_draw_inc
        )

        account_data_engine.update_user_debate_stats(
            con_user, new_con_elo,
            con_stats["wins"] + con_win_inc,
            con_stats["losses"] + con_loss_inc,
            con_stats["draws"] + con_draw_inc
        )

        print(f"[ELO] Debate {room_id} updated: Pro ({pro_user}) {pro_elo} -> {new_pro_elo} ({delta_pro:+d}), Con ({con_user}) {con_elo} -> {new_con_elo} ({delta_con:+d})")
    except Exception as e:
        print(f"process_debate_elo_result error: {e}")


def _auto_judge_completed_room(room_id):
    """Background thread: call AI judge after debate completes."""
    try:
        print(f"[auto-judge] Starting AI judge for room {room_id}")
        from debate_ai_judge import judge_debate
        success, result = judge_debate(room_id)
        if success:
            print(f"[auto-judge] ✅ Room {room_id} judged: winner={result.get('winner')}")
            process_debate_elo_result(room_id, result.get('winner'))
        else:
            print(f"[auto-judge] ❌ Room {room_id} judge failed: {result}")
    except Exception as e:
        import traceback
        print(f"[auto-judge] ❌ Exception for room {room_id}: {e}")
        traceback.print_exc()


def send_message(room_id, sender_id, content, role):
    try:
        room = supabase.table("debate_rooms") \
            .select("*") \
            .eq("id", room_id) \
            .single() \
            .execute()

        if not room.data:
            return False, "房間不存在"

        room_data = room.data

        if room_data["status"] != "active":
            return False, "辯論已結束"

        if role != room_data["current_turn"]:
            return False, "不是你的回合"

        clean_content = content.strip() if content else ""
        phase = room_data.get("phase", "opening")
        min_len = 10 if phase in ("opening", "closing") else 5
        phase_label = "申論與結論" if phase in ("opening", "closing") else "質詢"
        if len(clean_content) < min_len:
            return False, f"發言字數不足（{phase_label}至少需要 {min_len} 個字）"

        supabase.table("debate_messages") \
            .insert({
                "room_id": room_id,
                "sender_id": sender_id,
                "role": role,
                "content": content
            }) \
            .execute()

        _advance_turn(room_id, role)
        return True, None

    except Exception as e:
        print(f"send_message error: {e}")
        return False, str(e)


def end_turn(room_id, user_id, role):
    try:
        room = supabase.table("debate_rooms") \
            .select("*") \
            .eq("id", room_id) \
            .single() \
            .execute()

        if not room.data:
            return False, "房間不存在"

        room_data = room.data

        if room_data["status"] != "active":
            return False, "辯論已結束"

        if role != room_data["current_turn"]:
            return False, "不是你的回合"

        if room_data.get("phase") != "cross_exam":
            return False, "此階段無法結束回合"

        questioner = _get_questioner(room_id)
        if role != questioner:
            return False, "答辯方無法主動跳過回答，必須回應提問或等待限時結束"

        # 檢查是否至少問過一個問題
        messages = get_messages(room_id)
        _, counts = _parse_message_badges(messages)
        if role == 'pro' and counts['pro_q_count'] < 1:
            return False, "身為質詢方，您至少需要問一個問題才能結束回合"
        if role == 'con' and counts['con_q_count'] < 1:
            return False, "身為質詢方，您至少需要問一個問題才能結束回合"

        _advance_turn(room_id, role, is_end_turn=True)
        return True, None

    except Exception as e:
        print(f"end_turn error: {e}")
        return False, str(e)


def timeout_turn(room_id, requester_role=None):
    """前端回報超時 → 強制推進回合（辯論參與者皆可觸發超時檢查）。"""
    try:
        room = supabase.table("debate_rooms") \
            .select("*") \
            .eq("id", room_id) \
            .single() \
            .execute()

        if not room.data:
            return False, "房間不存在"

        room_data = room.data

        if room_data["status"] != "active":
            return False, "辯論已結束"

        current_turn_role = room_data.get("current_turn")
        if not current_turn_role:
            return False, "無有效的當前發言方"

        if room_data.get("turn_end_at"):
            turn_end = datetime.fromisoformat(room_data["turn_end_at"])
            now_utc = datetime.now(timezone.utc)
            # Allow 1 second tolerance for network clock drift
            if turn_end > now_utc + timedelta(seconds=1):
                return False, "回合時間尚未結束"

        _advance_turn(room_id, current_turn_role, is_timeout=True)

        # 插入系統訊息
        role_label = '正方' if current_turn_role == 'pro' else '反方'
        updated_room = get_room(room_id)
        if updated_room and updated_room.get('current_turn'):
            next_role_label = '正方' if updated_room['current_turn'] == 'pro' else '反方'
            content = f"{role_label}已超時，換{next_role_label}發言"
        else:
            content = f"{role_label}已超時，辯論結束"

        supabase.table("debate_messages") \
            .insert({
                "room_id": room_id,
                "sender_id": None,
                "role": "system",
                "content": content
            }) \
            .execute()

        return True, None

    except Exception as e:
        print(f"timeout_turn error: {e}")
        return False, str(e)


def surrender_debate(room_id, user_id, role):
    """辯手主動退賽／認輸，判定對方獲勝並完成房間。"""
    try:
        room = get_room(room_id)
        if not room:
            return False, "房間不存在"
        if room["status"] != "active":
            return False, "辯論非進行中狀態"

        winner_role = "con" if role == "pro" else "pro"
        role_label = "正方" if role == "pro" else "反方"
        winner_label = "反方" if winner_role == "con" else "正方"

        # 插入系統訊息
        supabase.table("debate_messages") \
            .insert({
                "room_id": room_id,
                "sender_id": None,
                "role": "system",
                "content": f"{role_label}已選擇退賽／認輸，{winner_label}獲得勝利！"
            }) \
            .execute()

        _complete_room(room_id)
        supabase.table("debate_rooms") \
            .update({"winner": winner_role}) \
            .eq("id", room_id) \
            .execute()

        process_debate_elo_result(room_id, winner_role)
        return True, None
    except Exception as e:
        print(f"surrender_debate error: {e}")
        return False, str(e)


def cleanup_stale_active_rooms():
    """自動巡檢清理過期懸掛 (stale/ghost) 的進行中辯論房間。"""
    try:
        now_utc = datetime.now(timezone.utc)
        active_rooms = supabase.table("debate_rooms") \
            .select("*") \
            .eq("status", "active") \
            .execute()

        if not active_rooms.data:
            return

        for room in active_rooms.data:
            turn_end_str = room.get("turn_end_at")
            if not turn_end_str:
                continue

            try:
                turn_end = datetime.fromisoformat(turn_end_str)
            except Exception:
                continue

            # If overdue by more than 15 seconds
            if now_utc > turn_end + timedelta(seconds=15):
                room_id = room["id"]
                current_role = room.get("current_turn")
                print(f"[cleanup] Auto-advancing overdue room {room_id} (turn={current_role})")

                # If overdue by more than 10 minutes, directly complete the room
                if now_utc > turn_end + timedelta(minutes=10):
                    print(f"[cleanup] Room {room_id} severely overdue (>10 mins). Auto-completing room.")
                    _complete_room(room_id)
                elif current_role:
                    timeout_turn(room_id, current_role)
    except Exception as e:
        print(f"cleanup_stale_active_rooms error: {e}")


def get_active_rooms():
    try:
        result = supabase.table("debate_rooms") \
            .select("*") \
            .eq("status", "active") \
            .order("created_at", desc=True) \
            .execute()
        return result.data if result.data else []
    except Exception as e:
        print(f"get_active_rooms error: {e}")
        return []


def create_custom_room(creator_user_id, custom_title, custom_description, stance, visibility='public'):
    """Create a custom debate room waiting for an opponent.
    
    stance: 'pro' or 'con' — the creator's preferred side.
    visibility: 'public' (shown in lobby) or 'private' (invite-link only).
    The opposite side is left empty for another user to join.
    """
    try:
        now_utc = datetime.now(timezone.utc)
        topic_id = f"custom_{uuid.uuid4().hex[:12]}"

        room_data = {
            "id": str(uuid.uuid4()),
            "topic_id": topic_id,
            "status": "waiting",
            "current_turn": None,
            "turn_end_at": None,
            "phase": "opening",
            "winner": None,
            "custom_topic_title": custom_title,
            "custom_topic_description": custom_description,
        }

        if stance == "pro":
            room_data["pro_user_id"] = creator_user_id
            room_data["con_user_id"] = None
        else:
            room_data["con_user_id"] = creator_user_id
            room_data["pro_user_id"] = None

        supabase.table("debate_rooms").insert(room_data).execute()

        invite_code = room_id_to_invite_code(room_data["id"])

        # Set visibility and invite_code in a separate update so it doesn't break if columns don't exist yet
        try:
            supabase.table("debate_rooms").update({"visibility": visibility, "invite_code": invite_code}).eq("id", room_data["id"]).execute()
        except Exception:
            try:
                supabase.table("debate_rooms").update({"visibility": visibility}).eq("id", room_data["id"]).execute()
            except Exception:
                pass  # Columns may not exist yet — defaults handled gracefully

        return True, {"room_id": room_data["id"], "topic_id": topic_id, "visibility": visibility, "invite_code": invite_code}
    except Exception as e:
        print(f"create_custom_room error: {e}")
        return False, {"error": str(e)}


def get_room_by_code(input_code, status_filter="waiting"):
    """Find a debate room matching the 9-letter invite code or room ID.
    If status_filter is provided (e.g. 'waiting'), only returns rooms matching that status.
    If status_filter is None, matches rooms of any status.
    """
    if not input_code:
        return None
    raw_str = str(input_code).strip()
    clean_code = raw_str.replace("-", "").replace(" ", "").upper()

    # Direct room_id lookup if raw_str looks like a UUID
    if len(clean_code) == 32 or len(raw_str) == 36:
        try:
            query = supabase.table("debate_rooms").select("*").eq("id", raw_str)
            if status_filter:
                query = query.eq("status", status_filter)
            res = query.execute()
            if res.data and len(res.data) > 0:
                return res.data[0]
        except Exception:
            pass

    if len(clean_code) != 9:
        return None

    formatted_code = f"{clean_code[:3]}-{clean_code[3:6]}-{clean_code[6:]}"

    try:
        # First try direct DB query if invite_code column exists
        try:
            query = supabase.table("debate_rooms").select("*").eq("invite_code", formatted_code)
            if status_filter:
                query = query.eq("status", status_filter)
            res = query.execute()
            if res.data and len(res.data) > 0:
                return res.data[0]
        except Exception:
            pass

        # Fallback: scan rooms and match derived code
        query_all = supabase.table("debate_rooms").select("*")
        if status_filter:
            query_all = query_all.eq("status", status_filter)
        res_all = query_all.execute()

        if res_all.data:
            for room in res_all.data:
                derived = room_id_to_invite_code(room["id"]).replace("-", "")
                if derived == clean_code or room.get("invite_code", "").replace("-", "") == clean_code:
                    return room
    except Exception as e:
        print(f"get_room_by_code error: {e}")

    return None


def get_waiting_rooms():
    """Return only public rooms with status='waiting'. Private rooms are invite-only."""
    try:
        result = supabase.table("debate_rooms") \
            .select("*") \
            .eq("status", "waiting") \
            .neq("visibility", "private") \
            .order("created_at", desc=True) \
            .execute()
        return result.data if result.data else []
    except Exception:
        # Fallback: if visibility column doesn't exist, return all waiting rooms
        try:
            result = supabase.table("debate_rooms") \
                .select("*") \
                .eq("status", "waiting") \
                .order("created_at", desc=True) \
                .execute()
            return result.data if result.data else []
        except Exception as e:
            print(f"get_waiting_rooms error: {e}")
            return []


def join_custom_room(room_id, joiner_user_id):
    """Join a waiting custom debate room as the opponent atomically."""
    with _matchmaking_lock:
        try:
            room = supabase.table("debate_rooms") \
                .select("*") \
                .eq("id", room_id) \
                .single() \
                .execute()

            if not room.data:
                return False, "房間不存在"

            room_data = room.data

            if room_data["status"] != "waiting":
                return False, "此房間已不需要對手"

            now_utc = datetime.now(timezone.utc)
            turn_end = now_utc + timedelta(seconds=TURN_DURATION_SECONDS)

            update_data = {
                "status": "active",
                "current_turn": "pro",
                "turn_end_at": turn_end.isoformat(),
            }

            if room_data["pro_user_id"] is None:
                update_data["pro_user_id"] = joiner_user_id
            elif room_data["con_user_id"] is None:
                update_data["con_user_id"] = joiner_user_id
            else:
                return False, "此房間已有兩位辯論者"

            upd_res = supabase.table("debate_rooms") \
                .update(update_data) \
                .eq("id", room_id) \
                .eq("status", "waiting") \
                .execute()

            if not upd_res.data:
                return False, "此房間已被其他使用者加入"

            # Insert system message indicating debate start
            room_data.update(update_data)
            other_user_id = room_data["pro_user_id"] if room_data["pro_user_id"] != joiner_user_id else room_data["con_user_id"]

            supabase.table("debate_messages") \
                .insert({
                    "room_id": room_id,
                    "sender_id": None,
                    "role": "system",
                    "content": "辯論開始！請正方進行申論。"
                }) \
                .execute()

            return True, {
                "room_id": room_id,
                "opponent_id": other_user_id,
                "role": "con" if room_data.get("pro_user_id") == joiner_user_id else "pro",
                "current_turn": "pro"
            }
        except Exception as e:
            print(f"join_custom_room error: {e}")
            return False, {"error": str(e)}


# In-memory fallback cache for spectator votes when DB columns don't exist yet
_spectator_votes: dict[str, dict] = {}


def vote_spectator(room_id, new_side, previous_side=None):
    """Handle spectator voting, vote cancellation, or vote switching.
    
    new_side: 'pro', 'con', or None (to cancel vote)
    previous_side: 'pro', 'con', or None (previous vote choice)
    Returns: (success, error_msg, pro_votes, con_votes)
    """
    try:
        room = get_room(room_id)
        if not room:
            return False, "房間不存在", 0, 0

        pro_votes = room.get("spectator_pro_votes", 0) or 0
        con_votes = room.get("spectator_con_votes", 0) or 0

        # Undo previous vote if any
        if previous_side == "pro":
            pro_votes = max(0, pro_votes - 1)
        elif previous_side == "con":
            con_votes = max(0, con_votes - 1)

        # Apply new vote if any
        if new_side == "pro":
            pro_votes += 1
        elif new_side == "con":
            con_votes += 1

        _spectator_votes[room_id] = {"pro": pro_votes, "con": con_votes}

        update_payload = {
            "spectator_pro_votes": pro_votes,
            "spectator_con_votes": con_votes
        }

        try:
            supabase.table("debate_rooms").update(update_payload).eq("id", room_id).execute()
        except Exception:
            pass  # Fallback to _spectator_votes cache if DB schema lacks columns

        return True, None, pro_votes, con_votes
    except Exception as e:
        print(f"vote_spectator error: {e}")
        return False, str(e), 0, 0