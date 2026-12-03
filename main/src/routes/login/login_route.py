from urllib.parse import urljoin, urlsplit

from flask import flash, redirect, render_template, request, url_for
from flask_limiter.util import get_remote_address
from flask_login import current_user, login_user

from main.extensions import limiter
from main.src.routes import login_bp
from main.src.services.user_services import authenticate_user, update_user_ip

LOGIN_PAGE = {"login_title": "Log in"}


# Only allow redirects back to this application.
def _is_safe_next_url(target):
    if not target:
        return False
    host_url = urlsplit(request.host_url)
    redirect_url = urlsplit(urljoin(request.host_url, target))
    return (
        redirect_url.scheme in {"http", "https"}
        and host_url.netloc == redirect_url.netloc
    )


def _login_page(status: int = 200):
    return render_template("login.html", **LOGIN_PAGE), status


@login_bp.route("/login", methods=["GET"])
def login():
    if current_user.is_authenticated:
        return redirect(url_for("home.home_route"))
    return _login_page()


@login_bp.route("/login", methods=["POST"])
@limiter.limit("10 per minute", methods=["POST"])
def handle_login():
    if current_user.is_authenticated:
        return redirect(url_for("home.home_route"))

    user = authenticate_user(
        request.form.get("email"),
        request.form.get("password"),
    )
    if user is not None:
        remember = request.form.get("remember", "no") in {"yes", "true", "1", "on"}
        login_user(user, remember=remember)
        update_user_ip(user, get_remote_address())
        flash("You have been logged in successfully.", "success")
        next_url = request.args.get("next") or request.form.get("next")
        if _is_safe_next_url(next_url):
            return redirect(next_url)
        return redirect(url_for("home.home_route"))

    # Vague on purpose: do not reveal whether the email or password was wrong.
    flash("Invalid credentials.", "error")
    return _login_page(401)
