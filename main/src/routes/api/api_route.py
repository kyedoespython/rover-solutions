from flask import jsonify
from flask_login import current_user
from flask_wtf.csrf import generate_csrf

from main.src.routes import api_bp


@api_bp.get("/session")
def session():
    if current_user.is_authenticated:
        return jsonify(
            authenticated=True,
            user={
                "username": current_user.username,
                "email": current_user.email,
            },
        )

    return jsonify(authenticated=False, user=None)


@api_bp.get("/csrf")
def csrf_token():
    return jsonify(csrf_token=generate_csrf())
