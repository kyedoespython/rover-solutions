from flask import jsonify, request

from main.src.routes import payment_bp

PLANS = {
    "free": {"name": "Festre Free", "price": "£0"},
    "pro": {"name": "Festre Pro", "price": "£5.99/month"},
}


@payment_bp.route("/payment", methods=["POST"])
def handle_payment():
    plan_key = request.form.get("plan") or request.args.get("plan", "free") or "free"
    plan = PLANS.get(plan_key, PLANS["free"])

    # No payment provider is configured yet.
    return jsonify(
        ok=False,
        message=f"Payment provider is not configured yet for {plan['name']}.",
        category="error",
    )
