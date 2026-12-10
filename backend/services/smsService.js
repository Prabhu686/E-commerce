const twilio = require('twilio');

/**
 * Send an SMS via Twilio.
 * Requires env vars:
 *   TWILIO_ACCOUNT_SID  — from console.twilio.com
 *   TWILIO_AUTH_TOKEN   — from console.twilio.com
 *   TWILIO_PHONE        — your Twilio number e.g. +14155552671
 *
 * @param {string} phone   - 10-digit Indian mobile (without country code)
 * @param {string} message - Text to send
 */
const sendSMS = async (phone, message) => {
  const sid   = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from  = process.env.TWILIO_PHONE;

  if (!sid || !token || !from) {
    console.warn('[SMS] Twilio env vars not set — skipping SMS.');
    return;
  }

  // Normalise to E.164 (+91XXXXXXXXXX for India)
  const cleaned = String(phone).replace(/^\+?91/, '').replace(/\D/g, '');
  if (cleaned.length !== 10) {
    console.warn(`[SMS] Invalid phone number: ${phone}`);
    return;
  }
  const to = `+91${cleaned}`;

  try {
    const client = twilio(sid, token);
    const msg = await client.messages.create({ body: message, from, to });
    console.log(`[SMS] Sent to ${to} — SID: ${msg.sid}`);
  } catch (err) {
    // Never crash the main request because of SMS failure
    console.error('[SMS] Twilio error:', err.message);
  }
};

/**
 * Send an order confirmation email via Twilio SendGrid.
 * Requires env vars:
 *   SENDGRID_API_KEY  — from app.sendgrid.com → API Keys
 *   SENDGRID_FROM     — your verified sender email
 *
 * @param {string} email   - recipient email
 * @param {string} subject - email subject
 * @param {string} html    - email body (HTML)
 */
const sendEmail = async (email, subject, html) => {
  const apiKey = process.env.SENDGRID_API_KEY;
  const from   = process.env.SENDGRID_FROM;

  if (!apiKey || !from) {
    console.warn('[Email] SendGrid env vars not set — skipping email.');
    return;
  }

  try {
    const sgMail = require('@sendgrid/mail');
    sgMail.setApiKey(apiKey);
    await sgMail.send({ to: email, from, subject, html });
    console.log(`[Email] Sent to ${email}: ${subject}`);
  } catch (err) {
    console.error('[Email] SendGrid error:', err.message);
  }
};

module.exports = { sendSMS, sendEmail };
