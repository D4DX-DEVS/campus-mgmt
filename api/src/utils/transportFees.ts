const isTransportFee = (fee: any): boolean =>
  !!fee.transportDistanceGroup || /transport/i.test(fee.feeTypeName || fee.feeType || '');

/**
 * Transport fees are owed only by students on school transport. A fee set up for one distance group
 * is owed only by students in that group. Every other fee is unaffected.
 */
export const isTransportFeeDue = (fee: any, student: any): boolean =>
  !isTransportFee(fee)
  || (student.transport === 'school'
    && (!fee.transportDistanceGroup || fee.transportDistanceGroup === student.transportDistanceGroup));

/** The transport a student had on a past date, for working out an earlier year's fees. */
export const transportOn = (student: any, date: Date): any =>
  (student.transportHistory || []).find((entry: any) => new Date(entry.effectiveTo) >= date) || student;
