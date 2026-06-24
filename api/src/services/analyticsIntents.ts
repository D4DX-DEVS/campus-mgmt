/**
 * analyticsIntents — whitelisted, safe aggregations for natural-language analytics.
 *
 * Shared by:
 *  - POST /api/ai/analytics  (Ask Your Data in AI Studio)
 *  - the Copilot agent's query_analytics tool
 *
 * The LLM only ever picks an intent + params; queries themselves are hardcoded.
 */
import { Student } from '../models/Student';
import { Attendance } from '../models/Attendance';
import { FeePayment } from '../models/FeePayment';
import { Expense } from '../models/Expense';
import { Income } from '../models/Income';
import { Admission } from '../models/Admission';

export type AnalyticsIntent =
  | { intent: 'fee_collection'; groupBy: 'month' | 'class' | 'method'; months?: number }
  | { intent: 'expenses'; groupBy: 'category' | 'month'; months?: number }
  | { intent: 'income'; groupBy: 'category' | 'month'; months?: number }
  | { intent: 'student_count'; groupBy: 'class' | 'gender' | 'status' }
  | { intent: 'attendance_rate'; months?: number }
  | { intent: 'admissions_pipeline' };

export const ANALYTICS_INTENTS = ['fee_collection', 'expenses', 'income', 'student_count', 'attendance_rate', 'admissions_pipeline'] as const;

export async function runAnalyticsIntent(spec: AnalyticsIntent, orgBranch: any): Promise<{ rows: any[]; title: string }> {
  const months = Math.min(Math.max(('months' in spec && spec.months) || 6, 1), 24);
  const since = new Date(); since.setMonth(since.getMonth() - months); since.setDate(1); since.setHours(0, 0, 0, 0);

  switch (spec.intent) {
    case 'fee_collection': {
      const groupKey = spec.groupBy === 'month'
        ? { $dateToString: { format: '%Y-%m', date: '$paymentDate' } }
        : spec.groupBy === 'class' ? '$className' : '$paymentMethod';
      const rows = await FeePayment.aggregate([
        { $match: { ...orgBranch, status: { $ne: 'cancelled' }, paymentDate: { $gte: since } } },
        { $group: { _id: groupKey, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
        { $limit: 50 },
      ]);
      return { rows, title: `Fee collection by ${spec.groupBy} (last ${months} months)` };
    }
    case 'expenses': {
      const groupKey = spec.groupBy === 'month' ? { $dateToString: { format: '%Y-%m', date: '$date' } } : '$category';
      const rows = await Expense.aggregate([
        { $match: { ...orgBranch, date: { $gte: since } } },
        { $group: { _id: groupKey, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
        { $limit: 50 },
      ]);
      return { rows, title: `Expenses by ${spec.groupBy} (last ${months} months)` };
    }
    case 'income': {
      const groupKey = spec.groupBy === 'month' ? { $dateToString: { format: '%Y-%m', date: '$date' } } : '$category';
      const rows = await Income.aggregate([
        { $match: { ...orgBranch, date: { $gte: since } } },
        { $group: { _id: groupKey, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
        { $limit: 50 },
      ]);
      return { rows, title: `Other income by ${spec.groupBy} (last ${months} months)` };
    }
    case 'student_count': {
      const groupKey = spec.groupBy === 'class' ? '$class' : spec.groupBy === 'gender' ? '$gender' : '$status';
      const rows = await Student.aggregate([
        { $match: { ...orgBranch } },
        { $group: { _id: groupKey, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 60 },
      ]);
      return { rows, title: `Student count by ${spec.groupBy}` };
    }
    case 'attendance_rate': {
      const rows = await Attendance.aggregate([
        { $match: { ...orgBranch, date: { $gte: since } } },
        { $unwind: '$records' },
        { $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
          present: { $sum: { $cond: [{ $eq: ['$records.status', 'present'] }, 1, 0] } },
          total: { $sum: 1 },
        } },
        { $project: { present: 1, total: 1, ratePct: { $round: [{ $multiply: [{ $divide: ['$present', '$total'] }, 100] }, 1] } } },
        { $sort: { _id: 1 } },
        { $limit: 24 },
      ]);
      return { rows, title: `Monthly attendance rate (last ${months} months)` };
    }
    case 'admissions_pipeline': {
      const rows = await Admission.aggregate([
        { $match: { ...orgBranch } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]);
      return { rows, title: 'Admissions pipeline by status' };
    }
  }
}
