// React email design: security notice sent to the current address when an
// email change is requested. Uses email-safe table layout and inline styles.
type EmailChangeWarningEmailProps = {
  newEmail: string;
  subject?: string;
};

export function EmailChangeWarningEmail({ newEmail, subject = 'Security notice: your Festre email is being changed' }: EmailChangeWarningEmailProps) {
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
          A change to your Festre email address was requested. If this wasn&apos;t you, change your password.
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
                      <td style={{ backgroundColor: '#fff7ed', padding: '14px 28px', borderBottom: '1px solid #fed7aa', fontFamily: 'Arial,Helvetica,sans-serif' }}>
                        <span style={{ fontSize: 13, lineHeight: 1.5, fontWeight: 700, color: '#b45309', textTransform: 'uppercase', letterSpacing: 1 }}>Security notice</span>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '32px 28px 8px 28px', fontFamily: 'Arial,Helvetica,sans-serif' }}>
                        <h1 style={{ margin: '0 0 12px 0', fontSize: 22, lineHeight: 1.3, fontWeight: 700, color: '#111111' }}>Your email address is being changed</h1>
                        <p style={{ margin: '0 0 16px 0', fontSize: 15, lineHeight: 1.6, color: '#4b5563' }}>We received a request to change the email address on your Festre account to:</p>
                        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0} style={{ margin: '0 0 16px 0', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 10 }}>
                          <tbody><tr><td align="center" style={{ padding: 16, fontFamily: 'Arial,Helvetica,sans-serif', fontSize: 16, lineHeight: 1.4, fontWeight: 700, color: '#111111' }}>{newEmail}</td></tr></tbody>
                        </table>
                        <p style={{ margin: '0 0 16px 0', fontSize: 14, lineHeight: 1.6, color: '#4b5563' }}>
                          <strong style={{ color: '#111111' }}>If this was you:</strong> finish the change by entering the confirmation code sent to the new address. No changes have been made yet.
                        </p>
                        <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: 16, fontSize: 14, lineHeight: 1.6, color: '#7f1d1d' }}>
                          <strong style={{ color: '#991b1b' }}>If this wasn&apos;t you:</strong> your account may be at risk. Sign in to Festre and change your password immediately.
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
