export interface ReceiptConfig {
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
}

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
  studentName: string;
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