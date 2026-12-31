// Vercel Function: POST /api/contact
// 1. Emails the enquiry to your inbox.  2. Sends the visitor an automatic reply.
import nodemailer from 'nodemailer';

// ---------- Edit the automatic reply here ----------
const REPLIES = {
  'General Inquiry':
    'Thanks for getting in touch. Our team will reply to your question within 24 hours.',
  'Pod Booking Support':
    'Thanks for your pod enquiry. Our team will reply within 24 hours. Pods can be booked for 3, 6, 12 or 24 hours. Please note that this email is not a booking confirmation: your slot is confirmed only once payment is received.',
  'Explore Partnership Opportunity':
    'Thanks for your interest in partnering with Rest Refresh. Our team will review your message and reply within 24 hours.',
  Feedback:
    'Thank you for your feedback. Our team reads every message and will reply if a follow-up is needed.',
};
const REPLY_SUBJECT = 'We have received your enquiry - Rest Refresh';
const WHATSAPP = 'https://wa.me/917736147947';
const ADDRESS =
  'Style Plaza Building, Near South Indian Bank, Vyttila, Ernakulam, Kerala 682019';
// ---------------------------------------------------

const EMAIL_RE = /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\]{2,}$/;

const line = (v, max) =>
  (typeof v === 'string' ? v : '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

const esc = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Basic limit per server instance. Add a Vercel Firewall rule for a strict one.
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 5;
}

// Returns a function that sends one email, or null if nothing is configured.
function createSender() {
  const { RESEND_API_KEY, SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;

  if (RESEND_API_KEY) {
    return async ({ from, to, replyTo, subject, text, html, headers }) => {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: `${from.name} <${from.address}>`,
          to: [to],
          reply_to: replyTo,
          subject,
          text,
          html,
          headers,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 300)}`);
    };
  }

  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT || 465);
    const transport = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      // Google shows app passwords in groups of four; the spaces are not part of it.
      auth: { user: SMTP_USER, pass: /gmail\.com$/.test(SMTP_HOST) ? SMTP_PASS.replace(/\s/g, '') : SMTP_PASS },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
    return (mail) => transport.sendMail(mail);
  }

  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  if (tooMany(ip)) {
    return res.status(429).json({ error: 'Too many messages. Please try again in a few minutes.' });
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    body = null;
  }
  if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Invalid request' });

  // Hidden field that only bots fill in: pretend it worked, send nothing.
  if (body.hpField) return res.status(200).json({ ok: true });

  const name = line(body.name, 80);
  const email = line(body.email, 200);
  const type = Object.hasOwn(REPLIES, body.subject) ? body.subject : 'General Inquiry';
  const message = (typeof body.message === 'string' ? body.message : '').trim().slice(0, 5000);

  if (name.length < 2 || !EMAIL_RE.test(email) || message.length < 10) {
    return res.status(400).json({ error: 'Please check your name, email and message.' });
  }

  const inbox = process.env.CONTACT_TO || 'info@restrefresh.in';
  const from = {
    name: 'Rest Refresh',
    address: process.env.CONTACT_FROM || process.env.SMTP_USER || 'info@restrefresh.in',
  };
  const send = createSender();
  if (!send) {
    console.error('Contact form: set RESEND_API_KEY, or SMTP_HOST, SMTP_USER and SMTP_PASS');
    return res.status(500).json({ error: 'Email is not configured' });
  }

  // 1. The enquiry. If this fails, the visitor must be told.
  const details = [
    ['Name', name],
    ['Email', email],
    ['Inquiry type', type],
  ];
  try {
    await send({
      from,
      to: inbox,
      replyTo: email,
      subject: `[Rest Refresh] ${type} - ${name}`,
      text: `${details.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nMessage:\n${message}\n`,
    });
  } catch (err) {
    console.error('Contact form: enquiry email failed:', err.code || '', err.message);
    return res.status(502).json({ error: 'Could not send your message' });
  }

  // 2. The automatic reply. The enquiry is already safe, so a failure is only logged.
  // The visitor's own message is never repeated here, so that spammers cannot use
  // the form to send their text to other people from your address.
  const greeting = /^[\p{L}\p{M} .'’-]{2,50}$/u.test(name) && !/\.\S/.test(name) ? `Hi ${name},` : 'Hi,';
  const reply = REPLIES[type];
  try {
    await send({
      from,
      to: email,
      replyTo: inbox,
      subject: REPLY_SUBJECT,
      headers: { 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All' },
      text: `${greeting}\n\n${reply}\n\nNeed help sooner? WhatsApp us: ${WHATSAPP}\n\nRest Refresh\n${ADDRESS}\nOpen 24x7\n`,
      html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#18181b;max-width:560px;margin:0 auto">
<div style="background:#ff5c00;color:#ffffff;padding:18px 24px;font-size:20px;font-weight:bold">Rest Refresh</div>
<div style="padding:24px">
<p>${esc(greeting)}</p>
<p>${esc(reply)}</p>
<p>Need help sooner? <a href="${WHATSAPP}" style="color:#c2410c">WhatsApp us</a>.</p>
<p style="font-size:14px;color:#52525b">Rest Refresh<br>${esc(ADDRESS)}<br>Open 24x7</p>
</div></div>`,
    });
  } catch (err) {
    console.error('Contact form: automatic reply failed:', err.code || '', err.message);
  }

  return res.status(200).json({ ok: true });
}
