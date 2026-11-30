import os

import redis
from dotenv import load_dotenv
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_login import LoginManager
from flask_migrate import Migrate
from flask_session import Session
from flask_sqlalchemy import SQLAlchemy
from flask_wtf.csrf import CSRFProtect

# for loading clients
load_dotenv()

db = SQLAlchemy()
migrate = Migrate()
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

# Supabase Storage client (initialized lazily so it does not fail on first boot
# if the env vars are not yet set).
_supabase_storage = None


def get_supabase_storage_client():
    """Return the Supabase Storage client, creating it on first call."""
    global _supabase_storage
    if _supabase_storage is None:
        from supabase import create_client

        supabase_url = os.environ.get("SUPABASE_URL")
        supabase_key = os.environ.get("SUPABASE_PUBLISHABLE_KEY")
        if not supabase_url or not supabase_key:
            return None
        _supabase_storage = create_client(supabase_url, supabase_key)
    return _supabase_storage
