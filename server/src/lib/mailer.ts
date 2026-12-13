import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { formatLong } from './time.js';

let transport: Promise<Transporter> | undefined;

async function createTransport(): Promise<Transporter> {
  if (env.MAIL_MODE === 'smtp') {
    return nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
    });
  }
  if (env.MAIL_MODE === 'ethereal') {
    const account = await nodemailer.createTestAccount();
    return nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
    });
  }
  return nodemailer.createTransport({ jsonTransport: true });
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface AppointmentMail {
  to: string;
  clientName: string;
  serviceName: string;
  barberName: string;
  startsAt: Date;
  durationMin: number;
  price: number;
}

async function send(to: string, subject: string, heading: string, lines: string[], outro: string) {
  const accountUrl = `${env.CLIENT_URL}/account`;
  const text = [heading, '', ...lines, '', outro, accountUrl].join('\n');
  const html = `
<div style="background:#0a0a0a;padding:32px 16px;font-family:Arial,sans-serif;color:#f4f4ef">
  <div style="max-width:480px;margin:0 auto;background:#151515;border-radius:12px;padding:28px">
    <p style="margin:0 0 20px;font-weight:bold;color:#c6ff3d">Blade &amp; Co.</p>
    <h1 style="margin:0 0 16px;font-size:24px">${escapeHtml(heading)}</h1>
    ${lines.map((l) => `<p style="margin:0 0 8px;font-size:16px">${escapeHtml(l)}</p>`).join('')}
    <p style="margin:20px 0;color:#a8a8a0;font-size:14px">${escapeHtml(outro)}</p>
    <a href="${accountUrl}" style="display:inline-block;background:#c6ff3d;color:#0a0a0a;padding:12px 20px;border-radius:8px;font-weight:bold;text-decoration:none">My appointments</a>
  </div>
</div>`;

  try {
    transport ??= createTransport();
    const info = await (await transport).sendMail({ from: env.MAIL_FROM, to, subject, text, html });
    if (env.MAIL_MODE === 'console') {
      console.log(`\n--- email to ${to} ---\nSubject: ${subject}\n\n${text}\n--- end of email ---\n`);
    } else if (env.MAIL_MODE === 'ethereal') {
      console.log(`Email preview: ${nodemailer.getTestMessageUrl(info)}`);
    }
  } catch (err) {
    // A failed email must never undo or block a booking that is already saved.
    transport = undefined;
    console.error('Could not send email:', err);
  }
}

const details = (m: AppointmentMail) => [
  formatLong(m.startsAt),
  `${m.serviceName} (${m.durationMin} min) with ${m.barberName}`,
  `Price: ${m.price} UAH, paid at the shop`,
];

export const sendBookingConfirmation = (m: AppointmentMail) =>
  send(
    m.to,
    `You're booked: ${formatLong(m.startsAt)}`,
    `See you soon, ${m.clientName}`,
    details(m),
    `Plans changed? Cancel online up to ${env.CANCEL_WINDOW_HOURS} hours before your visit.`,
  );

export const sendCancellation = (m: AppointmentMail) =>
  send(
    m.to,
    `Cancelled: ${formatLong(m.startsAt)}`,
    'Your appointment is cancelled',
    details(m),
    'You can book another time whenever it suits you.',
  );
