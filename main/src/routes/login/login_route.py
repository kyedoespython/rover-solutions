from urllib.parse import urljoin, urlsplit

from flask import Blueprint, redirect, render_template, request, url_for
from flask_login import current_user, login_user

from main.extensions import limiter
from main.src.services.user_services import authenticate_user

login_bp = Blueprint('login', __name__)

LOGIN_PAGE = {
    'login_title': 'Log in',
    'login_body': 'Log in to your existing account.',
}


# Only allow redirects back to this application.
def _is_safe_next_url(target: str | None) -> bool:
    if not target:
        return False
    host_url = urlsplit(request.host_url)
    redirect_url = urlsplit(urljoin(request.host_url, target))
    return (
        redirect_url.scheme in {'http', 'https'}
        and host_url.netloc == redirect_url.netloc
    )


def _page(errors: list[str] | None = None, status: int = 200):
    return render_template('login.html', errors=errors or [], **LOGIN_PAGE), status


@login_bp.route('/login', methods=['GET', 'POST'])
@limiter.limit('10 per minute', methods=['POST'])
def login_route():
    if current_user.is_authenticated:
        return redirect(url_for('home.home_route'))

    if request.method == 'POST':
        user = authenticate_user(
            request.form.get('email'),
            request.form.get('password'),
        )
        if user is not None:
            login_user(user)
            next_url = request.args.get('next') or request.form.get('next')
            if _is_safe_next_url(next_url):
                return redirect(next_url)
            return redirect(url_for('home.home_route'))

        return _page(['Invalid email or password.'], 401)

    return _page()
