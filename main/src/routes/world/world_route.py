# World API routes: live AI action status and summary counts for the World page.

from datetime import datetime, timezone

from flask import jsonify, request
from flask_login import current_user

from main.extensions import limiter
from main.src.routes import world_bp
from main.src.routes.common import require_login
from main.src.services import world_service


@world_bp.get("/world/actions")
@limiter.limit("120 per minute", methods=["GET"])
def world_actions():
    denied = require_login()
    if denied:
        return denied

    try:
        limit = int(request.args.get("limit", "30"))
    except (TypeError, ValueError):
        limit = 30

    user_id = current_user.get_id()
    actions = world_service.list_actions(user_id, limit=limit)
    summary = world_service.get_action_summary(user_id)
    return jsonify(
        ok=True,
        actions=actions,
        summary=summary,
        server_time=datetime.now(timezone.utc).isoformat(),
    )
