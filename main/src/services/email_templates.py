# Email templates: loads the HTML and plain-text designs from the email_designs
# folder and renders them with the values each message needs.
#
# The designs live inside display/src/email_designs (alongside the React
# preview components) so the email assets stay in one place. They are rendered
# with string.Template, using $code, $minutes, $subject and $new_email
# placeholders. The HTML deliberately uses tables and inline styles because
# email clients strip <style> blocks and do not support flex/grid.
from pathlib import Path
from string import Template

from config import basedir

# Folder holding every custom email design (React previews + HTML/text templates).
_EMAIL_DESIGNS_DIR = Path(basedir) / "display" / "src" / "email_designs"


# Read one design file from the email_designs folder.
def _load(filename: str) -> str:
    return (_EMAIL_DESIGNS_DIR / filename).read_text(encoding="utf-8")


AUTH_CODE_SUBJECT = "Your Festre verification code"
EMAIL_CHANGE_SUBJECT = "Confirm your new Festre email"
EMAIL_CHANGE_WARNING_SUBJECT = "Security notice: your Festre email is being changed"
PASSWORD_CHANGED_SUBJECT = "Your Festre password was changed"


# Return (subject, plain text, HTML) for an auth-code email.
def auth_code_email(code: str, minutes: int) -> tuple[str, str, str]:
    values = {
        "code": code,
        "minutes": minutes,
        "subject": AUTH_CODE_SUBJECT,
    }
    return (
        AUTH_CODE_SUBJECT,
        Template(_load("auth_code.txt")).substitute(values),
        Template(_load("auth_code.html")).substitute(values),
    )


# Return (subject, plain text, HTML) for an email-change confirmation code.
def email_change_email(code: str, minutes: int) -> tuple[str, str, str]:
    values = {
        "code": code,
        "minutes": minutes,
        "subject": EMAIL_CHANGE_SUBJECT,
    }
    return (
        EMAIL_CHANGE_SUBJECT,
        Template(_load("email_change.txt")).substitute(values),
        Template(_load("email_change.html")).substitute(values),
    )


# Return (subject, plain text, HTML) for the security notice sent to the
# account's current address when an email change is requested.
def email_change_warning_email(new_email: str) -> tuple[str, str, str]:
    values = {
        "new_email": new_email,
        "subject": EMAIL_CHANGE_WARNING_SUBJECT,
    }
    return (
        EMAIL_CHANGE_WARNING_SUBJECT,
        Template(_load("email_change_warning.txt")).substitute(values),
        Template(_load("email_change_warning.html")).substitute(values),
    )


# Return (subject, plain text, HTML) for the notice sent after a password change.
def password_changed_email() -> tuple[str, str, str]:
    values = {"subject": PASSWORD_CHANGED_SUBJECT}
    return (
        PASSWORD_CHANGED_SUBJECT,
        Template(_load("password_changed.txt")).substitute(values),
        Template(_load("password_changed.html")).substitute(values),
    )
