# Run the Flask API and the Vite dev server together.
#
# Usage:
#     python dev.py
#
# Both servers share this console. Press Ctrl+C to stop both.

import os
import shutil
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")

FRONTEND_DIR = ROOT / "display"
FLASK_HOST = (
    os.getenv("FLASK_HOST")
    or os.getenv("TRUSTED_HOSTS", "").split(",", 1)[0].strip()
    or "127.0.0.1"
)
FLASK_PORT = int(os.getenv("APP_PORT", "5050"))


def process_options() -> dict:
    # Put each server in its own process group so the whole tree can be
    # stopped later (Flask's debug reloader and Vite both spawn children).
    options: dict = {}
    if os.name == "nt":
        options["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        options["start_new_session"] = True
    return options


def npm_path() -> str:
    npm = shutil.which("npm")
    if npm is None:
        raise SystemExit(
            "npm was not found on PATH. Install Node.js, then run "
            "`make frontend-install` before `make start`."
        )
    return npm


def start_flask() -> subprocess.Popen:
    flask_cmd = [
        sys.executable,
        "-m",
        "flask",
        "--app",
        "main",
        "run",
        f"--host={FLASK_HOST}",
        f"--port={FLASK_PORT}",
        "--debug",
        "--no-debugger",
    ]
    return subprocess.Popen(flask_cmd, cwd=ROOT, **process_options())


def wait_for_flask(process: subprocess.Popen, timeout: float = 30.0) -> None:
    # Vite proxies /api to Flask, so Flask must be listening before the first
    # browser request. Poll the port instead of racing the proxy.
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise SystemExit(
                f"Flask exited with code {process.returncode} before it started "
                f"listening on {FLASK_HOST}:{FLASK_PORT}."
            )
        try:
            with socket.create_connection((FLASK_HOST, FLASK_PORT), timeout=0.5):
                return
        except OSError:
            time.sleep(0.2)

    raise SystemExit(
        f"Flask did not start listening on {FLASK_HOST}:{FLASK_PORT} "
        f"within {timeout:.0f} seconds."
    )


def start_vite() -> subprocess.Popen:
    return subprocess.Popen(
        [npm_path(), "run", "dev", "--", f"--host={FLASK_HOST}"],
        cwd=FRONTEND_DIR,
        **process_options(),
    )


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

    npm_path()

    if not (FRONTEND_DIR / "node_modules").exists():
        raise SystemExit(
            "Frontend dependencies are not installed. "
            "Run `make frontend-install` first."
        )


def main() -> int:
    check_prerequisites()
    processes = [start_flask()]

    exit_code = 0
    try:
        wait_for_flask(processes[0])
        processes.append(start_vite())

        print(f"Flask API: http://{FLASK_HOST}:{FLASK_PORT}", flush=True)
        print(f"React app: http://{FLASK_HOST}:5173", flush=True)
        print("Press Ctrl+C to stop both servers.", flush=True)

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
