import os
import datetime
import base64
import io
import uuid
from PIL import Image
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("SUPABASE_URL and SUPABASE_KEY must be set in environmental variables or .env file.")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or SUPABASE_KEY)
STORAGE_BUCKET = os.getenv("SUPABASE_STORAGE_BUCKET", "article-images")

def ensure_storage_bucket():
    """確保 Supabase Storage 的圖片 Bucket 存在且公開"""
    try:
        buckets = supabase.storage.list_buckets()
        existing = [b.name for b in buckets] if buckets else []
        if STORAGE_BUCKET not in existing:
            supabase.storage.create_bucket(STORAGE_BUCKET, options={"public": True})
    except Exception as e:
        print(f"Error ensuring storage bucket '{STORAGE_BUCKET}': {e}")

def save_image(base64_str):
    """將 base64 圖片壓縮轉為 webp 並儲存至 Supabase Storage"""
    try:
        if ',' in base64_str:
            header, base64_str = base64_str.split(',', 1)
        
        image_data = base64.b64decode(base64_str)
        image = Image.open(io.BytesIO(image_data))
        
        # 轉換為 RGB 以確保能存為 JPEG/WebP
        if image.mode in ("RGBA", "P"):
            image = image.convert("RGB")
            
        filename = f"img_{uuid.uuid4().hex}.webp"
        
        # 於記憶體中壓縮為 WebP 格式
        output = io.BytesIO()
        image.save(output, "WEBP", quality=75, optimize=True)
        webp_data = output.getvalue()
        
        ensure_storage_bucket()
        
        # 上傳至 Supabase Storage
        supabase.storage.from_(STORAGE_BUCKET).upload(
            filename,
            webp_data,
            file_options={"content-type": "image/webp"}
        )
        
        # 取得並返回公共存取網址
        public_url = supabase.storage.from_(STORAGE_BUCKET).get_public_url(filename)
        return public_url
    except Exception as e:
        print(f"Error saving image to Supabase Storage: {e}")
        return None

def delete_physical_images(img_list):
    """刪除 Supabase Storage 或磁碟上的圖片檔案"""
    if not img_list or not isinstance(img_list, list):
        return

    for img_path in img_list:
        if not img_path or not isinstance(img_path, str):
            continue
            
        # 處理 Supabase Storage 圖片
        if STORAGE_BUCKET in img_path or '/storage/v1/object/public/' in img_path:
            filename = img_path.split('/')[-1]
            try:
                supabase.storage.from_(STORAGE_BUCKET).remove([filename])
            except Exception as e:
                print(f"Error deleting file from Supabase Storage ({filename}): {e}")
        # 處理舊版本地磁碟圖片相容
        elif img_path.startswith('/static/img/'):
            local_path = img_path.lstrip('/')
            local_path = os.path.join(*(local_path.split('/')))
            if os.path.exists(local_path):
                try:
                    os.remove(local_path)
                except Exception as e:
                    print(f"Error deleting local file {local_path}: {e}")

import time

def normalize_news_quote(news_quote):
    """將 news_quote 正規化為 dict 的列表 (Array of Objects)"""
    if not news_quote:
        return []
    if isinstance(news_quote, dict):
        return [news_quote]
    if isinstance(news_quote, list):
        return [q for q in news_quote if isinstance(q, dict)]
    return []

def get_next_id():
    """獲取高精度唯一文章 ID (微秒時間戳 + 防碰撞隨機雜湊)"""
    ts = int(time.time() * 1000)
    suffix = uuid.uuid4().hex[:4]
    return f"{ts}_{suffix}"

def write_article(article):
    # 處理圖片：將 base64 轉為檔案路徑，並替換內文中的引用
    if 'imgs' in article and isinstance(article['imgs'], list):
        new_imgs = []
        for img in article['imgs']:
            if img.startswith('data:image'):
                saved_path = save_image(img)
                if saved_path:
                    new_imgs.append(saved_path)
                    # 同時替換內文中的 base64 字串
                    if 'content' in article:
                        article['content'] = article['content'].replace(img, saved_path)
            else:
                new_imgs.append(img)
        article['imgs'] = new_imgs

    if 'content' in article:
        article['content'] = article['content'].replace('                ', '')
    article['date'] = datetime.datetime.now().strftime("%Y-%m-%d")
    
    # ID 分配與新文章初始化
    if article['id'] == "new":
        article['id'] = get_next_id()
        article['likes'] = []
        article['comments'] = []
        article['views'] = 0
        article['pinned'] = False
        article['disabled'] = False
        if 'imgs' not in article:
            article['imgs'] = []
        if 'ai_summary' not in article:
            article['ai_summary'] = ""
        if 'comment_summary' not in article:
            article['comment_summary'] = None
        
        # Initialize/format poll
        if 'poll' in article and article['poll']:
            poll_data = article['poll']
            if isinstance(poll_data.get('options'), list):
                formatted_options = []
                for idx, opt in enumerate(poll_data['options']):
                    if isinstance(opt, str):
                        formatted_options.append({"id": idx, "text": opt, "votes": []})
                    else:
                        formatted_options.append({
                            "id": opt.get('id', idx),
                            "text": opt.get('text', ''),
                            "votes": opt.get('votes', [])
                        })
                poll_data['options'] = formatted_options
            article['poll'] = poll_data
        else:
            article['poll'] = None

        article['news_quote'] = normalize_news_quote(article.get('news_quote'))

        try:
            payload = {k: v for k, v in article.items() if k != 'is_official'}
            supabase.table("articles").insert(payload).execute()
            return True
        except Exception as e:
            print(f"Error inserting new article to Supabase: {e}")
            return False
    else:
        # 編輯現有文章 (使用精準欄位更新，避免覆寫競態下的 likes 與 comments)
        try:
            res = supabase.table("articles").select("*").eq("id", article['id']).execute()
            if not res.data:
                return False
            
            existing = res.data[0]
            
            # 處理舊圖片刪除
            old_imgs = existing.get('imgs', [])
            current_imgs = article.get('imgs', [])
            to_delete = [img for img in old_imgs if img not in current_imgs]
            delete_physical_images(to_delete)

            update_payload = {
                "title": article.get('title', existing.get('title')),
                "content": article.get('content', existing.get('content')),
                "imgs": article.get('imgs', existing.get('imgs', [])),
                "hashtags": article.get('hashtags', existing.get('hashtags', [])),
                "yt_id": article.get('yt_id', existing.get('yt_id')),
                "ai_summary": article.get('ai_summary', existing.get('ai_summary', "")),
                "date": article['date']
            }

            # Merge/preserve poll votes if options are similar
            if 'poll' in article and article['poll']:
                old_poll = existing.get('poll')
                new_poll = article['poll']
                if isinstance(new_poll.get('options'), list):
                    formatted_options = []
                    for idx, opt in enumerate(new_poll['options']):
                        opt_text = opt if isinstance(opt, str) else opt.get('text')
                        old_votes = []
                        if old_poll and isinstance(old_poll.get('options'), list):
                            matching_old = next((o for o in old_poll['options'] if o.get('text') == opt_text), None)
                            if matching_old:
                                old_votes = matching_old.get('votes', [])
                        formatted_options.append({"id": idx, "text": opt_text, "votes": old_votes})
                    new_poll['options'] = formatted_options
                update_payload['poll'] = new_poll

            if 'news_quote' in article:
                update_payload['news_quote'] = normalize_news_quote(article.get('news_quote'))

            supabase.table("articles").update(update_payload).eq("id", article['id']).execute()
            return True
        except Exception as e:
            print(f"Error updating article in Supabase: {e}")
            return False

def ensure_comment_ids_and_fields(article):
    """Ensure all comments and replies in an article have unique IDs, edited flag, replies list, and reactions."""
    modified = False
    if 'comments' not in article or article['comments'] is None:
        article['comments'] = []
        modified = True

    for comment in article['comments']:
        if not isinstance(comment, dict):
            continue
        if 'id' not in comment:
            comment['id'] = uuid.uuid4().hex[:12]
            modified = True
        if 'replies' not in comment or comment['replies'] is None:
            comment['replies'] = []
            modified = True
        if 'edited' not in comment:
            comment['edited'] = False
            modified = True
        if 'reactions' not in comment or not isinstance(comment.get('reactions'), dict):
            comment['reactions'] = {"support": [], "oppose": []}
            modified = True

        for reply in comment['replies']:
            if not isinstance(reply, dict):
                continue
            if 'id' not in reply:
                reply['id'] = uuid.uuid4().hex[:12]
                modified = True
            if 'edited' not in reply:
                reply['edited'] = False
                modified = True
            if 'reactions' not in reply or not isinstance(reply.get('reactions'), dict):
                reply['reactions'] = {"support": [], "oppose": []}
                modified = True
    return modified

def get_all_articles():
    try:
        res = supabase.table("articles").select("*").execute()
        articles = res.data
        
        for article in articles:
            if ensure_comment_ids_and_fields(article):
                supabase.table("articles").update({"comments": article["comments"]}).eq("id", article["id"]).execute()
                
        return articles
    except Exception as e:
        print(f"Error getting all articles from Supabase: {e}")
        return []

def get_article_by_id(article_id):
    try:
        res = supabase.table("articles").select("*").eq("id", article_id).execute()
        if not res.data:
            return None
        
        article = res.data[0]
        new_views = article.get('views', 0) + 1
        article['views'] = new_views

        if isinstance(article.get('likes'), int):
            article['likes'] = []
        
        # Ensure comments have IDs and required fields
        modified_comments = ensure_comment_ids_and_fields(article)

        # 僅精準更新 views (以及若欄位補全有修改時的 comments)，不覆寫 likes/comments
        update_data = {"views": new_views}
        if modified_comments:
            update_data["comments"] = article["comments"]

        supabase.table("articles").update(update_data).eq("id", article_id).execute()
        
        return article
    except Exception as e:
        print(f"Error getting article by ID from Supabase: {e}")
        return None

def toggle_like(article_id, username):
    """新增或移除用戶對文章的愛心"""
    try:
        res = supabase.table("articles").select("*").eq("id", article_id).execute()
        if not res.data:
            return False, False, 0
        
        article = res.data[0]
        if 'likes' not in article or not isinstance(article['likes'], list):
            article['likes'] = []
        
        if username in article['likes']:
            article['likes'].remove(username)
            liked = False
        else:
            article['likes'].append(username)
            liked = True
            
        supabase.table("articles").update({"likes": article['likes']}).eq("id", article_id).execute()

        # 通知：僅新增按讚（非取消）且不是自己按讚時
        if liked and article.get('author') and username != article['author']:
            try:
                import account_data_engine
                user_info = account_data_engine.get_user_info(article['author'])
                if user_info:
                    recipient_id = user_info.get('user_id', article['author'])
                    import notification_data_engine
                    notification_data_engine.create_notification(
                        recipient_id, "like",
                        f"{username} 對你的文章按讚了",
                        None,
                        f"/forum_article/{article_id}",
                        username,
                    )
            except Exception as e:
                print(f"notification (like) failed: {e}")

        return True, liked, len(article['likes'])
    except Exception as e:
        print(f"Error toggling like in Supabase: {e}")
        return False, False, 0

def get_liked_articles_by_user(username):
    """取得特定用戶按過愛心的所有文章"""
    try:
        # 我們直接查詢所有文章，再進行過濾 (也可以用 PostgreSQL JSONB contain 運算子，這裡直接在 Python 過濾最保險且好維護)
        res = supabase.table("articles").select("*").execute()
        liked_articles = []
        for a in res.data:
            likes = a.get('likes', [])
            if isinstance(likes, list) and username in likes:
                if not a.get('disabled', False):
                    liked_articles.append(a)
        
        liked_articles.sort(key=lambda x: x.get('date', ''), reverse=True)
        return liked_articles
    except Exception as e:
        print(f"Error getting liked articles: {e}")
        return []

def pin_article(article_id, pinned):
    try:
        supabase.table("articles").update({"pinned": pinned}).eq("id", article_id).execute()
    except Exception as e:
        print(f"Error pinning article: {e}")

def toggle_article_status(article_id, disabled):
    try:
        supabase.table("articles").update({"disabled": disabled}).eq("id", article_id).execute()
    except Exception as e:
        print(f"Error toggling article status: {e}")

def add_comment(article_id, author, text, parent_id=None):
    try:
        res = supabase.table("articles").select("*").eq("id", article_id).execute()
        if not res.data:
            return False
        
        article = res.data[0]
        ensure_comment_ids_and_fields(article)
        
        comment_id = uuid.uuid4().hex[:12]
        current_time = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
        
        if parent_id:
            parent_found = False
            for comment in article['comments']:
                if comment.get('id') == parent_id:
                    new_reply = {
                        "id": comment_id,
                        "author": author,
                        "text": text,
                        "date": current_time,
                        "edited": False
                    }
                    if 'replies' not in comment or comment['replies'] is None:
                        comment['replies'] = []
                    comment['replies'].append(new_reply)
                    parent_found = True
                    break
            if not parent_found:
                return False
        else:
            new_comment = {
                "id": comment_id,
                "author": author,
                "text": text,
                "date": current_time,
                "edited": False,
                "replies": []
            }
            article['comments'].append(new_comment)
        
        supabase.table("articles").update({"comments": article['comments']}).eq("id", article_id).execute()

        # 通知：留言者不是文章作者時通知作者
        if article.get('author') and author != article['author']:
            try:
                import account_data_engine
                user_info = account_data_engine.get_user_info(article['author'])
                if user_info:
                    recipient_id = user_info.get('user_id', article['author'])
                    import notification_data_engine
                    notification_data_engine.create_notification(
                        recipient_id, "comment",
                        f"{author} 在你的文章留言了",
                        (text or "")[:100],
                        f"/forum_article/{article_id}",
                        author,
                    )
            except Exception as e:
                print(f"notification (comment) failed: {e}")

        return True
    except Exception as e:
        print(f"Error adding comment: {e}")
        return False


def toggle_comment_reaction(article_id, comment_id, reaction_type, username):
    """Toggle a user's support/oppose reaction on a comment or reply.

    reaction_type must be 'support' or 'oppose'. Toggling the same type twice
    removes the reaction; switching types moves the user from one list to the other.
    Returns {"success": True, "reactions": {...}} or {"success": False}.
    """
    if reaction_type not in ("support", "oppose"):
        return {"success": False, "message": "無效的反應類型"}

    try:
        res = supabase.table("articles").select("*").eq("id", article_id).execute()
        if not res.data:
            return {"success": False, "message": "文章不存在"}

        article = res.data[0]
        ensure_comment_ids_and_fields(article)

        target = None
        for comment in article['comments']:
            if comment.get('id') == comment_id:
                target = comment
                break
            for reply in comment.get('replies', []):
                if reply.get('id') == comment_id:
                    target = reply
                    break
            if target:
                break

        if target is None:
            return {"success": False, "message": "留言不存在"}

        reactions = target.setdefault('reactions', {"support": [], "oppose": []})
        if not isinstance(reactions, dict):
            reactions = {"support": [], "oppose": []}
            target['reactions'] = reactions

        other = "oppose" if reaction_type == "support" else "support"

        support_list = list(reactions.get("support", []))
        oppose_list = list(reactions.get("oppose", []))

        # Remove from the other list (mutually exclusive)
        if username in (oppose_list if reaction_type == "support" else support_list):
            other_list = oppose_list if reaction_type == "support" else support_list
            other_list = [u for u in other_list if u != username]
            if reaction_type == "support":
                oppose_list = other_list
            else:
                support_list = other_list

        # Toggle on the target list
        target_list = support_list if reaction_type == "support" else oppose_list
        if username in target_list:
            target_list = [u for u in target_list if u != username]
        else:
            target_list.append(username)
        if reaction_type == "support":
            support_list = target_list
        else:
            oppose_list = target_list

        target['reactions'] = {"support": support_list, "oppose": oppose_list}

        supabase.table("articles").update({"comments": article['comments']}).eq("id", article_id).execute()
        return {"success": True, "reactions": target['reactions']}
    except Exception as e:
        print(f"Error toggling comment reaction: {e}")
        return {"success": False, "message": str(e)}

def get_articles_by_author(author_name):
    """取得特定作者的所有文章"""
    try:
        res = supabase.table("articles").select("*").eq("author", author_name).execute()
        articles = res.data
        articles.sort(key=lambda x: x.get('date', ''), reverse=True)
        return articles
    except Exception as e:
        print(f"Error getting articles by author: {e}")
        return []

def delete_article(article_id):
    try:
        res = supabase.table("articles").select("*").eq("id", article_id).execute()
        if not res.data:
            return False
        
        article = res.data[0]
        # 刪除物理圖片
        delete_physical_images(article.get('imgs', []))
        
        # 從 Supabase 刪除
        supabase.table("articles").delete().eq("id", article_id).execute()
        return True
    except Exception as e:
        print(f"Error deleting article: {e}")
        return False

def delete_comment(article_id, comment_id, user_requesting, is_admin_or_author=False):
    try:
        res = supabase.table("articles").select("*").eq("id", article_id).execute()
        if not res.data:
            return False
        
        article = res.data[0]
        ensure_comment_ids_and_fields(article)
        comments = article.get('comments', [])
        
        # Check if it's a top-level comment
        for i, comment in enumerate(comments):
            if comment.get('id') == comment_id:
                if is_admin_or_author or comment.get('author') == user_requesting:
                    del comments[i]
                    supabase.table("articles").update({"comments": comments}).eq("id", article_id).execute()
                    return True
                return False
            
            # Check replies
            replies = comment.get('replies', [])
            for j, reply in enumerate(replies):
                if reply.get('id') == comment_id:
                    if is_admin_or_author or reply.get('author') == user_requesting:
                        del replies[j]
                        supabase.table("articles").update({"comments": comments}).eq("id", article_id).execute()
                        return True
                    return False
        return False
    except Exception as e:
        print(f"Error deleting comment: {e}")
        return False

def edit_comment(article_id, comment_id, user_requesting, new_text):
    try:
        res = supabase.table("articles").select("*").eq("id", article_id).execute()
        if not res.data:
            return False
        
        article = res.data[0]
        ensure_comment_ids_and_fields(article)
        comments = article.get('comments', [])
        
        # Check if it's a top-level comment
        for comment in comments:
            if comment.get('id') == comment_id:
                if comment.get('author') == user_requesting:
                    comment['text'] = new_text
                    comment['edited'] = True
                    supabase.table("articles").update({"comments": comments}).eq("id", article_id).execute()
                    return True
                return False
            
            # Check replies
            replies = comment.get('replies', [])
            for reply in replies:
                if reply.get('id') == comment_id:
                    if reply.get('author') == user_requesting:
                        reply['text'] = new_text
                        reply['edited'] = True
                        supabase.table("articles").update({"comments": comments}).eq("id", article_id).execute()
                        return True
                    return False
        return False
    except Exception as e:
        print(f"Error editing comment: {e}")
        return False

def vote_poll(article_id, option_id, username):
    try:
        res = supabase.table("articles").select("*").eq("id", article_id).execute()
        if not res.data:
            return False, None
        
        article = res.data[0]
        poll = article.get('poll')
        if poll and 'options' in poll:
            target_opt = next((o for o in poll['options'] if o['id'] == option_id), None)
            if not target_opt:
                return False, None
            
            if 'votes' not in target_opt:
                target_opt['votes'] = []
            
            already_voted_this = username in target_opt['votes']
            
            # Remove user's vote from all options in this poll
            for opt in poll['options']:
                if 'votes' not in opt:
                    opt['votes'] = []
                if username in opt['votes']:
                    opt['votes'].remove(username)
            
            if not already_voted_this:
                target_opt['votes'].append(username)
            
            supabase.table("articles").update({"poll": poll}).eq("id", article_id).execute()
            return True, poll
            
        return False, None
    except Exception as e:
        print(f"Error voting in poll: {e}")
        return False, None


def save_comment_summary(article_id, summary_data):
    """Save comment argument summary to the article record.

    summary_data should be a dict: {"arguments": [...], "total_comments": N, "summary_at": "ISO timestamp"}
    Returns True if saved, False otherwise.
    """
    try:
        supabase.table("articles").update({"comment_summary": summary_data}).eq("id", article_id).execute()
        return True
    except Exception as e:
        print(f"Error saving comment summary: {e}")
        return False


def get_comment_summary(article_id):
    """Retrieve stored comment summary for an article."""
    try:
        res = supabase.table("articles").select("comment_summary").eq("id", article_id).maybe_single().execute()
        if res.data and res.data.get("comment_summary"):
            return res.data["comment_summary"]
        return None
    except Exception as e:
        print(f"Error getting comment summary: {e}")
        return None


if __name__ == "__main__":
    pass