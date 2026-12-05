.PHONY: help run dev start test install clean docker-up frontend-install frontend-dev frontend-build

APP_ENV ?= development
export APP_ENV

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
	pip install -r requirements.txt
	pip install -r requirements-dev.txt 2>/dev/null || true

run:
	flask --app main run --host=127.0.0.1 --port=5000 --debug

dev:
	flask --app main run --host=127.0.0.1 --port=5000 --debug

start:
	python scripts/dev.py

test:
	python -m pytest tests/ -v

frontend-install:
	cd display && npm install

frontend-dev:
	cd display && npm run dev

frontend-build:
	cd display && npm run build

docker-up:
	docker compose up --pull always --build -d

clean:
	python -c "import pathlib, shutil; [shutil.rmtree(d, ignore_errors=True) for d in pathlib.Path('.').rglob('__pycache__') if 'venv' not in d.parts]"
