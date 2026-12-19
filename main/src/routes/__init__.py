from flask import Blueprint

# This route is mainly for handling csrf token handouts and related API requests
api_bp = Blueprint("api", __name__)

# Signup -> auth -> login pipeline routes
signup_bp = Blueprint("signup", __name__)
auth_bp = Blueprint("auth", __name__)
login_bp = Blueprint("login", __name__)

# Contact route for contact section
contact_bp = Blueprint("contact", __name__)

# This route is for handling file compression tasks
compression_bp = Blueprint("compression", __name__)

# Settings route for user settings
settings_bp = Blueprint("settings", __name__)

# This route is for the Festre Voice section in the home page
voice_bp = Blueprint("voice", __name__)

# Notes route for handling user notes
notes_bp = Blueprint("notes", __name__)

# Build route for markdown instruction files and AI actions
build_bp = Blueprint("build", __name__)

# Pipeline route for voice -> Whisper summary -> markdown CRUD
pipeline_bp = Blueprint("pipeline", __name__)

# Workspace route for VS Code-style coding projects (folders + files)
workspace_bp = Blueprint("workspace", __name__)

# Voice Assistant route for voice -> topic/page routing
assistant_bp = Blueprint("assistant", __name__)

# World route for live AI action status and charts
world_bp = Blueprint("world", __name__)

# Frontend route for serving the frontend application
frontend_bp = Blueprint("frontend", __name__)

# Import route modules last so their decorators register against the
# blueprints defined above.
from .api import api_route  # noqa: E402,F401
from .signup import signup_route  # noqa: E402,F401
from .login import login_route  # noqa: E402,F401
from .authentication import authentication_route  # noqa: E402,F401
from .contact import contact_route  # noqa: E402,F401
from .compression import compression_route  # noqa: E402,F401
from .settings import settings_route  # noqa: E402,F401
from .voice import voice_route  # noqa: E402,F401
from .notes import notes_route  # noqa: E402,F401
from .build import build_route  # noqa: E402,F401
from .pipeline import pipeline_route  # noqa: E402,F401
from .workspace import workspace_route  # noqa: E402,F401
from .assistant import assistant_route  # noqa: E402,F401
from .world import world_route  # noqa: E402,F401
from .frontend import frontend_route  # noqa: E402,F401
