import { randomBytes } from 'crypto';
import { FeePayment } from '../models/FeePayment';
import { Student } from '../models/Student';
import { Branch } from '../models/Branch';
import { Organization } from '../models/Organization';
import { User } from '../models/User';
import { ActivityLog } from '../models/ActivityLog';
import { Coupon } from '../models/Coupon';
import { IPaymentOrder } from '../models/PaymentOrder';
import { sendFeeReceiptEmail, sendFeeReceiptWhatsApp } from './notificationService';
import { resolveSettings } from './resolveSettings';
import { getNextNumber } from './sequence';
import { postToAccount } from './accountPosting';

const generateReference = (prefix: string) => {
  const suffix = randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}${Date.now()}${suffix}`;
};

const roundCurrency = (amount: number) => Number(amount.toFixed(3));

/**
 * Record a FeePayment from a verified online PaymentOrder.
 * Used by both the student-portal flow and the public-website flow.
 * Returns the created FeePayment document.
 */
export async function recordOnlineFeePayment(order: IPaymentOrder) {
  // An earlier attempt may have saved the receipt and then failed; use that one
  if (order.gatewayPaymentId) {
    const existing = await FeePayment.findOne({
      organizationId: order.organizationId,
      transactionId: order.gatewayPaymentId
    });
    if (existing) return existing;
  }

  const student = await Student.findById(order.studentId);
  if (!student) throw new Error('Student not found for payment order');

  // createdBy: prefer the student's linked portal user, else an org admin (system record)
  let createdBy = await User.findOne({ studentId: student._id }).select('_id name role').lean();
  if (!createdBy) {
    createdBy = await User.findOne({ organizationId: order.organizationId, role: 'org_admin', status: 'active' })
      .select('_id name role')
      .lean();
  }
  // A school may have no org admin yet; the money is already taken, so it must still be recorded
  if (!createdBy) {
    createdBy = await User.findOne({ role: 'platform_admin', status: 'active' }).select('_id name role').lean();
  }
  if (!createdBy) throw new Error('No user available to attribute the payment record');

  const subtotal = roundCurrency(order.subtotal);
  const discount = roundCurrency(Math.max(0, order.couponDiscount || 0));
  const totalAmount = roundCurrency(Math.max(0, order.totalAmount));

  const feePayment = new FeePayment({
    receiptNo: await getNextNumber('REC', student.branchId?.toString()),
    transactionId: order.gatewayPaymentId || generateReference('TXN'),
    studentId: student._id,
    studentName: student.name,
    classId: student.classId,
    className: (student as any).class,
    feeItems: order.feeItems,
    totalAmount,
    discountAmount: discount > 0 ? discount : undefined,
    discountNote: order.couponCode ? `Coupon: ${order.couponCode}` : undefined,
    paymentDate: new Date(),
    paymentMethod: 'online',
    status: 'paid',
    remarks: order.source === 'public' ? 'Paid online via website' : 'Paid online via student portal',
    academicYear: order.academicYear,
    feeMonth: order.feeMonth,
    organizationId: order.organizationId,
    branchId: order.branchId,
    createdBy: createdBy._id
  });

  await feePayment.save();
  await postToAccount({
    referenceType: 'fee_payment',
    record: feePayment,
    transactionType: 'credit',
    amount: feePayment.totalAmount || 0,
    paymentMethod: feePayment.paymentMethod,
    date: feePayment.paymentDate,
    referenceNo: feePayment.receiptNo,
    description: `Fee: ${feePayment.studentName}`,
    createdBy: createdBy._id
  });

  // Consume the coupon (best effort — after payment is locked in)
  if (order.couponCode) {
    await Coupon.updateOne(
      { organizationId: order.organizationId, code: order.couponCode },
      { $inc: { usedCount: 1 } }
    ).catch(() => undefined);
  }

  const [branch, org] = await Promise.all([
    Branch.findById(order.branchId).lean(),
    Organization.findById(order.organizationId).lean()
  ]);

  if (org) {
    const settings = resolveSettings(org, branch);
    const notificationData = {
      receiptNo: feePayment.receiptNo,
      studentName: student.name,
      class: (student as any).class,
      feeItems: feePayment.feeItems || [],
      totalAmount: feePayment.totalAmount || 0,
      discountAmount: (feePayment as any).discountAmount || 0,
      paymentDate: feePayment.paymentDate,
      paymentMethod: feePayment.paymentMethod,
      institutionName: settings.name,
      guardianEmail: (student as any).guardianEmail,
      guardianPhone: (student as any).guardianPhone || '',
      currency: settings.currency,
      currencySymbol: settings.currencySymbol || settings.currency,
    };
    // Channels are controlled per-org from Payment Gateway settings.
    const pg: any = (org as any).paymentGateway || {};
    const sends: Promise<unknown>[] = [];
    if (pg.receiptNotifyEmail !== false) sends.push(sendFeeReceiptEmail(notificationData));
    if (pg.receiptNotifyWhatsApp !== false) sends.push(sendFeeReceiptWhatsApp(notificationData));
    if (sends.length > 0) {
      Promise.all(sends).catch((error) => console.error('Online payment notification error:', error));
    }
  }

  await ActivityLog.create({
    userId: createdBy._id,
    userName: (createdBy as any).name,
    userRole: (createdBy as any).role,
    action: 'CREATE',
    module: 'Fees',
    details: `Online fee payment received: ${feePayment.receiptNo} - ${student.name} - ${totalAmount.toFixed(3)} via ${order.gateway === 'stripe' ? 'Stripe' : 'Razorpay'} (${order.gatewayPaymentId || 'n/a'})${order.couponCode ? ` | Coupon ${order.couponCode} (-${discount.toFixed(3)})` : ''}`,
    branchId: order.branchId
  }).catch(() => undefined);

  return feePayment;
}
