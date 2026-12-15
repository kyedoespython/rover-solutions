# World API routes: live running/completed AI actions and a seaborn bar chart
# visualising how long each action took.

import io
from datetime import datetime, timezone

from flask import Response, current_app, jsonify, request
from flask_login import current_user

from main.extensions import limiter
from main.src.routes import world_bp
from main.src.routes.common import parse_timestamp, require_login
from main.src.services import world_service

# Keep the palette minimal and consistent with the rest of the app.
_BAR_COLOR = "#111111"
_GRID_COLOR = "#e5e5e5"


def _short_label(action: dict) -> str:
    name = (action.get("action_name") or "AI action").strip()
    if len(name) > 26:
        name = name[:24] + "…"
    started = parse_timestamp(action.get("action_started_at"))
    if started is None:
        return name
    local = started.astimezone()
    return f"{name} · {local.strftime('%H:%M:%S')}"


def _render_duration_chart(actions: list[dict]) -> bytes:
    # Imported lazily so the rest of the app still boots if the optional
    # visualisation dependencies are unavailable.
    import matplotlib

    matplotlib.use("Agg")

    from matplotlib.backends.backend_agg import FigureCanvasAgg
    from matplotlib.figure import Figure

    try:
        import seaborn as sns
    except ImportError:  # pragma: no cover - fallback for minimal installs
        sns = None

    timed = [
        action
        for action in actions
        if action.get("action_duration_ms") is not None
    ]
    # Oldest at the bottom, newest at the top, capped for a clean chart.
    timed = list(reversed(timed[:12]))

    labels = [_short_label(action) for action in timed]
    durations = [max(0.0, (action.get("action_duration_ms") or 0) / 1000) for action in timed]

    height = max(2.8, 0.55 * max(1, len(timed)) + 1.4)
    fig = Figure(figsize=(9, height), dpi=150)
    FigureCanvasAgg(fig)
    ax = fig.add_subplot(111)

    if timed:
        if sns is not None:
            # Use a context manager so the style is not mutated globally across
            # worker threads rendering charts at the same time.
            with sns.axes_style("whitegrid"):
                sns.barplot(
                    x=durations,
                    y=labels,
                    ax=ax,
                    color=_BAR_COLOR,
                    orient="h",
                )
        else:
            ax.barh(labels, durations, color=_BAR_COLOR)
        ax.set_xlabel("Duration (seconds)")
        ax.set_ylabel("")
        ax.set_title("AI action duration", loc="left", fontsize=12, pad=12)
        ax.grid(axis="x", color=_GRID_COLOR, linewidth=0.8)
        ax.grid(axis="y", visible=False)
        ax.set_axisbelow(True)
        for spine in ("top", "right", "left"):
            ax.spines[spine].set_visible(False)
        ax.tick_params(axis="both", labelsize=8)
        max_value = max(durations) if durations else 1
        ax.set_xlim(0, max_value * 1.15 if max_value > 0 else 1)
    else:
        ax.axis("off")
        ax.text(
            0.5,
            0.5,
            "No completed AI actions yet.",
            ha="center",
            va="center",
            fontsize=12,
            color="#555555",
            transform=ax.transAxes,
        )

    fig.tight_layout()
    buffer = io.BytesIO()
    fig.savefig(buffer, format="png", bbox_inches="tight", facecolor="white")
    return buffer.getvalue()


@world_bp.get("/world/actions")
def world_actions():
    denied = require_login()
    if denied:
        return denied

    try:
        limit = int(request.args.get("limit", "30"))
    except (TypeError, ValueError):
        limit = 30

    actions = world_service.list_actions(current_user.get_id(), limit=limit)
    return jsonify(
        ok=True,
        actions=actions,
        server_time=datetime.now(timezone.utc).isoformat(),
    )


@world_bp.get("/world/chart.png")
@limiter.limit("120 per minute", methods=["GET"])
def world_chart():
    denied = require_login()
    if denied:
        return denied

    try:
        limit = int(request.args.get("limit", "40"))
    except (TypeError, ValueError):
        limit = 40

    actions = world_service.list_actions(current_user.get_id(), limit=limit)
    try:
        image = _render_duration_chart(actions)
    except Exception as exc:
        current_app.logger.error("Failed to render the World chart: %s", exc)
        return jsonify(ok=False, errors=["Unable to render the chart."]), 500

    return Response(
        image,
        mimetype="image/png",
        headers={
            "Cache-Control": "no-store",
            "Content-Disposition": "inline; filename=world-durations.png",
        },
    )
