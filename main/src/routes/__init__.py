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

# Festre Bot route with ai integration
bot_bp = Blueprint("bot", __name__)

# This route is for handling data set inputs via kaggle, etc and transforming them
pipelines_bp = Blueprint("pipelines", __name__)

# Frontend route for serving the frontend application
frontend_bp = Blueprint("frontend", __name__)

# Notes route for handling user notes
notes_bp = Blueprint("notes", __name__)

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
from .bot import bot_route  # noqa: E402,F401
from .pipelines import pipelines_route  # noqa: E402,F401
from .frontend import frontend_route  # noqa: E402,F401
from .notes import notes_route  # noqa: E402,F401
