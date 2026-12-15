# World action tracking: recent AI tasks with status and wall-clock timing.
#
# Rows are persisted to the Supabase "world_actions" table when it is
# available. A small in-process fallback keeps the World page working in local
# development if the table has not been created yet (the data is then limited
# to the current worker process).

import logging
import threading
import uuid
from datetime import datetime, timezone

from main.extensions import get_supabase_client

WORLD_ACTIONS_TABLE = "world_actions"
MAX_MEMORY_ACTIONS = 200

_MEMORY_LOCK = threading.Lock()
_MEMORY_ACTIONS: list[dict] = []

logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def serialize_action(row: dict) -> dict:
    return {
        "action_id": row.get("action_id"),
        "action_name": row.get("action_name"),
        "action_build_id": row.get("action_build_id"),
        "action_status": row.get("action_status"),
        "action_started_at": row.get("action_started_at"),
        "action_completed_at": row.get("action_completed_at"),
        "action_duration_ms": row.get("action_duration_ms"),
        "action_error": row.get("action_error"),
    }


def _remember(row: dict) -> None:
    with _MEMORY_LOCK:
        _MEMORY_ACTIONS.append(row)
        if len(_MEMORY_ACTIONS) > MAX_MEMORY_ACTIONS:
            del _MEMORY_ACTIONS[: len(_MEMORY_ACTIONS) - MAX_MEMORY_ACTIONS]


def _update_memory(action_id: str, fields: dict) -> dict | None:
    with _MEMORY_LOCK:
        for row in _MEMORY_ACTIONS:
            if row.get("action_id") == action_id:
                row.update(fields)
                return dict(row)
    return None


def start_action(user_id: str, name: str, build_id: str | None = None) -> dict:
    action_id = str(uuid.uuid4())
    row = {
        "action_id": action_id,
        "user_id": user_id,
        "action_name": name or "AI action",
        "action_build_id": build_id,
        "action_status": "running",
        "action_started_at": _now_iso(),
        "action_completed_at": None,
        "action_duration_ms": None,
        "action_error": None,
    }

    client = get_supabase_client()
    if client is not None:
        try:
            inserted = (
                client.table(WORLD_ACTIONS_TABLE).insert(row).execute().data
                or [row]
            )
            result = inserted[0]
            _remember(result)
            return serialize_action(result)
        except Exception as exc:
            logger.warning("World action insert fell back to memory: %s", exc)

    _remember(row)
    return serialize_action(row)


def finish_action(
    user_id: str,
    action_id: str,
    *,
    status: str,
    duration_ms: int,
    error: str | None = None,
) -> dict:
    fields = {
        "action_status": status,
        "action_completed_at": _now_iso(),
        "action_duration_ms": max(0, int(duration_ms)),
        "action_error": error,
    }

    client = get_supabase_client()
    if client is not None:
        try:
            updated = (
                client.table(WORLD_ACTIONS_TABLE)
                .update(fields)
                .eq("action_id", action_id)
                .eq("user_id", user_id)
                .execute()
                .data
                or []
            )
            if updated:
                _update_memory(action_id, fields)
                return serialize_action(updated[0])
        except Exception as exc:
            logger.warning("World action update fell back to memory: %s", exc)

    updated_row = _update_memory(action_id, fields)
    if updated_row is not None:
        return serialize_action(updated_row)
    return serialize_action({"action_id": action_id, **fields})


def summarize_actions(rows: list[dict]) -> dict:
    reached_target = 0
    failed = 0
    running = 0
    completed_durations: list[int] = []
    for row in rows:
        status = row.get("action_status")
        if status == "completed":
            reached_target += 1
            duration = row.get("action_duration_ms")
            if duration is not None:
                completed_durations.append(max(0, int(duration)))
        elif status == "failed":
            failed += 1
        elif status == "running":
            running += 1

    return {
        "started": len(rows),
        "running": running,
        "reached_target": reached_target,
        "failed": failed,
        "average_completion_ms": (
            round(sum(completed_durations) / len(completed_durations))
            if completed_durations
            else None
        ),
    }


def _summary_rows(user_id: str) -> list[dict]:
    client = get_supabase_client()
    if client is not None:
        try:
            rows: list[dict] = []
            page_size = 1000
            offset = 0
            while True:
                chunk = (
                    client.table(WORLD_ACTIONS_TABLE)
                    .select("action_status, action_duration_ms")
                    .eq("user_id", user_id)
                    .order("action_id")
                    .range(offset, offset + page_size - 1)
                    .execute()
                    .data
                    or []
                )
                rows.extend(chunk)
                if len(chunk) < page_size:
                    return rows
                offset += page_size
        except Exception as exc:
            logger.warning("World action summary fell back to memory: %s", exc)

    with _MEMORY_LOCK:
        return [dict(row) for row in _MEMORY_ACTIONS if row.get("user_id") == user_id]


def get_action_summary(user_id: str) -> dict:
    return summarize_actions(_summary_rows(user_id))


def list_actions(user_id: str, limit: int = 30) -> list[dict]:
    limit = max(1, min(int(limit), 100))

    client = get_supabase_client()
    if client is not None:
        try:
            rows = (
                client.table(WORLD_ACTIONS_TABLE)
                .select("*")
                .eq("user_id", user_id)
                .order("action_started_at", desc=True)
                .limit(limit)
                .execute()
                .data
                or []
            )
            return [serialize_action(row) for row in rows]
        except Exception as exc:
            logger.warning("World action list fell back to memory: %s", exc)

    with _MEMORY_LOCK:
        rows = [dict(row) for row in _MEMORY_ACTIONS if row.get("user_id") == user_id]
    rows.sort(
        key=lambda row: row.get("action_started_at") or "",
        reverse=True,
    )
    return [serialize_action(row) for row in rows[:limit]]
