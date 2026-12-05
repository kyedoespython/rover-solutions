import os

import redis
from dotenv import load_dotenv
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_login import LoginManager
from flask_session import Session
from flask_wtf.csrf import CSRFProtect

# for loading clients
load_dotenv()

login_manager = LoginManager()

# Redis backs both the server-side sessions and the rate-limit counters.
redis_url = os.environ.get("REDIS_URL") or "redis://127.0.0.1:6379"
redis_client = redis.from_url(redis_url, socket_connect_timeout=1)

try:
    redis_client.ping()
    redis_available = True
except (redis.RedisError, OSError):
    # Local dev without Redis: fall back to in-memory limits and file sessions.
    redis_available = False

sess = Session()
csrf = CSRFProtect()
limiter = Limiter(
    key_func=get_remote_address,
    storage_uri=redis_url if redis_available else "memory://",
)

# Supabase client (PostgREST database access + Storage), initialized lazily so
# it does not fail on first boot if the env vars are not yet set.
_supabase = None


def get_supabase_client():
    global _supabase
    if _supabase is None:
        from supabase import create_client

        supabase_url = os.environ.get("SUPABASE_URL")
        # Prefer a server-only secret key. The publishable key is a fallback
        # for local setups and only works when RLS policies allow it.
        supabase_key = os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get(
            "SUPABASE_PUBLISHABLE_KEY"
        )
        if not supabase_url or not supabase_key:
            return None
        _supabase = create_client(supabase_url, supabase_key)
    return _supabase
