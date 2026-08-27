/**
 * Unit tests for outstanding-fee date helpers.
 * Overdue is derived: unpaid AND dueDate < today. There is no stored overdue status.
 */

import {
  classifyOutstandingStatus,
  lastDayOfFeeMonth,
  toDateKey,
} from '../utils/feeOutstanding';

describe('lastDayOfFeeMonth', () => {
  const ayStart = new Date(2026, 3, 1); // 1 April 2026

  it('uses the start year for months on or after the AY start month', () => {
    expect(toDateKey(lastDayOfFeeMonth('August', ayStart))).toBe('2026-08-31');
    expect(toDateKey(lastDayOfFeeMonth('April', ayStart))).toBe('2026-04-30');
  });

  it('rolls into the next calendar year for months before the AY start month', () => {
    expect(toDateKey(lastDayOfFeeMonth('January', ayStart))).toBe('2027-01-31');
    expect(toDateKey(lastDayOfFeeMonth('March', ayStart))).toBe('2027-03-31');
  });
});

describe('classifyOutstandingStatus', () => {
  const dueDate = new Date(2026, 7, 31); // 31 Aug 2026

  it('returns paid regardless of due date', () => {
    expect(classifyOutstandingStatus(true, dueDate, new Date(2026, 8, 10))).toBe('paid');
  });

  it('returns due when unpaid and dueDate is today or later', () => {
    expect(classifyOutstandingStatus(false, dueDate, new Date(2026, 7, 31))).toBe('due');
    expect(classifyOutstandingStatus(false, dueDate, new Date(2026, 7, 1))).toBe('due');
  });

  it('returns overdue when unpaid and dueDate is before today', () => {
    expect(classifyOutstandingStatus(false, dueDate, new Date(2026, 8, 1))).toBe('overdue');
  });
});
