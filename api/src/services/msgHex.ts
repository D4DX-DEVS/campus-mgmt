import axios from 'axios';
import { Organization } from '../models/Organization';
import { Branch } from '../models/Branch';
import { decryptSecret } from '../utils/secretVault';

/**
 * MsgHex WhatsApp gateway client. All calls carry the org's API secret, so
 * every MsgHex request MUST go through this server-side module — the secret is
 * never returned to the frontend; the panel talks to our proxy routes only.
 *
 * Credentials resolve branch → organization (no env fallback: WhatsApp via
 * MsgHex is per-org by design; the legacy Meta Cloud API env path in
 * services/messaging.ts remains the platform-wide fallback).
 */

const MSGHEX_BASE = () => (process.env.MSGHEX_API_BASE || 'https://api.msghex.com').replace(/\/$/, '');

export interface WhatsAppCredentials {
  apiSecret: string;
  deviceSessionId: string;
}

interface WhatsAppConfigDoc {
  enabled?: boolean;
  apiSecret?: string;
  deviceSessionId?: string;
}

function credsFrom(cfg: WhatsAppConfigDoc | undefined): WhatsAppCredentials | null {
  if (!cfg) return null;
  const apiSecret = decryptSecret(cfg.apiSecret?.trim() || '');
  const deviceSessionId = cfg.deviceSessionId?.trim() || '';
  if (!apiSecret || !deviceSessionId || cfg.enabled === false) return null;
  return { apiSecret, deviceSessionId };
}

/** Branch override first, then org defaults. Null when nothing usable is configured. */
export async function resolveWhatsAppCredentials(
  organizationId: string,
  branchId?: string
): Promise<WhatsAppCredentials | null> {
  if (branchId) {
    const branch = await Branch.findOne({ _id: branchId, organizationId })
      .select('+communication.whatsapp.apiSecret')
      .lean();
    const fromBranch = credsFrom((branch as any)?.communication?.whatsapp);
    if (fromBranch) return fromBranch;
  }
  const org = await Organization.findById(organizationId)
    .select('+communication.whatsapp.apiSecret')
    .lean();
  return credsFrom((org as any)?.communication?.whatsapp);
}

export interface MsgHexSendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

function msgHexError(error: any): string {
  return (
    error?.response?.data?.message ||
    error?.message ||
    'MsgHex request failed.'
  );
}

export async function sendSingle(
  creds: WhatsAppCredentials,
  recipient: string,
  message: string,
  opts?: { type?: 'text' | 'media' | 'audio' | 'document'; mediaUrl?: string; documentUrl?: string; ptt?: boolean }
): Promise<MsgHexSendResult> {
  try {
    const res = await axios.post(`${MSGHEX_BASE()}/api/send/whatsapp`, {
      secret: creds.apiSecret,
      account: creds.deviceSessionId,
      recipient: recipient.replace(/[^\d]/g, ''),
      type: opts?.type || 'text',
      message,
      ...(opts?.mediaUrl ? { media_url: opts.mediaUrl } : {}),
      ...(opts?.documentUrl ? { document_url: opts.documentUrl } : {}),
      ...(opts?.ptt ? { ptt: true } : {}),
    });
    return { ok: true, messageId: res.data?.data?.messageId };
  } catch (error: any) {
    return { ok: false, error: msgHexError(error) };
  }
}

export interface MsgHexBulkResult {
  ok: boolean;
  campaignId?: string;
  queued?: number;
  error?: string;
}

export async function sendBulk(
  creds: WhatsAppCredentials,
  recipients: string[],
  message: string,
  opts?: { campaign?: string }
): Promise<MsgHexBulkResult> {
  try {
    const res = await axios.post(`${MSGHEX_BASE()}/api/send/whatsapp/bulk`, {
      secret: creds.apiSecret,
      account: creds.deviceSessionId,
      recipients: recipients.map((r) => r.replace(/[^\d]/g, '')).join(','),
      type: 'text',
      message,
      ...(opts?.campaign ? { campaign: opts.campaign } : {}),
    });
    return { ok: true, campaignId: res.data?.data?.campaignId, queued: res.data?.data?.queued };
  } catch (error: any) {
    return { ok: false, error: msgHexError(error) };
  }
}

export interface MsgHexDevice {
  sessionId: string;
  pollEndpoint: string;
}

export async function createDevice(apiSecret: string, name?: string, webhookUrl?: string): Promise<MsgHexDevice> {
  const res = await axios.post(`${MSGHEX_BASE()}/api/devices/create`, {
    secret: apiSecret,
    ...(name ? { name } : {}),
    ...(webhookUrl ? { webhookUrl } : {}),
  });
  const data = res.data?.data;
  if (!data?.sessionId) throw new Error(res.data?.message || 'MsgHex did not return a device session.');
  return { sessionId: data.sessionId, pollEndpoint: data.pollEndpoint || `/api/devices/qr/${data.sessionId}` };
}

export interface MsgHexQrStatus {
  qr?: string;
  connectionStatus?: string;
  phone?: string;
}

export async function pollDeviceQr(apiSecret: string, sessionId: string): Promise<MsgHexQrStatus> {
  const res = await axios.get(`${MSGHEX_BASE()}/api/devices/qr/${encodeURIComponent(sessionId)}`, {
    params: { secret: apiSecret },
  });
  const data = res.data?.data || {};
  return { qr: data.qr, connectionStatus: data.connectionStatus, phone: data.phone };
}
