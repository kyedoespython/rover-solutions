# Account form checks (regex) and Supabase-backed database access.

import hashlib
import hmac
import re
import uuid
from datetime import datetime, timezone

from flask import current_app
from postgrest.exceptions import APIError
from werkzeug.security import check_password_hash, generate_password_hash

from main.extensions import get_supabase_client
from main.src.models.user import Accounts

# 3-32 characters of letters, numbers, dots, underscores or hyphens.
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")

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


# Trim a string value in place without assuming it is a string (defensive).
def _clean(value) -> str:
    # Returns "" for non-string input so validators can rely on a str.
    return value.strip() if isinstance(value, str) else ""


def validate_username(value) -> str:
    username = _clean(value)
    if not USERNAME_RE.match(username):
        raise ValidationError(
            "Username must be 3-32 characters using letters, numbers, dots, "
            "underscores or hyphens.",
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


# Hash a plain password with Werkzeug's default PBKDF2 scheme.
def hash_password(raw_password: str) -> str:
    return generate_password_hash(raw_password)


# Compare a plain password against a stored hash without raising on mismatch.
def verify_password(password: str, raw_password: str) -> bool:
    if not password or not raw_password:
        return False
    return check_password_hash(password, raw_password)


# Hash an IP address with a keyed HMAC. For privacy, Festre never stores raw
# IP addresses: this is deterministic, so the same address can be looked up
# again later, but it cannot be reversed without the app secret.
def hash_ip(ip_address: str) -> str:
    if not ip_address:
        return ""
    key = current_app.config["SECRET_KEY"]
    if isinstance(key, str):
        key = key.encode()
    return hmac.new(key, ip_address.encode(), hashlib.sha256).hexdigest()


def get_user_by_id(user_id) -> Accounts | None:
    # user_id is a uuid string (schema.md); accept it as-is.
    if user_id is None:
        return None
    user_id = str(user_id).strip()
    if not user_id:
        return None

    client = get_supabase_client()
    if client is None:
        return None

    res = client.table("accounts").select("*").eq("user_id", user_id).execute()
    rows = res.data or []
    return Accounts.from_row(rows[0]) if rows else None


def get_user_by_email(email) -> Accounts | None:
    email = _clean(email).lower()
    if not email:
        return None

    client = get_supabase_client()
    if client is None:
        return None

    res = client.table("accounts").select("*").eq("account_email", email).execute()
    rows = res.data or []
    return Accounts.from_row(rows[0]) if rows else None


# Validate, hash and insert a new account.
def create_user(*, username, email, password) -> Accounts:
    username = validate_username(username)
    email = validate_email(email)
    password = validate_password(password)

    client = get_supabase_client()
    if client is None:
        raise RuntimeError(
            "Supabase client is not configured. Set SUPABASE_URL and "
            "SUPABASE_PUBLISHABLE_KEY."
        )

    table = client.table("accounts")

    # Reject duplicates up front so the user sees a friendly message instead of
    # a PostgREST unique-violation error.
    email_taken = (
        table.select("user_id").eq("account_email", email).execute().data
    )
    username_taken = (
        table.select("user_id").eq("account_username", username).execute().data
    )
    if email_taken or username_taken:
        raise ValidationError(
            "An account with that email or username already exists.", "email"
        )

    payload = {
        "account_username": username,
        "account_email": email,
        "account_password": hash_password(password),
        "account_created_at": datetime.now(timezone.utc).isoformat(),
    }

    try:
        res = table.insert(payload).execute()
    except APIError as exc:
        # PostgREST reports unique violations with code 23505.
        if exc.code == "23505":
            raise ValidationError(
                "An account with that email or username already exists.", "email"
            ) from None
        raise

    row = (res.data or [None])[0]
    if row:
        return Accounts.from_row(row)

    # Insert succeeded but no row was returned (e.g. RLS hides the result);
    # read the account back by email.
    user = get_user_by_email(email)
    if user is None:
        raise ValidationError("Account could not be created.", "email")
    return user


# Return the matching account, or None for any invalid credentials.
def authenticate_user(email, password) -> Accounts | None:
    if not _clean(email) or not password:
        return None

    user = get_user_by_email(email)
    if user is None or not verify_password(user.password, password):
        return None

    return user


def record_login(user) -> None:
    # Store one row in the "logins" table for a successful sign-in. Best
    # effort like IP bookkeeping: never block login if tracking fails.
    if user is None:
        return

    client = get_supabase_client()
    if client is None:
        return

    try:
        client.table("logins").insert(
            {
                "login_id": str(uuid.uuid4()),
                "user_id": user.id,
                "logged_in_at": datetime.now(timezone.utc).isoformat(),
                "login_attempts": 1,
            }
        ).execute()
    except Exception as exc:
        current_app.logger.error("Failed to record the login: %s", exc)


def record_signup(user, successful=True) -> None:
    # Store one row in the "signups" table for an account creation attempt.
    # Best effort: never block signup if tracking fails.
    if user is None:
        return

    client = get_supabase_client()
    if client is None:
        return

    try:
        client.table("signups").insert(
            {
                "signup_id": str(uuid.uuid4()),
                "user_id": user.id,
                "signed_up_at": datetime.now(timezone.utc).isoformat(),
                "signup_attempts": 1,
                "successful_signup": bool(successful),
            }
        ).execute()
    except Exception as exc:
        current_app.logger.error("Failed to record the signup: %s", exc)


def update_user_ip(user, ip_address) -> None:
    # Record that this account was seen from this address, linking the account
    # to the stored (hashed) IP row via the account_ip_addresses junction table.
    if user is None or not ip_address:
        return

    client = get_supabase_client()
    if client is None:
        return

    ip_hash = hash_ip(ip_address)
    now = datetime.now(timezone.utc).isoformat()

    try:
        rows = (
            client.table("ip")
            .select("ip_id")
            .eq("ip_address", ip_hash)
            .limit(1)
            .execute()
            .data
            or []
        )
        if rows:
            ip_id = rows[0]["ip_id"]
        else:
            inserted = (
                client.table("ip").insert({"ip_address": ip_hash}).execute().data
                or []
            )
            if not inserted:
                return
            ip_id = inserted[0]["ip_id"]

        # One link per (address, account); refresh the last-seen time.
        client.table("account_ip_addresses").upsert(
            {
                "ip_id": ip_id,
                "user_id": user.id,
                "last_seen_at": now,
            },
            on_conflict="ip_id,user_id",
        ).execute()
    except Exception as exc:
        # IP bookkeeping is best effort; never block login or signup on it.
        current_app.logger.error("Failed to record the user's IP address: %s", exc)


def get_email_auth_state(user_id) -> tuple[bool, str | None]:
    # Return (verified, authenticated_at) once the account has confirmed its
    # email with a one-time code.
    if not user_id:
        return False, None

    client = get_supabase_client()
    if client is None:
        return False, None

    try:
        rows = (
            client.table("authentication")
            .select("authenticated,authenticated_at")
            .eq("user_id", user_id)
            .eq("authenticated", True)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to read authentication state: %s", exc)
        return False, None

    if not rows or not rows[0].get("authenticated"):
        return False, None

    authenticated_at = rows[0].get("authenticated_at")
    return True, str(authenticated_at) if authenticated_at else None


def is_email_authenticated(user_id) -> bool:
    # True once the account has confirmed its email with a one-time code.
    return get_email_auth_state(user_id)[0]


def clear_user_ip(user) -> None:
    # Remove this account's links to stored IP addresses (e.g. on logout).
    if user is None:
        return

    client = get_supabase_client()
    if client is None:
        return

    try:
        (
            client.table("account_ip_addresses")
            .delete()
            .eq("user_id", user.id)
            .execute()
        )
    except Exception as exc:
        current_app.logger.error("Failed to clear the user's IP addresses: %s", exc)
