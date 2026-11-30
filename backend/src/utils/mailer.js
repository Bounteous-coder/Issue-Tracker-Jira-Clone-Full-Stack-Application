const nodemailer = require('nodemailer');

/**
 * SMTP is optional: when SMTP_HOST isn't set (typical local dev) emails are
 * printed to the server console instead, so flows like password reset still
 * work end to end without a mail provider.
 */
let transporter = null;

if (process.env.SMTP_HOST) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
}

/**
 * @param {{ to: string, subject: string, text: string, html?: string }} message
 */
async function sendMail({ to, subject, text, html }) {
  if (!transporter) {
    // eslint-disable-next-line no-console
    console.log(
      `\n[mail] SMTP not configured, logging email instead.\n  To: ${to}\n  Subject: ${subject}\n\n${text}\n`
    );
    return;
  }

  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html,
  });
}

module.exports = { sendMail };
