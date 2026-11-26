from flask import Blueprint

home_bp = Blueprint('home', __name__, template_folder='templates')
signup_bp = Blueprint('signup', __name__, template_folder='templates')
auth_bp = Blueprint('auth', __name__, template_folder='templates')
login_bp = Blueprint('login', __name__, template_folder='templates')