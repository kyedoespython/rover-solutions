// React email design: notice sent after a password change.
//
// Uses email-safe table layout and inline styles.
type PasswordChangedEmailProps = {
  subject?: string;
};

export function PasswordChangedEmail({ subject = 'Your Festre password was changed' }: PasswordChangedEmailProps) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <title>{subject}</title>
      </head>
      <body style={{ margin: 0, padding: 0, backgroundColor: '#f4f4f5' }}>
        <div style={{ display: 'none', maxHeight: 0, overflow: 'hidden', opacity: 0, color: 'transparent' }}>
          Your Festre password was changed. If this wasn&apos;t you, reset it immediately.
        </div>
        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0} style={{ backgroundColor: '#f4f4f5' }}>
          <tbody>
            <tr>
              <td align="center" style={{ padding: '32px 16px' }}>
                <table role="presentation" width={520} cellPadding={0} cellSpacing={0} border={0} style={{ width: 520, maxWidth: 520, backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden' }}>
                  <tbody>
                    <tr>
                      <td style={{ backgroundColor: '#000000', padding: '20px 28px' }}>
                        <table role="presentation" cellPadding={0} cellSpacing={0} border={0}><tbody><tr>
                          <td width={26} height={26} align="center" valign="middle" style={{ width: 26, height: 26, backgroundColor: '#ffffff', borderRadius: 6, fontFamily: 'Arial,Helvetica,sans-serif', fontSize: 16, lineHeight: '26px', fontWeight: 700, color: '#000000' }}>F</td>
                          <td style={{ paddingLeft: 10, fontFamily: 'Arial,Helvetica,sans-serif', fontSize: 16, lineHeight: '20px', fontWeight: 700, color: '#ffffff' }}>Festre</td>
                        </tr></tbody></table>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '32px 28px 8px 28px', fontFamily: 'Arial,Helvetica,sans-serif' }}>
                        <h1 style={{ margin: '0 0 12px 0', fontSize: 22, lineHeight: 1.3, fontWeight: 700, color: '#111111' }}>Your password was changed</h1>
                        <p style={{ margin: '0 0 16px 0', fontSize: 15, lineHeight: 1.6, color: '#4b5563' }}>The password on your Festre account was just changed.</p>
                        <p style={{ margin: '0 0 16px 0', fontSize: 14, lineHeight: 1.6, color: '#4b5563' }}><strong style={{ color: '#111111' }}>If this was you:</strong> no further action is needed.</p>
                        <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: 16, fontSize: 14, lineHeight: 1.6, color: '#7f1d1d' }}>
                          <strong style={{ color: '#991b1b' }}>If this wasn&apos;t you:</strong> your account may be at risk. Sign in to Festre and reset your password immediately.
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '20px 28px 28px 28px', fontFamily: 'Arial,Helvetica,sans-serif' }}>
                        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: '#9ca3af' }}>Festre<br />This is an automated message; please do not reply.</p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}
