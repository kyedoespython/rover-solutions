.PHONY: help run dev test migrate upgrade downgrade install clean

help:
	@echo "Available commands:"
	@echo "  make install   - Install dependencies"
	@echo "  make run       - Run in production mode"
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
	flask --app main run --host=0.0.0.0 --port=5000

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
	find . -type d -name __pycache__ -exec rm -rf {} +
	find . -type f -name "*.pyc" -delete