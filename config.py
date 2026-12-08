import os
from datetime import timedelta

from dotenv import load_dotenv

basedir = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(basedir, ".env"))

INSTANCE_DIR = os.path.join(basedir, "instance")


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


# Settings shared by every environment.
class Config:
    SECRET_KEY = os.getenv("SECRET_KEY") or "dev-only-insecure-secret-key"

    # Built React application served by the frontend blueprint.
    FRONTEND_DIST_DIR = os.path.join(basedir, "display", "dist")

    # Server-side sessions (Flask-Session). create_app() downgrades this to
    # "filesystem" when Redis cannot be reached.
    SESSION_TYPE = os.getenv("SESSION_TYPE", "redis")
    SESSION_PERMANENT = _env_bool("SESSION_PERMANENT", False)
    SESSION_USE_SIGNER = _env_bool("SESSION_USE_SIGNER", True)
    SESSION_KEY_PREFIX = "rover:"
    SESSION_FILE_DIR = os.path.join(INSTANCE_DIR, "flask_session")
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_DOMAIN = None

    # Cap session lifetime so a stolen cookie cannot stay valid forever.
    PERMANENT_SESSION_LIFETIME = timedelta(days=7)

    # Flask-WTF: CSRF tokens expire after a bounded window instead of never.
    # Flask-WTF expects this in SECONDS (it is handed straight to itsdangerous),
    # not a timedelta - a timedelta raises a TypeError during validation.
    WTF_CSRF_TIME_LIMIT = 60 * 60 * 2

    # Flask-Login "remember me" sessions last 7 days.
    REMEMBER_COOKIE_DURATION = timedelta(days=7)
    REMEMBER_COOKIE_HTTPONLY = True
    REMEMBER_COOKIE_SAMESITE = "Lax"

    # Reject oversized request bodies before they are parsed (defense in depth
    # for the form endpoints; the proxy should enforce the same limit).
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16 MB
    MAX_FORM_MEMORY_SIZE = 1024 * 1024  # 1 MB of non-file form fields
    MAX_FORM_PARTS = 1000


class DevelopmentConfig(Config):
    DEBUG = True


class TestingConfig(Config):
    TESTING = True
    WTF_CSRF_ENABLED = False
    RATELIMIT_ENABLED = False
    SESSION_TYPE = "filesystem"


class ProductionConfig(Config):
    DEBUG = False
    SESSION_COOKIE_SECURE = True
    REMEMBER_COOKIE_SECURE = True
    PREFERRED_URL_SCHEME = "https"

    # Optional comma-separated Host-header allowlist (for example
    # "festre.example.com,www.festre.example.com"). When unset, Flask's
    # TRUSTED_HOSTS check stays disabled; set it in production when the public
    # domain is known so Host-header attacks are rejected. Localhost is kept
    # for container/orchestrator healthchecks.
    _trusted_hosts = [
        host.strip()
        for host in os.getenv("TRUSTED_HOSTS", "").split(",")
        if host.strip()
    ]
    TRUSTED_HOSTS = (
        _trusted_hosts + ["127.0.0.1", "localhost"] if _trusted_hosts else None
    )

    @classmethod
    def load_required(cls) -> None:
        required = (
            "SECRET_KEY",
            "REDIS_URL",
            "SUPABASE_URL",
        )
        missing = [name for name in required if not os.getenv(name)]
        # A server-side key is required; the publishable key is an acceptable
        # fallback only when RLS policies are explicitly configured for it.
        if not (
            os.getenv("SUPABASE_SECRET_KEY")
            or os.getenv("SUPABASE_PUBLISHABLE_KEY")
        ):
            missing.append("SUPABASE_SECRET_KEY (or SUPABASE_PUBLISHABLE_KEY)")
        if missing:
            raise RuntimeError(
                "Missing required production environment variables: "
                + ", ".join(missing)
            )


CONFIG_MAP = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}
