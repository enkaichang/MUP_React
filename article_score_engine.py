import datetime
import math
import article_data_engine

GRAVITY = 1.8
COMMENT_WEIGHT = 20
LIKE_WEIGHT = 10
BASE_SCORE = 20
BATCH_SIZE = 5

def load_articles():
    return article_data_engine.get_all_articles()

def calculate_comment_count(comments):
    if not comments:
        return 0
    count = 0
    for c in comments:
        count += 1
        if c.get('replies'):
            count += len(c['replies'])
    return count

def calculate_score(article):
    if article.get('disabled'):
        return -1
    
    if article.get('isPlaceholder'):
        return -1
    
    V = article.get('views', 0) or 0
    C = calculate_comment_count(article.get('comments', []))
    L = len(article.get('likes', [])) if isinstance(article.get('likes'), list) else 0
    
    try:
        article_date = datetime.datetime.strptime(article.get('date', ''), "%Y-%m-%d")
    except (ValueError, TypeError):
        article_date = datetime.datetime.now()
    
    now = datetime.datetime.now()
    T = (now - article_date).total_seconds() / 3600
    if T < 0:
        T = 0
    
    numerator = (V * 1) + (L * LIKE_WEIGHT) + (C * COMMENT_WEIGHT) + BASE_SCORE
    denominator = math.pow((T + 2), GRAVITY)
    
    return numerator / denominator

def get_sorted_articles(board=None):
    articles = load_articles()
    
    filtered = [a for a in articles if not a.get('disabled', False)]
    
    if board:
        target_tag = board.replace('版', '').strip()
        filtered = [
            a for a in filtered
            if any(
                target_tag == (tag.replace('版', '').strip() if isinstance(tag, str) else str(tag)) or board == tag
                for tag in (a.get('hashtags') or a.get('tags') or [])
            )
        ]
    
    for article in filtered:
        article['_score'] = calculate_score(article)
        article['_comment_count'] = calculate_comment_count(article.get('comments', []))
    
    filtered.sort(key=lambda a: (not a.get('pinned', False), -a.get('_score', 0)))
    
    return filtered

def get_articles_batch(batch_index, batch_size=BATCH_SIZE, board=None):
    sorted_articles = get_sorted_articles(board=board)
    total_articles = len(sorted_articles)
    total_batches = math.ceil(total_articles / batch_size) if total_articles > 0 else 0
    
    if batch_index < 0:
        batch_index = 0
    if total_batches == 0 or batch_index >= total_batches:
        return {
            'articles': [],
            'batch_index': batch_index,
            'total_batches': total_batches,
            'total_articles': total_articles,
            'has_more': False
        }
    
    start = batch_index * batch_size
    end = start + batch_size
    batch = sorted_articles[start:end]
    
    for article in batch:
        article.pop('_score', None)
        article.pop('_comment_count', None)
    
    return {
        'articles': batch,
        'batch_index': batch_index,
        'total_batches': total_batches,
        'total_articles': total_articles,
        'has_more': batch_index < total_batches - 1
    }

def get_all_articles_sorted(board=None):
    sorted_articles = get_sorted_articles(board=board)
    for article in sorted_articles:
        article.pop('_score', None)
        article.pop('_comment_count', None)
    return sorted_articles


def get_popular_by_hashtag(hashtag, exclude_id=None, limit=5):
    """取得相同 hashtag 的熱門文章，按分數排序"""
    articles = load_articles()
    
    filtered = [
        a for a in articles 
        if not a.get('disabled', False) 
        and a.get('hashtags') 
        and hashtag in a['hashtags']
    ]
    
    if exclude_id:
        filtered = [a for a in filtered if a.get('id') != exclude_id]
    
    for article in filtered:
        article['_score'] = calculate_score(article)
        article['_comment_count'] = calculate_comment_count(article.get('comments', []))
    
    filtered.sort(key=lambda a: -a.get('_score', 0))
    
    result = filtered[:limit]
    for article in result:
        article.pop('_score', None)
        article.pop('_comment_count', None)
    
    return result


if __name__ == "__main__":
    result = get_articles_batch(0)
    print(f"Batch 0: {len(result['articles'])} articles, Total batches: {result['total_batches']}, Total articles: {result['total_articles']}")
    for a in result['articles']:
        print(f"  #{a['id']} {a['title'][:30]} - pinned: {a.get('pinned')}, score: {a.get('_score', 'N/A')}")