from flask import Blueprint, redirect, render_template, request, url_for

from main.extensions import limiter
from main.src.services.user_services import (
    ValidationError,
    create_user,
    validate_signup_form,
)

signup_bp = Blueprint('signup', __name__)

SIGNUP_PAGE = {
    'signup_title': 'Create an account',
    'signup_body': 'Sign up for a new account.',
}


def _page(errors: list[str] | None = None, status: int = 200):
    return render_template('signup.html', errors=errors or [], **SIGNUP_PAGE), status


@signup_bp.route('/signup', methods=['GET', 'POST'])
@limiter.limit('20 per hour', methods=['POST'])
def signup():
    if request.method == 'POST':
        data, errors = validate_signup_form(request.form)
        if errors:
            return _page(errors, 400)

        try:
            create_user(**data)
        except ValidationError as exc:
            return _page([exc.message], 400)

        return redirect(url_for('login.login_route'))

    return _page()
