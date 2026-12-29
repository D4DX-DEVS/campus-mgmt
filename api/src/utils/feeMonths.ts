/**
 * Fees are charged per month of an academic year: the same fee structure is due again each month.
 * These helpers decide which months a payment covers, so every screen agrees on what is still due.
 */
export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const currentFeeMonth = (date: Date = new Date()): string => MONTH_NAMES[date.getMonth()];

/** Month names from the start to the end of an academic year, in order. */
export const academicYearMonths = (year: { startDate: Date; endDate: Date }): string[] => {
  const end = new Date(year.endDate).getMonth();
  const months: string[] = [];
  for (let i = new Date(year.startDate).getMonth(); months.length < 12; i = (i + 1) % 12) {
    months.push(MONTH_NAMES[i]);
    if (i === end) break;
  }
  return months;
};

/** Months a payment covers. Older online payments have no month, so their payment date is used. */
const monthsOf = (payment: any): string[] => {
  if (payment.feeMonths?.length) return payment.feeMonths;
  return [payment.feeMonth || currentFeeMonth(new Date(payment.paymentDate))];
};

/** Fee structure id -> months already paid in the given academic year. */
export const paidMonthsByStructure = (payments: any[], academicYear: string): Map<string, Set<string>> => {
  const paid = new Map<string, Set<string>>();
  for (const payment of payments) {
    if (payment.status === 'cancelled') continue;
    if (payment.academicYear && payment.academicYear !== academicYear) continue;
    for (const item of payment.feeItems || []) {
      if (!item.feeStructureId) continue;
      const id = String(item.feeStructureId);
      if (!paid.has(id)) paid.set(id, new Set());
      monthsOf(payment).forEach((month) => paid.get(id)!.add(month));
    }
  }
  return paid;
};
