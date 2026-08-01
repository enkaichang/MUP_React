import os
import hashlib
import uuid
import secrets
import re
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("SUPABASE_URL and SUPABASE_KEY must be set in environmental variables or .env file.")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

# 用 service_role key 建立的客戶端（僅供管理員操作，如 admin.create_user）
_service_supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) if SUPABASE_SERVICE_ROLE_KEY else None

def hash_password(password):
    """SHA-256（舊版帳號兼容用）"""
    return hashlib.sha256(password.encode()).hexdigest()

def register_user(username, password, email=None, redirect_to=None):
    """使用 Supabase Auth 官方認證系統註冊新帳號"""
    if not email:
        return False, "電子郵件為必填欄位"

    try:
        # 檢查 username 是否已存在
        existing_user = supabase.table("users").select("username").eq("username", username).execute()
        if existing_user.data:
            return False, "帳號已存在"

        print("Check if email exists:", email)
        existing_email = supabase.table("users").select("email").eq("email", email).execute()
        if existing_email.data:
            return False, "電子郵件已被註冊"
    except Exception as e:
        print(f"Database error during register check: {e}")
        return False, "資料庫錯誤"

    try:
        # 使用 Supabase Auth 建立帳號（密碼由 Supabase 管理，安全性更高）
        sign_up_options = {
            "email": email,
            "password": password,
            "options": {
                "data": {
                    "username": username,
                    "display_name": username
                }
            }
        }
        if redirect_to:
            sign_up_options["options"]["email_redirect_to"] = redirect_to

        auth_res = supabase.auth.sign_up(sign_up_options)

        if not auth_res.user:
            return False, "認證伺服器錯誤，請稍後再試"

        return True, "註冊成功"

    except Exception as e:
        error_msg = str(e).lower()
        print(f"Error registering user: {e}")
        if error_msg == "password should be at least 6 characters.":
            return False, "密碼長度不足6個字"
        return False,  error_msg


def authenticate_user(identifier, password):
    """
    驗證登入，可透過 username 或 email 登入。
    優先使用 Supabase Auth，對舊版 SHA-256 帳號提供 fallback。
    """
    email_to_use = None
    user_row = None

    try:
        if '@' not in identifier:
            # 以 username 登入：先查詢對應的 email 與帳號類型
            res = supabase.table("users").select("*").eq("username", identifier).execute()
            if not res.data:
                return False, "帳號不存在"
            user_row = res.data[0]
            email_to_use = user_row.get("email")
        else:
            # 以 email 登入：先查詢 users 表取得帳號類型
            email_to_use = identifier
            res = supabase.table("users").select("*").eq("email", email_to_use).execute()
            if res.data:
                user_row = res.data[0]
            else:
                return False, "該電子郵件已被註冊"
    except Exception as e:
        print(f"Error looking up user for login: {e}")
        return False, "資料庫查詢錯誤"

    # --- 舊版帳號 fallback：若 users 表中有 password (SHA-256)，表示尚未遷移到 Auth ---
    if user_row and user_row.get("password"):
        print("Password in users table", user_row.get("password"))
        hashed_pwd = hash_password(password)
        if user_row["password"] == hashed_pwd:
            return True, user_row
        else:
            return False, "密碼錯誤"

    # --- 新版帳號：使用 Supabase Auth 驗證 ---
    if not email_to_use:
        return False, "電子郵件無效"

    try:
        print("supabase auth login")
        auth_res = supabase.auth.sign_in_with_password({
            "email": email_to_use,
            "password": password
        })

        if auth_res.user:
            # 登入成功，取得 users 表的完整個人資料
            if user_row:
                return True, user_row
            # 若 users 表中無對應記錄（罕見情況），從 auth 元數據建構
            meta = auth_res.user.user_metadata or {}
            return True, {
                "user_id": auth_res.user.id,
                "username": meta.get("username", email_to_use),
                "email": email_to_use,
                "display_name": meta.get("display_name", email_to_use),
                "is_official": False
            }

    except Exception as e:
        error_lower = str(e).lower()
        if "email not confirmed" in error_lower:
            return False, "您的電子郵件尚未驗證，請先到信箱收信並點擊驗證連結。"
        elif "invalid login credentials" in error_lower:
            return False, "帳號或密碼錯誤"
        else:
            print(f"Supabase Auth sign_in error: {e}")
            return False, f"登入失敗: {e}"

    return False, "登入失敗，請稍後再試"


def get_user_info(username):
    """獲取特定帳號資訊 (透過 username)"""
    try:
        res = supabase.table("users").select("*").eq("username", username).execute()
        if res.data:
            return res.data[0]
    except Exception as e:
        print(f"Error getting user info: {e}")
    return None

def get_user_info_by_id(user_id):
    """獲取特定帳號資訊 (透過 user_id)"""
    try:
        # 先以 user_id 查詢
        res = supabase.table("users").select("*").eq("user_id", user_id).execute()
        if res.data:
            return res.data[0]

        # 兼容舊帳號：如果該用戶沒有 user_id，則允許使用 username 作為網址 id
        res = supabase.table("users").select("*").eq("username", user_id).execute()
        if res.data:
            return res.data[0]
    except Exception as e:
        print(f"Error getting user info by ID/username: {e}")
    return None

def get_official_authors():
    """獲取官方帳號列表"""
    try:
        res = supabase.table("users").select("username").eq("is_official", True).execute()
        official_authors = [u['username'] for u in res.data]
        return official_authors
    except Exception as e:
        print(f"Error getting official authors: {e}")
    return []

def get_all_users():
    """獲取所有註冊用戶列表"""
    try:
        res = supabase.table("users").select("*").execute()
        # 不傳回密碼
        return [{k: v for k, v in u.items() if k != 'password'} for u in res.data]
    except Exception as e:
        print(f"Error getting all users: {e}")
    return []

def send_reset_password_email(email, redirect_url):
    """發送密碼重設郵件"""
    try:
        # 檢查 email 是否已註冊
        res = supabase.table("users").select("*").eq("email", email).execute()
        if not res.data:
            return False, "該電子郵件未被註冊"
        
        supabase.auth.reset_password_for_email(email, {
            "redirect_to": redirect_url
        })
        return True, "重設驗證郵件已發送，請至您的電子信箱收信。"
    except Exception as e:
        print(f"Error requesting password reset: {e}")
        return False, f"發送重設郵件失敗: {e}"


def student_instant_login(student_id, display_name):
    """
    學生快速登入：學號 + 姓名。
    - 已有帳號：比對姓名，正確則登入
    - 首次使用：自動建立帳號後登入
    
    Returns: (success, user_row_or_error_message)
    """
    student_id = student_id.strip()
    display_name = display_name.strip()

    if not student_id or not display_name:
        return False, "請填寫學號與姓名"

    if not re.match(r'^\d{3}(?:55|50)\d{3}$', student_id):
        return False, "學號格式錯誤"

    try:
        # 1. 查詢 users 表 by email（email 包含學號，是唯一識別）
        synthetic_email = f"{student_id.lower()}@dcsh.tp.edu.tw"
        res = supabase.table("users").select("*").eq("email", synthetic_email).execute()

        if res.data:
            # ── 已有帳號：比對姓名 ──
            user_row = res.data[0]
            stored_name = user_row.get("display_name", "")
            if display_name != stored_name:
                return False, "姓名不符，請確認學號與姓名是否正確"
            return True, user_row

        # ── 首次使用：自動註冊 ──
        random_password = secrets.token_urlsafe(16)

        # 2a. Admin API 建立 auth.users 記錄（email_confirm=True, 不寄信）
        if not _service_supabase:
            return False, "系統錯誤（管理員金鑰未設定）"

        uid = None
        try:
            auth_res = _service_supabase.auth.admin.create_user({
                "email": synthetic_email,
                "password": random_password,
                "email_confirm": True,
                "user_metadata": {
                    "username": student_id,
                    "display_name": display_name,
                    "role": "student"
                }
            })
            uid = auth_res.user.id
        except Exception as create_err:
            err_msg = str(create_err).lower()
            # auth.users 已有此 email（上次殘留或異常狀況）→ 查詢既有 user_id
            if "already" in err_msg or "exists" in err_msg:
                try:
                    users_list = _service_supabase.auth.admin.list_users()
                    # list_users() 可能回傳 list 或物件，相容兩種格式
                    raw_users = users_list if isinstance(users_list, (list, tuple)) else getattr(users_list, 'users', [])
                    for u in raw_users:
                        email = getattr(u, 'email', None) or (isinstance(u, dict) and u.get('email'))
                        u_id = getattr(u, 'id', None) or (isinstance(u, dict) and u.get('id'))
                        if email == synthetic_email:
                            uid = u_id
                            break
                    if not uid:
                        return False, "系統錯誤（無法取得已存在的帳號）"
                except Exception as list_err:
                    print(f"[student_instant_login] list_users error: {list_err}")
                    return False, "系統錯誤，請稍後再試"
            else:
                print(f"[student_instant_login] create_user error: {create_err}")
                return False, "系統錯誤，請稍後再試"

        # 2b. 寫入 public.users（用 upsert 避免 trigger 自動建立的 pk 衝突）
        supabase.table("users").upsert({
            "user_id": uid,
            "username": display_name,
            "email": synthetic_email,
            "display_name": display_name,
            "is_official": False,
            "role": "student",
        }, on_conflict="user_id").execute()

        # 重新查詢完整資料
        res2 = supabase.table("users").select("*").eq("email", synthetic_email).execute()
        if res2.data:
            return True, res2.data[0]
        return False, "系統錯誤，請稍後再試"

    except Exception as e:
        print(f"[student_instant_login] Error: {e}")
        return False, "系統錯誤，請稍後再試"


def update_user_debate_stats(user_id, elo_rating, wins, losses, draws):
    """Update a user's debate ELO rating and match record in public.users."""
    if not user_id:
        return
    try:
        supabase.table("users").update({
            "elo_rating": elo_rating,
            "debate_wins": wins,
            "debate_losses": losses,
            "debate_draws": draws
        }).eq("user_id", user_id).execute()
    except Exception:
        try:
            supabase.table("users").update({
                "elo_rating": elo_rating,
                "debate_wins": wins,
                "debate_losses": losses,
                "debate_draws": draws
            }).eq("username", user_id).execute()
        except Exception as e:
            print(f"update_user_debate_stats fallback error: {e}")