import { db, getSchoolSettings } from './db.js';

/**
 * Normalizes a WhatsApp phone string into display format (+91 XXXXX XXXXX).
 */
export function normalizePhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.startsWith('91') && digits.length === 12) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return rawPhone || '+91 00000 00000';
}

/**
 * Converts a phone number to clean E.164 digits without '+' (e.g., 919876543210).
 */
export function toWaDigits(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

/**
 * Builds a real 1-click WhatsApp Share link (`https://wa.me/...`) with pre-filled message.
 */
export function buildWaMeUrl(rawPhone, messageText) {
  const waDigits = toWaDigits(rawPhone);
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(messageText)}`;
}

/**
 * Dispatches an automated WhatsApp message.
 * - Always logs to SQLite `whatsapp_logs` so the school dashboard & live WhatsApp simulator update immediately.
 * - If WhatsApp Cloud API mode is active with token & phone ID (from Settings or .env), sends via Meta Graph API.
 */
export async function sendAutomatedWhatsApp({
  recipientName,
  recipientPhone,
  category,
  title,
  messageText,
  actionLabel = null,
  actionPayload = null,
  attachmentName = null,
  attachmentUrl = null,
  templateName = null,
  templateParams = [],
}) {
  const settings = getSchoolSettings();
  const normalizedPhone = normalizePhone(recipientPhone);
  const token = (settings?.whatsapp_token || process.env.WHATSAPP_TOKEN || '').trim();
  const phoneId = (settings?.whatsapp_phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const useCloudApi =
    (settings?.whatsapp_mode === 'cloud_api' || Boolean(process.env.WHATSAPP_TOKEN)) && token && phoneId;
  const useTemplates = Boolean(settings?.whatsapp_use_templates) && Boolean(templateName);

  let deliveryMode = 'simulated';
  let providerStatus = 'delivered';

  if (useCloudApi) {
    deliveryMode = 'cloud_api';
    const e164 = toWaDigits(normalizedPhone);
    const bodyPayload = useTemplates
      ? {
          messaging_product: 'whatsapp',
          to: e164,
          type: 'template',
          template: {
            name: templateName,
            language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
            components:
              templateParams.length > 0
                ? [
                    {
                      type: 'body',
                      parameters: templateParams.map((val) => ({
                        type: 'text',
                        text: String(val),
                      })),
                    },
                  ]
                : [],
          },
        }
      : {
          messaging_product: 'whatsapp',
          to: e164,
          type: 'text',
          text: { body: `*${settings?.school_name || 'SVN Public School'} — ${title}*\n\n${messageText}` },
        };

    try {
      const response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bodyPayload),
      });
      if (response.ok) {
        providerStatus = useTemplates ? `cloud_api_template_sent:${templateName}` : 'cloud_api_sent';
      } else {
        const errBody = await response.json().catch(() => ({}));
        providerStatus = `cloud_api_error_${response.status}:${errBody?.error?.message || 'failed'}`;
      }
    } catch (err) {
      providerStatus = `cloud_api_network_error:${err.message}`;
    }
  }

  const createdAt = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO whatsapp_logs (
      recipient_name, recipient_phone, category, title, message_text,
      action_label, action_payload, attachment_name, attachment_url,
      delivery_mode, provider_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const info = stmt.run(
    recipientName,
    normalizedPhone,
    category,
    title,
    messageText,
    actionLabel,
    actionPayload,
    attachmentName,
    attachmentUrl,
    deliveryMode,
    providerStatus,
    createdAt
  );

  const row = db.prepare('SELECT * FROM whatsapp_logs WHERE id = ?').get(info.lastInsertRowid);
  return {
    ...row,
    wa_me_url: buildWaMeUrl(normalizedPhone, `${title}\n\n${messageText}`),
  };
}

/**
 * Generates an NPCI-compliant UPI deep link using live School Settings.
 */
export function buildUpiLink({ amount, studentName, billingMonth, invoiceId }) {
  const settings = getSchoolSettings();
  const pa = settings?.upi_vpa || process.env.UPI_VPA || 'svnpublicschool@upi';
  const pn = settings?.upi_payee_name || process.env.UPI_PAYEE_NAME || 'SVN Public School';
  const tn = `Fee ${billingMonth} - ${studentName} (INV-${invoiceId})`;
  const params = new URLSearchParams({
    pa,
    pn,
    am: String(amount),
    cu: 'INR',
    tn,
  });
  return `upi://pay?${params.toString()}`;
}
