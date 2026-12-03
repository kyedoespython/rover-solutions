from flask import Blueprint

home_bp = Blueprint("home", __name__)
signup_bp = Blueprint("signup", __name__)
login_bp = Blueprint("login", __name__)
auth_bp = Blueprint("auth", __name__)
contact_bp = Blueprint("contact", __name__)
payment_bp = Blueprint("payment", __name__)

# Import route modules last so their decorators register against the
# blueprints defined above.
from .home import home_route  # noqa: E402,F401
from .signup import signup_route  # noqa: E402,F401
from .login import login_route  # noqa: E402,F401
from .authentication import authentication_route  # noqa: E402,F401
from .contact import contact_route  # noqa: E402,F401
from .payment import payment_route  # noqa: E402,F401
