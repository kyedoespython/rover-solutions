# Run the Flask API and the Vite dev server together.
#
# Usage:
#     python scripts/dev.py
#
# Both servers share this console. Press Ctrl+C to stop both.

import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT / "display"


def start_servers() -> list[subprocess.Popen]:
    flask_cmd = [
        sys.executable,
        "-m",
        "flask",
        "--app",
        "main",
        "run",
        "--host=127.0.0.1",
        "--port=5000",
        "--debug",
    ]

    npm = shutil.which("npm")
    if npm is None:
        raise SystemExit(
            "npm was not found on PATH. Install Node.js, then run "
            "`make frontend-install` before `make start`."
        )
    vite_cmd = [npm, "run", "dev"]

    # Put each server in its own process group so the whole tree can be
    # stopped later (Flask's debug reloader and Vite both spawn children).
    process_options: dict = {}
    if os.name == "nt":
        process_options["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        process_options["start_new_session"] = True

    flask = subprocess.Popen(flask_cmd, cwd=ROOT, **process_options)
    vite = subprocess.Popen(vite_cmd, cwd=FRONTEND_DIR, **process_options)
    return [flask, vite]


def stop_servers(processes: list[subprocess.Popen]) -> None:
    for process in processes:
        if process.poll() is not None:
            continue

        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/PID", str(process.pid), "/T", "/F"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
            )
        else:
            try:
                os.killpg(process.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass

    for process in processes:
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()


def check_prerequisites() -> None:
    try:
        import flask  # noqa: F401
    except ImportError:
        raise SystemExit(
            "Flask is not installed for this Python interpreter. "
            "Run `make install` first."
        ) from None

    if not (FRONTEND_DIR / "node_modules").exists():
        raise SystemExit(
            "Frontend dependencies are not installed. "
            "Run `make frontend-install` first."
        )


def main() -> int:
    check_prerequisites()
    processes = start_servers()

    print("Flask API: http://127.0.0.1:5000", flush=True)
    print("React app: http://localhost:5173", flush=True)
    print("Press Ctrl+C to stop both servers.", flush=True)

    exit_code = 0
    try:
        while all(process.poll() is None for process in processes):
            time.sleep(0.5)
        exit_code = next(
            (process.returncode for process in processes if process.returncode),
            0,
        )
    except KeyboardInterrupt:
        pass
    finally:
        stop_servers(processes)

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
