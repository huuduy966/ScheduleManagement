"""Dữ liệu tạm cho xác thực; mỗi tiến trình có cache riêng."""
from threading import RLock
from cachetools import TTLCache

lock = RLock()
refresh_sessions = TTLCache(maxsize=100000, ttl=30 * 24 * 60 * 60)
oauth_states = TTLCache(maxsize=10000, ttl=10 * 60)


def revoke_user(user_id: int) -> None:
    with lock:
        for key, owner in list(refresh_sessions.items()):
            if owner == user_id:
                del refresh_sessions[key]


def clear_google_states(user_id: int) -> None:
    with lock:
        for key, value in list(oauth_states.items()):
            if value[0] == user_id:
                del oauth_states[key]
