import nodemailer from 'nodemailer';

let cachedTransporter = null;

function getEmailMode() {
  return (process.env.EMAIL_MODE || 'mock').toLowerCase();
}

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) {
    throw new Error('SMTP_USER and SMTP_PASS must be set when EMAIL_MODE=smtp.');
  }

  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT) || 465;
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  return cachedTransporter;
}

export async function sendOtpEmail({ to, code, purpose }) {
  const isReset = purpose === 'reset_password';
  const subject = isReset ? 'Your Kiri password reset code' : 'Verify your Kiri email address';
  const heading = isReset ? 'Reset your password' : 'Verify your email';
  const intro = isReset
    ? 'Use the 6-digit code below to set a new password for your Kiri account.'
    : 'Use the 6-digit code below to verify your email address on Kiri.';

  const text = `${heading}\n\n${intro}\n\nCode: ${code}\n\nThis code expires in 10 minutes. If you did not request this, you can ignore this email.`;
  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;background:#F7F7F3;color:#171918;padding:32px">
      <div style="max-width:440px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E2D9;border-radius:20px;padding:28px">
        <p style="font-family:monospace;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;margin:0 0 12px">KIRI</p>
        <h1 style="font-size:22px;margin:0 0 10px">${heading}</h1>
        <p style="font-size:15px;line-height:1.5;margin:0 0 20px">${intro}</p>
        <div style="background:#171918;color:#FFFFFF;border-radius:14px;padding:16px;text-align:center;font-family:monospace;font-size:28px;font-weight:700;letter-spacing:0.25em">
          ${code}
        </div>
        <p style="font-size:13px;color:#555;margin:18px 0 0">Expires in 10 minutes. If you did not request this, ignore this email.</p>
      </div>
    </div>
  `.trim();

  if (getEmailMode() !== 'smtp') {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[email:mock] ${purpose} OTP for ${to}: ${code}`);
    }
    return { delivered: false, mode: 'mock' };
  }

  const from = process.env.EMAIL_FROM || `Kiri <${process.env.SMTP_USER}>`;
  const transporter = getTransporter();
  await transporter.sendMail({ from, to, subject, text, html });
  return { delivered: true, mode: 'smtp' };
}
