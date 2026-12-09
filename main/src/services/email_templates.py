# HTML and plain-text templates for transactional emails.
#
# The HTML deliberately uses tables and inline styles (rather than modern layout
# CSS) because email clients such as Gmail, Outlook and Apple Mail strip <style>
# blocks and do not support flex/grid. Everything is inline so the message
# renders the same way in the inbox.

from string import Template

AUTH_CODE_SUBJECT = "Your Festre verification code"

_AUTH_CODE_TEXT = Template(
    """Your Festre verification code
================================

Use this code to finish authenticating your Festre account:

    $code

This code expires in $minutes minutes.

If you didn't request this code, you can safely ignore this email.

Festre
This is an automated message; please do not reply.
"""
)

_AUTH_CODE_HTML = Template(
    """<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>$subject</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f5;">
    <!-- Inbox preview text (hidden in the body). -->
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
      Your Festre verification code. It expires in $minutes minutes.
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f4f5;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="520" cellpadding="0" cellspacing="0" border="0" style="width:520px;max-width:520px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">

            <!-- Brand header -->
            <tr>
              <td bgcolor="#000000" style="background-color:#000000;padding:20px 28px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td width="26" height="26" align="center" valign="middle" bgcolor="#ffffff" style="width:26px;height:26px;background-color:#ffffff;border-radius:6px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;font-weight:700;color:#000000;">F</td>
                    <td style="padding-left:10px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;">Festre</td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Content -->
            <tr>
              <td style="padding:32px 28px 8px 28px;font-family:Arial,Helvetica,sans-serif;">
                <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.3;font-weight:700;color:#111111;">
                  Verify your email
                </h1>
                <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#4b5563;">
                  Use the code below to finish authenticating your Festre account.
                </p>

                <!-- Code -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;">
                  <tr>
                    <td align="center" bgcolor="#f9fafb" style="padding:20px 16px;font-family:'Courier New',Courier,monospace;font-size:32px;line-height:1.2;font-weight:700;letter-spacing:8px;color:#111111;">
                      $code
                    </td>
                  </tr>
                </table>

                <p style="margin:0 0 24px 0;font-size:13px;line-height:1.6;color:#6b7280;">
                  This code expires in <strong style="color:#111111;">$minutes minutes</strong>. Enter it on the authentication page to finish verifying your email.
                </p>

                <!-- Security note -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #e5e7eb;">
                  <tr>
                    <td style="padding:16px 0 0 0;font-size:12px;line-height:1.6;color:#9ca3af;">
                      If you didn't request this code, you can safely ignore this email. Someone may have typed your address by mistake.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="padding:20px 28px 28px 28px;font-family:Arial,Helvetica,sans-serif;">
                <p style="margin:0;font-size:12px;line-height:1.6;color:#9ca3af;">
                  Festre<br>
                  This is an automated message; please do not reply.
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
"""
)


# Return (subject, plain text, HTML) for an auth-code email.
def auth_code_email(code: str, minutes: int) -> tuple[str, str, str]:
    values = {
        "code": code,
        "minutes": minutes,
        "subject": AUTH_CODE_SUBJECT,
    }
    return (
        AUTH_CODE_SUBJECT,
        _AUTH_CODE_TEXT.substitute(values),
        _AUTH_CODE_HTML.substitute(values),
    )


EMAIL_CHANGE_SUBJECT = "Confirm your new Festre email"

_EMAIL_CHANGE_TEXT = Template(
    """Confirm your new Festre email
================================

Use this code to confirm your new email address:

    $code

This code expires in $minutes minutes.

If you didn't request this change, you can safely ignore this email.

Festre
This is an automated message; please do not reply.
"""
)

_EMAIL_CHANGE_HTML = Template(
    """<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>$subject</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f5;">
    <!-- Inbox preview text (hidden in the body). -->
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
      Your Festre email-change code. It expires in $minutes minutes.
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f4f5;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="520" cellpadding="0" cellspacing="0" border="0" style="width:520px;max-width:520px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">

            <!-- Brand header -->
            <tr>
              <td bgcolor="#000000" style="background-color:#000000;padding:20px 28px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td width="26" height="26" align="center" valign="middle" bgcolor="#ffffff" style="width:26px;height:26px;background-color:#ffffff;border-radius:6px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;font-weight:700;color:#000000;">F</td>
                    <td style="padding-left:10px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;">Festre</td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Content -->
            <tr>
              <td style="padding:32px 28px 8px 28px;font-family:Arial,Helvetica,sans-serif;">
                <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.3;font-weight:700;color:#111111;">
                  Confirm your new email
                </h1>
                <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#4b5563;">
                  Use the code below to confirm this as your new Festre email address.
                </p>

                <!-- Code -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;">
                  <tr>
                    <td align="center" bgcolor="#f9fafb" style="padding:20px 16px;font-family:'Courier New',Courier,monospace;font-size:32px;line-height:1.2;font-weight:700;letter-spacing:8px;color:#111111;">
                      $code
                    </td>
                  </tr>
                </table>

                <p style="margin:0 0 24px 0;font-size:13px;line-height:1.6;color:#6b7280;">
                  This code expires in <strong style="color:#111111;">$minutes minutes</strong>. Enter it in your Festre settings to finish the change.
                </p>

                <!-- Security note -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #e5e7eb;">
                  <tr>
                    <td style="padding:16px 0 0 0;font-size:12px;line-height:1.6;color:#9ca3af;">
                      If you didn't request this change, you can safely ignore this email. Someone may have typed your address by mistake.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="padding:20px 28px 28px 28px;font-family:Arial,Helvetica,sans-serif;">
                <p style="margin:0;font-size:12px;line-height:1.6;color:#9ca3af;">
                  Festre<br>
                  This is an automated message; please do not reply.
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
"""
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
        _EMAIL_CHANGE_TEXT.substitute(values),
        _EMAIL_CHANGE_HTML.substitute(values),
    )
