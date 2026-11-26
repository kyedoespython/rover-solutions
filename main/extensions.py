import os
import redis
from dotenv import load_dotenv

from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_login import LoginManager
from flask_migrate import Migrate
from flask_session import Session
from flask_sqlalchemy import SQLAlchemy
from flask_wtf.csrf import CSRFProtect

# for loading clients
load_dotenv()

db = SQLAlchemy()
migrate = Migrate()
login_manager = LoginManager()

# Redis client setup
redis_url = os.environ.get("REDIS_URL") or "redis://127.0.0.1:6379"
redis_client = redis.from_url(redis_url)

session = Session()
csrf = CSRFProtect()
limiter = Limiter(
                  key_func=get_remote_address,
                  storage_uri=redis_url
                  )