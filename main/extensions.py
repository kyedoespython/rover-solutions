import logging
import os
import re
import time
from urllib.parse import urlsplit

import redis
from dotenv import load_dotenv
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_login import LoginManager
from flask_session import Session
from flask_wtf.csrf import CSRFProtect

# for loading clients
load_dotenv()

logger = logging.getLogger(__name__)

login_manager = LoginManager()

# Redis backs both the server-side sessions and the rate-limit counters.
def _normalize_redis_url(raw: str) -> str:
    """Repair common dashboard paste mistakes in REDIS_URL.

    Full URLs pass through (after trimming whitespace/surrounding quotes),
    as do scheme-less forms that still identify a host: "red-...:6379",
    "red-...", "host:6379", or "user:pass@host:port". A bare
    password/api-key contains no host to connect to, so it is left as-is:
    redis.from_url rejects it and the production error explains that the
    full connection string is required.
    """
    value = raw.strip().strip("\"'").strip()
    # Extract the URL itself if the paste carried a label/prose around it
    # (e.g. "Internal Connection String: redis://red-...:6379").
    match = re.search(r"(rediss?://[^\s\"']+)", value, re.IGNORECASE)
    if match:
        token = match.group(1).rstrip(".,;")
        scheme, rest = token.split("://", 1)
        return f"{scheme.lower()}://{rest}"
    if "://" in value:
        return value
    if "@" in value:
        host = value.rsplit("@", 1)[-1]
        scheme = "rediss" if "render.com" in host else "redis"
        return f"{scheme}://{value}"
    host_part = value.split("/", 1)[0]
    _hostname = r"[A-Za-z0-9][A-Za-z0-9._-]*"
    if re.fullmatch(rf"{_hostname}:\d+", host_part) or re.fullmatch(
        rf"red-{_hostname}", host_part
    ):
        return "redis://" + value
    return value


redis_url = _normalize_redis_url(
    os.environ.get("REDIS_URL") or "redis://127.0.0.1:6379"
)


def _redacted_redis_url(url: str) -> str:
    """scheme://host:port only - never surface credentials in logs or errors."""
    try:
        parts = urlsplit(url)
        return f"{parts.scheme or 'redis'}://{parts.hostname or '?'}:{parts.port or 6379}"
    except ValueError:
        return "<invalid REDIS_URL>"


redis_endpoint = _redacted_redis_url(redis_url)
redis_client = None
redis_available = False
redis_error: str | None = None

try:
    redis_client = redis.from_url(redis_url, socket_connect_timeout=5)
except (redis.RedisError, OSError, ValueError) as exc:
    # Malformed REDIS_URL (bad scheme/port) - reported via redis_error so
    # production fails with a clear message instead of a raw import crash.
    redis_error = f"{type(exc).__name__}: {exc}"
else:
    # Probe at import (each Gunicorn worker does this). Production deploys
    # can race a still-starting Key Value instance, so allow a bounded
    # window for Redis to become reachable; development keeps one instant
    # probe so local boot stays fast when no local Redis is running.
    _wait_seconds = 30 if os.environ.get("APP_ENV", "").lower() == "production" else 0
    _deadline = time.monotonic() + _wait_seconds
    while True:
        try:
            redis_client.ping()
            redis_available = True
            break
        except (redis.RedisError, OSError) as exc:
            redis_error = f"{type(exc).__name__}: {exc}"
            if time.monotonic() >= _deadline:
                break
            time.sleep(1)

if not redis_available:
    # Local dev without Redis: fall back to in-memory limits and file sessions.
    logger.warning(
        "Redis at %s is not reachable (%s).", redis_endpoint, redis_error
    )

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
