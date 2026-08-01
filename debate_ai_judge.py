import os
import json
import requests
import time
import concurrent.futures
from collections import Counter
from datetime import datetime, timezone
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
NVAPI_KEY = os.getenv("NV_API_KEY_PLACEHOLDER")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("SUPABASE_URL and SUPABASE_KEY must be set in environmental variables or .env file.")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

NIM_BASE_URL = "https://integrate.api.nvidia.com/v1"
JUDGE_MODELS = [
    "google/gemma-4-31b-it",
    "nvidia/llama-3.3-nemotron-super-49b-v1.5",
    "nvidia/nemotron-3-super-120b-a12b"
]

JUDGE_PROGRESS = {}

JUDGE_SYSTEM_PROMPT = """你是一位專業的辯論評審。你將收到一場三階段辯論的完整內容，包含議題文章、正反雙方論點（依申論→質詢→結論順序排列），以及觀眾投票趨勢（僅供參考）。

辯論結構說明：
- 申論階段 [申論]：雙方各自提出核心論點與立場
- 質詢階段 [質詢]：雙方互相挑戰、回應對方論點
- 結論階段 [結論]：雙方總結並做最終說服

請從以下五個面向評分（每項 1-10 分）：
1. 說服力：論點是否令人信服
2. 論據：是否有充分的事實、數據或引用支持
3. 邏輯：推理是否嚴謹、前後一致
4. 回應：是否有效回應對方的論點
5. 表達：語言組織和修辭能力

請嚴格根據辯論內容評判，不受觀眾投票影響。如果雙方實力接近，可判平手。

你必須回傳以下 JSON 格式（不得包含其他文字）：
{
  "winner": "pro" 或 "con" 或 "tie",
  "scores": {
    "pro": {"說服力": X, "論據": X, "邏輯": X, "回應": X, "表達": X},
    "con": {"說服力": X, "論據": X, "邏輯": X, "回應": X, "表達": X}
  },
  "reasoning": "詳細的評審理由..."
}"""


def _call_nim(prompt, model=None, system_prompt=None, max_tokens=2000):
    if not NVAPI_KEY or NVAPI_KEY == "your_nvidia_nim_api_key_here":
        return None, "NVAPI_KEY 尚未設定，請在 .env 檔案中填入 API 金鑰"

    if model is None:
        model = JUDGE_MODELS[0]

    if system_prompt is None:
        system_prompt = JUDGE_SYSTEM_PROMPT

    max_retries = 3
    retry_delay = 2

    for attempt in range(max_retries):
        try:
            resp = requests.post(
                f"{NIM_BASE_URL}/chat/completions",
                headers={
                    "Authorization": f"Bearer {NVAPI_KEY}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": model,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": prompt}
                    ],
                    "temperature": 0.3,
                    "max_tokens": max_tokens
                },
                timeout=60
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]
            return content, None
        except requests.exceptions.Timeout:
            if attempt < max_retries - 1:
                time.sleep(retry_delay)
                continue
            return None, "Nvidia API 請求逾時"
        except requests.exceptions.HTTPError as e:
            if e.response is not None and e.response.status_code >= 500:
                if attempt < max_retries - 1:
                    time.sleep(retry_delay)
                    continue
            return None, f"Nvidia API 請求失敗: {str(e)}"
        except requests.exceptions.RequestException as e:
            if attempt < max_retries - 1:
                time.sleep(retry_delay)
                continue
            return None, f"Nvidia API 請求失敗: {str(e)}"
        except (KeyError, IndexError, json.JSONDecodeError) as e:
            return None, f"解析 Nvidia API 回傳失敗: {str(e)}"


def _parse_result(content):
    content = content.strip()
    if content.startswith("```"):
        content = content.split("\n", 1)[-1]
        content = content.rsplit("```", 1)[0]
    content = content.strip()

    try:
        result = json.loads(content)
        winner = result.get("winner")
        if winner not in ("pro", "con", "tie"):
            return None, f"無效的 winner 值: {winner}"
        scores = result.get("scores", {})
        reasoning = result.get("reasoning", "")
        return {"winner": winner, "scores": scores, "reasoning": reasoning}, None
    except json.JSONDecodeError:
        return None, f"無法解析 AI 回傳為 JSON:\n{content[:500]}"


def _extract_json(text):
    """Extract a JSON object from text, trying multiple strategies."""
    if not text or not text.strip():
        return None

    text = text.strip()

    # Strategy 1: Try direct parse
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # Strategy 2: Strip code fences (anywhere — not just at start)
    import re as _re
    # Remove markdown code blocks (```...```)
    fence_match = _re.search(r'```(?:json)?\s*\n?([\s\S]*?)```', text)
    if fence_match:
        inside = fence_match.group(1).strip()
        try:
            return json.loads(inside)
        except json.JSONDecodeError:
            pass

    # Strategy 3: Find JSON object with regex (handles extra text)
    match = _re.search(r'\{[\s\S]*"arguments"[\s\S]*\}', text)
    if match:
        try:
            return json.loads(match.group())
        except json.JSONDecodeError:
            pass

    # Strategy 4: Try to find any top-level object
    brace_start = text.find('{')
    brace_end = text.rfind('}')
    if brace_start != -1 and brace_end != -1 and brace_end > brace_start:
        try:
            return json.loads(text[brace_start:brace_end + 1])
        except json.JSONDecodeError:
            pass

    return None


def _phase_for_index(idx):
    """Map 1-based message index to phase name (Chinese)."""
    if idx <= 2:
        return "申論"
    elif idx <= 6:
        return "質詢"
    else:
        return "結論"


def _build_prompt(article, messages, pro_votes, con_votes, custom_title=None, custom_description=None):
    parts = []

    if article:
        parts.append("## 辯論議題\n")
        parts.append(f"標題：{article.get('title', '無標題')}\n")
        content_text = article.get('content', '')
        if content_text:
            parts.append(f"內容：{content_text[:2000]}\n")
    elif custom_title:
        parts.append("## 辯論議題\n")
        parts.append(f"標題：{custom_title}\n")
        if custom_description:
            parts.append(f"內容：{custom_description[:2000]}\n")

    voter_parts = [f"\n## 觀眾投票趨勢\n"]
    total = pro_votes + con_votes
    if total > 0:
        pro_pct = round(pro_votes / total * 100)
        con_pct = round(con_votes / total * 100)
        voter_parts.append(f"正方支持率：{pro_pct}%（{pro_votes} 票）\n")
        voter_parts.append(f"反方支持率：{con_pct}%（{con_votes} 票）\n")
    else:
        voter_parts.append("尚無觀眾投票\n")
    voter_parts.append("（觀眾投票僅供參考，請勿因此偏頗）\n")

    fixed_len = sum(len(p) for p in parts) + sum(len(p) for p in voter_parts)
    
    pro_msgs = [(i, m) for i, m in enumerate(messages, 1) if m.get("role") == "pro"]
    con_msgs = [(i, m) for i, m in enumerate(messages, 1) if m.get("role") == "con"]
    all_msgs = pro_msgs + con_msgs
    
    overhead = 0
    if pro_msgs:
        overhead += len("\n## 正方論點（贊成）\n") + len(pro_msgs) * 20
    if con_msgs:
        overhead += len("\n## 反方論點（反對）\n") + len(con_msgs) * 20

    MAX_TOTAL_CHARS = 10000
    budget = MAX_TOTAL_CHARS - fixed_len - overhead
    if budget < 1000:
        budget = 1000

    lengths = [len(m.get('content', '')) for _, m in all_msgs]
    cap = float('inf')
    
    if lengths and sum(lengths) > budget:
        low, high = 0.0, float(max(lengths))
        trunc_overhead = len("...(過長省略)")
        for _ in range(40):
            mid = (low + high) / 2
            capped_sum = sum(l if l <= mid else mid + trunc_overhead for l in lengths)
            if capped_sum <= budget:
                low = mid
            else:
                high = mid
        cap = int(low)

    if pro_msgs:
        parts.append("\n## 正方論點（贊成）\n")
        for idx, m in pro_msgs:
            phase_label = _phase_for_index(idx)
            content_text = m.get('content', '')
            if len(content_text) > cap:
                content_text = content_text[:cap] + "...(過長省略)"
            parts.append(f"{idx}. [{phase_label}] {content_text}\n")

    if con_msgs:
        parts.append("\n## 反方論點（反對）\n")
        for idx, m in con_msgs:
            phase_label = _phase_for_index(idx)
            content_text = m.get('content', '')
            if len(content_text) > cap:
                content_text = content_text[:cap] + "...(過長省略)"
            parts.append(f"{idx}. [{phase_label}] {content_text}\n")

    parts.extend(voter_parts)
    return "".join(parts)


def judge_debate(room_id, spectator_pro_votes=0, spectator_con_votes=0):
    try:
        # Check if room already has a completed judgment (idempotency check)
        existing_j = get_judgment(room_id)
        if existing_j:
            print(f"[judge_debate] Room {room_id} already has a judgment. Returning cached result.")
            return True, {
                "winner": existing_j.get("winner"),
                "scores": existing_j.get("ai_scores") if isinstance(existing_j.get("ai_scores"), dict) else {},
                "reasoning": existing_j.get("ai_reasoning", ""),
                "spectator_winner": existing_j.get("spectator_winner", "tie"),
                "spectator_pro_votes": existing_j.get("spectator_pro_votes", 0),
                "spectator_con_votes": existing_j.get("spectator_con_votes", 0)
            }

        room = supabase.table("debate_rooms").select("*").eq("id", room_id).single().execute()
        if not room.data:
            return False, "房間不存在"
        room_data = room.data

        if spectator_pro_votes == 0 and spectator_con_votes == 0:
            spectator_pro_votes = room_data.get("spectator_pro_votes") or 0
            spectator_con_votes = room_data.get("spectator_con_votes") or 0

        topic_id = room_data.get("topic_id")
        custom_title = room_data.get("custom_topic_title")
        custom_description = room_data.get("custom_topic_description")

        article = None
        if topic_id:
            # For custom topics, use the stored custom data instead of fetching an article
            if isinstance(topic_id, str) and topic_id.startswith("custom_"):
                pass  # Will use custom_title/custom_description below
            else:
                import article_data_engine
                result = article_data_engine.get_article_by_id(str(topic_id))
                if result and result.get("success") is not False:
                    # 只取文章標題與內容，不傳入留言等其他欄位給模型
                    article = {"title": result.get("title"), "content": result.get("content")}

        msgs_result = supabase.table("debate_messages") \
            .select("*") \
            .eq("room_id", room_id) \
            .order("id") \
            .execute()
        messages = msgs_result.data if msgs_result.data else []

        # 若一方或雙方無實際發言，直接判定不需要送 LLM
        user_msgs = [m for m in messages if m.get('role') in ('pro', 'con')]
        pro_msgs = [m for m in user_msgs if m['role'] == 'pro']
        con_msgs = [m for m in user_msgs if m['role'] == 'con']

        if not pro_msgs and not con_msgs:
            parsed = {"winner": "tie", "scores": {}, "reasoning": "雙方皆未進行辯論，無勝者"}
        elif not pro_msgs:
            parsed = {"winner": "con", "scores": {}, "reasoning": "正方未進行辯論，反方自動獲勝"}
        elif not con_msgs:
            parsed = {"winner": "pro", "scores": {}, "reasoning": "反方未進行辯論，正方自動獲勝"}
        else:
            JUDGE_PROGRESS[room_id] = {"total": len(JUDGE_MODELS), "completed": 0, "models": []}
            
            prompt = _build_prompt(article, messages, spectator_pro_votes, spectator_con_votes,
                                   custom_title=custom_title, custom_description=custom_description)
            
            def call_and_parse(model_name):
                content, error = _call_nim(prompt, model=model_name)
                if not error:
                    JUDGE_PROGRESS[room_id]["completed"] += 1
                    JUDGE_PROGRESS[room_id]["models"].append(model_name.split("/")[-1])
                if error:
                    return None, error
                return _parse_result(content)

            results = []
            with concurrent.futures.ThreadPoolExecutor(max_workers=len(JUDGE_MODELS)) as executor:
                future_to_model = {executor.submit(call_and_parse, m): m for m in JUDGE_MODELS}
                for future in concurrent.futures.as_completed(future_to_model):
                    model_name = future_to_model[future]
                    try:
                        parsed, error = future.result()
                        if not error and parsed:
                            results.append({"model": model_name, "parsed": parsed})
                        else:
                            print(f"Model {model_name} failed: {error}")
                    except Exception as exc:
                        print(f"Model {model_name} generated an exception: {exc}")

            if not results:
                return False, "所有 AI 模型皆評審失敗"

            # Aggregate results
            winner_votes = [r["parsed"].get("winner", "tie") for r in results]
            winner_counts = Counter(winner_votes)
            
            most_common = winner_counts.most_common(1)
            # If highest count is 1, it means a 3-way tie (or fewer results all tied)
            if most_common[0][1] == 1 and len(results) >= 3:
                final_winner = "tie"
            else:
                final_winner = most_common[0][0]

            # Average scores
            combined_scores = {"pro": {}, "con": {}}
            for r in results:
                for side in ["pro", "con"]:
                    scores = r["parsed"].get("scores", {}).get(side, {})
                    for k, v in scores.items():
                        if isinstance(v, (int, float)):
                            if k not in combined_scores[side]:
                                combined_scores[side][k] = []
                            combined_scores[side][k].append(v)

            final_scores = {"pro": {}, "con": {}}
            for side in ["pro", "con"]:
                for k, v_list in combined_scores[side].items():
                    final_scores[side][k] = round(sum(v_list) / len(v_list), 1) if v_list else 0
            
            final_scores["ai_votes"] = {
                "pro": winner_counts.get("pro", 0),
                "con": winner_counts.get("con", 0),
                "tie": winner_counts.get("tie", 0)
            }

            # Concatenate reasoning
            reasoning_parts = []
            for idx, r in enumerate(results, 1):
                m_name = r["model"].split("/")[-1]
                reasoning_parts.append(f"【評審 {idx} ({m_name})】\n{r['parsed'].get('reasoning', '')}")
            final_reasoning = "\n\n".join(reasoning_parts)

            parsed = {
                "winner": final_winner,
                "scores": final_scores,
                "reasoning": final_reasoning
            }

        now_utc = datetime.now(timezone.utc).isoformat()

        supabase.table("debate_judgments").upsert({
            "room_id": room_id,
            "winner": parsed["winner"],
            "ai_reasoning": parsed["reasoning"],
            "ai_scores": json.dumps(parsed["scores"]),
            "spectator_winner": "pro" if spectator_pro_votes > spectator_con_votes else "con" if spectator_con_votes > spectator_pro_votes else "tie",
            "spectator_pro_votes": spectator_pro_votes,
            "spectator_con_votes": spectator_con_votes,
            "judged_at": now_utc
        }, on_conflict="room_id").execute()

        supabase.table("debate_rooms") \
            .update({"winner": parsed["winner"], "status": "completed"}) \
            .eq("id", room_id) \
            .execute()

        pro_user_id = room_data["pro_user_id"]
        con_user_id = room_data["con_user_id"]
        winner = parsed["winner"]

        for uid, role in [(pro_user_id, "pro"), (con_user_id, "con")]:
            if winner == "tie":
                result = "tie"
            elif (winner == "pro" and role == "pro") or (winner == "con" and role == "con"):
                result = "win"
            else:
                result = "loss"

            opponent_id = con_user_id if role == "pro" else pro_user_id

            supabase.table("debate_participants").insert({
                "room_id": room_id,
                "user_id": uid if isinstance(uid, str) and '-' in uid else uid,
                "role": role,
                "result": result,
                "opponent_id": opponent_id,
                "judged_at": now_utc
            }).execute()

        return True, {
            "winner": parsed["winner"],
            "scores": parsed["scores"],
            "reasoning": parsed["reasoning"],
            "spectator_winner": "pro" if spectator_pro_votes > spectator_con_votes else "con" if spectator_con_votes > spectator_pro_votes else "tie",
            "spectator_pro_votes": spectator_pro_votes,
            "spectator_con_votes": spectator_con_votes
        }

    except Exception as e:
        print(f"judge_debate error: {e}")
        return False, str(e)


def get_judgment(room_id):
    try:
        result = supabase.table("debate_judgments") \
            .select("*") \
            .eq("room_id", room_id) \
            .maybe_single() \
            .execute()
        if result.data:
            data = result.data
            if isinstance(data.get("ai_scores"), str):
                try:
                    data["ai_scores"] = json.loads(data["ai_scores"])
                except (json.JSONDecodeError, TypeError):
                    pass
            return data
        return None
    except Exception as e:
        print(f"get_judgment error: {e}")
        return None


# ── Comment Argument Extraction ────────────────────

COMMENT_ARGUMENT_PROMPT = """你是一個專業的論點分析師。以下是文章「{title}」的完整內容：

{content}

以下是這篇文章的全部留言（共 {count} 則）：

{comments}

請仔細閱讀每一則留言，**提取留言中實際被提到的論點與觀點**。

**嚴格規則（請務必遵守）：**
1. **只能從留言內容提取論點** — 不允許從文章本身歸納論點。如果留言沒有明確提到某個觀點，就不能列出來。
2. **每個論點至少要有 1 則留言提到（mentions ≥ 1）**。mentions: 0 是無效的。
3. 判斷每個論點相對於**文章立場**是支持（pro）還是反對（con），不確定的標為 neutral。
4. 所有 arguments 按 mentions 由多到少排序。
5. 只要有留言就必須回傳有效總結內容，arguments 不可為 []

**只回傳 JSON，不要任何說明文字、不要 markdown 格式。**

回覆格式：
{{
  "arguments": [
    {{"stance": "pro", "point": "一句話描述論點（40字內）", "mentions": 3}},
    {{"stance": "con", "point": "一句話描述論點（40字內）", "mentions": 5}},
    {{"stance": "neutral", "point": "一句話描述論點（40字內）", "mentions": 1}}
  ]
}}

規則：
- stance: pro=支持文章立場, con=反對文章立場, neutral=中立/不確定立場
- point: 40 字內
- mentions: 多少則留言提到此論點（**必須 ≥ 1**）
- 若沒有任何留言包含具體論點，回傳 {{"arguments": []}}"""


def summarize_comment_arguments(article_title, article_content, comments_text, total_comments):
    """Extract all mentioned arguments from article comments using LLM.

    Args:
        article_title: The article title
        article_content: Full article content (used to determine article's stance)
        comments_text: Concatenated comments text
        total_comments: Number of comments

    Returns dict with arguments list and metadata, or None on failure.
    """
    if not comments_text.strip():
        return {"arguments": [], "total_comments": 0, "summary_at": datetime.now(timezone.utc).isoformat()}

    # Truncate article content if too long (prompt token limit)
    max_content_chars = 3000
    truncated_content = article_content[:max_content_chars] if article_content else "(無內文)"
    if article_content and len(article_content) > max_content_chars:
        truncated_content += "\n\n...（以下省略）"

    prompt = COMMENT_ARGUMENT_PROMPT.format(
        title=article_title, content=truncated_content, count=total_comments, comments=comments_text
    )
    # _call_nim returns (content, error) tuple
    content, error = _call_nim(
        prompt,
        system_prompt="你是一個專業的論點分析師。請嚴格按照要求格式回覆。",
        max_tokens=4096
    )
    if error or not content:
        print(f"summarize_comment_arguments error: {error}")
        return None

    result = _extract_json(content)
    if result is None:
        print(f"summarize_comment_arguments JSON parse error, raw content preview: {content[:300]}")
        return None
    if not isinstance(result.get("arguments"), list):
        print(f"summarize_comment_arguments missing 'arguments' list in parsed result: {result}")
        return None

    result["total_comments"] = total_comments
    result["summary_at"] = datetime.now(timezone.utc).isoformat()
    return result