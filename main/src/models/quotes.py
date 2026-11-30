from main.extensions import db

class Quotes(db.Model):
    __tablename__ = "quotes"

    quote_id = db.Column(db.Integer, primary_key=True)
    quote_name = db.Column(db.String(256), nullable=False, unique=True)
    quote_content = db.Column(db.Text, nullable=False)
    quote_created_at = db.Column(db.DateTime, nullable=False, server_default=db.func.now())
    quote_updated_at = db.Column(db.DateTime, nullable=False, server_default=db.func.now(), onupdate=db.func.now())