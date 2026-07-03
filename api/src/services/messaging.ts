import nodemailer from 'nodemailer';
import axios from 'axios';
import { Organization } from '../models/Organization';
import { Branch } from '../models/Branch';
import { decryptSecret } from '../utils/secretVault';
import { resolveWhatsAppCredentials, sendSingle } from './msgHex';

/**
 * Lightweight messaging helpers for the Communication module.
 *
 * Channels resolve per-organization config first (Organization/Branch
 * `communication` sub-doc — SMTP for email, MsgHex for WhatsApp) and fall back
 * to platform-wide environment variables, so the feature degrades gracefully
 * when credentials are absent. Callers without org context (legacy paths)
 * keep the original env-only behaviour.
 */

export interface SendResult {
  ok: boolean;
  providerMessageId?: string;
  error?: string;
}

/** Org/branch context for per-organization channel configuration. */
export interface MessagingContext {
  organizationId: string;
  branchId?: string;
}

// ─── Email (SMTP via Nodemailer) ────────────────────────────────────────────

export function isEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

interface ResolvedSmtp {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

function smtpFrom(cfg: any): ResolvedSmtp | null {
  const email = cfg?.email;
  if (!email || email.enabled === false) return null;
  const host = email.smtpHost?.trim() || '';
  const user = email.smtpUser?.trim() || '';
  const pass = decryptSecret(email.smtpPass?.trim() || '');
  if (!host || !user || !pass) return null;
  const fromAddress = email.fromAddress?.trim() || user;
  return {
    host,
    port: Number(email.smtpPort || 587),
    secure: Boolean(email.smtpSecure),
    user,
    pass,
    from: email.fromName ? `"${email.fromName}" <${fromAddress}>` : fromAddress,
  };
}

/** Branch override → org config → null (caller falls back to env SMTP). */
export async function resolveSmtpConfig(ctx: MessagingContext): Promise<ResolvedSmtp | null> {
  if (ctx.branchId) {
    const branch = await Branch.findOne({ _id: ctx.branchId, organizationId: ctx.organizationId })
      .select('+communication.email.smtpPass')
      .lean();
    const fromBranch = smtpFrom((branch as any)?.communication);
    if (fromBranch) return fromBranch;
  }
  const org = await Organization.findById(ctx.organizationId)
    .select('+communication.email.smtpPass')
    .lean();
  return smtpFrom((org as any)?.communication);
}

/** True when email can be sent for this org (per-org SMTP or env fallback). */
export async function isEmailConfiguredFor(ctx: MessagingContext): Promise<boolean> {
  if (isEmailConfigured()) return true;
  return Boolean(await resolveSmtpConfig(ctx));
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

export async function sendEmail(to: string, subject: string, body: string, ctx?: MessagingContext): Promise<SendResult> {
  let transport: nodemailer.Transporter | null = null;
  let from: string | undefined;

  if (ctx) {
    const smtp = await resolveSmtpConfig(ctx);
    if (smtp) {
      transport = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: { user: smtp.user, pass: smtp.pass }
      });
      from = smtp.from;
    }
  }

  if (!transport) {
    if (!isEmailConfigured()) return { ok: false, error: 'Email is not configured on the server.' };
    transport = getTransport();
    from = process.env.SMTP_FROM || process.env.SMTP_FROM_EMAIL || process.env.FROM_EMAIL || process.env.SMTP_USER;
  }

  try {
    const isHtml = /<[a-z][\s\S]*>/i.test(body);
    const info = await transport.sendMail({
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

// ─── WhatsApp (per-org MsgHex, falling back to Meta Cloud API env vars) ─────

export function isWhatsAppConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
}

/** True when WhatsApp can be sent for this org (MsgHex config or env fallback). */
export async function isWhatsAppConfiguredFor(ctx: MessagingContext): Promise<boolean> {
  if (await resolveWhatsAppCredentials(ctx.organizationId, ctx.branchId)) return true;
  return isWhatsAppConfigured();
}

function normalizePhone(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export async function sendWhatsApp(to: string, body: string, ctx?: MessagingContext): Promise<SendResult> {
  if (ctx) {
    const creds = await resolveWhatsAppCredentials(ctx.organizationId, ctx.branchId);
    if (creds) {
      const r = await sendSingle(creds, to, body);
      return r.ok ? { ok: true, providerMessageId: r.messageId } : { ok: false, error: r.error };
    }
  }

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
