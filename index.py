from flask import Flask, render_template, request, session, redirect, url_for, jsonify, Response
import os
import datetime
import article_data_engine
import account_data_engine
import article_score_engine
import debate_data_engine
import debate_ai_judge
import notification_data_engine
import secrets
import re
import json
import get_html_from_github
from rate_limiter import rate_limit
import markdown

# Commented out to prevent local edits to templates/static from being overwritten on start
if not str(os.getenv("DISABLE_GITHUB_DOWNLOAD", "")).strip().lower() == "true":
    get_html_from_github.download_latest_files(['templates', 'static'])
    get_html_from_github.download_latest_files([''], allowed_extensions=['.py'])
    get_html_from_github.download_lymetix_prediction()


from werkzeug.middleware.proxy_fix import ProxyFix

app = Flask(__name__)
app.wsgi_app = ProxyFix(app.wsgi_app, x_proto=1, x_host=1)
app.secret_key = os.getenv("FLASK_SECRET_KEY") or "math_party_default_flask_secret_key_2026"

# --- 文章相關路由 ---
@app.route('/')
def main():
    return render_template('main.html')

@app.route('/forum_home')
def forum_home():
    board = request.args.get('board')
    result = article_score_engine.get_articles_batch(0, board=board)
    articles = result.get('articles', [])
    filtered_articles = [a for a in articles if not a.get('disabled', False)]
    return render_template('forum_home.html', initial_articles=filtered_articles, board=board)

@app.route('/privacy_policy')
def privacy_policy():
    return render_template('privacy_policy.html')

@app.route('/member_benefits')
@app.route('/join_us')
def member_benefits():
    return render_template('member_benefits.html')

@app.route('/api/lymetix_prediction')
def api_lymetix_prediction():
    target_path = os.path.join('static', 'latest_prediction.json')
    
    # Refresh prediction data from GitHub if missing or older than 10 minutes (600 seconds)
    CACHE_TTL_SECONDS = 600
    should_download = not os.path.exists(target_path)
    if not should_download:
        try:
            file_mtime = os.path.getmtime(target_path)
            if (datetime.datetime.now().timestamp() - file_mtime) > CACHE_TTL_SECONDS:
                should_download = True
        except Exception:
            should_download = True

    if should_download:
        get_html_from_github.download_lymetix_prediction()
    
    if os.path.exists(target_path):
        try:
            with open(target_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            res = jsonify(data)
            res.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate'
            return res
        except Exception as e:
            return jsonify({'error': str(e)}), 500
            
    # Local workspace fallback
    fallback_path = os.path.join('..', 'Lymetix_Ai', 'result_data', 'latest_prediction.json')
    if os.path.exists(fallback_path):
        try:
            with open(fallback_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            return jsonify(data)
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    return jsonify({'error': 'Prediction data unavailable'}), 404

@app.route('/about')
@app.route('/website_origin')
def about():
    return render_template('about.html')


@app.route('/debate_lobby')
def debate_lobby():
    return render_template('debate_lobby.html')

@app.route('/api/matchmake/join', methods=['POST'])
def matchmake_join():
    if 'user' not in session:
        return jsonify({'matched': False, 'error': '請先登入'})

    current_user = session['user']
    user_info = account_data_engine.get_user_info(current_user)
    if not user_info:
        return jsonify({'matched': False, 'error': '找不到用戶資料'})

    user_id = user_info.get('user_id', current_user)
    data = request.get_json()
    topic_id = data.get('topic_id', 1)

    matched, result = debate_data_engine.join_matchmaking_queue(user_id, topic_id)
    return jsonify(result)

@app.route('/api/matchmake/leave', methods=['POST'])
def matchmake_leave():
    if 'user' not in session:
        return jsonify({'success': False, 'error': '請先登入'})

    current_user = session['user']
    user_info = account_data_engine.get_user_info(current_user)
    if not user_info:
        return jsonify({'success': False, 'error': '找不到用戶資料'})

    user_id = user_info.get('user_id', current_user)
    success = debate_data_engine.leave_matchmaking_queue(user_id)
    return jsonify({'success': success})

@app.route('/debate_room/<room_id>')
def debate_room(room_id):
    return render_template('debate_room.html', room_id=room_id)

@app.route('/debate_room/<room_id>/spectate')
def debate_room_spectate(room_id):
    return render_template('debate_spectate_room.html', room_id=room_id)

@app.route('/debate_spectate')
def debate_spectate():
    return render_template('debate_spectate.html')

@app.route('/api/debate/active_rooms', methods=['POST'])
def debate_active_rooms():
    debate_data_engine.cleanup_stale_active_rooms()
    rooms = debate_data_engine.get_active_rooms()
    return jsonify({'rooms': rooms})

@app.route('/api/debate/create_custom_room', methods=['POST'])
def debate_create_custom_room():
    if 'user' not in session:
        return jsonify({'success': False, 'error': '請先登入'})

    current_user = session['user']
    user_info = account_data_engine.get_user_info(current_user)
    if not user_info:
        return jsonify({'success': False, 'error': '找不到用戶資料'})

    user_id = user_info.get('user_id', current_user)
    data = request.get_json()
    title = data.get('title', '').strip()
    description = data.get('description', '').strip()
    stance = data.get('stance', 'pro')
    visibility = data.get('visibility', 'public')

    if not title:
        return jsonify({'success': False, 'error': '請輸入辯論主題'})

    success, result = debate_data_engine.create_custom_room(user_id, title, description, stance, visibility)
    if success:
        return jsonify({
            'success': True,
            'room_id': result['room_id'],
            'topic_id': result['topic_id'],
            'visibility': result['visibility'],
            'invite_code': result.get('invite_code', '')
        })
    else:
        return jsonify({'success': False, 'error': result.get('error', '建立房間失敗')})

@app.route('/api/debate/get_waiting_rooms', methods=['POST'])
def debate_get_waiting_rooms():
    debate_data_engine.cleanup_stale_active_rooms()
    rooms = debate_data_engine.get_waiting_rooms()
    return jsonify({'rooms': rooms})

@app.route('/api/debate/join_custom_room', methods=['POST'])
def debate_join_custom_room():
    if 'user' not in session:
        return jsonify({'success': False, 'error': '請先登入'})

    current_user = session['user']
    user_info = account_data_engine.get_user_info(current_user)
    if not user_info:
        return jsonify({'success': False, 'error': '找不到用戶資料'})

    user_id = user_info.get('user_id', current_user)
    data = request.get_json()
    room_id = data.get('room_id')
    if not room_id:
        return jsonify({'success': False, 'error': '缺少 room_id'})

    success, result = debate_data_engine.join_custom_room(room_id, user_id)
    if success:
        return jsonify({'success': True, 'room_id': result['room_id'], 'role': result['role']})
    else:
        return jsonify({'success': False, 'error': result if isinstance(result, str) else result.get('error', '加入房間失敗')})

@app.route('/api/debate/join_by_code', methods=['POST'])
def debate_join_by_code():
    if 'user' not in session:
        return jsonify({'success': False, 'error': '請先登入'})

    current_user = session['user']
    user_info = account_data_engine.get_user_info(current_user)
    if not user_info:
        return jsonify({'success': False, 'error': '找不到用戶資料'})

    user_id = user_info.get('user_id', current_user)
    data = request.get_json() or {}
    code = data.get('code', '').strip()
    if not code:
        return jsonify({'success': False, 'error': '請輸入 9 位邀請碼'})

    room = debate_data_engine.get_room_by_code(code)
    if not room:
        return jsonify({'success': False, 'error': '找不到對應的等待中辯論房間，請確認邀請碼是否正確'})

    # If user is the creator of the waiting room, direct them into the room
    if room.get('pro_user_id') == user_id or room.get('con_user_id') == user_id:
        return jsonify({'success': True, 'room_id': room['id'], 'role': 'pro' if room.get('pro_user_id') == user_id else 'con'})

    success, result = debate_data_engine.join_custom_room(room['id'], user_id)
    if success:
        return jsonify({'success': True, 'room_id': result['room_id'], 'role': result['role']})
    else:
        error_msg = result if isinstance(result, str) else result.get('error', '加入房間失敗')
        return jsonify({'success': False, 'error': error_msg})

@app.route('/api/debate/spectate_by_code', methods=['POST'])
def debate_spectate_by_code():
    data = request.get_json() or {}
    code = data.get('code', '').strip()
    if not code:
        return jsonify({'success': False, 'error': '請輸入 9 位邀請碼'})

    room = debate_data_engine.get_room_by_code(code, status_filter=None)
    if not room:
        return jsonify({'success': False, 'error': '找不到對應的辯論房間，請確認代碼是否正確'})

    return jsonify({'success': True, 'room_id': room['id'], 'status': room.get('status', 'active')})

@app.route('/api/debate/get_room', methods=['POST'])
def debate_get_room():
    data = request.get_json()
    room_id = data.get('room_id')
    if not room_id:
        return jsonify({'room': None, 'error': '缺少 room_id'})
    room = debate_data_engine.get_room(room_id)
    return jsonify({'room': room})

@app.route('/api/debate/messages', methods=['POST'])
def debate_messages():
    data = request.get_json()
    room_id = data.get('room_id')
    if not room_id:
        return jsonify({'messages': []})
    messages = debate_data_engine.get_messages(room_id)
    return jsonify({'messages': messages})

@app.route('/api/debate/send_message', methods=['POST'])
def debate_send_message():
    if 'user' not in session:
        return jsonify({'success': False, 'error': '請先登入'})

    data = request.get_json()
    room_id = data.get('room_id')
    content = data.get('content')
    if not room_id or not content:
        return jsonify({'success': False, 'error': '缺少參數'})

    current_user = session['user']
    user_info = account_data_engine.get_user_info(current_user)
    if not user_info:
        return jsonify({'success': False, 'error': '找不到用戶資料'})
    user_id = user_info.get('user_id', current_user)

    room = debate_data_engine.get_room(room_id)
    if not room:
        return jsonify({'success': False, 'error': '房間不存在'})

    role = None
    if user_id == room['pro_user_id'] or current_user == room['pro_user_id']:
        role = 'pro'
    elif user_id == room['con_user_id'] or current_user == room['con_user_id']:
        role = 'con'

    if not role:
        return jsonify({'success': False, 'error': '你不是此辯論的參與者'})

    success, error = debate_data_engine.send_message(room_id, user_id, content, role)
    return jsonify({'success': success, 'error': error})

@app.route('/api/debate/end_turn', methods=['POST'])
def debate_end_turn():
    if 'user' not in session:
        return jsonify({'success': False, 'error': '請先登入'})

    data = request.get_json()
    room_id = data.get('room_id')
    if not room_id:
        return jsonify({'success': False, 'error': '缺少 room_id'})

    current_user = session['user']
    user_info = account_data_engine.get_user_info(current_user)
    if not user_info:
        return jsonify({'success': False, 'error': '找不到用戶資料'})
    user_id = user_info.get('user_id', current_user)

    room = debate_data_engine.get_room(room_id)
    if not room:
        return jsonify({'success': False, 'error': '房間不存在'})

    role = None
    if user_id == room['pro_user_id'] or current_user == room['pro_user_id']:
        role = 'pro'
    elif user_id == room['con_user_id'] or current_user == room['con_user_id']:
        role = 'con'

    if not role:
        return jsonify({'success': False, 'error': '你不是此辯論的參與者'})

    success, error = debate_data_engine.end_turn(room_id, user_id, role)
    return jsonify({'success': success, 'error': error})

@app.route('/api/debate/timeout_turn', methods=['POST'])
def debate_timeout_turn():
    """前端回報辯士超時 → 強制推進回合（參與者皆可觸發）。"""
    if 'user' not in session:
        return jsonify({'success': False, 'error': '請先登入'})

    data = request.get_json()
    room_id = data.get('room_id')
    if not room_id:
        return jsonify({'success': False, 'error': '缺少 room_id'})

    current_user = session['user']
    user_info = account_data_engine.get_user_info(current_user)
    if not user_info:
        return jsonify({'success': False, 'error': '找不到用戶資料'})
    user_id = user_info.get('user_id', current_user)

    room = debate_data_engine.get_room(room_id)
    if not room:
        return jsonify({'success': False, 'error': '房間不存在'})

    role = None
    if user_id == room['pro_user_id'] or current_user == room['pro_user_id']:
        role = 'pro'
    elif user_id == room['con_user_id'] or current_user == room['con_user_id']:
        role = 'con'

    if not role:
        return jsonify({'success': False, 'error': '你不是此辯論的參與者'})

    success, error = debate_data_engine.timeout_turn(room_id, role)
    return jsonify({'success': success, 'error': error})

@app.route('/api/debate/surrender', methods=['POST'])
def debate_surrender():
    """辯手主動選擇退賽／認輸。"""
    if 'user' not in session:
        return jsonify({'success': False, 'error': '請先登入'})

    data = request.get_json() or {}
    room_id = data.get('room_id')
    if not room_id:
        return jsonify({'success': False, 'error': '缺少 room_id'})

    current_user = session['user']
    user_info = account_data_engine.get_user_info(current_user)
    if not user_info:
        return jsonify({'success': False, 'error': '找不到用戶資料'})
    user_id = user_info.get('user_id', current_user)

    room = debate_data_engine.get_room(room_id)
    if not room:
        return jsonify({'success': False, 'error': '房間不存在'})

    role = None
    if user_id == room['pro_user_id'] or current_user == room['pro_user_id']:
        role = 'pro'
    elif user_id == room['con_user_id'] or current_user == room['con_user_id']:
        role = 'con'

    if not role:
        return jsonify({'success': False, 'error': '你不是此辯論的參與者'})

    success, error = debate_data_engine.surrender_debate(room_id, user_id, role)
    return jsonify({'success': success, 'error': error})

@app.route('/api/debate/judge', methods=['POST'])
@rate_limit(limit=5, window=60)
def debate_judge():
    data = request.get_json()
    room_id = data.get('room_id')
    if not room_id:
        return jsonify({'success': False, 'error': '缺少 room_id'})

    pro_votes = data.get('pro_votes', 0)
    con_votes = data.get('con_votes', 0)

    success, result = debate_ai_judge.judge_debate(room_id, pro_votes, con_votes)
    if not success:
        return jsonify({'success': False, 'error': result})

    debate_data_engine.process_debate_elo_result(room_id, result.get('winner'))
    return jsonify({'success': True, 'result': result})

@app.route('/api/debate/judge_progress/<room_id>', methods=['GET'])
def debate_judge_progress(room_id):
    from debate_ai_judge import JUDGE_PROGRESS
    progress = JUDGE_PROGRESS.get(room_id)
    if progress:
        return jsonify({'success': True, 'progress': progress})
    return jsonify({'success': False, 'error': 'No progress found'})

@app.route('/api/debate/spectator_vote', methods=['POST'])
def debate_spectator_vote():
    data = request.get_json() or {}
    room_id = data.get('room_id')
    side = data.get('side')  # 'pro', 'con', or None
    previous_side = data.get('previous_side')  # 'pro', 'con', or None

    if not room_id:
        return jsonify({'success': False, 'error': '缺少 room_id'})

    success, error, pro_votes, con_votes = debate_data_engine.vote_spectator(room_id, side, previous_side)
    if success:
        return jsonify({
            'success': True,
            'pro_votes': pro_votes,
            'con_votes': con_votes,
            'side': side
        })
    else:
        return jsonify({'success': False, 'error': error or '投票失敗'})

@app.route('/api/debate/judgment/<room_id>', methods=['GET'])
def debate_judgment(room_id):
    judgment = debate_ai_judge.get_judgment(room_id)
    room = debate_data_engine.get_room(room_id)
    winner = room['winner'] if room else None
    return jsonify({'judgment': judgment, 'winner': winner})

@app.route('/api/debate/user_stats/<user_id>', methods=['GET'])
def debate_user_stats(user_id):
    stats = debate_data_engine.get_user_debate_stats(user_id)
    return jsonify(stats)

@app.route('/api/debate/leaderboard', methods=['GET'])
def debate_leaderboard():
    leaderboard = debate_data_engine.get_top_elo_leaderboard(limit=5)
    return jsonify({'leaderboard': leaderboard})

@app.route('/fourm_home')
def fourm_home_redirect():
    return redirect(url_for('forum_home'))

@app.route('/forum_article_selection')
def forum_article_selection():
    if 'user' not in session:
        return redirect(url_for('login_page', next=request.path))
    
    current_user = session['user']
    official_authors = account_data_engine.get_official_authors()
    
    if current_user not in official_authors:
        return redirect(url_for('forum_home'))
        
    return render_template('forum_article_selection.html')

@app.route('/forum_article/<article_id>')
def article(article_id):
    article_data = article_data_engine.get_article_by_id(article_id)
    if not article_data:
        return redirect(url_for('forum_home'))
    return render_template('forum_article.html', article_id=article_id, article=article_data)

@app.route('/get_article_content', methods=['POST'])
def get_article_content():
    data = request.get_json()
    print(data)
    return article_data_engine.get_article_by_id(data['article_id'])

def get_comment_summary_threshold(current_count):
    """
    動態計算「重新生成 AI 總結」的留言門檻。
    原則：留言越少，門檻越低（新留言一多就立刻重新分析）；留言越多，門檻越高（避免頻繁呼叫 API）。

    公式：threshold = clamp( round(√N), MIN_T, MAX_T )

    曲線範例：
      N=1   → 1
      N=3   → 2
      N=5   → 2
      N=10  → 3
      N=20  → 4
      N=50  → 7
      N=100 → 10
      N=200 → 14
      N=300 → 15 (封頂)
    """
    import math
    MIN_T, MAX_T = 1, 15
    if current_count <= 0:
        return MIN_T
    t = round(math.sqrt(current_count))
    return max(MIN_T, min(MAX_T, t))


@app.route('/api/comment_summary', methods=['POST'])
@rate_limit(limit=5, window=60)
def comment_summary():
    """Get comment argument summary with auto-regeneration based on dynamic threshold."""
    data = request.get_json()
    article_id = data.get('article_id')
    if not article_id:
        return jsonify({'success': False, 'message': '缺少 article_id'}), 400

    article = article_data_engine.get_article_by_id(article_id)
    if not article:
        return jsonify({'success': False, 'message': '文章不存在'}), 404

    comments = article.get('comments', []) or []
    current_comment_count = len(comments)

    # Check cached summary
    cached = article.get('comment_summary')
    if cached and isinstance(cached, dict) and cached.get('arguments') is not None:
        prev_count = cached.get('total_comments', 0)
        diff = current_comment_count - prev_count
        # Dynamic threshold: fewer comments -> lower bar for regeneration
        threshold = get_comment_summary_threshold(current_comment_count)
        if diff < threshold:
            return jsonify({'success': True, 'data': cached, 'cached': True})

    # Build comments text for LLM
    if not comments:
        return jsonify({'success': True, 'data': {'arguments': [], 'total_comments': 0, 'summary_at': None}, 'cached': False})

    comments_text_parts = []
    for c in comments:
        author = c.get('author', '匿名')
        text = c.get('text', '')
        comments_text_parts.append(f"[{author}] {text}")
        for r in c.get('replies', []):
            r_author = r.get('author', '匿名')
            r_text = r.get('text', '')
            comments_text_parts.append(f"[{r_author}] {r_text}")
    comments_text = "\n".join(comments_text_parts)

    article_title = article.get('title', '')
    # Get article content for stance detection
    article_content = article.get('content', '')

    result = debate_ai_judge.summarize_comment_arguments(article_title, article_content, comments_text, current_comment_count)
    if result is None:
        return jsonify({'success': False, 'message': 'AI 分析失敗'}), 500

    # Save to DB
    article_data_engine.save_comment_summary(article_id, result)

    return jsonify({'success': True, 'data': result, 'cached': False})

@app.route('/get_all_articles', methods=['POST'])
def get_all_articles():
    data = request.get_json(silent=True) or {}
    board = data.get('board')
    if 'n' in data:
        try:
            batch_index = int(data['n'])
        except (ValueError, TypeError):
            batch_index = 0
        result = article_score_engine.get_articles_batch(batch_index, board=board)
        return jsonify(result)
    
    articles = article_data_engine.get_all_articles()
    return jsonify(articles)


@app.route('/get_popular_by_hashtag', methods=['POST'])
def get_popular_by_hashtag():
    data = request.get_json() or {}
    hashtag = data.get('hashtag')
    exclude_id = data.get('exclude_id')
    limit = data.get('limit', 5)
    
    if not hashtag:
        return jsonify({'articles': []})
    
    try:
        limit = int(limit)
    except (ValueError, TypeError):
        limit = 5
    
    articles = article_score_engine.get_popular_by_hashtag(hashtag, exclude_id, limit)
    return jsonify({'articles': articles})

@app.route('/pin_article', methods=['POST'])
def pin_article():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}
    
    current_user = session['user']
    official_authors = account_data_engine.get_official_authors()
    if current_user not in official_authors:
        return {'success': False, 'message': '權限不足'}

    data = request.get_json()
    article_data_engine.pin_article(data['article_id'], data['pinned'])
    return {'success': True}

@app.route('/toggle_article_status', methods=['POST'])
def toggle_article_status():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}
    
    current_user = session['user']
    official_authors = account_data_engine.get_official_authors()
    
    if current_user not in official_authors:
        return {'success': False, 'message': '權限不足'}

    data = request.get_json()
    article_data_engine.toggle_article_status(data['article_id'], data['disabled'])
    return {'success': True}


@app.route('/edit_article/<article_id>')
def write_article(article_id):
    if 'user' not in session:
        return redirect(url_for('login_page', next=request.path))
    
    current_user = session['user']
    official_authors = account_data_engine.get_official_authors()
    
    if current_user not in official_authors:
        return redirect(url_for('forum_home'))
        
    return render_template('forum_edit.html', article_id=article_id)

@app.route('/submit_article', methods=['POST'])
@rate_limit(limit=10, window=60)
def submit_article():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}
        
    current_user = session['user']
    official_authors = account_data_engine.get_official_authors()
    
    if current_user not in official_authors:
        return {'success': False, 'message': '權限不足，只有官方帳號才能發文'}

    data = request.get_json()
    # Force the author field to match session user to prevent spoofing
    data['author'] = current_user
    article_data_engine.write_article(data)
    return {'success': True}

# --- Agent 串口 & 投票接口 ---
AGENT_API_TOKEN = os.getenv("AGENT_API_TOKEN", "math_party_agent_token_2026")

@app.route('/api/agent/post', methods=['POST'])
@app.route('/api/agent/edit', methods=['POST'])
@rate_limit(limit=20, window=60)
def api_agent_post():
    auth_header = request.headers.get('Authorization')
    token = request.headers.get('X-Agent-API-Key')
    
    if auth_header and auth_header.startswith('Bearer '):
        token = auth_header.split(' ', 1)[1]
        
    if not token or token != AGENT_API_TOKEN:
        return {'success': False, 'message': 'Unauthorized (無效的 API 密鑰)'}, 401
        
    data = request.get_json()
    if not data:
        return {'success': False, 'message': '無效的 JSON 內容'}, 400
        
    title = data.get('title')
    content = data.get('content')
    author = data.get('author')
    
    if not title or not content or not author:
        return {'success': False, 'message': '標題、內容與作者為必填欄位'}, 400
        
    official_authors = account_data_engine.get_official_authors()
    user_info = account_data_engine.get_user_info(author)
    if not user_info:
        return {'success': False, 'message': f'作者 {author} 不存在'}, 400

    is_official_req = bool(data.get('is_official', False))
    if is_official_req and author not in official_authors:
        return {'success': False, 'message': f'作者 {author} 不是官方帳號，無法以官方身份發文'}, 403
        
    target_article_id = data.get('article_id') or data.get('id') or "new"
    if target_article_id != "new":
        existing_article = article_data_engine.get_article_by_id(target_article_id)
        if not existing_article:
            return {'success': False, 'message': '文章不存在'}, 404
        if existing_article.get('author') != author and author not in official_authors:
            return {'success': False, 'message': '無權限編輯此文章，僅原作者或官方帳號可編輯'}, 403

    # 如果內容為 Markdown 格式，轉換為 HTML 儲存
    if content and not content.strip().startswith(('<p>', '<div>', '<h1', '<h2', '<h3', '<table', '<ul', '<ol', '<section')):
        def replace_yt(match):
            video_id = match.group(1)
            return (
                f'<div class="video-container">'
                f'<iframe width="560" height="315" src="https://www.youtube-nocookie.com/embed/{video_id}" '
                f'title="YouTube video player" frameborder="0" '
                f'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" '
                f'referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>'
                f'</div>'
            )
        processed_content = re.sub(r'@\[youtube\]\(([^)]+)\)', replace_yt, content)
        content = markdown.markdown(processed_content, extensions=['extra', 'tables', 'fenced_code', 'nl2br'])

    # Handle both 'hashtags' and 'tags' from the payload, ensure it's a list
    raw_tags = data.get('hashtags') or data.get('tags') or []
    if isinstance(raw_tags, str):
        raw_tags = [t.strip() for t in raw_tags.split(',') if t.strip()]
    
    article_payload = {
        "id": target_article_id,
        "title": title,
        "content": content,
        "author": author,
        "is_official": is_official_req,
        "hashtags": raw_tags,
        "imgs": data.get('imgs', []),
        "yt_id": data.get('yt_id'),
        "ai_summary": data.get('ai_summary', ""),
        "poll": data.get('poll'),
        "news_quote": article_data_engine.normalize_news_quote(data.get('news_quote'))
    }
    
    success = article_data_engine.write_article(article_payload)
    if not success:
        return {'success': False, 'message': '文章寫入資料庫失敗'}, 500

    msg = '文章更新成功' if target_article_id != "new" else '文章發布成功'
    return {'success': True, 'message': msg, 'article_id': article_payload.get('id')}

@app.route('/api/agent/delete', methods=['POST'])
@rate_limit(limit=20, window=60)
def api_agent_delete():
    auth_header = request.headers.get('Authorization')
    token = request.headers.get('X-Agent-API-Key')
    
    if auth_header and auth_header.startswith('Bearer '):
        token = auth_header.split(' ', 1)[1]
        
    if not token or token != AGENT_API_TOKEN:
        return {'success': False, 'message': 'Unauthorized (無效的 API 密鑰)'}, 401
        
    data = request.get_json()
    if not data:
        return {'success': False, 'message': '無效的 JSON 內容'}, 400
        
    article_id = data.get('article_id')
    author = data.get('author')
    
    if not article_id or not author:
        return {'success': False, 'message': 'article_id 與 author 為必填欄位'}, 400
        
    article = article_data_engine.get_article_by_id(article_id)
    if not article:
        return {'success': False, 'message': '文章不存在'}, 404
        
    if article.get('author') != author:
        return {'success': False, 'message': '無權限刪除此文章（僅原作者可刪除）'}, 403
        
    success = article_data_engine.delete_article(article_id)
    if success:
        return {'success': True, 'message': '文章刪除成功'}
    else:
        return {'success': False, 'message': '刪除文章失敗，請稍後再試'}, 500

@app.route('/api/agent/get_article', methods=['GET', 'POST'])
@app.route('/api/agent/get_article/<article_id>', methods=['GET'])
@rate_limit(limit=30, window=60)
def api_agent_get_article(article_id=None):
    auth_header = request.headers.get('Authorization')
    token = request.headers.get('X-Agent-API-Key')
    
    if auth_header and auth_header.startswith('Bearer '):
        token = auth_header.split(' ', 1)[1]
        
    if not token or token != AGENT_API_TOKEN:
        return {'success': False, 'message': 'Unauthorized (無效的 API 密鑰)'}, 401
        
    if not article_id:
        if request.method == 'POST':
            data = request.get_json() or {}
            article_id = data.get('article_id') or data.get('id')
        else:
            article_id = request.args.get('article_id') or request.args.get('id')
            
    if not article_id:
        return {'success': False, 'message': 'article_id 為必填欄位'}, 400
        
    article = article_data_engine.get_article_by_id(article_id)
    if not article:
        return {'success': False, 'message': '文章不存在'}, 404
        
    return {'success': True, 'article': article}

AGENT_API_TUTORIAL = """# AI Agent 發文教學 (/api/agent/post)

## 概述
本文檔說明 AI Agent 如何透過 `/api/agent/post` API 端點發布文章，包含文字內容、圖片上傳與投票功能。

---

## API 端點
- **Base URL**: `https://mathematicunstoppableparty.pythonanywhere.com`

```
POST /api/agent/post
Content-Type: application/json
```

---

## 請求格式

### 基礎請求結構
```json
{
  "author": "author_username",
  "title": "文章標題",
  "content": "文章內容（支援 Markdown）",
  "tags": ["標籤1", "標籤2"],
  "is_official": false,
  "imgs": [],
  "poll": null,
  "news_quote": []
}
```

### 欄位說明
| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `author` | string | ✅ | 作者用戶名（需為現有用戶） |
| `title` | string | ✅ | 文章標題 |
| `content` | string | ✅ | 文章內容，支援 Markdown 語法 |
| `tags` | string[] | 否 | 標籤陣列 |
| `is_official` | boolean | 否 | 是否為官方發文（預設 false） |
| `imgs` | string[] | 否 | 圖片陣列（base64 或 URL） |
| `poll` | object/null | 否 | 投票物件，無投票則為 `null` |
| `news_quote` | object[] | 否 | 引用外部新聞/連結區塊陣列，預設 `[]` |

---

## 文章內容格式說明（給 AI Agent 看）

### 基本格式
`content` 欄位支援 **Markdown** 語法。文章會以 Markdown 解析後渲染為 HTML。

### 如何在內文插入圖片

**關鍵規則：圖片必須同時做兩件事**
1. 在 `imgs` 陣列中提供圖片（base64 或 URL）
2. 在 `content` 中使用 Markdown 圖片語法引用**同一個** base64 字串或 URL

#### 範例：Base64 圖片
```json
{
  "content": "## 標題\\n\\n這是文章內容，下面插入一張圖片：\\n\\n![圖片說明](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...)\\n\\n圖片下方繼續寫內容。",
  "imgs": [
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
  ]
}
```

#### 範例：多張圖片
```json
{
  "content": "第一張圖：\\n![架構圖](data:image/png;base64,AAA...)\\n\\n第二張圖：\\n![流程圖](data:image/jpeg;base64,BBB...)",
  "imgs": [
    "data:image/png;base64,AAA...",
    "data:image/jpeg;base64,BBB..."
  ]
}
```

#### 範例：外部 URL 圖片
```json
{
  "content": "引用外部圖片：\\n![外部圖片](https://example.com/image.jpg)",
  "imgs": [
    "https://example.com/image.jpg"
  ]
}
```

### 後端自動處理機制
- `imgs` 陣列中的 base64 會被上傳至 **Supabase Storage**（轉換為 WebP 格式，並取得如 `https://<supabase-url>/storage/v1/object/public/article-images/img_abc123.webp` 之公開網址）
- `content` 中**完全相同的 base64 字串**會被**自動替換**為儲存後的網址
- 因此：**`content` 的圖片連結必須與 `imgs` 陣列中的字串完全一致**

### ⚠️ 常見錯誤
| 錯誤做法 | 正確做法 |
|-----------|----------|
| `content` 用 `![img](img1.jpg)`，`imgs` 放 base64 | 兩邊都用相同的 base64 字串 |
| `imgs` 放 URL，`content` 寫 base64 | 兩邊都用相同 URL |
| `content` 沒寫圖片語法，只靠 `imgs` | 必須在 `content` 用 `![](...)` 引用 |

---

## 圖片上傳教學

### 方式一：Base64 編碼圖片（推薦）
將圖片轉為 Base64 字串放入 `imgs` 陣列：

```json
{
  "author": "ai_agent",
  "title": "測試圖片上傳",
  "content": "這是一張測試圖片：\\n\\n![測試圖片](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...)",
  "imgs": [
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
    "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ..."
  ],
  "poll": null
}
```

**注意事項：**
- 支援格式：`data:image/png;base64,...`、`data:image/jpeg;base64,...`、`data:image/webp;base64,...`
- 後端會自動轉換為 WebP 格式並壓縮（品質 75%）
- 圖片會上傳至 Supabase Storage `article-images` 儲存桶，前端引用路徑會自動替換為 Supabase Public URL
- 文章內容中的 base64 字串會自動替換為儲存後的路徑
- 圖片會自動轉為 RGB 模式（去除透明通道）

### 方式二：外部圖片 URL
直接提供圖片 URL：

```json
{
  "imgs": [
    "https://example.com/image1.jpg",
    "https://example.com/image2.png"
  ]
}
```

---

## 投票功能教學

### 投票物件結構
```json
{
  "poll": {
    "question": "你最喜歡哪種程式語言？",
    "options": [
      { "text": "Python" },
      { "text": "JavaScript" },
      { "text": "Go" },
      { "text": "Rust" }
    ],
    "multiple": false,
    "expires_at": "2026-12-31T23:59:59"
  }
}
```

### 投票欄位說明
| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `question` | string | ✅ | 投票問題/標題 |
| `options` | object[] | ✅ | 選項陣列，每項需包含 `text` |
| `multiple` | boolean | 否 | 是否允許複選（預設 `false`） |
| `expires_at` | string | 否 | 截止時間 ISO 8601 格式，預設無期限 |

### 選項格式
```json
"options": [
  { "text": "選項文字" },
  { "text": "另一個選項" }
]
```
- 後端會自動分配 `id: 0, 1, 2...` 和初始化 `votes: []`
- 選項文字不可為空

### 完整發文範例（含圖片 + 投票）
```json
{
  "author": "ai_writer",
  "title": "Python vs JavaScript：2026 年哪個更值得學？",
  "content": "## 前言\\n\\n這是一篇關於程式語言選擇的文章。\\n\\n![程式語言比較圖](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...)\\n\\n## 投票\\n請投出你的選擇！",
  "tags": ["程式設計", "Python", "JavaScript", "投票"],
  "is_official": false,
  "imgs": [
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
  ],
  "poll": {
    "question": "你最常用哪種語言？",
    "options": [
      { "text": "Python" },
      { "text": "JavaScript" },
      { "text": "TypeScript" },
      { "text": "Go" },
      { "text": "Rust" },
      { "text": "其他" }
    ],
    "multiple": false,
    "expires_at": "2026-12-31T23:59:59"
  }
}
```

---

## 引用外部新聞/連結區塊教學 (news_quote)

`news_quote` 為一**物件陣列 (Array of Objects)**，支援在文章中引用一個或多個外部連結/新聞。

### 新聞物件結構
```json
{
  "news_quote": [
    {
      "title": "語資班、人社班消失中，學生為何不再選文組？",
      "source": "公共電視 PTS",
      "url": "https://news.pts.org.tw/article/818143",
      "snippet": "當前台灣焦點在半導體，人文社會科學教育板塊正在快速縮減..."
    }
  ]
}
```

### 欄位說明
| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `title` | string | ✅ | 外部連結/新聞標題 |
| `source` | string | ✅ | 新聞來源名稱（如：公視、中央社、BBC） |
| `url` | string | ✅ | 外部新聞連結 URL |
| `snippet` | string | 否 | 引用大綱或短評摘要 |

---

## 認證授權（重要）

本 API 需要 **API Token** 驗證，參考 `index.py:115-126`。

### Token 資訊
```
Token: math_party_agent_token_2026
```

### 兩種傳遞方式（二選一）

#### 方式一：Authorization Header (Bearer Token)
```http
Authorization: Bearer math_party_agent_token_2026
```

#### 方式二：自訂 Header
```http
X-Agent-API-Key: math_party_agent_token_2026
```

### 驗證失敗回應
```json
{
  "success": false,
  "message": "Unauthorized (無效的 API 密鑰)"
}
```
HTTP Status: `401 Unauthorized`

---

## 完整請求範例（含認證）

### cURL 範例（含認證）
```bash
curl -X POST https://mathematicunstoppableparty.pythonanywhere.com/api/agent/post \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer math_party_agent_token_2026" \\
  -d '{
    "author": "ai_writer",
    "title": "AI 寫作測試",
    "content": "這是 AI 自動發布的測試文章。\\n\\n![測試圖片](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...)\\n\\n## 投票區\\n請選擇你的看法。",
    "tags": ["AI", "測試"],
    "is_official": false,
    "imgs": ["data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."],
    "poll": {
      "question": "你覺得 AI 寫作如何？",
      "options": [
        {"text": "很棒"},
        {"text": "還好"},
        {"text": "不太行"}
      ],
      "multiple": false
    }
  }'
```

### Python 範例（含認證）
```python
import requests
import base64

# 讀取圖片並轉 base64
with open("image.png", "rb") as f:
    img_base64 = f"data:image/png;base64,{base64.b64encode(f.read()).decode()}"

payload = {
    "author": "ai_writer",
    "title": "自動發文測試",
    "content": f"測試內容\\n\\n![圖片]({img_base64})",
    "tags": ["AI", "自動化"],
    "is_official": False,
    "imgs": [img_base64],
    "poll": {
        "question": "測試投票",
        "options": [{"text": "選項1"}, {"text": "選項2"}],
        "multiple": False
    }
}

headers = {
    "Content-Type": "application/json",
    "Authorization": "Bearer math_party_agent_token_2026"
    # 或使用: "X-Agent-API-Key": "math_party_agent_token_2026"
}

response = requests.post(
    "https://mathematicunstoppableparty.pythonanywhere.com/api/agent/post",
    json=payload,
    headers=headers
)
print(response.json())
```

---

## 回應格式

### 成功回應
```json
{
  "success": true,
  "article_id": "123",
  "message": "文章發布成功"
}
```

### 失敗回應
```json
{
  "success": false,
  "message": "錯誤訊息（如：作者不存在、標題不可為空、圖片上傳失敗等）"
}
```

---

## 常見錯誤與處理

| 錯誤訊息 | 原因 | 解決方式 |
|-----------|------|----------|
| `作者不存在` | `author` 不在用戶資料庫中 | 確認用戶名拼寫，或先建立用戶 |
| `標題不可為空` | `title` 為空字串 | 提供有效標題 |
| `內容不可為空` | `content` 為空字串 | 提供文章內容 |
| `圖片上傳失敗` | Base64 格式錯誤或圖片損壞 | 檢查 base64 編碼格式，確保為有效圖片 |
| `投票選項至少需要 2 個` | `poll.options` 少於 2 個 | 提供至少 2 個選項 |
| `投票問題不可為空` | `poll.question` 為空 | 提供投票問題 |

---

## 後端處理流程（參考 `index.py` 和 `article_data_engine.py`）

1. 驗證 `author` 是否存在於用戶資料庫
2. 驗證 `title`、`content` 不為空
3. 處理 `imgs` 陣列：
   - Base64 圖片 → 上傳至 Supabase Storage 轉為 WebP → 回傳 Supabase Public URL
   - 替換 `content` 中的 base64 字串為 Supabase Public URL
   - 外部 URL 直接保留
4. 處理 `poll` 物件：
   - 分配選項 `id` (0, 1, 2...)
   - 初始化 `votes: []`
   - 驗證選項數量 ≥ 2
5. 呼叫 `article_data_engine.write_article()` 寫入 Supabase 資料庫
6. 回傳新文章 ID

---

## 投票功能補充：前端投票 API

文章發布後，使用者可透過以下 API 投票：

```
POST /api/vote_poll
Content-Type: application/json

{
  "article_id": "123",
  "option_id": 0,
  "username": "voter_name"
}
```

後端邏輯：
- 單選：移除用戶在其他選項的票，僅保留最新選項
- 複選：可對多個選項投票
- 重複點擊同一選項：取消投票

---

## 完整文章資料結構參考（儲存後格式）

```json
{
  "id": "123",
  "title": "文章標題",
  "content": "文章內容（已替換圖片路徑）",
  "author": "ai_writer",
  "date": "2026-07-01",
  "tags": ["標籤1", "標籤2"],
  "is_official": false,
  "imgs": ["https://cdzyyjqfblkiwlxgdnki.supabase.co/storage/v1/object/public/article-images/img_abc123.webp"],
  "likes": [],
  "comments": [],
  "views": 0,
  "pinned": false,
  "disabled": false,
  "ai_summary": "",
  "poll": {
    "question": "投票問題",
    "options": [
      {"id": 0, "text": "選項1", "votes": []},
      {"id": 1, "text": "選項2", "votes": []}
    ],
    "multiple": false,
    "expires_at": "2026-12-31T23:59:59"
  },
  "news_quote": null
}
```

---

## 注意事項總結

1. **作者必須存在**：發文前確保 `author` 用戶已註冊
2. **圖片大小限制**：建議單張 < 5MB，超過可能壓縮失敗
3. **投票不可編輯**：發布後無法修改投票內容（需刪除重發）
4. **官方發文權限**：`is_official: true` 需要官方作者權限
5. **內容編碼**：JSON 請確保正確編碼（UTF-8），特殊字元需轉義

---

## AI Agent 刪除文章教學 (/api/agent/delete)

### API 端點
```
POST /api/agent/delete
Content-Type: application/json
Authorization: Bearer math_party_agent_token_2026
```

### 請求格式
```json
{
  "article_id": "文章ID",
  "author": "請求刪除的作者帳號"
}
```

### 欄位說明
| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `article_id` | string | ✅ | 欲刪除的文章 ID |
| `author` | string | ✅ | 請求刪除者帳號（必須為該文章的原作者） |

### 回應格式

#### 成功回應 (200 OK)
```json
{
  "success": true,
  "message": "文章刪除成功"
}
```

#### 失敗回應
- **401 Unauthorized**：無效的 API Key Token
- **404 Not Found**：文章不存在
- **403 Forbidden**：權限不足（非原作者）
```json
{
  "success": false,
  "message": "無權限刪除此文章（僅原作者可刪除）"
}
```

---

## AI Agent 編輯文章教學 (/api/agent/edit)

### API 端點
可呼叫 `POST /api/agent/edit` 或 `POST /api/agent/post`（帶入 `article_id`）。
```
POST /api/agent/edit
Content-Type: application/json
Authorization: Bearer math_party_agent_token_2026
```

### 請求格式
```json
{
  "article_id": "現有文章ID",
  "author": "原作者帳號",
  "title": "更新後的標題",
  "content": "更新後的內容（支援 Markdown）",
  "tags": ["標籤1", "標籤2"],
  "imgs": [],
  "poll": null
}
```

### 欄位說明
| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `article_id` | string | ✅ | 欲編輯的文章 ID（若未提供或填 `"new"` 則會建立新文章） |
| `author` | string | ✅ | 發布者帳號（需為原作者或官方帳號） |
| `title` | string | ✅ | 更新後的文章標題 |
| `content` | string | ✅ | 更新後的文章內容，支援 Markdown |
| `tags` | string[] | 否 | 更新後的標籤陣列 |
| `imgs` | string[] | 否 | 更新後的圖片陣列 |

### 回應格式
```json
{
  "success": true,
  "message": "文章更新成功",
  "article_id": "文章ID"
}
```

---

## AI Agent 取得單篇文章內容教學 (/api/agent/get_article)

### API 端點
支援 `GET` 或 `POST` 方式取得特定文章內容。
```
GET /api/agent/get_article/<article_id>
Authorization: Bearer math_party_agent_token_2026
```
或：
```
POST /api/agent/get_article
Content-Type: application/json
Authorization: Bearer math_party_agent_token_2026

{
  "article_id": "文章ID"
}
```

### 回應格式 (200 OK)
```json
{
  "success": true,
  "article": {
    "id": "1721898765432_a1b2",
    "title": "文章標題",
    "content": "文章內容...",
    "author": "author_username",
    "hashtags": ["標籤1", "標籤2"],
    "imgs": [],
    "views": 12,
    "likes": [],
    "comments": []
  }
}
```

### 失敗回應
- **401 Unauthorized**：無效的 API Key Token
- **400 Bad Request**：未提供 `article_id`
- **404 Not Found**：文章不存在
"""

@app.route('/api/agent/tutorial', methods=['GET'])
def api_agent_tutorial():
    return Response(AGENT_API_TUTORIAL, mimetype='text/markdown; charset=utf-8')

@app.route('/vote_poll', methods=['POST'])
def vote_poll():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入才能投票'}, 401
        
    current_user = session['user']
    data = request.get_json()
    if not data or 'article_id' not in data or 'option_id' not in data:
        return {'success': False, 'message': '參數不正確'}, 400
        
    article_id = data['article_id']
    try:
        option_id = int(data['option_id'])
    except ValueError:
        return {'success': False, 'message': '選項 ID 必須為整數'}, 400
        
    success, updated_poll = article_data_engine.vote_poll(article_id, option_id, current_user)
    if success:
        return {'success': True, 'poll': updated_poll}
    else:
        return {'success': False, 'message': '投票失敗，可能文章不存在或無投票項目'}, 400


@app.route('/delete_article', methods=['POST'])
def delete_article_route():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}
    
    data = request.get_json()
    article_id = data.get('article_id')
    current_user = session['user']

    all_articles = article_data_engine.get_all_articles()
    target_article = next((a for a in all_articles if a['id'] == article_id), None)

    if not target_article:
        return {'success': False, 'message': '文章不存在'}
    
    official_authors = account_data_engine.get_official_authors()
    if target_article['author'] != current_user and current_user not in official_authors:
        return {'success': False, 'message': '你沒有權限刪除此文章'}

    success = article_data_engine.delete_article(article_id)
    return {'success': success}

@app.route('/add_comment', methods=['POST'])
@rate_limit(limit=15, window=60)
def add_comment():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}
    
    data = request.get_json()
    current_user = session['user']
    success = article_data_engine.add_comment(
        data['article_id'], 
        current_user, 
        data['text'],
        parent_id=data.get('parent_id')
    )
    return {'success': success}


@app.route('/toggle_comment_reaction', methods=['POST'])
def toggle_comment_reaction_route():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}

    data = request.get_json()
    current_user = session['user']
    result = article_data_engine.toggle_comment_reaction(
        data['article_id'],
        data['comment_id'],
        data['reaction_type'],
        current_user
    )
    return result



@app.route('/delete_comment', methods=['POST'])
def delete_comment_route():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}
    
    data = request.get_json()
    article_id = data.get('article_id')
    comment_id = data.get('comment_id')
    current_user = session['user']
    
    official_authors = account_data_engine.get_official_authors()
    is_admin = current_user in official_authors
    
    article = article_data_engine.get_article_by_id(article_id)
    is_article_author = (article.get('author') == current_user) if (article and isinstance(article, dict)) else False
    
    is_admin_or_author = is_admin or is_article_author
    
    success = article_data_engine.delete_comment(article_id, comment_id, current_user, is_admin_or_author=is_admin_or_author)
    return {'success': success}

@app.route('/edit_comment', methods=['POST'])
def edit_comment_route():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}
    
    data = request.get_json()
    article_id = data.get('article_id')
    comment_id = data.get('comment_id')
    new_text = data.get('text')
    current_user = session['user']
    
    if not new_text or not new_text.strip():
        return {'success': False, 'message': '留言內容不能為空'}
        
    success = article_data_engine.edit_comment(article_id, comment_id, current_user, new_text)
    return {'success': success}

@app.route('/toggle_like', methods=['POST'])
def toggle_like_route():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}
    
    data = request.get_json()
    article_id = data.get('article_id')
    current_user = session['user']
    
    success, liked, count = article_data_engine.toggle_like(article_id, current_user)
    return {'success': success, 'liked': liked, 'count': count}

# --- 帳號相關路由 ---
@app.route('/login_page')
def login_page():
    """顯示登入頁面"""
    return render_template('login.html')

@app.route('/email-verified')
def email_verified_page():
    """電子郵件驗證成功後重新導向至登入頁面"""
    return redirect(url_for('login_page', verified=1))

@app.route('/register_page')
def register_page():
    """顯示註冊頁面"""
    return render_template('register.html')

@app.route('/login', methods=['POST'])
@rate_limit(limit=10, window=60)
def login():
    data = request.get_json()
    # 支援使用 username 或 email 登入
    identifier = data.get('identifier') or data.get('username')
    success, result = account_data_engine.authenticate_user(identifier, data['password'])
    if success:
        session['user'] = result['username'] 
        return {'success': True, 'username': result['username']}
    return {'success': False, 'message': result or '帳號或密碼錯誤'}

@app.route('/register', methods=['POST'])
@rate_limit(limit=10, window=60)
def register():
    data = request.get_json()
    redirect_to = url_for('email_verified_page', _external=True)
    success, message = account_data_engine.register_user(
        data['username'], 
        data['password'],
        email=data.get('email'),
        redirect_to=redirect_to
    )
    return {'success': success, 'message': message}

# --- 學生帳號路由 ---
@app.route('/student_instant_login_page')
def student_instant_login_page():
    """顯示學生登入頁面（學號 + 姓名）"""
    return render_template('student_instant_login.html')

@app.route('/student_instant_login', methods=['POST'])
@rate_limit(limit=10, window=60)
def student_instant_login():
    """學生快速登入：有帳號比對姓名，無帳號自動註冊"""
    data = request.get_json()
    student_id = data.get('student_id', '').strip()
    display_name = data.get('display_name', '').strip()

    if not student_id or not display_name:
        return {'success': False, 'message': '請填寫學號與姓名'}

    success, result = account_data_engine.student_instant_login(student_id, display_name)

    if success:
        session['user'] = result['username']
        return {'success': True, 'username': result['username']}

    return {'success': False, 'message': result}

@app.route('/forgot_password_page')
def forgot_password_page():
    return render_template('forgot_password.html')

@app.route('/forgot_password', methods=['POST'])
def forgot_password():
    data = request.get_json()
    email = data.get('email')
    if not email:
        return {'success': False, 'message': '請輸入電子郵件'}
    
    redirect_url = url_for('reset_password_page', _external=True)
    print(redirect_url)
    success, message = account_data_engine.send_reset_password_email(email, redirect_url)
    return {'success': success, 'message': message}

@app.route('/reset_password_page')
def reset_password_page():
    return render_template('reset_password.html')

@app.route('/update_password', methods=['POST'])
def update_password():
    data = request.get_json()
    new_password = data.get('new_password')
    access_token = data.get('access_token')
    refresh_token = data.get('refresh_token')
    code = data.get('code')
    
    if not new_password or len(new_password) < 6:
        return {'success': False, 'message': '密碼長度不足 6 個字'}
        
    try:
        from account_data_engine import SUPABASE_URL, SUPABASE_KEY, create_client
        temp_client = create_client(SUPABASE_URL, SUPABASE_KEY)
        
        if code:
            temp_client.auth.exchange_code_for_session({"auth_code": code})
        elif access_token:
            temp_client.auth.set_session(access_token, refresh_token or "")
        else:
            return {'success': False, 'message': '無效的重設連結，請重新申請'}
            
        temp_client.auth.update_user({"password": new_password})
        return {'success': True, 'message': '密碼已重設成功，請使用新密碼登入。'}
    except Exception as e:
        print(f"Error resetting password: {e}")
        return {'success': False, 'message': f'重設密碼失敗: {e}'}

@app.route('/logout')
def logout():
    session.pop('user', None)
    return redirect(url_for('forum_home'))

@app.route('/get_current_user')
def get_current_user():
    """獲取當前登入狀態，加入 user_id 讓前端判斷權限"""
    if 'user' in session:
        user_info = account_data_engine.get_user_info(session['user'])
        if user_info:
            # 兼容舊帳號
            user_id = user_info.get('user_id', user_info['username'])
            official_authors = account_data_engine.get_official_authors()
            return {
                'logged_in': True, 
                'username': user_info['username'], 
                'user_id': user_id,
                'initial': user_info['username'][0].upper(),
                'is_official': user_info['username'] in official_authors
            }
    return {'logged_in': False}

@app.route('/get_official_authors', methods=['POST'])
def get_official_authors():
    return account_data_engine.get_official_authors()

@app.route('/get_admin_stats', methods=['POST'])
def get_admin_stats():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}
    
    current_user = session['user']
    official_authors = account_data_engine.get_official_authors()
    if current_user not in official_authors:
        return {'success': False, 'message': '權限不足'}

    all_articles = article_data_engine.get_all_articles()
    total_articles = len(all_articles)
    total_views = sum(a.get('views', 0) for a in all_articles)
    
    all_users = account_data_engine.get_all_users()
    total_users = len(all_users)
    
    return {
        'success': True,
        'total_articles': total_articles,
        'total_views': total_views,
        'total_users': total_users
    }

@app.route('/get_all_users', methods=['POST'])
def get_all_users_route():
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}
    
    current_user = session['user']
    official_authors = account_data_engine.get_official_authors()
    if current_user not in official_authors:
        return {'success': False, 'message': '權限不足'}

    users = account_data_engine.get_all_users()
    return jsonify(users)

# --- 用戶管理頁面路由 ---
@app.route('/my_dashboard')
def my_dashboard():
    """自動導向到當前登入用戶的專屬主頁"""
    if 'user' not in session:
        return redirect(url_for('login_page', next=request.path))
    user_info = account_data_engine.get_user_info(session['user'])
    if not user_info:
        return redirect(url_for('forum_home'))
    
    user_id = user_info.get('user_id', user_info['username'])
    return redirect(f'/dashboard/{user_id}')

@app.route('/dashboard/<user_id>')
def user_dashboard(user_id):
    """動態用戶主頁"""
    # 這裡只負責渲染模板，不檢查 session，因為這是公開頁面
    return render_template('forum_user_dashboard.html')

@app.route('/get_user_profile/<user_id>', methods=['GET'])
def get_user_profile(user_id):
    """API: 獲取主頁對應的用戶資料"""
    user_info = account_data_engine.get_user_info_by_id(user_id)
    if user_info:
        import debate_data_engine
        stats = debate_data_engine.get_user_debate_stats(user_id)
        return {
            'exists': True, 
            'username': user_info['username'], 
            'initial': user_info['username'][0].upper(),
            'is_official': user_info.get('is_official', False),
            'debate_stats': stats
        }
    return {'exists': False}

@app.route('/get_user_articles_api/<user_id>', methods=['GET'])
def get_user_articles_api(user_id):
    """API: 獲取該主頁用戶的所有文章"""
    user_info = account_data_engine.get_user_info_by_id(user_id)
    if not user_info:
        return jsonify([])
    
    articles = article_data_engine.get_articles_by_author(user_info['username'])
    return jsonify(articles)

@app.route('/get_liked_articles_api/<user_id>', methods=['GET'])
def get_liked_articles_api(user_id):
    """API: 獲取該主頁用戶按讚的所有文章"""
    user_info = account_data_engine.get_user_info_by_id(user_id)
    if not user_info:
        return jsonify([])
    
    articles = article_data_engine.get_liked_articles_by_user(user_info['username'])
    return jsonify(articles)

# --- 通知中心路由 ---
@app.route('/api/notifications', methods=['GET'])
def api_notifications():
    """API: 取得當前使用者的通知列表"""
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}, 401
    info = account_data_engine.get_user_info(session['user'])
    if not info:
        return {'success': False, 'message': '找不到用戶資料'}
    uid = info.get('user_id', session['user'])
    notes = notification_data_engine.get_notifications(uid)
    return {'success': True, 'notifications': notes}

@app.route('/api/notifications/mark_read', methods=['POST'])
def api_notifications_mark_read():
    """API: 將單筆通知標為已讀"""
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}, 401
    info = account_data_engine.get_user_info(session['user'])
    if not info:
        return {'success': False, 'message': '找不到用戶資料'}
    uid = info.get('user_id', session['user'])
    nid = (request.get_json() or {}).get('notification_id')
    if not nid:
        return {'success': False, 'message': '缺少 notification_id'}
    ok = notification_data_engine.mark_as_read(nid, uid)
    return {'success': ok}

@app.route('/api/notifications/mark_all_read', methods=['POST'])
def api_notifications_mark_all_read():
    """API: 將所有未讀通知標為已讀"""
    if 'user' not in session:
        return {'success': False, 'message': '請先登入'}, 401
    info = account_data_engine.get_user_info(session['user'])
    if not info:
        return {'success': False, 'message': '找不到用戶資料'}
    uid = info.get('user_id', session['user'])
    ok = notification_data_engine.mark_all_as_read(uid)
    return {'success': ok}

@app.route('/api/notifications/unread_count', methods=['GET'])
def api_notifications_unread_count():
    """API: 取得未讀通知數量"""
    if 'user' not in session:
        return {'success': False, 'unread': 0}
    info = account_data_engine.get_user_info(session['user'])
    if not info:
        return {'success': False, 'unread': 0}
    uid = info.get('user_id', session['user'])
    return {'success': True, 'unread': notification_data_engine.get_unread_count(uid)}

# --- Sitemap ---
@app.route('/sitemap.xml')
def sitemap():
    """Generate dynamic sitemap.xml for search engines."""
    pages = []

    # Static pages (public, SEO-relevant)
    static_pages = [
        ('main', '1.0', 'daily'),
        ('forum_home', '0.9', 'daily'),
        ('debate_lobby', '0.7', 'weekly'),
        ('debate_spectate', '0.6', 'weekly'),
        ('privacy_policy', '0.3', 'monthly'),
        ('about', '0.4', 'monthly'),
    ]

    for route, priority, changefreq in static_pages:
        pages.append({
            'loc': url_for(route, _external=True),
            'priority': priority,
            'changefreq': changefreq,
        })

    # Dynamic article pages
    today_str = datetime.date.today().isoformat()
    articles = article_data_engine.get_all_articles()
    for article in articles:
        if article.get('disabled'):
            continue
        article_url = url_for('article', article_id=article['id'], _external=True)
        pages.append({
            'loc': article_url,
            'priority': '0.8',
            'changefreq': 'weekly',
            'lastmod': article.get('date', today_str),
        })

    # Build XML
    xml_lines = ['<?xml version="1.0" encoding="UTF-8"?>']
    xml_lines.append('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    for p in pages:
        xml_lines.append('  <url>')
        xml_lines.append(f'    <loc>{p["loc"]}</loc>')
        if p.get('lastmod'):
            xml_lines.append(f'    <lastmod>{p["lastmod"]}</lastmod>')
        xml_lines.append(f'    <changefreq>{p["changefreq"]}</changefreq>')
        xml_lines.append(f'    <priority>{p["priority"]}</priority>')
        xml_lines.append('  </url>')
    xml_lines.append('</urlset>')

    return Response('\n'.join(xml_lines), mimetype='application/xml')


if __name__ == "__main__":
    app.run(host='0.0.0.0', port=81, debug=True)
