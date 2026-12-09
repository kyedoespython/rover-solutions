// React email design: verification code sent to confirm an account email.
//
// This mirrors the transactional email design used by the backend. It uses
// table layout and inline styles so the structure stays email-client-safe.
type AuthCodeEmailProps = {
  code: string;
  minutes: number;
  subject?: string;
};

export function AuthCodeEmail({ code, minutes, subject = 'Your Festre verification code' }: AuthCodeEmailProps) {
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
          Your Festre verification code. It expires in {minutes} minutes.
        </div>

        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0} style={{ backgroundColor: '#f4f4f5' }}>
          <tbody>
            <tr>
              <td align="center" style={{ padding: '32px 16px' }}>
                <table role="presentation" width={520} cellPadding={0} cellSpacing={0} border={0} style={{ width: 520, maxWidth: 520, backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden' }}>
                  <tbody>
                    <tr>
                      <td style={{ backgroundColor: '#000000', padding: '20px 28px' }}>
                        <table role="presentation" cellPadding={0} cellSpacing={0} border={0}>
                          <tbody>
                            <tr>
                              <td width={26} height={26} align="center" valign="middle" style={{ width: 26, height: 26, backgroundColor: '#ffffff', borderRadius: 6, fontFamily: 'Arial,Helvetica,sans-serif', fontSize: 16, lineHeight: '26px', fontWeight: 700, color: '#000000' }}>F</td>
                              <td style={{ paddingLeft: 10, fontFamily: 'Arial,Helvetica,sans-serif', fontSize: 16, lineHeight: '20px', fontWeight: 700, color: '#ffffff' }}>Festre</td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>

                    <tr>
                      <td style={{ padding: '32px 28px 8px 28px', fontFamily: 'Arial,Helvetica,sans-serif' }}>
                        <h1 style={{ margin: '0 0 12px 0', fontSize: 22, lineHeight: 1.3, fontWeight: 700, color: '#111111' }}>Verify your email</h1>
                        <p style={{ margin: '0 0 24px 0', fontSize: 15, lineHeight: 1.6, color: '#4b5563' }}>Use the code below to finish authenticating your Festre account.</p>

                        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0} style={{ margin: '0 0 20px 0', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 10 }}>
                          <tbody>
                            <tr>
                              <td align="center" style={{ padding: '20px 16px', fontFamily: "'Courier New',Courier,monospace", fontSize: 32, lineHeight: 1.2, fontWeight: 700, letterSpacing: 8, color: '#111111' }}>
                                {code}
                              </td>
                            </tr>
                          </tbody>
                        </table>

                        <p style={{ margin: '0 0 24px 0', fontSize: 13, lineHeight: 1.6, color: '#6b7280' }}>
                          This code expires in <strong style={{ color: '#111111' }}>{minutes} minutes</strong>. Enter it on the authentication page to finish verifying your email.
                        </p>

                        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0} style={{ borderTop: '1px solid #e5e7eb' }}>
                          <tbody>
                            <tr>
                              <td style={{ padding: '16px 0 0 0', fontSize: 12, lineHeight: 1.6, color: '#9ca3af' }}>
                                If you didn&apos;t request this code, you can safely ignore this email. Someone may have typed your address by mistake.
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>

                    <tr>
                      <td style={{ padding: '20px 28px 28px 28px', fontFamily: 'Arial,Helvetica,sans-serif' }}>
                        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: '#9ca3af' }}>
                          Festre<br />
                          This is an automated message; please do not reply.
                        </p>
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
