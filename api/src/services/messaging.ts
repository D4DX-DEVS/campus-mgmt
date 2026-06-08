import nodemailer from 'nodemailer';
import axios from 'axios';

/**
 * Lightweight messaging helpers for the Communication module.
 * Channels are optional and configured purely through environment variables,
 * so the feature degrades gracefully when credentials are absent.
 */

export interface SendResult {
  ok: boolean;
  providerMessageId?: string;
  error?: string;
}

// ─── Email (SMTP via Nodemailer) ────────────────────────────────────────────

export function isEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

let cachedTransport: nodemailer.Transporter | null = null;
function getTransport(): nodemailer.Transporter {
  if (cachedTransport) return cachedTransport;
  cachedTransport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
  return cachedTransport;
}

export async function sendEmail(to: string, subject: string, body: string): Promise<SendResult> {
  if (!isEmailConfigured()) return { ok: false, error: 'Email is not configured on the server.' };
  try {
    const from = process.env.SMTP_FROM || process.env.SMTP_FROM_EMAIL || process.env.FROM_EMAIL || process.env.SMTP_USER;
    const isHtml = /<[a-z][\s\S]*>/i.test(body);
    const info = await getTransport().sendMail({
      from,
      to,
      subject,
      ...(isHtml ? { html: body } : { text: body })
    });
    return { ok: true, providerMessageId: info.messageId };
  } catch (error: any) {
    return { ok: false, error: error?.message || 'Failed to send email.' };
  }
}

// ─── WhatsApp (Meta Cloud API) ──────────────────────────────────────────────

export function isWhatsAppConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
}

function normalizePhone(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export async function sendWhatsApp(to: string, body: string): Promise<SendResult> {
  if (!isWhatsAppConfigured()) return { ok: false, error: 'WhatsApp is not configured on the server.' };
  try {
    const phoneId = process.env.WHATSAPP_PHONE_ID;
    const token = process.env.WHATSAPP_TOKEN;
    const version = process.env.WHATSAPP_API_VERSION || 'v21.0';
    const url = `https://graph.facebook.com/${version}/${phoneId}/messages`;
    const res = await axios.post(
      url,
      {
        messaging_product: 'whatsapp',
        to: normalizePhone(to),
        type: 'text',
        text: { body }
      },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
    );
    const id = res.data?.messages?.[0]?.id;
    return { ok: true, providerMessageId: id };
  } catch (error: any) {
    const apiErr = error?.response?.data?.error?.message;
    return { ok: false, error: apiErr || error?.message || 'Failed to send WhatsApp message.' };
  }
}
