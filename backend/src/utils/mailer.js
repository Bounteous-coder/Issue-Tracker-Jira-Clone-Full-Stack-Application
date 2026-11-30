const nodemailer = require('nodemailer');

/**
 * Delivery is picked from the environment, in this order:
 *   1. BREVO_API_KEY -> Brevo's HTTPS API (works on hosts that block SMTP,
 *                       e.g. Railway's non-Pro plans)
 *   2. SMTP_HOST     -> plain SMTP via nodemailer
 *   3. neither       -> email is printed to the server console (local dev)
 * MAIL_FROM is "Name <address>" or a bare address; with Brevo the address
 * must be a verified sender in the Brevo account.
 */

function parseFrom(value) {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value || '');
  if (match) return { name: match[1].replace(/^"|"$/g, '') || undefined, email: match[2] };
  return { name: undefined, email: (value || '').trim() };
}

let transporter = null;

if (!process.env.BREVO_API_KEY && process.env.SMTP_HOST) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
}

async function sendWithBrevo({ to, subject, text, html }) {
  const sender = parseFrom(process.env.MAIL_FROM);
  if (!sender.email) throw new Error('MAIL_FROM must be set to a verified Brevo sender');

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html || undefined,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Brevo API responded ${res.status}: ${detail}`);
  }
}

/**
 * @param {{ to: string, subject: string, text: string, html?: string }} message
 */
async function sendMail({ to, subject, text, html }) {
  if (process.env.BREVO_API_KEY) {
    await sendWithBrevo({ to, subject, text, html });
    // eslint-disable-next-line no-console
    console.log(`[mail] Sent "${subject}" via Brevo`);
    return;
  }

  if (!transporter) {
    // eslint-disable-next-line no-console
    console.log(
      `\n[mail] No mail provider configured, logging email instead.\n  To: ${to}\n  Subject: ${subject}\n\n${text}\n`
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
