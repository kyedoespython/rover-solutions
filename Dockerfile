# Build the React frontend.
FROM node:22-slim AS frontend

WORKDIR /build/display
COPY display/package.json display/package-lock.json ./
RUN npm ci
COPY display/ ./
RUN npm run build

# Build native Python dependencies separately from the runtime image.
FROM python:3.12-slim AS builder

ENV VIRTUAL_ENV=/opt/venv \
    PATH="/opt/venv/bin:$PATH" \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN python -m venv "$VIRTUAL_ENV"

WORKDIR /build
COPY requirements-container.txt ./requirements.txt
RUN pip install --upgrade pip \
    && pip install -r requirements.txt

FROM python:3.12-slim AS runtime

# FFmpeg compresses voice uploads (and ffprobe reads their length) before they
# are stored in Supabase Storage.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

ENV VIRTUAL_ENV=/opt/venv \
    PATH="/opt/venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    APP_ENV=production \
    PORT=8000

RUN groupadd --system app \
    && useradd --system --gid app --create-home app \
    && mkdir -p /app/instance \
    && chown -R app:app /app

WORKDIR /app
COPY --from=builder /opt/venv /opt/venv
COPY --chown=app:app . .
COPY --from=frontend --chown=app:app /build/display/dist ./display/dist

USER app
EXPOSE 8000
# Bind to the port the platform provides (Render sets PORT). exec keeps
# Gunicorn as PID 1 so it receives stop signals directly.
CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT:-8000} --workers ${WEB_CONCURRENCY:-2} --timeout 60 --access-logfile - --error-logfile - wsgi:app"]
