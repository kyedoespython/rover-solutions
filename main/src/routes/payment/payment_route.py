from flask import flash, redirect, render_template, request, url_for

from main.src.routes import payment_bp

PLANS = {
    "free": {"name": "Festre Free", "price": "£0"},
    "pro": {"name": "Festre Pro", "price": "£5.99/month"},
}


@payment_bp.route("/payment", methods=["GET", "POST"])
def payment_page():
    plan_key = request.args.get("plan", "free") or request.form.get("plan", "free")
    plan = PLANS.get(plan_key, PLANS["free"])

    if request.method == "POST":
        # No payment provider is configured yet.
        flash("Payment provider is not configured yet.", "error")
        return redirect(url_for("payment.payment_page", plan=plan_key))

    return render_template("payment.html", plan=plan, plan_key=plan_key)
