const axios = require('axios');

/**
 * Send an SMS via Fast2SMS DLT-free quick SMS API.
 * Docs: https://www.fast2sms.com/docs
 *
 * @param {string} phone  - 10-digit Indian mobile number (without +91)
 * @param {string} message - Text message (max 160 chars for single SMS)
 */
const sendSMS = async (phone, message) => {
  const apiKey = process.env.FAST2SMS_API_KEY;
  if (!apiKey) {
    console.warn('[SMS] FAST2SMS_API_KEY not set — skipping SMS.');
    return;
  }

  // Strip country code if present
  const cleaned = String(phone).replace(/^\+?91/, '').replace(/\D/g, '');
  if (cleaned.length !== 10) {
    console.warn(`[SMS] Invalid phone number: ${phone}`);
    return;
  }

  try {
    const response = await axios.post(
      'https://www.fast2sms.com/dev/bulkV2',
      {
        route: 'q',           // Quick Transactional route (no DLT required for testing)
        message,
        language: 'english',
        flash: 0,
        numbers: cleaned,
      },
      {
        headers: {
          authorization: apiKey,
          'Content-Type': 'application/json',
        },
        timeout: 8000,
      }
    );
    if (response.data?.return === true) {
      console.log(`[SMS] Sent to ${cleaned}: ${response.data.message}`);
    } else {
      console.warn('[SMS] Fast2SMS response:', response.data);
    }
  } catch (err) {
    // Never crash the main request due to SMS failure
    console.error('[SMS] Failed to send SMS:', err?.response?.data || err.message);
  }
};

module.exports = { sendSMS };
