import dns from 'node:dns/promises';
import net from 'node:net';
import QRCode from 'qrcode';
import { db, getSchoolSettings } from './db.js';
import { phoneLast10 } from './password.js';
import { buildFeeReceiptPdfBuffer } from './pdf.js';
import { getWaWebStatus, sendWaWebContent, sendWaWebText } from './waWebManager.js';

function isPrivateOrBlockedIp(ip) {
  if (!ip) return true;
  const clean = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    const lower = clean.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
    return false;
  }
  return true;
}

/**
 * Validates an external WhatsApp Gateway / Webhook URL against SSRF risks.
 */
export async function validateWebhookUrl(rawUrl, { resolveDns = true } = {}) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: true, url: '' };
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Webhook URL is not a valid URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Webhook URL must use HTTPS.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { ok: false, error: 'Webhook URL cannot point to localhost or internal domains.' };
  }
  if (net.isIP(host) && isPrivateOrBlockedIp(host)) {
    return { ok: false, error: 'Webhook URL cannot point to private or loopback IP addresses.' };
  }
  if (resolveDns && !net.isIP(host)) {
    try {
      const records = await dns.lookup(host, { all: true });
      if (!records.length || records.some((r) => isPrivateOrBlockedIp(r.address))) {
        return { ok: false, error: 'Webhook hostname resolves to a blocked private or internal IP.' };
      }
    } catch {
      return { ok: false, error: 'Could not resolve webhook hostname.' };
    }
  }
  return { ok: true, url: parsed.toString() };
}

/**
 * Returns true if the provider_status reflects an actual live WhatsApp delivery.
 */
export function isRealWhatsAppStatus(providerStatus) {
  return (
    providerStatus === 'wa_web_sent' ||
    providerStatus === 'cloud_api_sent' ||
    Boolean(providerStatus?.startsWith('cloud_api_template_sent')) ||
    providerStatus === 'webhook_sent'
  );
}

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
  templateLang = null,
  forceTemplate = false,
}) {
  const settings = await getSchoolSettings();
  const normalizedPhone = normalizePhone(recipientPhone);
  const token = (settings?.whatsapp_token || process.env.WHATSAPP_TOKEN || '').trim();
  const phoneId = (settings?.whatsapp_phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const webhookUrl = (settings?.whatsapp_webhook_url || process.env.WHATSAPP_WEBHOOK_URL || '').trim();
  const webhookSecret = (settings?.whatsapp_webhook_secret || process.env.WHATSAPP_WEBHOOK_SECRET || '').trim();

  const useWaWeb = settings?.whatsapp_mode === 'wa_web';
  const useCloudApi =
    !useWaWeb &&
    (settings?.whatsapp_mode === 'cloud_api' ||
      (settings?.whatsapp_mode !== 'webhook' && settings?.whatsapp_mode !== 'simulator' && Boolean(process.env.WHATSAPP_TOKEN))) &&
    token &&
    phoneId;
  const useWebhook = settings?.whatsapp_mode === 'webhook' && Boolean(webhookUrl);
  const useTemplates = (Boolean(settings?.whatsapp_use_templates) || forceTemplate) && Boolean(templateName);

  const isUpiPayment = typeof actionPayload === 'string' && actionPayload.startsWith('upi://pay');
  let enrichedMessageText = messageText;
  if (isUpiPayment) {
    let upiId = settings?.upi_vpa || process.env.UPI_VPA || '';
    try {
      const parsed = new URL(actionPayload);
      if (parsed.searchParams.get('pa')) upiId = parsed.searchParams.get('pa');
    } catch {
      // keep settings upiId
    }
    enrichedMessageText = `${messageText}\n\n💳 *UPI ID:* ${upiId}\n🔗 *UPI Pay Link:* ${actionPayload}\n_(Scan the attached QR code or pay via GPay / PhonePe / Paytm)_`;
  }
  const fullFormattedText = `*${settings?.school_name || 'SVN Public School'} — ${title}*\n\n${enrichedMessageText}`;

  let deliveryMode = 'simulated';
  let providerStatus = 'simulated_portal_only';
  const recipientLast10 = phoneLast10(normalizedPhone);
  const waWebSelfLast10 = phoneLast10(getWaWebStatus().connectedPhone);

  if (useWaWeb && waWebSelfLast10 && recipientLast10 === waWebSelfLast10) {
    deliveryMode = 'simulated';
    providerStatus = 'skipped_self_number';
  } else if (useWaWeb) {
    deliveryMode = 'wa_web';
    const e164 = toWaDigits(normalizedPhone);
    let waRes = null;

    if (isUpiPayment) {
      try {
        const qrBuffer = await QRCode.toBuffer(actionPayload, { width: 420, margin: 2 });
        waRes = await sendWaWebContent(e164, { image: qrBuffer, caption: fullFormattedText });
      } catch {
        waRes = null;
      }
    } else if (
      typeof attachmentUrl === 'string' &&
      /^\/api\/fees\/(\d+)\/receipt\.pdf$/.test(attachmentUrl)
    ) {
      try {
        const invoiceId = Number(attachmentUrl.match(/^\/api\/fees\/(\d+)\/receipt\.pdf$/)[1]);
        const row = await db
          .prepare(
            `SELECT f.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
             FROM fee_invoices f JOIN students s ON s.id = f.student_id
             WHERE f.id = ?`
          )
          .get(invoiceId);
        if (row) {
          const pdfBuffer = await buildFeeReceiptPdfBuffer(row, row);
          waRes = await sendWaWebContent(e164, {
            document: pdfBuffer,
            mimetype: 'application/pdf',
            fileName: attachmentName || `SVN_Fee_Receipt_${row.roll_no}.pdf`,
            caption: fullFormattedText,
          });
        }
      } catch {
        waRes = null;
      }
    }

    if (!waRes) {
      waRes = await sendWaWebText(e164, fullFormattedText);
    }
    providerStatus = waRes.providerStatus;
  } else if (useCloudApi) {
    deliveryMode = 'cloud_api';
    const e164 = toWaDigits(normalizedPhone);
    const bodyPayload = useTemplates
      ? {
          messaging_product: 'whatsapp',
          to: e164,
          type: 'template',
          template: {
            name: templateName,
            language: { code: templateLang || process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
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
          text: { body: fullFormattedText },
        };

    try {
      const sendMeta = async (payload) =>
        fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

      let response = await sendMeta(bodyPayload);
      // Fallback language retry for Meta pre-approved templates (e.g. en_US vs en)
      if (!response.ok && useTemplates && templateName === 'hello_world') {
        const altLang = bodyPayload.template.language.code === 'en_US' ? 'en' : 'en_US';
        response = await sendMeta({
          ...bodyPayload,
          template: { ...bodyPayload.template, language: { code: altLang } },
        });
      }
      if (response.ok) {
        providerStatus = useTemplates ? `cloud_api_template_sent:${templateName}` : 'cloud_api_sent';
      } else {
        const errBody = await response.json().catch(() => ({}));
        providerStatus = `cloud_api_error_${response.status}:${errBody?.error?.message || 'failed'}`;
      }
    } catch (err) {
      providerStatus = `cloud_api_network_error:${err.message}`;
    }
  } else if (useWebhook) {
    deliveryMode = 'webhook';
    const e164 = toWaDigits(normalizedPhone);
    const fullText = fullFormattedText;
    const headers = { 'Content-Type': 'application/json' };
    if (webhookSecret) {
      headers.Authorization = `Bearer ${webhookSecret}`;
      headers['X-Webhook-Secret'] = webhookSecret;
    }
    try {
      const check = await validateWebhookUrl(webhookUrl, { resolveDns: true });
      if (!check.ok) {
        providerStatus = `webhook_blocked:${check.error}`;
      } else {
        const response = await fetch(check.url, {
          method: 'POST',
          headers,
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
          body: JSON.stringify({
            to: `+${e164}`,
            phone: e164,
            chatId: `${e164}@c.us`,
            recipientName,
            category,
            title,
            body: fullText,
            text: fullText,
            message: fullText,
            actionLabel,
            actionPayload,
            attachmentUrl,
            token: webhookSecret || undefined,
          }),
        });
        if (response.ok) {
          providerStatus = 'webhook_sent';
        } else {
          providerStatus = `webhook_error_${response.status}`;
        }
      }
    } catch (err) {
      providerStatus = `webhook_network_error:${err.message}`;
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

  const info = await stmt.run(
    recipientName,
    normalizedPhone,
    category,
    title,
    enrichedMessageText,
    actionLabel,
    actionPayload,
    attachmentName,
    attachmentUrl,
    deliveryMode,
    providerStatus,
    createdAt
  );

  const row = await db.prepare('SELECT * FROM whatsapp_logs WHERE id = ?').get(info.lastInsertRowid);
  return {
    ...row,
    wa_me_url: buildWaMeUrl(normalizedPhone, `${title}\n\n${enrichedMessageText}`),
  };
}

/**
 * Deduplicates parents by phone and dispatches a live WhatsApp broadcast batch.
 */
export async function broadcastWhatsAppToStudents({
  students = [],
  category = 'notice',
  title,
  messageText,
  actionLabel = null,
  actionPayload = null,
  templateName = null,
  templateParams = [],
  skipExternalDelivery = false,
}) {
  const settings = await getSchoolSettings();
  const seenPhones = new Set();
  const logs = [];
  let waWebDispatched = 0;

  for (const st of students) {
    const p10 = phoneLast10(st.parent_whatsapp);
    if (p10 && seenPhones.has(p10)) continue;
    if (p10) seenPhones.add(p10);

    if (skipExternalDelivery) {
      const createdAt = new Date().toISOString();
      const info = await db
        .prepare(
          `INSERT INTO whatsapp_logs (
            recipient_name, recipient_phone, category, title, message_text,
            action_label, action_payload, attachment_name, attachment_url,
            delivery_mode, provider_status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'simulated', 'portal_and_group_only', ?)`
        )
        .run(
          st.parent_name,
          normalizePhone(st.parent_whatsapp),
          category,
          title,
          messageText,
          actionLabel,
          actionPayload,
          createdAt
        );
      const row = await db.prepare('SELECT * FROM whatsapp_logs WHERE id = ?').get(info.lastInsertRowid);
      logs.push({ ...row, wa_me_url: buildWaMeUrl(row.recipient_phone, `${title}\n\n${messageText}`) });
      continue;
    }

    const isSelf =
      settings?.whatsapp_mode === 'wa_web' &&
      p10 &&
      p10 === phoneLast10(getWaWebStatus().connectedPhone);

    // Anti-ban safeguard: human-like 4–7s randomized delay between real wa_web sends
    if (settings?.whatsapp_mode === 'wa_web' && !isSelf && waWebDispatched > 0) {
      const jitterMs = 4000 + Math.floor(Math.random() * 3000);
      await new Promise((r) => setTimeout(r, jitterMs));
    }

    const personalizedText =
      settings?.whatsapp_mode === 'wa_web' && !messageText.startsWith(`Namaste ${st.parent_name}`)
        ? `Namaste ${st.parent_name} ji (${st.student_name}),\n\n${messageText}`
        : messageText;

    const waLog = await sendAutomatedWhatsApp({
      recipientName: st.parent_name,
      recipientPhone: st.parent_whatsapp,
      category,
      title,
      messageText: personalizedText,
      actionLabel,
      actionPayload,
      templateName,
      templateParams,
    });
    if (waLog.provider_status === 'wa_web_sent') {
      waWebDispatched += 1;
    }
    logs.push(waLog);
  }

  const realSent = logs.filter((l) => isRealWhatsAppStatus(l.provider_status)).length;
  const simulated = logs.filter((l) => l.delivery_mode === 'simulated').length;
  const failed = logs.length - realSent - simulated;

  return {
    logs,
    latestLog: logs[0] || null,
    deliveryStats: {
      total: logs.length,
      realSent,
      simulated,
      failed,
      mode: skipExternalDelivery ? 'group_share' : settings?.whatsapp_mode || 'simulator',
    },
    dispatchList: logs.map((l) => ({
      id: l.id,
      recipientName: l.recipient_name,
      recipientPhone: l.recipient_phone,
      deliveryMode: l.delivery_mode,
      providerStatus: l.provider_status,
      waMeUrl: l.wa_me_url,
    })),
  };
}

/**
 * Generates an NPCI-compliant UPI deep link using live School Settings.
 */
export async function buildUpiLink({ amount, studentName, billingMonth, invoiceId }) {
  const settings = await getSchoolSettings();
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
