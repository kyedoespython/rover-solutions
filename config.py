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

    # Server-side sessions (Flask-Session). create_app() downgrades this to
    # "filesystem" when Redis cannot be reached.
    SESSION_TYPE = os.getenv("SESSION_TYPE", "redis")
    SESSION_PERMANENT = _env_bool("SESSION_PERMANENT", False)
    SESSION_USE_SIGNER = _env_bool("SESSION_USE_SIGNER", True)
    SESSION_KEY_PREFIX = "rover:"
    SESSION_FILE_DIR = os.path.join(INSTANCE_DIR, "flask_session")
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"

    # Flask-WTF
    WTF_CSRF_TIME_LIMIT = None

    # Flask-Login "remember me" sessions last 7 days.
    REMEMBER_COOKIE_DURATION = timedelta(days=7)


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

    @classmethod
    def load_required(cls) -> None:
        required = (
            "SECRET_KEY",
            "REDIS_URL",
            "SUPABASE_URL",
            "SUPABASE_PUBLISHABLE_KEY",
        )
        missing = [name for name in required if not os.getenv(name)]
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
