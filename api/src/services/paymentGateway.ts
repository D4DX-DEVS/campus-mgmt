import Razorpay from 'razorpay';
import Stripe from 'stripe';
import crypto from 'crypto';
import { Organization } from '../models/Organization';
import { decryptSecret, encryptSecret } from '../utils/secretVault';

export type GatewayProvider = 'razorpay' | 'stripe';

export interface GatewayCredentials {
  provider: GatewayProvider;
  keyId: string;      // Razorpay key id / Stripe publishable key (optional for Stripe)
  keySecret: string;  // Razorpay key secret / Stripe secret key
  webhookSecret?: string;
}

export interface ResolvedGateway {
  credentials: GatewayCredentials | null;
  provider: GatewayProvider;
  enabled: boolean;
  publicPaymentsEnabled: boolean;
  receiptNotifyEmail: boolean;
  receiptNotifyWhatsApp: boolean;
}

/**
 * Resolve payment gateway credentials for an organization.
 * Per-org keys (Organization.paymentGateway, encrypted at rest) take priority;
 * otherwise platform-level env keys for the same provider are used.
 */
export async function resolveGatewayCredentials(organizationId: string): Promise<ResolvedGateway> {
  // Only use `+` overrides here: mixing `+paymentGateway.keySecret` with plain
  // inclusions (e.g. 'paymentGateway currency') causes a MongoDB path collision.
  const org = await Organization.findById(organizationId)
    .select('+paymentGateway.keySecret +paymentGateway.webhookSecret')
    .lean();

  const pg: any = (org as any)?.paymentGateway || {};
  const provider: GatewayProvider = pg.provider === 'stripe' ? 'stripe' : 'razorpay';

  let keyId = pg.keyId?.trim() || '';
  let keySecret = decryptSecret(pg.keySecret?.trim() || '');
  const webhookSecret = decryptSecret(pg.webhookSecret?.trim() || '');

  // Platform env fallback (matching provider only)
  if (!keySecret) {
    if (provider === 'razorpay' && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
      keyId = process.env.RAZORPAY_KEY_ID;
      keySecret = process.env.RAZORPAY_KEY_SECRET;
    } else if (provider === 'stripe' && process.env.STRIPE_SECRET_KEY) {
      keyId = keyId || process.env.STRIPE_PUBLISHABLE_KEY || '';
      keySecret = process.env.STRIPE_SECRET_KEY;
    }
  }

  // Razorpay needs both key id + secret; Stripe Checkout only needs the secret key.
  const hasCredentials = provider === 'razorpay' ? Boolean(keyId && keySecret) : Boolean(keySecret);

  return {
    credentials: hasCredentials ? { provider, keyId, keySecret, webhookSecret: webhookSecret || undefined } : null,
    provider,
    enabled: Boolean(pg.enabled),
    publicPaymentsEnabled: Boolean(pg.enabled && pg.publicPaymentsEnabled),
    receiptNotifyEmail: pg.receiptNotifyEmail !== false,
    receiptNotifyWhatsApp: pg.receiptNotifyWhatsApp !== false,
  };
}

export function getRazorpayClient(credentials: GatewayCredentials): Razorpay {
  return new Razorpay({ key_id: credentials.keyId, key_secret: credentials.keySecret });
}

export function getStripeClient(credentials: GatewayCredentials): InstanceType<typeof Stripe> {
  return new Stripe(credentials.keySecret);
}

/**
 * Gateway amounts are in the currency's smallest unit (both Razorpay & Stripe).
 * Standard currencies ×100; three-decimal currencies (BHD/KWD/OMR) ×1000.
 */
export function toSmallestUnit(amount: number, currency: string): number {
  const threeDecimal = ['BHD', 'KWD', 'OMR'];
  const multiplier = threeDecimal.includes(currency.toUpperCase()) ? 1000 : 100;
  return Math.round(amount * multiplier);
}

// ─── Razorpay signature checks ───

export function verifyPaymentSignature(
  credentials: GatewayCredentials,
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  const expected = crypto
    .createHmac('sha256', credentials.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

export function verifyWebhookSignature(payload: string, signature: string, webhookSecret: string): boolean {
  const expected = crypto.createHmac('sha256', webhookSecret).update(payload).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

// ─── Automatic webhook registration ───

export interface WebhookSetupResult {
  configured: boolean;
  message: string;
}

/**
 * Register (or refresh) the payment webhook with the gateway so the org admin
 * only ever has to paste API keys — no dashboard configuration needed.
 * Requires PUBLIC_API_URL (the publicly reachable base URL of this API).
 */
export async function setupGatewayWebhook(organizationId: string): Promise<WebhookSetupResult> {
  const baseUrl = (process.env.PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return {
      configured: false,
      message: 'Webhook not registered: PUBLIC_API_URL is not set on the server. Payments still work via browser verification.',
    };
  }
  const webhookUrl = `${baseUrl}/api/payments/webhook`;

  const { credentials, provider } = await resolveGatewayCredentials(organizationId);
  if (!credentials) {
    return { configured: false, message: 'Webhook not registered: gateway keys are missing.' };
  }

  const org = await Organization.findById(organizationId).select('+paymentGateway.keySecret +paymentGateway.webhookSecret');
  if (!org) return { configured: false, message: 'Organization was not found.' };
  const pg: any = org.paymentGateway || {};

  try {
    if (provider === 'stripe') {
      const stripe = getStripeClient(credentials);
      // Remove the previous endpoint (its signing secret is only issued once).
      if (pg.webhookId) {
        await stripe.webhookEndpoints.del(pg.webhookId).catch(() => undefined);
      }
      const endpoint = await stripe.webhookEndpoints.create({
        url: webhookUrl,
        enabled_events: ['checkout.session.completed', 'checkout.session.async_payment_failed', 'checkout.session.expired'],
        description: 'Campus fee payments (auto-configured)',
      });
      pg.webhookId = endpoint.id;
      pg.webhookSecret = encryptSecret(endpoint.secret || '');
      pg.webhookConfigured = true;
    } else {
      // Razorpay: create/update via REST API with basic auth
      const secret = crypto.randomBytes(24).toString('hex');
      const auth = Buffer.from(`${credentials.keyId}:${credentials.keySecret}`).toString('base64');
      const body = JSON.stringify({
        url: webhookUrl,
        secret,
        events: { 'payment.captured': true, 'payment.failed': true },
      });
      const endpoint = pg.webhookId
        ? `https://api.razorpay.com/v1/webhooks/${pg.webhookId}`
        : 'https://api.razorpay.com/v1/webhooks';
      let response = await fetch(endpoint, {
        method: pg.webhookId ? 'PUT' : 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body,
      });
      // Stored webhook id may have been deleted on the dashboard — fall back to create.
      if (!response.ok && pg.webhookId) {
        response = await fetch('https://api.razorpay.com/v1/webhooks', {
          method: 'POST',
          headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
          body,
        });
      }
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Razorpay webhook API returned ${response.status}: ${detail.slice(0, 200)}`);
      }
      const data: any = await response.json();
      pg.webhookId = data.id || pg.webhookId;
      pg.webhookSecret = encryptSecret(secret);
      pg.webhookConfigured = true;
    }

    org.paymentGateway = pg;
    org.markModified('paymentGateway');
    await org.save();
    return { configured: true, message: 'Webhook registered with the gateway automatically.' };
  } catch (error: any) {
    console.error('Automatic webhook setup failed:', error?.message || error);
    return {
      configured: false,
      message: `Webhook auto-setup failed: ${error?.message || 'gateway error'}. Payments still work via browser verification.`,
    };
  }
}
