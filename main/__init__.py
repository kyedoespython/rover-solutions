import os

from flask import Flask
from werkzeug.middleware.proxy_fix import ProxyFix

from config import CONFIG_MAP, ProductionConfig
from .extensions import (
    csrf,
    db,
    limiter,
    login_manager,
    migrate,
    redis_available,
    redis_client,
    sess,
    get_supabase_storage_client,
)
from .src.models.user import Accounts  # noqa: F401 - keeps the table visible to Alembic
from .src.routes.authentication import auth_bp
from .src.routes.home import home_bp
from .src.routes.login import login_bp
from .src.routes.quotes import quotes_bp
from .src.routes.signup import signup_bp
from .src.services.user_services import get_user_by_id


def create_app(env: str | None = None) -> Flask:

    env = env or os.environ.get("APP_ENV") or "development"

    config_class = CONFIG_MAP.get(env)
    if config_class is None:
        raise RuntimeError(
            f"APP_ENV {env!r} is not recognized\nChoose from {list(CONFIG_MAP)}"
        )

    if config_class is ProductionConfig:
        config_class.load_required()

    app = Flask(
        __name__,
        template_folder=os.path.join("src", "templates"),
        static_folder=os.path.join("src", "static"),
    )
    app.config.from_object(config_class)

    # Sessions and rate limits live in Redis. When Redis is unreachable (for
    # example local development) fall back to the filesystem so the app still
    # runs instead of failing every request.
    app.config["SESSION_REDIS"] = redis_client
    if app.config.get("SESSION_TYPE", "").lower() == "redis" and not redis_available:
        if config_class is ProductionConfig:
            raise RuntimeError(
                "Redis is required in production but is not reachable. "
                "Check REDIS_URL and that the Redis instance is running."
            )
        app.logger.warning(
            "Redis is not reachable - falling back to filesystem sessions."
        )
        app.config["SESSION_TYPE"] = "filesystem"

    if config_class is ProductionConfig:
        # Respect Render's forwarded scheme and client IP behind its proxy.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)

    db.init_app(app)
    migrate.init_app(app, db)
    csrf.init_app(app)
    limiter.init_app(app)
    sess.init_app(app)

    # Initialize Supabase Storage client and store it in app config.
    storage = get_supabase_storage_client()
    if storage is not None:
        app.config['SUPABASE_STORAGE'] = storage

    app.register_blueprint(home_bp)
    app.register_blueprint(signup_bp)
    app.register_blueprint(login_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(quotes_bp)

    login_manager.init_app(app)
    login_manager.login_view = "login.login_route"
    login_manager.login_message = "You must be logged into an account to unlock this page"
    login_manager.login_message_category = "error"

    @login_manager.user_loader
    def load_user(user_id: str):
        return get_user_by_id(user_id)

    return app
