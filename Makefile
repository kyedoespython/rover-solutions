.PHONY: help run dev start test install clean docker-up frontend-install frontend-dev frontend-build

APP_ENV ?= development
export APP_ENV

APP_PORT ?= $(shell awk -F= '/^APP_PORT=/ {gsub(/[[:space:]\r]/, "", $$2); if ($$2 != "") {print $$2; found=1}; exit} END {if (!found) print "5050"}' .env 2>/dev/null)
export APP_PORT

PYTHON ?= $(shell if [ -x venv/bin/python ]; then printf '%s' venv/bin/python; elif [ -x .venv/bin/python ]; then printf '%s' .venv/bin/python; else printf '%s' python3; fi)
NPM ?= npm
HOST ?= $(shell awk -F= '/^TRUSTED_HOSTS=/ {split($$2, hosts, ","); gsub(/^[[:space:]]+|[[:space:]]+$$/, "", hosts[1]); if (hosts[1] != "") {print hosts[1]; found=1}; exit} END {if (!found) print "127.0.0.1"}' .env 2>/dev/null)

help:
	@echo Available commands:
	@echo   make install          - Install Python dependencies
	@echo   make run              - Run the Flask API locally with the debugger
	@echo   make dev              - Run the Flask API in development mode
	@echo   make start            - Run Flask + React dev servers together, Ctrl+C stops both
	@echo   make test             - Run tests
	@echo   make frontend-install - Install frontend dependencies
	@echo   make frontend-dev     - Run the Vite dev server
	@echo   make frontend-build   - Build the React app into display/dist
	@echo   make docker-up        - Build the app image, pull service images, and start the app and Redis containers
	@echo   make clean            - Remove __pycache__ and .pyc files

install:
	$(PYTHON) -m pip install -r requirements.txt

run:
	$(PYTHON) -m flask --app main run --host=$(HOST) --port=$(APP_PORT) --debug --no-debugger

dev:
	$(PYTHON) -m flask --app main run --host=$(HOST) --port=$(APP_PORT) --debug --no-debugger

start:
	FLASK_HOST="$(HOST)" $(PYTHON) dev.py

test:
	$(PYTHON) -m pytest tests/ -v

frontend-install:
	$(NPM) --prefix display install

frontend-dev:
	FLASK_HOST="$(HOST)" $(NPM) --prefix display run dev -- --host=$(HOST)

frontend-build:
	$(NPM) --prefix display run build

docker-up:
	docker compose up --pull always --build -d

clean:
	$(PYTHON) -c "import pathlib, shutil; [shutil.rmtree(d, ignore_errors=True) for d in pathlib.Path('.').rglob('__pycache__') if 'venv' not in d.parts and '.venv' not in d.parts]"