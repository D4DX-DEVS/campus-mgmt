import { Invoice } from '../models/Invoice';
import { FeePayment } from '../models/FeePayment';

const roundCurrency = (amount: number) => Number((amount || 0).toFixed(3));

export interface InvoicePaymentInput {
  invoiceId?: string;
  studentId: string;
  academicYear?: string;
  feeMonth?: string;
  feeMonths?: string[];
  feeItems: Array<{ feeStructureId?: string; amount?: number }>;
  discountAmount?: number;
  totalAmount: number;
}

/**
 * Validates a payment that is being linked to an issued invoice.
 * Does NOT replace duplicate-payment (409) checks — callers must run those first.
 * V1 allows full settlement only.
 */
export const validateInvoiceLinkedPayment = async (input: InvoicePaymentInput) => {
  if (!input.invoiceId) return { invoice: null as any };

  const invoice = await Invoice.findById(input.invoiceId);
  if (!invoice) {
    return { error: { status: 404, message: 'Invoice was not found.' } };
  }

  if (invoice.status === 'cancelled') {
    return { error: { status: 400, message: 'Cannot record payment against a cancelled invoice.' } };
  }

  if (invoice.status === 'paid') {
    return { error: { status: 409, message: 'This invoice is already paid.' } };
  }

  if (invoice.studentId.toString() !== String(input.studentId)) {
    return { error: { status: 400, message: 'Invoice does not belong to the selected student.' } };
  }

  if (input.academicYear && invoice.academicYear !== input.academicYear) {
    return { error: { status: 400, message: 'Payment academic year must match the invoice.' } };
  }

  if (input.feeMonth && invoice.feeMonth !== input.feeMonth) {
    return { error: { status: 400, message: 'Payment fee month must match the invoice.' } };
  }

  if (input.feeMonths && input.feeMonths.length > 1) {
    return {
      error: {
        status: 400,
        message: 'Advance (multi-month) payment cannot be linked to an invoice. Settle the invoice for a single month.',
      },
    };
  }

  const invoiceIds = (invoice.lineItems || [])
    .map((item) => item.feeStructureId?.toString())
    .filter(Boolean)
    .sort();
  const paymentIds = (input.feeItems || [])
    .map((item) => item.feeStructureId?.toString())
    .filter(Boolean)
    .sort();

  if (invoiceIds.length !== paymentIds.length || invoiceIds.some((id, index) => id !== paymentIds[index])) {
    return {
      error: {
        status: 400,
        message: 'Payment fee items must match the invoice line items exactly.',
      },
    };
  }

  for (const line of invoice.lineItems) {
    const paymentItem = input.feeItems.find(
      (item) => item.feeStructureId?.toString() === line.feeStructureId.toString()
    );
    if (roundCurrency(paymentItem?.amount || 0) !== roundCurrency(line.amount)) {
      return {
        error: {
          status: 400,
          message: `Payment amount for "${line.title}" must match the invoiced amount.`,
        },
      };
    }
  }

  const paymentDiscount = roundCurrency(Math.max(0, input.discountAmount || 0));
  const invoiceDiscount = roundCurrency(invoice.discountAmount || 0);
  if (paymentDiscount !== invoiceDiscount) {
    return {
      error: {
        status: 400,
        message: 'Payment concession must match the invoice discount. Partial settlement is not supported.',
      },
    };
  }

  if (roundCurrency(input.totalAmount) !== roundCurrency(invoice.totalAmount)) {
    return {
      error: {
        status: 400,
        message: `Invoice must be settled in full (${invoice.totalAmount}). Partial payments are not supported.`,
      },
    };
  }

  return { invoice };
};

export const markInvoicePaid = async (invoiceId: string) => {
  await Invoice.findOneAndUpdate(
    { _id: invoiceId, status: 'issued' },
    { $set: { status: 'paid' } }
  );
};

export const reopenInvoiceAfterPaymentCancel = async (invoiceId?: string | null) => {
  if (!invoiceId) return;
  await Invoice.findOneAndUpdate(
    { _id: invoiceId, status: 'paid' },
    { $set: { status: 'issued' } }
  );
};

export const sumValidInvoicePayments = async (invoiceId: string, invoiceTotal: number) => {
  const payments = await FeePayment.find({
    invoiceId,
    status: { $ne: 'cancelled' },
  }).select('totalAmount receiptNo paymentDate paymentMethod').lean();

  const amountPaid = roundCurrency(
    payments.reduce((sum, payment: any) => sum + (payment.totalAmount || 0), 0)
  );
  const balanceDue = roundCurrency(Math.max(0, (invoiceTotal || 0) - amountPaid));
  return { amountPaid, balanceDue, payments };
};
