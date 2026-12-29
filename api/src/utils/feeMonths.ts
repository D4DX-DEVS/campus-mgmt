/**
 * A monthly fee is due again each month of the academic year, a yearly fee once a year, and a
 * one-time fee once ever. These helpers decide which months are settled, so every screen agrees
 * on what is still due.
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

export const isMonthly = (fee: any): boolean => !fee.frequency || fee.frequency === 'monthly';

/** Year a name such as "2026-27", "2026 - 2027" or "2026" starts in. */
const startYearOf = (name?: string): string => String(name || '').match(/\d{4}/)?.[0] || '';

/** Fee structures and academic years are named by hand, so "2026" and "2026-27" mean the same year. */
export const isSameAcademicYear = (a?: string, b?: string): boolean =>
  a === b || (!!startYearOf(a) && startYearOf(a) === startYearOf(b));

const titleKey = (title?: string): string => String(title || '').trim().toLowerCase();

/** Total for the given items when a payment covers several months: only monthly items repeat. */
export const feeItemsTotal = (feeItems: any[], monthCount: number): number =>
  feeItems.reduce((sum, item) => sum + (item.amount || 0) * (isMonthly(item) ? monthCount : 1), 0);

/**
 * Fee structure id -> months already paid in the given academic year.
 * Pass the structures being checked so that a paid yearly or one-time fee counts as paid for every
 * month. A one-time fee is matched by title too, because each year has its own fee structures.
 */
export const paidMonthsByStructure = (payments: any[], academicYear: string, structures: any[] = []): Map<string, Set<string>> => {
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
  for (const structure of structures) {
    if (isMonthly(structure)) continue;
    const id = String(structure._id);
    const settled = structure.frequency === 'one_time'
      ? payments.some((payment) => payment.status !== 'cancelled' && (payment.feeItems || []).some((item: any) =>
          String(item.feeStructureId) === id || titleKey(item.title) === titleKey(structure.title)))
      : paid.has(id);
    if (settled) paid.set(id, new Set(MONTH_NAMES));
  }
  return paid;
};
