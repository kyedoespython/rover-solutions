# Account form checks (regex) and database access.

import re

from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from main.extensions import db
from main.src.models.user import Accounts

# 3-32 characters, starting with a pronounceable letter pair, no keyboard mashing.
USERNAME_RE = re.compile(
    r"^(?!.*(.)\1{2})"
    r"(?!.*(?:qwer|wert|erty|rtyu|tyui|yuio|uiop|asdf|sdfg|dfgh|fghj|ghjk|hjkl|zxcv|xcvb|cvbn|vbnm))"
    r"(?=.{3,32}$)"
    r"(?:[aeiou]"
    r"|[bcdfghjklmnpqrstvwxyz](?![bcdfghjklmnpqrstvwxyz])"
    r"|(?:bl|br|ch|cl|cr|dr|dw|fl|fr|gl|gr|kn|ph|pl|pr|ps|rh|sc|sh|sk|sl|sm|sn|sp|st|sw|th|tr|tw|wh|wr)[aeiou]"
    r"|(?:chr|phr|sch|scr|shr|sph|spl|spr|squ|str|thr)[aeiou]"
    r"|(?:schm|schn|schr|schw)[aeiou])"
    r"[A-Za-z0-9_.-]+$",
    re.IGNORECASE,
)

EMAIL_RE = re.compile(
    r"^(?=.{6,256}$)[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$"
)

# 8-128 characters with at least one letter and one number, no "aaa" runs.
PASSWORD_RE = re.compile(r"^(?=.*[A-Za-z])(?=.*\d)(?!.*(.)\1{2}).{8,128}$")


# Raised when submitted account data cannot be accepted.
class ValidationError(ValueError):
    def __init__(self, message: str, field: str | None = None):
        super().__init__(message)
        self.message = message
        self.field = field


def _clean(value) -> str:
    return value.strip() if isinstance(value, str) else ""


def validate_username(value) -> str:
    username = _clean(value)
    if not USERNAME_RE.match(username):
        raise ValidationError(
            "Username must be 3-32 characters, start with a letter and not look "
            "like random typing.",
            "username",
        )
    return username


def validate_email(value) -> str:
    email = _clean(value).lower()
    if not EMAIL_RE.match(email):
        raise ValidationError("Enter a valid email address.", "email")
    return email


def validate_password(value) -> str:
    password = value if isinstance(value, str) else ""
    if not PASSWORD_RE.match(password):
        raise ValidationError(
            "Password must be 8-128 characters and include a letter and a number.",
            "password",
        )
    return password


# Validate every signup field and return (cleaned_data, error_messages).
def validate_signup_form(form) -> tuple[dict, list[str]]:
    data = {}
    errors = []

    for field, validator in (
        ("username", validate_username),
        ("email", validate_email),
        ("password", validate_password),
    ):
        try:
            data[field] = validator(form.get(field))
        except ValidationError as exc:
            errors.append(exc.message)

    return data, errors


def hash_password(raw_password: str) -> str:
    return generate_password_hash(raw_password)


def verify_password(password_hash: str, raw_password: str) -> bool:
    if not password_hash or not raw_password:
        return False
    return check_password_hash(password_hash, raw_password)


def get_user_by_id(user_id) -> Accounts | None:
    try:
        return db.session.get(Accounts, int(user_id))
    except (TypeError, ValueError):
        return None


def get_user_by_email(email) -> Accounts | None:
    email = _clean(email).lower()
    if not email:
        return None
    return Accounts.query.filter_by(email=email).first()


# Validate, hash and insert a new account.
def create_user(*, username, email, password) -> Accounts:
    username = validate_username(username)
    email = validate_email(email)
    password = validate_password(password)

    existing = Accounts.query.filter(
        (Accounts.email == email) | (Accounts.username == username)
    ).first()
    if existing is not None:
        raise ValidationError(
            "An account with that email or username already exists.", "email"
        )

    user = Accounts(
        username=username,
        email=email,
        password_hash=hash_password(password),
    )
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ValidationError(
            "An account with that email or username already exists.", "email"
        ) from None

    return user


# Return the matching account, or None for any invalid credentials.
def authenticate_user(email, password) -> Accounts | None:
    if not _clean(email) or not password:
        return None

    user = get_user_by_email(email)
    if user is None or not verify_password(user.password_hash, password):
        return None

    return user
