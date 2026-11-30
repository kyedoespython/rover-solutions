.PHONY: help run dev test migrate upgrade downgrade install clean

APP_ENV ?= development
export APP_ENV

help:
	@echo "Available commands:"
	@echo "  make install   - Install dependencies"
	@echo "  make run       - Run locally with the debugger (development)"
	@echo "  make dev       - Run in development mode"
	@echo "  make test      - Run tests"
	@echo "  make migrate   - Create a new migration"
	@echo "  make upgrade   - Apply migrations"
	@echo "  make downgrade - Rollback last migration"
	@echo "  make clean     - Remove __pycache__ and .pyc files"

install:
	pip install -r requirements.txt
	pip install -r requirements-dev.txt 2>/dev/null || true

run:
	flask --app main run --host=0.0.0.0 --port=5000 --debug

dev:
	flask --app main run --host=0.0.0.0 --port=5000 --debug

test:
	python -m pytest tests/ -v

migrate:
	flask --app main db migrate -m "$(msg)"

upgrade:
	flask --app main db upgrade

downgrade:
	flask --app main db downgrade

clean:
	python -c "import pathlib, shutil; [shutil.rmtree(d, ignore_errors=True) for d in pathlib.Path('.').rglob('__pycache__') if 'venv' not in d.parts]"