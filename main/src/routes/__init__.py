from flask import Blueprint

api_bp = Blueprint("api", __name__)
signup_bp = Blueprint("signup", __name__)
login_bp = Blueprint("login", __name__)
auth_bp = Blueprint("auth", __name__)
contact_bp = Blueprint("contact", __name__)
payment_bp = Blueprint("payment", __name__)
voice_bp = Blueprint("voice", __name__)
frontend_bp = Blueprint("frontend", __name__)

# Import route modules last so their decorators register against the
# blueprints defined above.
from .api import api_route  # noqa: E402,F401
from .signup import signup_route  # noqa: E402,F401
from .login import login_route  # noqa: E402,F401
from .authentication import authentication_route  # noqa: E402,F401
from .contact import contact_route  # noqa: E402,F401
from .payment import payment_route  # noqa: E402,F401
from .voice import voice_route  # noqa: E402,F401
from .frontend import frontend_route  # noqa: E402,F401
