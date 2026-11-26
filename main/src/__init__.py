from flask import Flask
from config import DevelopmentConfig, TestingConfig, ProductionConfig
from main.src.routes import home, auth_bp, signup_bp, login_bp

config_map = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig
}

def create_app(config_name="development"):
    app = Flask(__name__)
    app.config.from_object(config_map[config_name])

    # DEFINE BLUEPRINTS
    app.register_blueprint(home.bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(signup_bp)
    app.register_blueprint(login_bp)
    
    return app