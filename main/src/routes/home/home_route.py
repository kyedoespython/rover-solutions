from flask import render_template

from main.src.routes import home_bp


@home_bp.route("/")
def home_route():
    return render_template("home.html")
