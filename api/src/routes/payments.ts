import express from 'express';
import { Types } from 'mongoose';
import { authenticate, checkPermission } from '../middleware/auth';
import { AuthenticatedRequest } from '../types';
import { Student } from '../models/Student';
import { FeeStructure } from '../models/FeeStructure';
import { FeePayment } from '../models/FeePayment';
import { AcademicYear } from '../models/AcademicYear';
import { PaymentOrder, IPaymentOrder } from '../models/PaymentOrder';
import { Coupon, evaluateCoupon } from '../models/Coupon';
import { Organization } from '../models/Organization';
import {
  resolveGatewayCredentials,
  getRazorpayClient,
  getStripeClient,
  toSmallestUnit,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from '../services/paymentGateway';
import { recordOnlineFeePayment } from '../utils/onlineFeeRecorder';
import { getOrgBranchFilter } from '../utils/orgFilter';
import { academicYearMonths, currentFeeMonth, paidMonthsByStructure } from '../utils/feeMonths';
import { isTransportFeeDue } from '../utils/transportFees';

const router = express.Router();

const roundCurrency = (amount: number) => Number(amount.toFixed(3));

/**
 * Build a validated order draft for a student + selected fee structures.
 * Shared by the portal and public checkout flows.
 */
export async function buildOrderDraft(params: {
  student: any;
  feeStructureIds: string[];
  feeMonth?: string;
  couponCode?: string;
}) {
  const { student, feeStructureIds, couponCode } = params;
  const feeMonth = params.feeMonth || currentFeeMonth();

  if (!Array.isArray(feeStructureIds) || feeStructureIds.length === 0) {
    return { error: 'Please select at least one fee to pay.' } as const;
  }

  const currentAY = await AcademicYear.findOne({
    organizationId: student.organizationId,
    branchId: student.branchId,
    isCurrent: true,
  }).lean();

  if (currentAY && !academicYearMonths(currentAY).includes(feeMonth)) {
    return { error: `${feeMonth} is not part of the ${currentAY.name} academic year.` } as const;
  }

  const structures = await FeeStructure.find({
    _id: { $in: feeStructureIds.filter((id) => Types.ObjectId.isValid(id)) },
    organizationId: student.organizationId,
    branchId: student.branchId,
    isActive: true,
  }).lean();

  if (structures.length === 0) {
    return { error: 'The selected fees were not found.' } as const;
  }

  // Reject structures that don't apply to this student's class or transport
  const inapplicable = structures.find(
    (fs: any) => (!fs.isCommon && fs.classId && fs.classId.toString() !== student.classId?.toString()) || !isTransportFeeDue(fs, student)
  );
  if (inapplicable) {
    return { error: `"${(inapplicable as any).title}" does not apply to this student.` } as const;
  }

  // Duplicate check, including payments that covered several months at once
  const academicYear = currentAY?.name || '';
  const previousPayments = await FeePayment.find({
    studentId: student._id,
    status: { $ne: 'cancelled' },
  }).lean();
  const paidMonths = paidMonthsByStructure(previousPayments, academicYear, structures);
  if (structures.some((s: any) => paidMonths.get(String(s._id))?.has(feeMonth))) {
    return { error: `One or more selected fees are already paid for ${feeMonth}.` } as const;
  }

  const feeItems = structures.map((fs: any) => ({
    feeStructureId: fs._id,
    title: fs.title,
    feeType: fs.feeTypeName,
    amount: fs.amount,
    frequency: fs.frequency,
  }));
  const subtotal = roundCurrency(feeItems.reduce((sum, item) => sum + item.amount, 0));

  // Coupon
  let couponDiscount = 0;
  let appliedCoupon: string | undefined;
  if (couponCode?.trim()) {
    const coupon = await Coupon.findOne({
      organizationId: student.organizationId,
      code: couponCode.trim().toUpperCase(),
      $or: [{ branchId: { $exists: false } }, { branchId: null }, { branchId: student.branchId }],
    });
    if (!coupon) return { error: 'Invalid coupon code.' } as const;

    const studentUsageCount = await PaymentOrder.countDocuments({
      studentId: student._id,
      couponCode: coupon.code,
      status: 'paid',
    });
    const evaluation = evaluateCoupon(coupon, {
      subtotal,
      feeItems,
      classId: student.classId?.toString(),
      studentUsageCount,
    });
    if (!evaluation.valid) return { error: evaluation.reason || 'This coupon cannot be applied.' } as const;
    couponDiscount = evaluation.discount;
    appliedCoupon = coupon.code;
  }

  const totalAmount = roundCurrency(Math.max(0, subtotal - couponDiscount));
  if (totalAmount <= 0) {
    return { error: 'Payable amount must be greater than zero.' } as const;
  }

  return {
    feeItems,
    subtotal,
    couponDiscount,
    couponCode: appliedCoupon,
    totalAmount,
    academicYear,
    feeMonth,
  } as const;
}

/** Create the gateway order (Razorpay order / Stripe Checkout session) + local PaymentOrder. */
export async function createGatewayOrder(params: {
  student: any;
  draft: Exclude<Awaited<ReturnType<typeof buildOrderDraft>>, { error: string }>;
  source: 'portal' | 'public';
  payer?: { name?: string; email?: string; phone?: string };
  returnUrl?: string; // page to come back to after Stripe Checkout
}) {
  const { student, draft, source, payer } = params;

  const { credentials, provider, enabled, publicPaymentsEnabled } = await resolveGatewayCredentials(
    student.organizationId.toString()
  );
  if (!enabled || !credentials) {
    return { error: 'Online payments are not enabled for this institution.' } as const;
  }
  if (source === 'public' && !publicPaymentsEnabled) {
    return { error: 'Website payments are not enabled for this institution.' } as const;
  }

  const org = await Organization.findById(student.organizationId).select('currency name').lean();
  const currency = ((org as any)?.currency || 'INR').toUpperCase();

  let gatewayOrderId = '';
  let checkoutUrl: string | undefined;

  if (provider === 'stripe') {
    const rawReturnUrl = (params.returnUrl || '').trim();
    if (!/^https?:\/\//i.test(rawReturnUrl)) {
      return { error: 'A return URL is required to start the card payment.' } as const;
    }
    const sep = rawReturnUrl.includes('?') ? '&' : '?';
    const stripe = getStripeClient(credentials);
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: currency.toLowerCase(),
            unit_amount: toSmallestUnit(draft.totalAmount, currency),
            product_data: {
              name: `Fee payment — ${student.name}`,
              description: draft.feeItems.map((item) => item.title).join(', ').slice(0, 500) || undefined,
            },
          },
        },
      ],
      customer_email: payer?.email || undefined,
      success_url: `${rawReturnUrl}${sep}pay_session={CHECKOUT_SESSION_ID}`,
      cancel_url: `${rawReturnUrl}${sep}pay_cancelled=1`,
      metadata: {
        studentId: student._id.toString(),
        organizationId: student.organizationId.toString(),
        source,
      },
    });
    gatewayOrderId = session.id;
    checkoutUrl = session.url || undefined;
  } else {
    const client = getRazorpayClient(credentials);
    const rzpOrder = await client.orders.create({
      amount: toSmallestUnit(draft.totalAmount, currency),
      currency,
      receipt: `fee_${student._id.toString().slice(-8)}_${Date.now()}`,
      notes: {
        studentId: student._id.toString(),
        organizationId: student.organizationId.toString(),
        source,
      },
    });
    gatewayOrderId = rzpOrder.id;
  }

  const order = await PaymentOrder.create({
    organizationId: student.organizationId,
    branchId: student.branchId,
    studentId: student._id,
    studentName: student.name,
    source,
    gateway: provider,
    gatewayOrderId,
    currency,
    subtotal: draft.subtotal,
    couponCode: draft.couponCode,
    couponDiscount: draft.couponDiscount,
    totalAmount: draft.totalAmount,
    feeItems: draft.feeItems,
    academicYear: draft.academicYear,
    feeMonth: draft.feeMonth,
    payerName: payer?.name,
    payerEmail: payer?.email,
    payerPhone: payer?.phone,
    status: 'created',
  });

  return {
    provider,
    orderId: order._id,
    gatewayOrderId,
    checkoutUrl,
    keyId: credentials.keyId,
    amount: toSmallestUnit(draft.totalAmount, currency),
    currency,
    displayAmount: draft.totalAmount,
    subtotal: draft.subtotal,
    couponDiscount: draft.couponDiscount,
    couponCode: draft.couponCode,
  } as const;
}

/**
 * Mark a verified order as paid and create its receipt exactly once.
 * The browser and the gateway webhook often arrive together, so the order is claimed atomically first.
 * If creating the receipt fails, the claim is released and the next call (or webhook retry) tries again.
 */
async function recordPaidOrder(order: IPaymentOrder): Promise<{ order: IPaymentOrder; feePayment?: any }> {
  const staleClaim = new Date(Date.now() - 2 * 60 * 1000);
  const claimed = await PaymentOrder.findOneAndUpdate(
    {
      _id: order._id,
      feePaymentId: null,
      $or: [{ recordingAt: null }, { recordingAt: { $lt: staleClaim } }],
    },
    {
      $set: {
        status: 'paid',
        recordingAt: new Date(),
        ...(order.gatewayPaymentId && { gatewayPaymentId: order.gatewayPaymentId }),
        ...(order.gatewaySignature && { gatewaySignature: order.gatewaySignature }),
      },
    },
    { new: true }
  );
  if (!claimed) {
    const current = (await PaymentOrder.findById(order._id)) || order;
    return { order: current, feePayment: await findReceipt(current) };
  }

  try {
    const feePayment = await recordOnlineFeePayment(claimed);
    claimed.feePaymentId = feePayment._id as any;
    await claimed.save();
    return { order: claimed, feePayment };
  } catch (error) {
    await PaymentOrder.updateOne({ _id: claimed._id }, { $unset: { recordingAt: 1 } });
    throw error;
  }
}

const findReceipt = async (order: IPaymentOrder) =>
  order.feePaymentId ? FeePayment.findById(order.feePaymentId) : undefined;

/** Verify the payment with the gateway and record the FeePayment. Shared by portal/public flows. */
export async function verifyAndRecord(params: {
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  gatewaySignature?: string;
}): Promise<
  | { error: string; status: number }
  | { order: IPaymentOrder; feePayment?: any }
> {
  const order = await PaymentOrder.findOne({ gatewayOrderId: params.gatewayOrderId });
  if (!order) return { error: 'Payment order was not found.', status: 404 } as const;
  if (order.feePaymentId) {
    return { order, feePayment: await findReceipt(order) };
  }

  const { credentials } = await resolveGatewayCredentials(order.organizationId.toString());
  if (!credentials) return { error: 'Payment gateway is not configured.', status: 500 } as const;

  if (order.gateway === 'stripe') {
    // Source of truth: ask Stripe whether the Checkout session is paid.
    const stripe = getStripeClient(credentials);
    const session = await stripe.checkout.sessions.retrieve(params.gatewayOrderId);
    if (session.payment_status !== 'paid') {
      return { error: 'The payment has not been completed yet.', status: 400 } as const;
    }
    order.gatewayPaymentId = typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
  } else {
    if (!params.gatewayPaymentId || !params.gatewaySignature) {
      return { error: 'Missing payment verification details.', status: 400 } as const;
    }
    const valid = verifyPaymentSignature(
      credentials,
      params.gatewayOrderId,
      params.gatewayPaymentId,
      params.gatewaySignature
    );
    if (!valid) {
      await PaymentOrder.updateOne(
        { _id: order._id, status: 'created' },
        { status: 'failed', failureReason: 'Signature verification failed' }
      );
      return { error: 'Payment verification failed. If money was deducted it will be refunded.', status: 400 } as const;
    }
    order.gatewayPaymentId = params.gatewayPaymentId;
    order.gatewaySignature = params.gatewaySignature;
  }

  return recordPaidOrder(order);
}

// ════════════════════════════ WEBHOOK (no auth) ════════════════════════════
// Mounted with express.raw in server.ts so the signature covers the raw body.
// Handles BOTH Razorpay and Stripe events — the provider is detected from headers.

/** Resolve the per-org webhook secret for the order's organization (env fallback). */
async function resolveWebhookSecret(orgId: string, provider: 'razorpay' | 'stripe'): Promise<string> {
  const { credentials } = await resolveGatewayCredentials(orgId);
  if (credentials?.webhookSecret) return credentials.webhookSecret;
  if (provider === 'stripe') return process.env.STRIPE_WEBHOOK_SECRET || '';
  return process.env.RAZORPAY_WEBHOOK_SECRET || '';
}

async function markOrderPaidFromWebhook(order: IPaymentOrder, gatewayPaymentId?: string) {
  if (gatewayPaymentId) order.gatewayPaymentId = gatewayPaymentId;
  await recordPaidOrder(order);
}

router.post('/webhook', async (req, res) => {
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
    const stripeSignature = req.header('stripe-signature');

    if (stripeSignature) {
      // ── Stripe ── parse (unverified) to find the order, then verify with that org's secret.
      const parsed = JSON.parse(rawBody);
      const object = parsed?.data?.object || {};
      const sessionId: string = object.id || '';
      if (!sessionId) return res.status(400).json({ success: false, message: 'Unrecognised event payload' });

      const order = await PaymentOrder.findOne({ gatewayOrderId: sessionId });
      if (!order) return res.json({ success: true });

      const secret = await resolveWebhookSecret(order.organizationId.toString(), 'stripe');
      if (!secret) return res.status(503).json({ success: false, message: 'Webhook not configured' });

      const { credentials } = await resolveGatewayCredentials(order.organizationId.toString());
      if (!credentials) return res.status(503).json({ success: false, message: 'Gateway not configured' });
      const stripe = getStripeClient(credentials);

      let event;
      try {
        event = stripe.webhooks.constructEvent(rawBody, stripeSignature, secret);
      } catch {
        return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
      }

      if (event.type === 'checkout.session.completed') {
        const session: any = event.data.object;
        if (session.payment_status === 'paid') {
          const paymentIntent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
          await markOrderPaidFromWebhook(order, paymentIntent);
        }
      } else if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
        await PaymentOrder.updateOne(
          { gatewayOrderId: sessionId, status: 'created' },
          { status: event.type === 'checkout.session.expired' ? 'expired' : 'failed', failureReason: event.type }
        );
      }
      return res.json({ success: true });
    }

    // ── Razorpay ──
    const signature = req.header('x-razorpay-signature') || '';
    const event = JSON.parse(rawBody);
    const payment = event.payload?.payment?.entity;
    if (!payment?.order_id) return res.json({ success: true });

    const order = await PaymentOrder.findOne({ gatewayOrderId: payment.order_id });
    if (!order) return res.json({ success: true });

    const secret = await resolveWebhookSecret(order.organizationId.toString(), 'razorpay');
    if (!secret) return res.status(503).json({ success: false, message: 'Webhook not configured' });
    if (!verifyWebhookSignature(rawBody, signature, secret)) {
      return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
    }

    if (event.event === 'payment.captured') {
      await markOrderPaidFromWebhook(order, payment.id);
    } else if (event.event === 'payment.failed') {
      await PaymentOrder.updateOne(
        { gatewayOrderId: payment.order_id, status: 'created' },
        { status: 'failed', failureReason: payment.error_description || 'Payment failed' }
      );
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Payment webhook error:', error);
    res.status(500).json({ success: false });
  }
});

// ═══════════════════════ AUTHENTICATED ROUTES ═══════════════════════
router.use(authenticate);

// ─── GET /config — is online payment available for my org? ───
router.get('/config', async (req: AuthenticatedRequest, res) => {
  const orgId = req.user!.organizationId?.toString();
  if (!orgId) {
    return res.json({ success: true, data: { enabled: false, keyId: null, provider: 'razorpay' } });
  }
  const { credentials, enabled, provider } = await resolveGatewayCredentials(orgId);
  res.json({
    success: true,
    data: {
      enabled: Boolean(enabled && credentials),
      keyId: enabled && credentials ? credentials.keyId : null,
      provider,
    },
  });
});

/** Resolve the student for portal payment routes (student pays own fees). */
async function resolvePortalStudent(req: AuthenticatedRequest) {
  if (req.user!.role !== 'student' || !req.user!.studentId) return null;
  return Student.findById(req.user!.studentId).lean();
}

// ─── POST /coupon/validate — preview a coupon before paying ───
router.post('/coupon/validate', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolvePortalStudent(req);
    if (!student) {
      return res.status(403).json({ success: false, message: 'Only students can validate coupons here.' });
    }
    const draft = await buildOrderDraft({
      student,
      feeStructureIds: req.body.feeStructureIds || [],
      feeMonth: req.body.feeMonth,
      couponCode: req.body.couponCode,
    });
    if ('error' in draft) return res.status(400).json({ success: false, message: draft.error });
    res.json({
      success: true,
      data: {
        subtotal: draft.subtotal,
        couponDiscount: draft.couponDiscount,
        totalAmount: draft.totalAmount,
        couponCode: draft.couponCode,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /create-order — student creates a payment order ───
router.post('/create-order', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolvePortalStudent(req);
    if (!student) {
      return res.status(403).json({ success: false, message: 'Only students can pay fees online.' });
    }

    const draft = await buildOrderDraft({
      student,
      feeStructureIds: req.body.feeStructureIds || [],
      feeMonth: req.body.feeMonth,
      couponCode: req.body.couponCode,
    });
    if ('error' in draft) return res.status(400).json({ success: false, message: draft.error });

    const result = await createGatewayOrder({
      student,
      draft,
      source: 'portal',
      payer: { name: req.user!.name, email: (req.user as any).email },
      returnUrl: req.body.returnUrl,
    });
    if ('error' in result) return res.status(400).json({ success: false, message: result.error });

    res.status(201).json({ success: true, data: result });
  } catch (error: any) {
    console.error('Create payment order error:', error);
    res.status(500).json({ success: false, message: 'Could not start the payment. Please try again.' });
  }
});

// ─── POST /verify — student confirms payment after checkout ───
router.post('/verify', async (req: AuthenticatedRequest, res) => {
  try {
    const { gatewayOrderId, gatewayPaymentId, gatewaySignature } = req.body;
    if (!gatewayOrderId) {
      return res.status(400).json({ success: false, message: 'Missing payment verification details.' });
    }

    const result = await verifyAndRecord({ gatewayOrderId, gatewayPaymentId, gatewaySignature });
    if ('error' in result) {
      return res.status(result.status).json({ success: false, message: result.error });
    }

    res.json({
      success: true,
      message: 'Payment successful',
      data: {
        receiptNo: (result as any).feePayment?.receiptNo,
        feePaymentId: result.order.feePaymentId,
        totalAmount: result.order.totalAmount,
      },
    });
  } catch (error: any) {
    console.error('Verify payment error:', error);
    res.status(500).json({ success: false, message: 'Payment verification failed. Please contact the office.' });
  }
});

// ─── GET /orders — admin: list online payment orders ───
router.get('/orders', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = getOrgBranchFilter(req);
    if (req.query.status) filter.status = req.query.status;

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, parseInt(req.query.limit as string) || 25);

    const [orders, total] = await Promise.all([
      PaymentOrder.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      PaymentOrder.countDocuments(filter),
    ]);

    res.json({ success: true, data: orders, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
