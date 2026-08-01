import os
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("SUPABASE_URL and SUPABASE_KEY must be set in environmental variables or .env file.")

# 通知是後端伺服器操作，使用 service_role key 繞過 RLS
supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or SUPABASE_KEY)


def create_notification(
    user_id: str,
    type_: str,
    title: str,
    body: str | None = None,
    link: str | None = None,
    actor_username: str | None = None,
) -> dict | None:
    """建立一則通知，回傳該筆 row dict 或 None（失敗時 log 不回 raise）。"""
    try:
        res = supabase.table("notifications").insert({
            "user_id": user_id,
            "type": type_,
            "title": title,
            "body": body,
            "link": link,
            "actor_username": actor_username,
        }).execute()
        if res.data:
            return res.data[0]
        return None
    except Exception as e:
        print(f"create_notification error: {e}")
        return None


def get_notifications(user_id: str, limit: int = 50) -> list:
    """取得該使用者的通知列表（依時間倒序）。"""
    try:
        res = supabase.table("notifications") \
            .select("*") \
            .eq("user_id", user_id) \
            .order("created_at", desc=True) \
            .limit(limit) \
            .execute()
        return res.data if res.data else []
    except Exception as e:
        print(f"get_notifications error: {e}")
        return []


def get_unread_count(user_id: str) -> int:
    """取得該使用者的未讀通知數量。"""
    try:
        res = supabase.table("notifications") \
            .select("id", count="exact") \
            .eq("user_id", user_id) \
            .eq("read", False) \
            .execute()
        return res.count if res.count is not None else 0
    except Exception as e:
        print(f"get_unread_count error: {e}")
        return 0


def mark_as_read(notification_id: str, user_id: str) -> bool:
    """將單筆通知標為已讀（雙重 eq 防越權）。"""
    try:
        supabase.table("notifications") \
            .update({"read": True}) \
            .eq("id", notification_id) \
            .eq("user_id", user_id) \
            .execute()
        return True
    except Exception as e:
        print(f"mark_as_read error: {e}")
        return False


def mark_all_as_read(user_id: str) -> bool:
    """將該使用者的所有未讀通知標為已讀。"""
    try:
        supabase.table("notifications") \
            .update({"read": True}) \
            .eq("user_id", user_id) \
            .eq("read", False) \
            .execute()
        return True
    except Exception as e:
        print(f"mark_all_as_read error: {e}")
        return False
