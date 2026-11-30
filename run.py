import os

from main import create_app

app = create_app(os.environ.get("APP_ENV", "development"))
