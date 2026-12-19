# Flask application factory.
#
# create_app() stays linear: pick a config, wire up sessions and extensions,
# add security headers, register handlers and blueprints, return the app.
# Anything with its own logic (Redis fail-closed behaviour, hint wording)
# lives in a small helper below.

import os
from urllib.parse import urlsplit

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
    assistant_bp,
    auth_bp,
    build_bp,
    compression_bp,
    contact_bp,
    frontend_bp,
    login_bp,
    notes_bp,
    pipeline_bp,
    settings_bp,
    signup_bp,
    voice_bp,
    workspace_bp,
    world_bp,
)
from .src.services.user_services import get_user_by_id


def _media_sources() -> str:
    # Recordings are played back either from a browser blob: URL (the latest
    # local recording) or from a short-lived Supabase Storage signed URL.
    # Without media-src, default-src 'self' blocks both and the player stays
    # silent. Prefer the exact project origin over a wildcard so only this
    # project's Storage host is allowed.
    sources = ["'self'", "blob:"]
    supabase_url = (os.environ.get("SUPABASE_URL") or "").strip()
    if supabase_url:
        parsed = urlsplit(supabase_url)
        if parsed.scheme in {"http", "https"} and parsed.netloc:
            sources.append(f"{parsed.scheme}://{parsed.netloc}")
    if len(sources) == 2:
        sources.append("https://*.supabase.co")
    return " ".join(sources)


# Baseline hardening headers sent on every response. The CSP allows the
# bundled React app, the Google Fonts stylesheet, and audio playback from local
# blob URLs plus the project's private Storage bucket.
_SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), geolocation=(), payment=(), microphone=(self)",
    "Content-Security-Policy": "; ".join(
        [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' https://fonts.gstatic.com",
            "img-src 'self' data:",
            "media-src " + _media_sources(),
            "connect-src 'self'",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
        ]
    ),
}

_API_BLUEPRINTS = (
    api_bp,
    signup_bp,
    login_bp,
    auth_bp,
    contact_bp,
    compression_bp,
    settings_bp,
    notes_bp,
    voice_bp,
    build_bp,
    pipeline_bp,
    workspace_bp,
    assistant_bp,
    world_bp,
)


# Explain the likely fix for an unreachable or malformed Redis URL.
def _redis_hint() -> str:
    if redis_error and redis_error.startswith("ValueError"):
        return (
            "REDIS_URL is not a valid redis:// URL - it looks like a bare "
            "password/api key or a fragment without a scheme/host. Paste "
            "the full internal connection string from the Key Value "
            "instance's Connect > Internal tab (redis://red-...:6379)."
        )
    if "://127.0.0.1" in redis_endpoint or "://localhost" in redis_endpoint:
        return (
            "REDIS_URL points at localhost, where no Redis runs inside "
            "the container; on Render set it to the Key Value internal "
            "connection string (redis://red-...:6379)."
        )
    return (
        "Check that REDIS_URL is the Key Value internal connection "
        "string (redis://red-...:6379), that the web service and the "
        "Key Value instance are in the same region, and that the "
        "instance is running."
    )


# Use Redis-backed sessions: fail closed in production, fall back to
# filesystem sessions in development when Redis isn't running.
def _configure_sessions(app: Flask, *, production: bool) -> None:
    app.config["SESSION_REDIS"] = redis_client
    if redis_available or app.config.get("SESSION_TYPE", "").lower() != "redis":
        return
    if production:
        raise RuntimeError(
            "Redis is required in production but is not reachable "
            f"at {redis_endpoint} ({redis_error}). {_redis_hint()}"
        )
    app.logger.warning(
        "Redis is not reachable - falling back to filesystem sessions."
    )
    app.config["SESSION_TYPE"] = "filesystem"


def _register_error_handlers(app: Flask) -> None:
    @app.errorhandler(413)
    def request_too_large(error):
        return jsonify(ok=False, errors=["Request is too large."]), 413

    @app.errorhandler(429)
    def too_many_requests(error):
        return jsonify(
            ok=False, errors=["Too many requests. Please try again later."]
        ), 429

    @app.errorhandler(CSRFError)
    def csrf_expired(error: CSRFError):
        return jsonify(
            ok=False, errors=["Your session expired. Please refresh and try again."]
        ), 400

    @app.errorhandler(500)
    def internal_error(error):
        # The frontend always expects JSON; never answer an API failure with an
        # HTML error page (it would surface as "unexpected response").
        return (
            jsonify(ok=False, errors=["Something went wrong. Please try again."]),
            500,
        )


def _register_blueprints(app: Flask) -> None:
    # JSON API first, then the single-page application catch-all.
    for blueprint in _API_BLUEPRINTS:
        app.register_blueprint(blueprint, url_prefix="/api")
    app.register_blueprint(frontend_bp)


def create_app(env: str | None = None) -> Flask:
    env = env or os.environ.get("APP_ENV") or "development"
    config_class = CONFIG_MAP.get(env)
    if config_class is None:
        raise RuntimeError(
            f"APP_ENV {env!r} is not recognized\nChoose from {list(CONFIG_MAP)}"
        )
    production = config_class is ProductionConfig
    if production:
        config_class.load_required()

    # Flask serves only the JSON API and the built React bundle
    # (display/dist, via the frontend blueprint) - no templates/static.
    app = Flask(__name__, static_folder=None)
    app.config.from_object(config_class)

    @app.get("/healthz")
    def healthz():
        return jsonify(status="ok"), 200

    _configure_sessions(app, production=production)
    if production:
        # Respect Render's forwarded scheme and client IP behind its proxy.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)

    csrf.init_app(app)
    limiter.init_app(app)
    sess.init_app(app)

    @app.after_request
    def add_security_headers(response):
        for name, value in _SECURITY_HEADERS.items():
            response.headers.setdefault(name, value)
        # Session/CSRF responses must not be cached by shared proxies.
        if request.path.startswith("/api/"):
            response.headers.setdefault("Cache-Control", "no-store")
        if production and request.is_secure:
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response

    _register_error_handlers(app)
    _register_blueprints(app)

    login_manager.init_app(app)

    @login_manager.user_loader
    def load_user(user_id: str):
        return get_user_by_id(user_id)

    @login_manager.unauthorized_handler
    def unauthorized():
        return jsonify(ok=False, errors=["You must be logged in to do that."]), 401

    return app
