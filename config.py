import os

from dotenv import load_dotenv

basedir = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(basedir, ".env"))

INSTANCE_DIR = os.path.join(basedir, "instance")


def _sqlite_uri(filename: str) -> str:
    return "sqlite:///" + os.path.join(INSTANCE_DIR, filename)


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _database_url(name: str) -> str | None:
    url = os.getenv(name)
    if url and url.startswith("postgres://"):
        # Render/Heroku hand out the legacy scheme; SQLAlchemy 2 needs postgresql://
        url = url.replace("postgres://", "postgresql://", 1)
    return url


# Settings shared by every environment.
class Config:
    SECRET_KEY = os.getenv("SECRET_KEY") or "dev-only-insecure-secret-key"
    SQLALCHEMY_DATABASE_URI = _database_url("DATABASE_URL") or _sqlite_uri("site.db")
    SQLALCHEMY_TRACK_MODIFICATIONS = False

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


class DevelopmentConfig(Config):
    DEBUG = True
    # Local development must never write to the production database.
    SQLALCHEMY_DATABASE_URI = (
        _database_url("DEV_DATABASE_URL") or _sqlite_uri("dev.db")
    )


class TestingConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    WTF_CSRF_ENABLED = False
    RATELIMIT_ENABLED = False
    SESSION_TYPE = "filesystem"


class ProductionConfig(Config):
    DEBUG = False
    SQLALCHEMY_DATABASE_URI = _database_url("DATABASE_URL")
    SESSION_COOKIE_SECURE = True

    @classmethod
    def load_required(cls) -> None:
        required = ("SECRET_KEY", "DATABASE_URL", "REDIS_URL")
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
