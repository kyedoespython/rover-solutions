# Account form checks (regex) and Supabase-backed database access.

import re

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


def _clean(value) -> str:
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


def hash_password(raw_password: str) -> str:
    return generate_password_hash(raw_password)


def verify_password(password: str, raw_password: str) -> bool:
    if not password or not raw_password:
        return False
    return check_password_hash(password, raw_password)


def hash_ip(ip_address: str) -> str:
    # Hash an IP address for one-way, salted storage.
    return generate_password_hash(ip_address)


def verify_ip(ip_hash: str, ip_address: str) -> bool:
    # Check that an IP address matches a stored hash.
    if not ip_hash or not ip_address:
        return False
    return check_password_hash(ip_hash, ip_address)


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

    res = client.table("accounts").select("*").eq("email", email).execute()
    rows = res.data or []
    return Accounts.from_row(rows[0]) if rows else None


# Validate, hash and insert a new account.
def create_user(*, username, email, password, ip_address=None) -> Accounts:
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
    email_taken = table.select("user_id").eq("email", email).execute().data
    username_taken = table.select("user_id").eq("username", username).execute().data
    if email_taken or username_taken:
        raise ValidationError(
            "An account with that email or username already exists.", "email"
        )

    payload = {
        "username": username,
        "email": email,
        "password": hash_password(password),
        # The column is NOT NULL, so always store a (hashed) IP.
        "user_Ip": hash_ip(ip_address or ""),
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


def update_user_ip(user, ip_address) -> None:
    # Store the (hashed) IP address for the user's current session.
    if user is None or not ip_address:
        return

    client = get_supabase_client()
    if client is None:
        return

    (
        client.table("accounts")
        .update({"user_Ip": hash_ip(ip_address)})
        .eq("user_id", user.user_id)
        .execute()
    )


def session_ip_matches(user, ip_address) -> bool:
    # Cross-reference a user's stored IP with the given IP address.
    #
    # Returns True when the hashed user_ip stored on the account matches
    # ip_address (i.e. the request originates from the same host the user was
    # recorded from), so a valid session is not treated as a new visitor and
    # incorrectly rate limited.
    if user is None or not ip_address:
        return False
    return verify_ip(user.user_ip, ip_address)


def clear_user_ip(user) -> None:
    # Delete the stored IP address for a user (e.g. on logout/session expiry).
    # The column is NOT NULL, so clear it to an empty string rather than null.
    if user is None:
        return

    client = get_supabase_client()
    if client is None:
        return

    (
        client.table("accounts")
        .update({"user_Ip": ""})
        .eq("user_id", user.user_id)
        .execute()
    )
