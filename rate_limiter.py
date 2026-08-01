import time
from functools import wraps
from flask import request, jsonify

# In-memory rate limiting storage: { (ip_or_identifier, key): [timestamp1, timestamp2, ...] }
_rate_limit_records = {}

def rate_limit(limit=10, window=60):
    """
    Flask route decorator for rate limiting based on client IP.

    :param limit: Maximum allowed requests within the window
    :param window: Time window in seconds
    """
    def decorator(f):
        @wraps(f)
        def wrapped(*args, **kwargs):
            # Clean up old timestamps occasionally
            now = time.time()
            client_ip = request.headers.get('X-Forwarded-For', request.remote_addr or '127.0.0.1')
            if ',' in client_ip:
                client_ip = client_ip.split(',')[0].strip()

            key = (client_ip, request.endpoint or f.__name__)
            timestamps = _rate_limit_records.get(key, [])
            
            # Filter timestamps within the current sliding window
            valid_timestamps = [ts for ts in timestamps if now - ts < window]
            
            if len(valid_timestamps) >= limit:
                retry_after = int(window - (now - valid_timestamps[0]))
                response = jsonify({
                    'success': False,
                    'message': f'請求過於頻繁，請等待 {retry_after} 秒後再試。'
                })
                response.status_code = 429
                response.headers['Retry-After'] = str(retry_after)
                return response
            
            valid_timestamps.append(now)
            _rate_limit_records[key] = valid_timestamps
            return f(*args, **kwargs)
        return wrapped
    return decorator
