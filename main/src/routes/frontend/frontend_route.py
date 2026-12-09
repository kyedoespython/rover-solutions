import os

from flask import current_app, send_from_directory
from werkzeug.security import safe_join

from main.src.routes import frontend_bp


def _dist_dir() -> str:
    return current_app.config["FRONTEND_DIST_DIR"]


# --- Routes ----------------------------------------------------------------


# Serve the built React app, falling back to index.html for client routes.
@frontend_bp.get("/", defaults={"path": ""})
@frontend_bp.get("/<path:path>")
def serve_frontend(path: str):
    dist_dir = _dist_dir()

    # Unknown API routes should stay API 404s instead of falling back to the
    # single-page application shell.
    if path == "api" or path.startswith("api/"):
        return {"ok": False, "errors": ["Not found."]}, 404

    if path:
        full_path = safe_join(dist_dir, path)
        if full_path and os.path.isfile(full_path):
            return send_from_directory(dist_dir, path)

    index_path = os.path.join(dist_dir, "index.html")
    if os.path.isfile(index_path):
        return send_from_directory(dist_dir, "index.html")

    return (
        "Frontend build not found. Run `npm install && npm run build` in display/.",
        503,
    )
