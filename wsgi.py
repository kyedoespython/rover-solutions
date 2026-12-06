import os

# main.extensions probes Redis at import time and uses the production
# retry window only when APP_ENV=production, so flag it before importing
# the app factory (the dashboard does not always set APP_ENV explicitly).
os.environ.setdefault("APP_ENV", "production")

from main import create_app

app = create_app("production")
