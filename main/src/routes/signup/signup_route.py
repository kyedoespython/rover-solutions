from flask import Blueprint, flash, redirect, render_template, request, url_for

from main.extensions import limiter
from main.src.services.user_services import (
    ValidationError,
    create_user,
    validate_signup_form,
)

signup_bp = Blueprint('signup', __name__)

SIGNUP_PAGE = {
    'signup_title': 'Create an account',
}


def _page(status: int = 200):
    return render_template('signup.html', **SIGNUP_PAGE), status


@signup_bp.route('/signup', methods=['GET', 'POST'])
@limiter.limit('20 per hour', methods=['POST'])
def signup():
    if request.method == 'POST':
        data, errors = validate_signup_form(request.form)
        if errors:
            for message in errors:
                flash(message, 'error')
            return _page(400)

        try:
            create_user(**data)
        except ValidationError as exc:
            flash(exc.message, 'error')
            return _page(400)

        flash('Your account has been created. You can now log in.', 'success')
        return redirect(url_for('login.login_route'))

    return _page()
