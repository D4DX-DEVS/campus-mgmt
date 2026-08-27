import { Counter } from '../models/Counter';
import { Branch } from '../models/Branch';

/**
 * Returns the fiscal-year label (April–March) for a date, e.g. "26-27".
 */
export const fiscalYearLabel = (date: Date = new Date()): string => {
  const startYear = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  const yy = (y: number) => String(y % 100).padStart(2, '0');
  return `${yy(startYear)}-${yy(startYear + 1)}`;
};

/**
 * Atomically generates the next sequential document number for a series
 * (per branch, per fiscal year). Format: <PREFIX>/<BRANCHCODE>/<FY>/<00001>
 * Branch code keeps numbers globally unique (receiptNo/voucherNo indexes are global).
 */
export const getNextNumber = async (
  series: 'REC' | 'INC' | 'VCH' | 'INV',
  branchId: string | undefined | null,
  date: Date = new Date()
): Promise<string> => {
  const fy = fiscalYearLabel(date);
  const branch = branchId ? await Branch.findById(branchId).select('code').lean() : null;
  const branchCode = (branch as any)?.code || 'GEN';
  const key = `${series}:${branchId || 'global'}:${fy}`;

  const counter = await Counter.findOneAndUpdate(
    { key },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true }
  );

  return `${series}/${branchCode}/${fy}/${String(counter.sequence).padStart(5, '0')}`;
};
