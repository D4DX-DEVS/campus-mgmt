import { AcademicYear } from '../models/AcademicYear';
import { FeePayment } from '../models/FeePayment';
import { FeeStructure } from '../models/FeeStructure';
import { Invoice } from '../models/Invoice';
import { Student } from '../models/Student';

export const FEE_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export type FeeMonthName = typeof FEE_MONTH_NAMES[number];
export type OutstandingStatus = 'due' | 'overdue' | 'paid';

export interface OutstandingRow {
  studentId: string;
  studentName: string;
  admissionNo: string;
  classId?: string;
  className: string;
  divisionName?: string;
  academicYear: string;
  feeMonth: string;
  feeStructureId: string;
  title: string;
  feeType: string;
  totalFee: number;
  amountPaid: number;
  amountDue: number;
  /**
   * Derived as the last calendar day of the fee month within the academic year.
   * Overdue = unpaid AND this date is before today (local date, not a stored status).
   */
  dueDate: string;
  status: OutstandingStatus;
  invoiceId?: string;
  invoiceNo?: string;
  invoiceStatus?: string;
}

export interface OutstandingSummary {
  totalOutstanding: number;
  studentsWithDue: number;
  overdueStudents: number;
  dueThisMonth: number;
}

const roundCurrency = (amount: number) => Number((amount || 0).toFixed(3));

export const isFeeMonthName = (value: string): value is FeeMonthName =>
  (FEE_MONTH_NAMES as readonly string[]).includes(value);

export const toDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Last calendar day of `feeMonth` in the academic year that starts on `startDate`.
 * Example: AY starting April 2026 → August due date is 2026-08-31; January is 2027-01-31.
 */
export const lastDayOfFeeMonth = (feeMonth: string, academicYearStart: Date): Date => {
  const monthIdx = FEE_MONTH_NAMES.indexOf(feeMonth as FeeMonthName);
  if (monthIdx < 0) {
    throw new Error(`Invalid fee month: ${feeMonth}`);
  }
  const start = new Date(academicYearStart);
  const year = monthIdx >= start.getMonth() ? start.getFullYear() : start.getFullYear() + 1;
  return new Date(year, monthIdx + 1, 0);
};

export const classifyOutstandingStatus = (
  isPaid: boolean,
  dueDate: Date,
  today: Date = new Date()
): OutstandingStatus => {
  if (isPaid) return 'paid';
  return toDateKey(dueDate) < toDateKey(today) ? 'overdue' : 'due';
};

export const getApplicableFeeStructures = (
  feeStructures: any[],
  classId?: string | null
) => {
  const classIdStr = classId?.toString();
  return feeStructures.filter((structure: any) => {
    if (structure.isCommon) return true;
    return classIdStr && structure.classId?.toString() === classIdStr;
  });
};

export const buildPaidStructureMap = (payments: any[]) => {
  const paidByStudent = new Map<string, Set<string>>();
  for (const payment of payments) {
    const studentId = payment.studentId?.toString();
    if (!studentId) continue;
    if (!paidByStudent.has(studentId)) paidByStudent.set(studentId, new Set());
    const paidIds = paidByStudent.get(studentId)!;
    for (const item of payment.feeItems || []) {
      if (item.feeStructureId) {
        paidIds.add(item.feeStructureId.toString());
      }
    }
  }
  return paidByStudent;
};

export const resolveAcademicYearDoc = async (orgBranchFilter: any, academicYear?: string) => {
  if (academicYear) {
    return AcademicYear.findOne({ ...orgBranchFilter, name: academicYear }).lean();
  }
  return AcademicYear.findOne({ ...orgBranchFilter, isCurrent: true }).lean();
};

export const loadUnpaidStructuresForStudent = async ({
  orgBranchFilter,
  student,
  academicYear,
  feeMonth,
}: {
  orgBranchFilter: any;
  student: any;
  academicYear: string;
  feeMonth: string;
}) => {
  const classId = student.classId;
  const feeStructures = await FeeStructure.find({
    ...orgBranchFilter,
    academicYear,
    isActive: true,
    $or: [
      ...(classId ? [{ classId }] : []),
      { isCommon: true },
    ],
  }).lean();

  const applicable = getApplicableFeeStructures(feeStructures, classId);
  const payments = await FeePayment.find({
    ...orgBranchFilter,
    studentId: student._id,
    academicYear,
    $or: [
      { feeMonth },
      { feeMonths: feeMonth },
    ],
    status: { $ne: 'cancelled' },
  }).select('feeItems').lean();

  const paidIds = buildPaidStructureMap(payments).get(student._id.toString()) || new Set<string>();
  return applicable.filter((structure: any) => !paidIds.has(structure._id.toString()));
};

export const computeOutstanding = async ({
  orgBranchFilter,
  academicYear,
  feeMonth,
  classId,
  section,
  feeType,
  search,
  dueStatus,
  page = 1,
  limit = 20,
}: {
  orgBranchFilter: any;
  academicYear?: string;
  feeMonth: string;
  classId?: string;
  section?: string;
  feeType?: string;
  search?: string;
  dueStatus?: 'due' | 'overdue' | 'paid' | 'outstanding' | 'all';
  page?: number;
  limit?: number;
}): Promise<{
  academicYear: string | null;
  month: string;
  status: 'ok' | 'no_academic_year' | 'not_applicable';
  message?: string;
  rows: OutstandingRow[];
  summary: OutstandingSummary;
  pagination: { page: number; limit: number; total: number; pages: number };
}> => {
  const emptySummary: OutstandingSummary = {
    totalOutstanding: 0,
    studentsWithDue: 0,
    overdueStudents: 0,
    dueThisMonth: 0,
  };
  const pageNum = Math.max(1, page);
  const limitNum = Math.max(1, Math.min(100, limit));
  const emptyPagination = { page: pageNum, limit: limitNum, total: 0, pages: 1 };

  const academicYearDoc: any = await resolveAcademicYearDoc(orgBranchFilter, academicYear);
  if (!academicYearDoc) {
    return {
      academicYear: null,
      month: feeMonth,
      status: 'no_academic_year',
      message: 'No academic year configured. Please set up an academic year first.',
      rows: [],
      summary: emptySummary,
      pagination: emptyPagination,
    };
  }

  const targetAcademicYear: string = academicYearDoc.name;
  const startMonthIdx = new Date(academicYearDoc.startDate).getMonth();
  const endMonthIdx = new Date(academicYearDoc.endDate).getMonth();
  const academicYearMonthIndices: number[] = [];
  let cursor = startMonthIdx;
  for (let i = 0; i <= 12; i++) {
    academicYearMonthIndices.push(cursor);
    if (cursor === endMonthIdx) break;
    cursor = (cursor + 1) % 12;
  }

  const selectedMonthIdx = FEE_MONTH_NAMES.indexOf(feeMonth as FeeMonthName);
  if (academicYearMonthIndices.indexOf(selectedMonthIdx) === -1) {
    return {
      academicYear: targetAcademicYear,
      month: feeMonth,
      status: 'not_applicable',
      message: `${feeMonth} is not part of the ${targetAcademicYear} academic year.`,
      rows: [],
      summary: emptySummary,
      pagination: emptyPagination,
    };
  }

  const studentFilter: any = { ...orgBranchFilter, status: 'active' };
  if (classId) studentFilter.classId = classId;
  if (section) studentFilter.section = section;

  const students = await Student.find(studentFilter)
    .select('_id name admissionNo classId class section')
    .lean();

  if (students.length === 0) {
    return {
      academicYear: targetAcademicYear,
      month: feeMonth,
      status: 'ok',
      rows: [],
      summary: emptySummary,
      pagination: emptyPagination,
    };
  }

  const uniqueClassIds = [...new Set(students.map((s: any) => s.classId?.toString()).filter(Boolean))];
  const feeStructures = await FeeStructure.find({
    ...orgBranchFilter,
    academicYear: targetAcademicYear,
    isActive: true,
    $or: [
      { classId: { $in: uniqueClassIds } },
      { isCommon: true },
    ],
  }).lean();

  const studentIds = students.map((s: any) => s._id);
  const payments = await FeePayment.find({
    ...orgBranchFilter,
    studentId: { $in: studentIds },
    academicYear: targetAcademicYear,
    $or: [
      { feeMonth },
      { feeMonths: feeMonth },
    ],
    status: { $ne: 'cancelled' },
  }).select('studentId feeItems').lean();

  const paidByStudent = buildPaidStructureMap(payments);

  const invoices = await Invoice.find({
    ...orgBranchFilter,
    studentId: { $in: studentIds },
    academicYear: targetAcademicYear,
    feeMonth,
    status: { $in: ['issued', 'paid'] },
  }).select('_id invoiceNo studentId status lineItems').lean();

  const invoiceByStudentFee = new Map<string, { invoiceId: string; invoiceNo: string; invoiceStatus: string }>();
  for (const invoice of invoices as any[]) {
    const studentId = invoice.studentId.toString();
    for (const item of invoice.lineItems || []) {
      if (!item.feeStructureId) continue;
      invoiceByStudentFee.set(`${studentId}:${item.feeStructureId.toString()}`, {
        invoiceId: invoice._id.toString(),
        invoiceNo: invoice.invoiceNo,
        invoiceStatus: invoice.status,
      });
    }
  }

  const dueDate = lastDayOfFeeMonth(feeMonth, academicYearDoc.startDate);
  const dueDateKey = toDateKey(dueDate);
  const today = new Date();
  const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const feeTypeLower = feeType?.trim().toLowerCase();

  const allRows: OutstandingRow[] = [];

  for (const student of students as any[]) {
    const applicable = getApplicableFeeStructures(feeStructures, student.classId);
    if (applicable.length === 0) continue;

    const paidIds = paidByStudent.get(student._id.toString()) || new Set<string>();

    for (const structure of applicable) {
      const typeLabel = structure.feeTypeName || structure.feeType || '';
      if (feeTypeLower && typeLabel.toLowerCase() !== feeTypeLower) continue;

      const isPaid = paidIds.has(structure._id.toString());
      const totalFee = roundCurrency(structure.amount || 0);
      const amountPaid = isPaid ? totalFee : 0;
      const amountDue = isPaid ? 0 : totalFee;
      const status = classifyOutstandingStatus(isPaid, dueDate, today);
      const linked = invoiceByStudentFee.get(`${student._id.toString()}:${structure._id.toString()}`);

      allRows.push({
        studentId: student._id.toString(),
        studentName: student.name,
        admissionNo: student.admissionNo,
        classId: student.classId?.toString(),
        className: student.class || '',
        divisionName: student.section || '',
        academicYear: targetAcademicYear,
        feeMonth,
        feeStructureId: structure._id.toString(),
        title: structure.title,
        feeType: typeLabel,
        totalFee,
        amountPaid,
        amountDue,
        dueDate: dueDateKey,
        status,
        invoiceId: linked?.invoiceId,
        invoiceNo: linked?.invoiceNo,
        invoiceStatus: linked?.invoiceStatus,
      });
    }
  }

  const searchLower = search?.trim().toLowerCase() || '';
  const searched = searchLower
    ? allRows.filter((row) =>
        row.studentName.toLowerCase().includes(searchLower) ||
        (row.admissionNo || '').toLowerCase().includes(searchLower)
      )
    : allRows;

  const unpaid = searched.filter((row) => row.status !== 'paid');
  const overdueRows = unpaid.filter((row) => row.status === 'overdue');
  const dueThisMonthRows = unpaid.filter((row) => row.dueDate.slice(0, 7) === currentMonthKey);

  const summary: OutstandingSummary = {
    totalOutstanding: roundCurrency(unpaid.reduce((sum, row) => sum + row.amountDue, 0)),
    studentsWithDue: new Set(unpaid.map((row) => row.studentId)).size,
    overdueStudents: new Set(overdueRows.map((row) => row.studentId)).size,
    dueThisMonth: new Set(dueThisMonthRows.map((row) => row.studentId)).size,
  };

  const requestedStatus = dueStatus || 'outstanding';
  const filtered = searched.filter((row) => {
    if (requestedStatus === 'all') return true;
    if (requestedStatus === 'outstanding') return row.status === 'due' || row.status === 'overdue';
    return row.status === requestedStatus;
  });

  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / limitNum));
  const start = (pageNum - 1) * limitNum;
  const rows = filtered.slice(start, start + limitNum);

  return {
    academicYear: targetAcademicYear,
    month: feeMonth,
    status: 'ok',
    rows,
    summary,
    pagination: { page: pageNum, limit: limitNum, total, pages },
  };
};
