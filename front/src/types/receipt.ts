export interface ReceiptConfig {
  _id?: string;
  id?: string;
  branchId?: string | { _id: string; name?: string; code?: string };
  isActive?: boolean;
  schoolName: string;
  address: string;
  phone: string;
  email: string;
  currency?: string;
  currencySymbol?: string;
  website?: string;
  logo?: string;
  principalName?: string;
  taxNumber?: string;
  registrationNumber?: string;
  footerText?: string;
  authorisedSignature?: string;
}

export interface CreateReceiptConfigData {
  branchId?: string;
  schoolName: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  logo?: string;
  taxNumber?: string;
  registrationNumber?: string;
  footerText?: string;
  isActive?: boolean;
}

export type UpdateReceiptConfigData = Partial<CreateReceiptConfigData>;

export interface PayrollReceiptData {
  receiptNo: string;
  staffName: string;
  employeeId?: string;
  designation?: string;
  department?: string;
  month: string;
  year: number;
  basicSalary: number;
  allowances: number;
  deductions: number;
  deductionDescription?: string;
  netSalary: number;
  paymentMethod: string;
  paymentDate: string;
  status: string;
  config: ReceiptConfig;
}

export interface ExpenseVoucherData {
  voucherNo: string;
  date: string;
  month?: string;
  year?: number;
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  approvedBy: string;
  remarks?: string;
  config: ReceiptConfig;
}

export interface ReceiptData {
  receiptNo: string;
  transactionId?: string;
  receiptType?: 'fee' | 'income';
  studentName: string;
  receivedFrom?: string;
  class: string;
  admissionNo: string;
  feeType?: string;
  feeItems?: Array<{ title: string; amount: number; feeType?: string; transportDistanceGroup?: string }>;
  amount?: number;
  totalAmount?: number;
  subtotalAmount?: number;
  discountAmount?: number;
  discountNote?: string;
  paymentMethod: string;
  paymentDate: string;
  remarks?: string;
  status?: 'paid' | 'partial' | 'pending' | 'cancelled';
  cancellationReason?: string;
  cancelledAt?: string;
  academicYear?: string;
  feeMonth?: string;
  feeMonths?: string[];
  monthsCount?: number;
  config: ReceiptConfig;
}

export interface InvoicePdfData {
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string;
  studentName: string;
  admissionNo: string;
  className: string;
  divisionName?: string;
  academicYear: string;
  feeMonth: string;
  lineItems: Array<{ title: string; feeType?: string; amount: number; transportDistanceGroup?: string }>;
  subtotal: number;
  discountAmount?: number;
  discountNote?: string;
  totalAmount: number;
  amountPaid?: number;
  balanceDue?: number;
  status: 'issued' | 'paid' | 'cancelled';
  notes?: string;
  config: ReceiptConfig;
}