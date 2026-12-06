import os

from flask import Flask, jsonify, request
from flask_wtf.csrf import CSRFError
from werkzeug.middleware.proxy_fix import ProxyFix

from config import CONFIG_MAP, ProductionConfig
from .extensions import (
    csrf,
    limiter,
    login_manager,
    redis_available,
    redis_client,
    redis_endpoint,
    redis_error,
    sess,
)
from .src.routes import (
    api_bp,
    auth_bp,
    contact_bp,
    frontend_bp,
    login_bp,
    payment_bp,
    signup_bp,
)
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

    # The React frontend is built into display/dist and served by the
    # frontend blueprint, so Flask no longer owns templates or static files.
    app = Flask(__name__, static_folder=None)
    app.config.from_object(config_class)

    @app.get("/healthz")
    def healthz():
        return jsonify(status="ok"), 200

    # Sessions and rate limits live in Redis. When Redis is unreachable (for
    # example local development) fall back to the filesystem so the app still
    # runs instead of failing every request.
    app.config["SESSION_REDIS"] = redis_client
    if app.config.get("SESSION_TYPE", "").lower() == "redis" and not redis_available:
        if config_class is ProductionConfig:
            if redis_error and redis_error.startswith("ValueError"):
                hint = (
                    "REDIS_URL is not a valid redis:// URL - it looks like "
                    "a bare password/api key or a fragment without a "
                    "scheme/host. Paste the full internal connection "
                    "string from the Key Value instance's Connect > "
                    "Internal tab (redis://red-...:6379)."
                )
            elif "://127.0.0.1" in redis_endpoint or "://localhost" in redis_endpoint:
                hint = (
                    "REDIS_URL points at localhost, where no Redis runs "
                    "inside the container; on Render set it to the Key "
                    "Value internal connection string (redis://red-...:6379)."
                )
            else:
                hint = (
                    "Check that REDIS_URL is the Key Value internal "
                    "connection string (redis://red-...:6379), that the "
                    "web service and the Key Value instance are in the "
                    "same region, and that the instance is running."
                )
            raise RuntimeError(
                "Redis is required in production but is not reachable "
                f"at {redis_endpoint} ({redis_error}). {hint}"
            )
        app.logger.warning(
            "Redis is not reachable - falling back to filesystem sessions."
        )
        app.config["SESSION_TYPE"] = "filesystem"

    if config_class is ProductionConfig:
        # Respect Render's forwarded scheme and client IP behind its proxy.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)

    csrf.init_app(app)
    limiter.init_app(app)
    sess.init_app(app)

    @app.after_request
    def add_security_headers(response):
        # Baseline hardening headers applied to every response. The CSP allows
        # the bundled React app plus the Google Fonts stylesheet it loads.
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault(
            "Referrer-Policy", "strict-origin-when-cross-origin"
        )
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(), geolocation=(), payment=(), microphone=(self)",
        )
        if request.path.startswith("/api/"):
            # Session and CSRF responses must not be cached by shared proxies.
            response.headers.setdefault("Cache-Control", "no-store")
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data:; "
            "connect-src 'self'; "
            "object-src 'none'; "
            "base-uri 'self'; "
            "form-action 'self'; "
            "frame-ancestors 'none'",
        )
        if config_class is ProductionConfig and request.is_secure:
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )
        return response

    @app.errorhandler(413)
    def handle_request_too_large(error):
        return jsonify(ok=False, errors=["Request is too large."]), 413

    @app.errorhandler(429)
    def handle_rate_limit(error):
        return (
            jsonify(
                ok=False,
                errors=["Too many requests. Please try again later."],
            ),
            429,
        )

    # JSON endpoints first, then the single-page application catch-all.
    app.register_blueprint(api_bp, url_prefix="/api")
    app.register_blueprint(signup_bp, url_prefix="/api")
    app.register_blueprint(login_bp, url_prefix="/api")
    app.register_blueprint(auth_bp, url_prefix="/api")
    app.register_blueprint(contact_bp, url_prefix="/api")
    app.register_blueprint(payment_bp, url_prefix="/api")
    app.register_blueprint(frontend_bp)

    login_manager.init_app(app)

    @login_manager.user_loader
    def load_user(user_id: str):
        return get_user_by_id(user_id)

    @login_manager.unauthorized_handler
    def unauthorized():
        return (
            jsonify(ok=False, errors=["You must be logged in to do that."]),
            401,
        )

    @app.errorhandler(CSRFError)
    def handle_csrf_error(error: CSRFError):
        return (
            jsonify(
                ok=False,
                errors=["Your session expired. Please refresh and try again."],
            ),
            400,
        )

    return app
