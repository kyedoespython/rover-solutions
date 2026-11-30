from flask_login import UserMixin

from main.extensions import db


class Accounts(UserMixin, db.Model):
    __tablename__ = "accounts"

    user_id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(256), unique=True, nullable=False, index=True)
    username = db.Column(db.String(128), unique=True, nullable=False)
    password = db.Column(db.String(256), nullable=False)

    # Flask-Login reads the id through UserMixin.get_id().
    @property
    def id(self):
        return self.user_id
