import express from 'express';
import { randomBytes } from 'crypto';
import { FeePayment } from '../models/FeePayment';
import { FeeStructure } from '../models/FeeStructure';
import { Student } from '../models/Student';
import { AcademicYear } from '../models/AcademicYear';
import { ActivityLog } from '../models/ActivityLog';
import { Organization } from '../models/Organization';
import { Branch } from '../models/Branch';
import { authenticate, checkPermission } from '../middleware/auth';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { sendFeeReceiptEmail, sendFeeReceiptWhatsApp } from '../utils/notificationService';
import { resolveSettings } from '../utils/resolveSettings';
import { getNextNumber } from '../utils/sequence';
import { getAuthorisedSignatureUrl } from '../utils/authorisedSignature';

import { getOrgBranchFilter } from '../utils/orgFilter';
import { toEndOfDay } from '../utils/dateRange';
import { postToAccount, reverseAccountPosting, updateAccountPosting } from '../utils/accountPosting';
import { academicYearMonths, feeItemsTotal, isMonthly, isSameAcademicYear, paidMonthsByStructure } from '../utils/feeMonths';
import { isTransportFeeDue, transportOn } from '../utils/transportFees';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

const generateReference = (prefix: string) => {
  const suffix = randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}${Date.now()}${suffix}`;
};

const roundCurrency = (amount: number) => Number(amount.toFixed(3));

/** Stamp each item with its fee structure's frequency, so a yearly or one-time fee is never multiplied by months. */
const withFrequency = async (feeItems: any[]): Promise<any[]> => {
  const ids = feeItems.map((item) => item.feeStructureId).filter(Boolean);
  const structures = ids.length > 0 ? await FeeStructure.find({ _id: { $in: ids } }).select('frequency').lean() : [];
  const frequencies = new Map(structures.map((fs: any) => [String(fs._id), fs.frequency]));
  return feeItems.map((item) => ({ ...item, frequency: frequencies.get(String(item.feeStructureId)) }));
};

/** Ids of the yearly and one-time fees among `structures` that this student has already paid. */
const settledOneOffIds = async (studentId: any, structures: any[], academicYear: string): Promise<string[]> => {
  const oneOffs = structures.filter((fs) => !isMonthly(fs));
  if (oneOffs.length === 0) return [];
  const payments = await FeePayment.find({ studentId, status: { $ne: 'cancelled' } })
    .select('status feeItems feeMonth feeMonths academicYear paymentDate').lean();
  const paid = paidMonthsByStructure(payments, academicYear, oneOffs);
  return oneOffs.map((fs) => String(fs._id)).filter((id) => paid.has(id));
};

/** Titles of the yearly and one-time fees in this list that the student has already paid. */
const paidOneOffTitles = async (studentId: any, feeStructureIds: any[], academicYear: string): Promise<string> => {
  const structures = await FeeStructure.find({ _id: { $in: feeStructureIds } }).select('title frequency').lean();
  const settled = await settledOneOffIds(studentId, structures, academicYear);
  return structures.filter((fs: any) => settled.includes(String(fs._id))).map((fs: any) => fs.title).join(', ');
};

const getPaymentAccessError = (req: AuthenticatedRequest, payment: any) => {
  if (req.user!.role === 'org_admin' && payment.organizationId?.toString() !== req.user!.organizationId?.toString()) {
    return 'Access denied to this payment record';
  }

  if (!['platform_admin', 'org_admin'].includes(req.user!.role) && req.user!.branchId?.toString() !== payment.branchId?.toString()) {
    return 'Access denied to this payment record';
  }

  return null;
};

const getEditablePaymentSnapshot = (payment: any) => ({
  studentId: payment.studentId,
  studentName: payment.studentName,
  paymentMethod: payment.paymentMethod,
  paymentDate: new Date(payment.paymentDate),
  remarks: payment.remarks || undefined,
  academicYear: payment.academicYear || undefined,
  feeMonth: payment.feeMonth || undefined,
  discountAmount: payment.discountAmount != null ? payment.discountAmount : undefined,
  discountNote: payment.discountNote || undefined,
  feeItems: (payment.feeItems || []).map((item: any) => ({
    feeStructureId: item.feeStructureId,
    title: item.title,
    feeType: item.feeType,
    amount: item.amount,
    transportDistanceGroup: item.transportDistanceGroup,
    frequency: item.frequency,
  })),
  totalAmount: payment.totalAmount,
});

const normalizeEditablePaymentSnapshot = (snapshot: ReturnType<typeof getEditablePaymentSnapshot>) => ({
  studentId: String(snapshot.studentId || ''),
  paymentMethod: snapshot.paymentMethod,
  paymentDate: new Date(snapshot.paymentDate).toISOString(),
  remarks: snapshot.remarks || '',
  academicYear: snapshot.academicYear || '',
  feeMonth: snapshot.feeMonth || '',
  discountAmount: snapshot.discountAmount ?? 0,
  discountNote: snapshot.discountNote || '',
  feeItems: JSON.stringify((snapshot.feeItems || []).map((i: any) => ({ id: String(i.feeStructureId || ''), amount: i.amount }))),
});

export const createFeePaymentRecord = async ({
  req,
  student,
  feeItems: rawFeeItems,
  paymentMethod,
  remarks,
  academicYear,
  feeMonth,
  feeMonths,
  paymentDate,
  discountAmount,
  discountNote,
}: {
  req: AuthenticatedRequest;
  student: any;
  feeItems: Array<any>;
  paymentMethod: 'cash' | 'bank' | 'online';
  remarks?: string;
  academicYear?: string;
  feeMonth?: string;
  feeMonths?: string[];
  paymentDate?: string;
  discountAmount?: number;
  discountNote?: string;
}) => {
  const feeItems = await withFrequency(rawFeeItems);
  const monthCount = (feeMonths && feeMonths.length > 1) ? feeMonths.length : 1;
  const subtotal = roundCurrency(feeItemsTotal(feeItems, monthCount));
  const discount = roundCurrency(Math.max(0, discountAmount || 0));
  const totalAmount = roundCurrency(Math.max(0, subtotal - discount));

  // For advance payments, feeMonth = first month of range
  const effectiveFeeMonth = feeMonths && feeMonths.length > 0 ? feeMonths[0] : feeMonth;

  const feePayment = new FeePayment({
    receiptNo: await getNextNumber('REC', student.branchId?.toString(), paymentDate ? new Date(paymentDate) : new Date()),
    transactionId: generateReference('TXN'),
    studentId: student._id,
    studentName: student.name,
    classId: student.classId,
    className: student.class,
    feeItems,
    totalAmount,
    discountAmount: discount > 0 ? discount : undefined,
    discountNote: discountNote?.trim() || undefined,
    paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
    paymentMethod,
    status: 'paid',
    remarks,
    academicYear,
    feeMonth: effectiveFeeMonth,
    feeMonths: feeMonths && feeMonths.length > 1 ? feeMonths : undefined,
    organizationId: student.organizationId || req.user!.organizationId,
    branchId: student.branchId || req.user!.branchId,
    createdBy: req.user!._id
  });

  await feePayment.save();
  await postToAccount({
    referenceType: 'fee_payment',
    record: feePayment,
    transactionType: 'credit',
    amount: feePayment.totalAmount || 0,
    paymentMethod: feePayment.paymentMethod,
    date: feePayment.paymentDate,
    referenceNo: feePayment.receiptNo,
    description: `Fee: ${feePayment.studentName}`,
    createdBy: req.user!._id
  });

  const [branch, org] = await Promise.all([
    Branch.findById(feePayment.branchId).lean(),
    Organization.findById(feePayment.organizationId).lean()
  ]);

  if (org) {
    const settings = resolveSettings(org, branch);
    const currencyLabel = settings.currencySymbol || settings.currency || 'BHD';
    const notificationData = {
      receiptNo: feePayment.receiptNo,
      studentName: student.name,
      class: student.class,
      feeItems: feePayment.feeItems || [],
      totalAmount: feePayment.totalAmount || 0,
      discountAmount: (feePayment as any).discountAmount || 0,
      paymentDate: feePayment.paymentDate,
      paymentMethod: feePayment.paymentMethod,
      institutionName: settings.name,
      guardianEmail: student.guardianEmail,
      guardianPhone: student.guardianPhone || '',
      currency: settings.currency,
      currencySymbol: settings.currencySymbol || settings.currency,
    };

    Promise.all([
      sendFeeReceiptEmail(notificationData),
      sendFeeReceiptWhatsApp(notificationData)
    ]).catch(error => {
      console.error('Notification sending error:', error);
    });
  }

  const feeDetails = feeItems
    .map((item: any) => `${item.title}: ${(branch as any)?.currencySymbol || (org as any)?.currencySymbol || (branch as any)?.currency || (org as any)?.currency || 'BHD'} ${roundCurrency(item.amount || 0).toFixed(3)}`)
    .join(', ');

  const currencyLabel = (branch as any)?.currencySymbol || (org as any)?.currencySymbol || (branch as any)?.currency || (org as any)?.currency || 'BHD';

  const discountLog = discount > 0
    ? ` | Discount: ${currencyLabel} ${discount.toFixed(3)}${discountNote ? ` (${discountNote})` : ''} | Net: ${currencyLabel} ${totalAmount.toFixed(3)}`
    : '';

  const monthsLog = feeMonths && feeMonths.length > 1
    ? ` | Months: ${feeMonths.join(', ')} (${feeMonths.length} months)`
    : '';

  await ActivityLog.create({
    userId: req.user!._id,
    userName: req.user!.name,
    userRole: req.user!.role,
    action: 'CREATE',
    module: 'Fees',
    details: `Recorded fee payment: ${feePayment.receiptNo} - ${student.name} - Subtotal: ${currencyLabel} ${subtotal.toFixed(3)}${discountLog}${monthsLog} (${feeDetails})`,
    ipAddress: req.ip,
    branchId: feePayment.branchId
  });

  return feePayment;
};

// @desc    Get all fee payments
// @route   GET /api/fees
// @access  Private
router.get('/', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      feeType = '',
      paymentMethod = '',
      status = '',
      startDate = '',
      endDate = '',
      academicYear = '',
      feeMonth = ''
    } = req.query;

    const filter: any = {};
    const andFilters: any[] = [];

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    if (search) {
      andFilters.push({
        $or: [
        { studentName: { $regex: escapeRegex(search), $options: 'i' } },
        { receiptNo: { $regex: escapeRegex(search), $options: 'i' } },
        { className: { $regex: escapeRegex(search), $options: 'i' } },
        { class: { $regex: escapeRegex(search), $options: 'i' } }
      ]
      });
    }

    if (feeType) {
      andFilters.push({
        $or: [
          { 'feeItems.feeType': feeType },
          { feeType }
        ]
      });
    }
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    if (academicYear) filter.academicYear = academicYear;
    if (feeMonth) filter.feeMonth = feeMonth;
    filter.status = status || { $ne: 'cancelled' };

    if (startDate && endDate) {
      filter.paymentDate = {
        $gte: new Date(startDate as string),
        $lte: toEndOfDay(endDate)
      };
    }

    if (andFilters.length > 0) {
      filter.$and = andFilters;
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [payments, total] = await Promise.all([
      FeePayment.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .populate('studentId', 'name admissionNo class section')
        .lean(),
      FeePayment.countDocuments(filter)
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Fee payments retrieved successfully',
      data: payments,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: (Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1)
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get fee payments error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading fee payments. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get fee structure IDs already paid by a specific student for a given period
// @route   GET /api/fees/paid-fee-structures
// @access  Private
router.get('/paid-fee-structures', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const { studentId = '', academicYear = '', feeMonth = '' } = req.query;

    if (!studentId) {
      const response: ApiResponse = { success: false, message: 'studentId is required' };
      return res.status(400).json(response);
    }

    const filter: any = {
      studentId,
      status: { $ne: 'cancelled' },
      academicYear: academicYear || '',
    };

    // Match month either as the primary feeMonth or as one entry in an advance feeMonths array
    if (feeMonth) {
      filter.$or = [
        { feeMonth: feeMonth },
        { feeMonths: feeMonth }
      ];
    } else {
      filter.feeMonth = '';
    }

    const payments = await FeePayment.find(filter).select('feeItems').lean();
    const paidFeeStructureIds = payments.flatMap((p: any) =>
      (p.feeItems || []).map((item: any) => String(item.feeStructureId)).filter(Boolean)
    );
    // Yearly and one-time fees stay paid whichever month is chosen
    const student = await Student.findOne({ _id: studentId, ...getOrgBranchFilter(req) }).select('branchId').lean();
    if (student) {
      const oneOffs = await FeeStructure.find({ branchId: student.branchId, frequency: { $in: ['yearly', 'one_time'] } })
        .select('title frequency').lean();
      paidFeeStructureIds.push(...await settledOneOffIds(student._id, oneOffs, String(academicYear || '')));
    }
    const unique = [...new Set(paidFeeStructureIds)];

    const response: ApiResponse = {
      success: true,
      message: 'Paid fee structure ids retrieved successfully',
      data: unique
    };

    res.json(response);
  } catch (error) {
    console.error('Get paid fee structures error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading paid fee structures. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get student IDs that already have a payment entry for the given year/month
// @route   GET /api/fees/paid-student-ids
// @access  Private
router.get('/paid-student-ids', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      academicYear = '',
      feeMonth = '',
      classId = ''
    } = req.query;

    const filter: any = { status: { $ne: 'cancelled' } };

    Object.assign(filter, getOrgBranchFilter(req));

    if (academicYear) filter.academicYear = academicYear;
    if (feeMonth) {
      filter.$or = [
        { feeMonth: feeMonth },
        { feeMonths: feeMonth }
      ];
    }
    if (classId) filter.classId = classId;

    const studentIds = await FeePayment.distinct('studentId', filter);

    const response: ApiResponse = {
      success: true,
      message: 'Paid student ids retrieved successfully',
      data: studentIds.map((id: any) => String(id))
    };

    res.json(response);
  } catch (error) {
    console.error('Get paid student ids error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading paid student ids. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Create fee payment
// @route   POST /api/fees
// @access  Private
router.post('/', checkPermission('fees', 'create'), async (req: AuthenticatedRequest, res) => {
  try {
    const { studentId, feeItems, paymentMethod, remarks, academicYear, feeMonth, feeMonths, paymentDate, discountAmount, discountNote } = req.body;

    // Normalise feeMonths: must be an ordered non-empty string array when provided
    const normalizedFeeMonths: string[] | undefined =
      Array.isArray(feeMonths) && feeMonths.length > 1
        ? feeMonths.map(String)
        : undefined;
    const coveredMonths: string[] = normalizedFeeMonths || (feeMonth ? [feeMonth] : []);

    // Validate student exists
    const student = await Student.findOne({ _id: studentId, ...getOrgBranchFilter(req) });
    if (!student) {
      const response: ApiResponse = {
        success: false,
        message: 'Student was not found.'
      };
      return res.status(404).json(response);
    }

    // Validate fee items
    if (!feeItems || !Array.isArray(feeItems) || feeItems.length === 0) {
      const response: ApiResponse = {
        success: false,
        message: 'Please add at least one fee item before saving.'
      };
      return res.status(400).json(response);
    }

    // Check for duplicate / overlapping fee payments
    // A conflict exists if the student already has a payment covering any of the targeted months
    const feeStructureIds = feeItems.map((item: any) => item.feeStructureId).filter(Boolean);
    if (feeStructureIds.length > 0 && coveredMonths.length > 0) {
      const duplicateFilter: any = {
        studentId: student._id,
        status: { $ne: 'cancelled' },
        'feeItems.feeStructureId': { $in: feeStructureIds },
        academicYear: academicYear || '',
        $or: [
          { feeMonth: { $in: coveredMonths } },
          { feeMonths: { $in: coveredMonths } }
        ]
      };
      const existing = await FeePayment.findOne(duplicateFilter).lean();
      if (existing) {
        const paidTitles = (existing as any).feeItems
          .filter((item: any) => feeStructureIds.some((id: any) => id?.toString() === item.feeStructureId?.toString()))
          .map((item: any) => item.title)
          .join(', ');
        const response: ApiResponse = {
          success: false,
          message: `Fee already paid for one or more of the selected months: ${paidTitles}`
        };
        return res.status(409).json(response);
      }
    }
    if (feeStructureIds.length > 0) {
      const paidTitles = await paidOneOffTitles(student._id, feeStructureIds, academicYear || '');
      if (paidTitles) {
        return res.status(409).json({ success: false, message: `This student has already paid: ${paidTitles}` });
      }
    }

    const feePayment = await createFeePaymentRecord({
      req,
      student,
      feeItems,
      paymentMethod,
      remarks,
      academicYear,
      feeMonth,
      feeMonths: normalizedFeeMonths,
      paymentDate,
      discountAmount: discountAmount ? Number(discountAmount) : undefined,
      discountNote,
    });

    const response: ApiResponse = {
      success: true,
      message: 'Fee payment recorded successfully',
      data: feePayment
    };

    res.status(201).json(response);
  } catch (error) {
    console.error('Create fee payment error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while recording the fee payment. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Create fee payments in bulk
// @route   POST /api/fees/bulk
// @access  Private
router.post('/bulk', checkPermission('fees', 'create'), async (req: AuthenticatedRequest, res) => {
  try {
    const { payments, paymentMethod, remarks, academicYear, feeMonth, paymentDate } = req.body;

    if (!payments || !Array.isArray(payments) || payments.length === 0) {
      const response: ApiResponse = {
        success: false,
        message: 'Please add at least one payment entry.'
      };
      return res.status(400).json(response);
    }

    const studentIds = payments.map((payment: any) => payment.studentId).filter(Boolean);

    if (studentIds.length !== payments.length) {
      const response: ApiResponse = {
        success: false,
        message: 'Each payment entry must include a studentId'
      };
      return res.status(400).json(response);
    }

    const students = await Student.find({ _id: { $in: studentIds }, ...getOrgBranchFilter(req) }).lean();
    const studentMap = new Map(students.map((student: any) => [student._id.toString(), student]));

    for (const payment of payments) {
      if (!payment.feeItems || !Array.isArray(payment.feeItems) || payment.feeItems.length === 0) {
        const response: ApiResponse = {
          success: false,
          message: 'Every selected student must have at least one fee item'
        };
        return res.status(400).json(response);
      }

      if (!studentMap.has(String(payment.studentId))) {
        const response: ApiResponse = {
          success: false,
          message: 'One or more selected students were not found'
        };
        return res.status(404).json(response);
      }
    }

    // Check every entry before saving any, so a duplicate never leaves the batch half recorded
    const seenInBatch = new Set<string>();
    for (const payment of payments) {
      const student = studentMap.get(String(payment.studentId));
      const feeStructureIds = payment.feeItems.map((item: any) => item.feeStructureId).filter(Boolean);
      for (const id of feeStructureIds) {
        const key = `${payment.studentId}:${id}`;
        if (seenInBatch.has(key)) {
          return res.status(409).json({ success: false, message: `The same fee is listed twice for ${(student as any).name}.` });
        }
        seenInBatch.add(key);
      }
      if (feeStructureIds.length > 0) {
        const existing = await FeePayment.findOne({
          studentId: (student as any)._id,
          status: { $ne: 'cancelled' },
          'feeItems.feeStructureId': { $in: feeStructureIds },
          academicYear: academicYear || '',
          ...(feeMonth ? { $or: [{ feeMonth }, { feeMonths: feeMonth }] } : { feeMonth: '' }),
        }).lean();
        if (existing) {
          const paidTitles = (existing as any).feeItems
            .filter((item: any) => feeStructureIds.some((id: any) => id?.toString() === item.feeStructureId?.toString()))
            .map((item: any) => item.title)
            .join(', ');
          const response: ApiResponse = {
            success: false,
            message: `Fee already paid for ${(student as any).name}: ${paidTitles}`
          };
          return res.status(409).json(response);
        }
        const paidOneOffs = await paidOneOffTitles((student as any)._id, feeStructureIds, academicYear || '');
        if (paidOneOffs) {
          return res.status(409).json({ success: false, message: `Fee already paid for ${(student as any).name}: ${paidOneOffs}` });
        }
      }
    }

    const createdPayments = [];

    for (const payment of payments) {
      const student = studentMap.get(String(payment.studentId));
      const createdPayment = await createFeePaymentRecord({
        req,
        student,
        feeItems: payment.feeItems,
        paymentMethod,
        remarks: payment.remarks || remarks,
        academicYear,
        feeMonth,
        paymentDate,
        discountAmount: payment.discountAmount ? Number(payment.discountAmount) : undefined,
        discountNote: payment.discountNote,
      });

      createdPayments.push(createdPayment);
    }

    const totalAmount = roundCurrency(
      createdPayments.reduce((sum, payment: any) => sum + (payment.totalAmount || 0), 0)
    );

    const response: ApiResponse = {
      success: true,
      message: `${createdPayments.length} fee payments recorded successfully`,
      data: {
        payments: createdPayments,
        count: createdPayments.length,
        totalAmount
      }
    };

    res.status(201).json(response);
  } catch (error) {
    console.error('Create bulk fee payments error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while recording the bulk fee payments. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get fee payment statistics
// @route   GET /api/fees/stats
// @access  Private
router.get('/stats/overview', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const activePaymentFilter = {
      ...filter,
      status: { $ne: 'cancelled' }
    };

    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    const [
      totalCollection,
      monthlyCollection,
      dailyCollection,
      feeTypeStats,
      paymentMethodStats
    ] = await Promise.all([
      FeePayment.aggregate([
        { $match: activePaymentFilter },
        { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } }
      ]),
      FeePayment.aggregate([
        { $match: { ...activePaymentFilter, paymentDate: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } }
      ]),
      FeePayment.aggregate([
        { $match: { ...activePaymentFilter, paymentDate: { $gte: startOfDay } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } }
      ]),
      FeePayment.aggregate([
        { $match: activePaymentFilter },
        { $unwind: '$feeItems' },
        { $group: { _id: '$feeItems.feeType', total: { $sum: '$feeItems.amount' }, count: { $sum: 1 } } }
      ]),
      FeePayment.aggregate([
        { $match: activePaymentFilter },
        { $group: { _id: '$paymentMethod', total: { $sum: '$totalAmount' }, count: { $sum: 1 } } }
      ])
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Fee statistics retrieved successfully',
      data: {
        totalCollection: totalCollection[0] || { total: 0, count: 0 },
        monthlyCollection: monthlyCollection[0] || { total: 0, count: 0 },
        dailyCollection: dailyCollection[0] || { total: 0, count: 0 },
        feeTypeStats,
        paymentMethodStats
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get fee stats error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading fee statistics. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get receipt data for a fee payment
// @route   GET /api/fees/:id/receipt-data
// @access  Private
router.get('/:id/receipt-data', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;

    const payment = await FeePayment.findById(id).populate('studentId', 'name admissionNo class section');
    if (!payment) {
      const response: ApiResponse = {
        success: false,
        message: 'Fee payment was not found.'
      };
      return res.status(404).json(response);
    }

    const accessError = getPaymentAccessError(req, payment);
    if (accessError) {
      const response: ApiResponse = {
        success: false,
        message: accessError
      };
      return res.status(403).json(response);
    }

    // Get receipt configuration from organization + branch settings
    const receiptBranch = await Branch.findById(payment.branchId).lean();
    const receiptOrg = await Organization.findById(payment.organizationId).lean();

    if (!receiptOrg) {
      const response: ApiResponse = {
        success: false,
        message: 'Organization not found for this payment'
      };
      return res.status(404).json(response);
    }

    const settings = resolveSettings(receiptOrg, receiptBranch);
    const authorisedSignature = await getAuthorisedSignatureUrl(payment.organizationId);

    const student = payment.studentId as any;
    const paymentFeeMonths: string[] | undefined = (payment as any).feeMonths;
    const monthCount = paymentFeeMonths && paymentFeeMonths.length > 1 ? paymentFeeMonths.length : 1;
    // Monthly items are stored per month, so the subtotal repeats them for each month covered
    const subtotalAmount = feeItemsTotal(payment.feeItems || [], monthCount);
    const receiptData = {
      receiptNo: payment.receiptNo,
      transactionId: payment.transactionId,
      studentName: payment.studentName,
      class: payment.className || payment.class,
      admissionNo: student?.admissionNo || 'N/A',
      feeType: payment.feeItems?.map((item: any) => item.title).join(', ') || 'Fee Payment',
      feeItems: payment.feeItems,
      amount: payment.totalAmount,
      totalAmount: payment.totalAmount,
      subtotalAmount: roundCurrency(subtotalAmount),
      discountAmount: (payment as any).discountAmount || 0,
      discountNote: (payment as any).discountNote || '',
      paymentMethod: payment.paymentMethod,
      paymentDate: payment.paymentDate,
      remarks: payment.remarks,
      status: payment.status,
      cancellationReason: payment.cancellation?.reason,
      cancelledAt: payment.cancellation?.cancelledAt,
      academicYear: (payment as any).academicYear,
      feeMonth: (payment as any).feeMonth,
      feeMonths: paymentFeeMonths && paymentFeeMonths.length > 1 ? paymentFeeMonths : undefined,
      monthsCount: monthCount,
      config: {
        schoolName: settings.name,
        address: settings.address,
        phone: settings.phone,
        email: settings.email,
        currency: settings.currency,
        currencySymbol: settings.currencySymbol || settings.currency,
        website: settings.website || '',
        logo: settings.logo || '',
        principalName: settings.principalName || '',
        taxNumber: settings.taxId || '',
        registrationNumber: settings.registrationNumber || '',
        footerText: settings.footerText || '',
        authorisedSignature,
      }
    };

    const response: ApiResponse = {
      success: true,
      message: 'Receipt data retrieved successfully',
      data: receiptData
    };

    res.json(response);
  } catch (error) {
    console.error('Get receipt data error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading receipt data. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Cancel a fee payment without deleting its history
// @route   PATCH /api/fees/:id/cancel
// @access  Private
router.patch('/:id/cancel', checkPermission('fees', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const reason = String(req.body.reason || '').trim();

    if (!reason) {
      const response: ApiResponse = {
        success: false,
        message: 'Please provide a reason for cancelling this payment.'
      };
      return res.status(400).json(response);
    }

    const payment = await FeePayment.findById(id);
    if (!payment) {
      const response: ApiResponse = {
        success: false,
        message: 'Fee payment was not found.'
      };
      return res.status(404).json(response);
    }

    const accessError = getPaymentAccessError(req, payment);
    if (accessError) {
      const response: ApiResponse = {
        success: false,
        message: accessError
      };
      return res.status(403).json(response);
    }

    if (payment.status === 'cancelled') {
      const response: ApiResponse = {
        success: false,
        message: 'This payment is already cancelled'
      };
      return res.status(400).json(response);
    }

    payment.status = 'cancelled';
    payment.cancellation = {
      cancelledAt: new Date(),
      cancelledBy: req.user!._id,
      cancelledByName: req.user!.name,
      reason
    } as any;
    await payment.save();
    await reverseAccountPosting('fee_payment', payment._id);

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Fees',
      details: `Cancelled fee payment: ${payment.receiptNo} - ${payment.studentName} - Reason: ${reason}`,
      ipAddress: req.ip,
      branchId: payment.branchId,
      organizationId: payment.organizationId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Fee payment cancelled successfully',
      data: payment
    };

    res.json(response);
  } catch (error) {
    console.error('Cancel fee payment error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while cancelling the fee payment. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Edit fee payment metadata with audit trail
// @route   PATCH /api/fees/:id
// @access  Private
router.patch('/:id', checkPermission('fees', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const {
      studentId: newStudentId,
      paymentMethod,
      paymentDate,
      remarks,
      academicYear,
      feeMonth,
      discountAmount,
      discountNote,
      reason,
      feeItems: incomingFeeItems,
    } = req.body;

    const trimmedReason = String(reason || '').trim();
    if (!trimmedReason) {
      const response: ApiResponse = {
        success: false,
        message: 'Please provide a reason for editing this payment.'
      };
      return res.status(400).json(response);
    }

    if (!['cash', 'bank', 'online'].includes(paymentMethod)) {
      const response: ApiResponse = {
        success: false,
        message: 'Please select a valid payment method.'
      };
      return res.status(400).json(response);
    }

    const nextPaymentDate = new Date(paymentDate);
    if (!paymentDate || Number.isNaN(nextPaymentDate.getTime())) {
      const response: ApiResponse = {
        success: false,
        message: 'Please enter a valid payment date.'
      };
      return res.status(400).json(response);
    }

    // Validate incoming feeItems if provided
    if (incomingFeeItems !== undefined) {
      if (!Array.isArray(incomingFeeItems) || incomingFeeItems.length === 0) {
        const response: ApiResponse = {
          success: false,
          message: 'At least one fee item is required.'
        };
        return res.status(400).json(response);
      }
      for (const item of incomingFeeItems) {
        if (!item.title || !item.feeType || typeof item.amount !== 'number' || item.amount < 0) {
          const response: ApiResponse = {
            success: false,
            message: 'Each fee item must have a title, feeType, and a valid amount.'
          };
          return res.status(400).json(response);
        }
      }
    }

    const payment = await FeePayment.findById(id);
    if (!payment) {
      const response: ApiResponse = {
        success: false,
        message: 'Fee payment was not found.'
      };
      return res.status(404).json(response);
    }

    const accessError = getPaymentAccessError(req, payment);
    if (accessError) {
      const response: ApiResponse = {
        success: false,
        message: accessError
      };
      return res.status(403).json(response);
    }

    if (payment.status === 'cancelled') {
      const response: ApiResponse = {
        success: false,
        message: 'Cancelled payments cannot be edited'
      };
      return res.status(400).json(response);
    }

    // Resolve a new student if the payment is being reassigned
    let newStudent: any = null;
    if (newStudentId && String(newStudentId) !== String(payment.studentId)) {
      newStudent = await Student.findOne({ _id: newStudentId, ...getOrgBranchFilter(req) });
      if (!newStudent) {
        const response: ApiResponse = {
          success: false,
          message: 'Selected student was not found.'
        };
        return res.status(404).json(response);
      }

      if (req.user!.role === 'org_admin' && newStudent.organizationId?.toString() !== req.user!.organizationId?.toString()) {
        const response: ApiResponse = {
          success: false,
          message: 'Access denied to this student'
        };
        return res.status(403).json(response);
      }

      if (!['platform_admin', 'org_admin'].includes(req.user!.role) && newStudent.branchId?.toString() !== req.user!.branchId?.toString()) {
        const response: ApiResponse = {
          success: false,
          message: 'Access denied to this student'
        };
        return res.status(403).json(response);
      }
    }

    const coveredMonthCount = (payment as any).feeMonths?.length || 1;
    if (coveredMonthCount > 1 && String(feeMonth || '').trim() !== (payment.feeMonth || '')) {
      return res.status(400).json({
        success: false,
        message: `This receipt covers ${coveredMonthCount} months, so its month cannot be changed. Cancel it and record a new payment instead.`
      });
    }

    const previousValues = getEditablePaymentSnapshot(payment);
    const parsedDiscountAmount = discountAmount != null && discountAmount !== '' ? Math.max(0, parseFloat(String(discountAmount)) || 0) : undefined;

    // Determine the effective feeItems for this edit
    const resolvedFeeItems = Array.isArray(incomingFeeItems) && incomingFeeItems.length > 0
      ? await withFrequency(incomingFeeItems.map((item: any) => ({
          feeStructureId: item.feeStructureId || undefined,
          title: String(item.title).trim(),
          feeType: String(item.feeType).trim(),
          amount: roundCurrency(Math.max(0, Number(item.amount) || 0)),
          transportDistanceGroup: item.transportDistanceGroup || undefined,
        })))
      : undefined;

    const nextValues = {
      studentId: newStudent ? newStudent._id : previousValues.studentId,
      studentName: newStudent ? newStudent.name : previousValues.studentName,
      paymentMethod,
      paymentDate: nextPaymentDate,
      remarks: String(remarks || '').trim() || undefined,
      academicYear: String(academicYear || '').trim() || undefined,
      feeMonth: String(feeMonth || '').trim() || undefined,
      discountAmount: parsedDiscountAmount,
      discountNote: String(discountNote || '').trim() || undefined,
      feeItems: resolvedFeeItems || previousValues.feeItems,
      totalAmount: undefined as number | undefined,
    };

    if (JSON.stringify(normalizeEditablePaymentSnapshot(previousValues)) === JSON.stringify(normalizeEditablePaymentSnapshot({ ...nextValues, totalAmount: nextValues.totalAmount ?? 0 }))) {
      const response: ApiResponse = {
        success: false,
        message: 'No payment details were changed'
      };
      return res.status(400).json(response);
    }

    if (newStudent) {
      payment.studentId = newStudent._id;
      payment.studentName = newStudent.name;
      payment.classId = newStudent.classId;
      payment.className = newStudent.class;
    }
    payment.paymentMethod = nextValues.paymentMethod;
    payment.paymentDate = nextValues.paymentDate;
    payment.remarks = nextValues.remarks;
    payment.academicYear = nextValues.academicYear;
    payment.feeMonth = nextValues.feeMonth;
    const newDiscount = parsedDiscountAmount !== undefined ? parsedDiscountAmount : 0;
    payment.discountAmount = newDiscount;
    payment.discountNote = nextValues.discountNote;

    // Apply fee items update if provided
    if (resolvedFeeItems) {
      payment.feeItems = resolvedFeeItems as any;
    }

    // Recalculate totalAmount: monthly fee items x months covered, less the discount
    const feeItemsSum = roundCurrency(feeItemsTotal(payment.feeItems || [], coveredMonthCount));
    payment.totalAmount = roundCurrency(Math.max(0, feeItemsSum - newDiscount));
    nextValues.totalAmount = payment.totalAmount;
    payment.editHistory = payment.editHistory || [];
    payment.editHistory.push({
      editedAt: new Date(),
      editedBy: req.user!._id,
      editedByName: req.user!.name,
      reason: trimmedReason,
      previousValues,
      newValues: {
        studentId: nextValues.studentId,
        studentName: nextValues.studentName,
        paymentMethod: nextValues.paymentMethod,
        paymentDate: nextValues.paymentDate,
        remarks: nextValues.remarks,
        academicYear: nextValues.academicYear,
        feeMonth: nextValues.feeMonth,
        discountAmount: nextValues.discountAmount,
        discountNote: nextValues.discountNote,
        feeItems: nextValues.feeItems,
        totalAmount: nextValues.totalAmount,
      },
    } as any);
    await payment.save();
    await updateAccountPosting({
      referenceType: 'fee_payment',
      record: payment,
      transactionType: 'credit',
      amount: payment.totalAmount || 0,
      paymentMethod: payment.paymentMethod,
      date: payment.paymentDate,
      referenceNo: payment.receiptNo,
      description: `Fee: ${payment.studentName}`,
      createdBy: req.user!._id
    });

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Fees',
      details: `Edited fee payment: ${payment.receiptNo} - ${payment.studentName} - Reason: ${trimmedReason}`,
      ipAddress: req.ip,
      branchId: payment.branchId,
      organizationId: payment.organizationId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Fee payment updated successfully',
      data: payment
    };

    res.json(response);
  } catch (error) {
    console.error('Edit fee payment error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while updating the fee payment. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get students with pending/paid status for a specific month
// @route   GET /api/fees/monthly-due-students
// @access  Private
router.get('/monthly-due-students', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const { feeMonth, classId, academicYear, section, view, search } = req.query;
    const orgBranchFilter = getOrgBranchFilter(req);

    if (!feeMonth || typeof feeMonth !== 'string') {
      return res.status(400).json({ success: false, message: 'feeMonth is required' });
    }

    const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    if (!MONTH_NAMES.includes(feeMonth)) {
      return res.status(400).json({ success: false, message: 'Invalid feeMonth value' });
    }

    const requestedView: 'pending' | 'paid' = view === 'paid' ? 'paid' : 'pending';
    const pageNum = Math.max(1, parseInt(String(req.query.page)) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(String(req.query.limit)) || 10));
    const emptySummary = { totalStudents: 0, pendingCount: 0, paidCount: 0, totalDueAmount: 0, totalPaidAmount: 0 };
    const emptyPagination = { page: pageNum, limit: limitNum, total: 0, pages: 1 };

    // Fetch academic year document (for start/end date context)
    let academicYearDoc: any = null;
    if (academicYear) {
      academicYearDoc = await AcademicYear.findOne({ ...orgBranchFilter, name: academicYear }).lean();
    } else {
      academicYearDoc = await AcademicYear.findOne({ ...orgBranchFilter, isCurrent: true }).lean();
    }

    if (!academicYearDoc) {
      return res.json({
        success: true,
        message: 'No academic year found',
        data: { month: feeMonth, academicYear: null, status: 'no_academic_year', message: 'No academic year configured. Please set up an academic year first.', pending: [], paid: [], summary: emptySummary, pagination: emptyPagination }
      });
    }

    const targetAcademicYear: string = academicYearDoc.name;

    // Determine months within this academic year (start month → end month)
    const startMonthIdx = new Date(academicYearDoc.startDate).getMonth(); // 0-based
    const endMonthIdx = new Date(academicYearDoc.endDate).getMonth();     // 0-based

    const academicYearMonthIndices: number[] = [];
    let cursor = startMonthIdx;
    for (let i = 0; i <= 12; i++) {
      academicYearMonthIndices.push(cursor);
      if (cursor === endMonthIdx) break;
      cursor = (cursor + 1) % 12;
    }

    const selectedMonthIdx = MONTH_NAMES.indexOf(feeMonth);
    const positionInYear = academicYearMonthIndices.indexOf(selectedMonthIdx);

    // Month is not part of this academic year
    if (positionInYear === -1) {
      return res.json({
        success: true,
        message: 'Month is outside this academic year',
        data: {
          month: feeMonth,
          academicYear: targetAcademicYear,
          status: 'not_applicable',
          message: `${feeMonth} is not part of the ${targetAcademicYear} academic year.`,
          pending: [], paid: [], summary: emptySummary, pagination: emptyPagination
        }
      });
    }

    // First month of academic year — no dues expected yet
    if (positionInYear === 0) {
      return res.json({
        success: true,
        message: 'First month of academic year',
        data: {
          month: feeMonth,
          academicYear: targetAcademicYear,
          status: 'not_started',
          message: `${feeMonth} is the first month of the ${targetAcademicYear} academic year. No dues are expected yet.`,
          pending: [], paid: [], summary: emptySummary, pagination: emptyPagination
        }
      });
    }

    // Get active students
    const studentFilter: any = { ...orgBranchFilter, status: 'active' };
    if (classId) studentFilter.classId = classId;
    if (section) studentFilter.section = section;

    const students = await Student.find(studentFilter)
      .select('_id name admissionNo classId class section branchId guardianPhone guardianEmail guardianName transport transportDistanceGroup')
      .lean();

    if (students.length === 0) {
      return res.json({
        success: true,
        message: 'Monthly due students retrieved successfully',
        data: { month: feeMonth, academicYear: targetAcademicYear, status: 'ok', pending: [], paid: [], summary: emptySummary, pagination: emptyPagination }
      });
    }

    // Get fee structures for the relevant classes.
    // Note: academicYear is typed by hand on fee structures ("2026" or "2026-27"),
    // so it is compared by starting year below rather than in the query.
    const uniqueClassIds = [...new Set(students.map((s: any) => s.classId?.toString()).filter(Boolean))];
    const feeStructures = (await FeeStructure.find({
      ...orgBranchFilter,
      isActive: true,
      $or: [
        { classId: { $in: uniqueClassIds } },
        { isCommon: true }
      ]
    }).lean()).filter((f: any) => isSameAcademicYear(f.academicYear, targetAcademicYear));

    if (feeStructures.length === 0) {
      return res.json({
        success: true,
        message: 'No fee structures found for this academic year',
        data: { month: feeMonth, academicYear: targetAcademicYear, status: 'ok', pending: [], paid: [], summary: emptySummary, pagination: emptyPagination }
      });
    }

    // Every payment of these students: this month's (including advance payments that cover it) mark
    // monthly fees as paid, and any earlier one can settle a yearly or one-time fee
    const studentIds = students.map((s: any) => s._id);
    const allPayments = await FeePayment.find({
      ...orgBranchFilter,
      studentId: { $in: studentIds },
      status: { $ne: 'cancelled' }
    }).select('studentId status feeItems totalAmount feeMonth feeMonths academicYear paymentDate').lean();
    const payments = (allPayments as any[]).filter((p) =>
      p.academicYear === targetAcademicYear && (p.feeMonth === feeMonth || p.feeMonths?.includes(feeMonth))
    );
    const paymentsByStudent = new Map<string, any[]>();
    for (const payment of allPayments as any[]) {
      const sid = String(payment.studentId);
      paymentsByStudent.set(sid, [...(paymentsByStudent.get(sid) || []), payment]);
    }

    // Build map: studentId -> Set of paid feeStructureIds + total paid
    const paidFeeMap = new Map<string, Set<string>>();
    const paidAmountMap = new Map<string, number>();
    for (const payment of payments as any[]) {
      const sid = payment.studentId.toString();
      if (!paidFeeMap.has(sid)) paidFeeMap.set(sid, new Set());
      if (!paidAmountMap.has(sid)) paidAmountMap.set(sid, 0);
      // For advance payments distribute amount by month count
      const monthCount = (payment.feeMonths && payment.feeMonths.length > 1) ? payment.feeMonths.length : 1;
      const monthShare = (payment.totalAmount || 0) / monthCount;
      paidAmountMap.set(sid, paidAmountMap.get(sid)! + monthShare);
      for (const item of (payment.feeItems || [])) {
        if (item.feeStructureId) {
          paidFeeMap.get(sid)!.add(item.feeStructureId.toString());
        }
      }
    }

    // Split students into pending and paid
    const pendingStudents: any[] = [];
    const paidStudents: any[] = [];

    for (const student of students as any[]) {
      const classIdStr = student.classId?.toString();
      const applicableFees = feeStructures.filter((f: any) => {
        if (!isTransportFeeDue(f, student)) return false;
        if (f.isCommon) return true;
        return f.classId?.toString() === classIdStr;
      });

      if (applicableFees.length === 0) continue;

      const paidIds = new Set(paidFeeMap.get(student._id.toString()));
      const oneOffs = applicableFees.filter((f: any) => !isMonthly(f));
      paidMonthsByStructure(paymentsByStudent.get(student._id.toString()) || [], targetAcademicYear, oneOffs)
        .forEach((_months, id) => { if (oneOffs.some((f: any) => String(f._id) === id)) paidIds.add(id); });
      const unpaidFees = applicableFees.filter((f: any) => !paidIds.has(f._id.toString()));
      const paidFees = applicableFees.filter((f: any) => paidIds.has(f._id.toString()));

      const studentBase = {
        studentId: student._id,
        studentName: student.name,
        admissionNo: student.admissionNo,
        class: student.class,
        section: student.section,
        guardianName: student.guardianName,
        guardianPhone: student.guardianPhone,
      };

      if (unpaidFees.length > 0) {
        const totalDueAmount = unpaidFees.reduce((sum: number, f: any) => sum + (f.amount || 0), 0);

        pendingStudents.push({
          ...studentBase,
          unpaidFees: unpaidFees.map((f: any) => ({
            feeStructureId: f._id,
            title: f.title,
            feeType: f.feeTypeName || f.feeType,
            amount: f.amount,
            discountedAmount: f.amount
          })),
          totalDueAmount: Number(totalDueAmount.toFixed(3))
        });
      } else {
        const totalPaid = paidAmountMap.get(student._id.toString()) || 0;
        paidStudents.push({
          ...studentBase,
          paidFees: paidFees.map((f: any) => ({
            feeStructureId: f._id,
            title: f.title,
            feeType: f.feeTypeName || f.feeType,
            amount: f.amount,
          })),
          totalPaid: Number(totalPaid.toFixed(3))
        });
      }
    }

    const totalDueAmount = pendingStudents.reduce((sum, s) => sum + s.totalDueAmount, 0);
    const totalPaidAmount = paidStudents.reduce((sum, s) => sum + s.totalPaid, 0);

    // Apply search filter (name / admission no) to the requested view, then paginate
    const searchLower = typeof search === 'string' ? search.trim().toLowerCase() : '';
    const sourceList = requestedView === 'paid' ? paidStudents : pendingStudents;
    const searchedList = searchLower
      ? sourceList.filter((s: any) =>
          s.studentName?.toLowerCase().includes(searchLower) ||
          s.admissionNo?.toLowerCase().includes(searchLower)
        )
      : sourceList;

    const total = searchedList.length;
    const pages = Math.max(1, Math.ceil(total / limitNum));
    const start = (pageNum - 1) * limitNum;
    const paginatedList = searchedList.slice(start, start + limitNum);

    const response: ApiResponse = {
      success: true,
      message: 'Monthly due students retrieved successfully',
      data: {
        month: feeMonth,
        academicYear: targetAcademicYear,
        status: 'ok',
        pending: requestedView === 'pending' ? paginatedList : [],
        paid: requestedView === 'paid' ? paginatedList : [],
        summary: {
          totalStudents: pendingStudents.length + paidStudents.length,
          pendingCount: pendingStudents.length,
          paidCount: paidStudents.length,
          totalDueAmount: Number(totalDueAmount.toFixed(3)),
          totalPaidAmount: Number(totalPaidAmount.toFixed(3))
        },
        pagination: { page: pageNum, limit: limitNum, total, pages }
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Monthly due students error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Failed to fetch monthly due students'
    };
    res.status(500).json(response);
  }
});

// @desc    Get students with unpaid dues from the previous academic year
// @route   GET /api/fees/previous-year-due-students
// @access  Private
router.get('/previous-year-due-students', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const { classId, search } = req.query;
    const orgBranchFilter = getOrgBranchFilter(req);

    const pageNum = Math.max(1, parseInt(String(req.query.page)) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(String(req.query.limit)) || 10));
    const emptyPagination = { page: pageNum, limit: limitNum, total: 0, pages: 1 };

    // Fetch all academic years for this org/branch sorted by startDate desc
    const allAcademicYears = await AcademicYear.find(orgBranchFilter)
      .sort({ startDate: -1 })
      .lean();

    if (allAcademicYears.length < 2) {
      return res.json({
        success: true,
        message: 'No previous academic year found',
        data: { students: [], previousAcademicYear: null, totalStudents: 0, totalDueAmount: 0, pagination: emptyPagination }
      });
    }

    // Determine current and previous academic year
    const currentYear = allAcademicYears.find((y: any) => y.isCurrent);
    let previousYear: any = null;

    if (currentYear) {
      // The latest year that started in an earlier calendar year; the same year may be listed twice
      previousYear = allAcademicYears.find((y: any) =>
        new Date(y.startDate).getFullYear() < new Date(currentYear.startDate).getFullYear()
      ) || null;
    } else {
      // No current year marked — use the second most recent
      previousYear = allAcademicYears[1];
    }

    if (!previousYear) {
      return res.json({
        success: true,
        message: 'No previous academic year found',
        data: { students: [], previousAcademicYear: null, totalStudents: 0, totalDueAmount: 0, pagination: emptyPagination }
      });
    }

    const previousYearName: string = previousYear.name;

    // Get active students (optionally filtered by class)
    const studentFilter: any = { ...orgBranchFilter, status: 'active' };
    if (classId) studentFilter.classId = classId;

    const students = await Student.find(studentFilter)
      .select('_id name admissionNo classId class section branchId guardianPhone guardianEmail guardianName promotionHistory dateOfAdmission createdAt transport transportDistanceGroup transportHistory')
      .lean();

    if (students.length === 0) {
      return res.json({
        success: true,
        message: 'Previous year due students retrieved successfully',
        data: { students: [], previousAcademicYear: previousYearName, totalStudents: 0, totalDueAmount: 0, pagination: emptyPagination }
      });
    }

    // The previous year's fee structures. academicYear is typed by hand on them ("2026" or
    // "2026-27"), so it is compared by starting year rather than in the query.
    const feeStructures = (await FeeStructure.find({ ...orgBranchFilter, isActive: true }).lean())
      .filter((f: any) => isSameAcademicYear(f.academicYear, previousYearName));

    if (feeStructures.length === 0) {
      return res.json({
        success: true,
        message: 'No fee structures found for previous academic year',
        data: { students: [], previousAcademicYear: previousYearName, totalStudents: 0, totalDueAmount: 0, pagination: emptyPagination }
      });
    }

    const studentIds = students.map((s: any) => s._id);
    const payments = await FeePayment.find({
      ...orgBranchFilter,
      studentId: { $in: studentIds },
      status: { $ne: 'cancelled' }
    }).select('studentId status feeItems feeMonth feeMonths academicYear paymentDate').lean();
    const paymentsByStudent = new Map<string, any[]>();
    for (const payment of payments as any[]) {
      const sid = String(payment.studentId);
      paymentsByStudent.set(sid, [...(paymentsByStudent.get(sid) || []), payment]);
    }
    const yearMonths = academicYearMonths(previousYear);
    const yearStart = new Date(previousYear.startDate);
    const yearEnd = new Date(previousYear.endDate);

    // Find students with at least one unpaid fee structure
    const dueStudents: any[] = [];

    for (const student of students as any[]) {
      // Payments without a year belong to the previous year only if they were made during it
      const studentPayments = (paymentsByStudent.get(student._id.toString()) || []).filter((p: any) =>
        p.academicYear || new Date(p.paymentDate) <= yearEnd);
      const paidThatYear = studentPayments.some((p: any) => p.academicYear === previousYearName);
      const promotion = (student.promotionHistory || []).find((h: any) =>
        h.fromClassId && (isSameAcademicYear(h.fromAcademicYear, previousYearName)
          || (!h.fromAcademicYear && isSameAcademicYear(h.toAcademicYear, currentYear?.name))));

      // Students who joined after that year ended owe nothing for it
      const joined = student.dateOfAdmission || student.createdAt;
      if (!promotion && !paidThatYear && joined && new Date(joined) > yearEnd) continue;

      // Bill the class the student was in that year, not the one they were promoted to
      const classIdStr = String(promotion?.fromClassId || student.classId || '');
      const transportThen = transportOn(student, yearEnd);
      const applicableFees = feeStructures.filter((f: any) =>
        (f.isCommon || String(f.classId || '') === classIdStr) && isTransportFeeDue(f, transportThen));

      // A monthly fee is due for each month not paid; a yearly or one-time fee is due once
      const paidMonths = paidMonthsByStructure(
        studentPayments.filter((p: any) => p.academicYear || new Date(p.paymentDate) >= yearStart),
        previousYearName,
        applicableFees
      );
      const unpaidFees = applicableFees
        .map((f: any) => {
          const paid = paidMonths.get(String(f._id));
          const unpaidMonths = yearMonths.filter((month) => !paid?.has(month));
          return { ...f, unpaidMonths, due: roundCurrency((f.amount || 0) * (isMonthly(f) ? unpaidMonths.length : 1)) };
        })
        .filter((f: any) => f.unpaidMonths.length > 0);

      if (unpaidFees.length === 0) continue;

      const totalDueAmount = unpaidFees.reduce((sum: number, f: any) => sum + f.due, 0);

      dueStudents.push({
        studentId: student._id,
        studentName: student.name,
        admissionNo: student.admissionNo,
        class: student.class,
        section: student.section,
        guardianName: student.guardianName,
        guardianPhone: student.guardianPhone,
        guardianEmail: student.guardianEmail,
        academicYear: previousYearName,
        unpaidFees: unpaidFees.map((f: any) => ({
          feeStructureId: f._id,
          title: f.title,
          feeType: f.feeTypeName || f.feeType,
          amount: f.due,
          discountedAmount: f.due,
          unpaidMonths: isMonthly(f) ? f.unpaidMonths : undefined
        })),
        totalDueAmount: Number(totalDueAmount.toFixed(3))
      });
    }

    const totalDueAmount = dueStudents.reduce((sum, s) => sum + s.totalDueAmount, 0);

    // Apply search filter (name / admission no), then paginate
    const searchLower = typeof search === 'string' ? search.trim().toLowerCase() : '';
    const searchedStudents = searchLower
      ? dueStudents.filter((s: any) =>
          s.studentName?.toLowerCase().includes(searchLower) ||
          s.admissionNo?.toLowerCase().includes(searchLower)
        )
      : dueStudents;

    const total = searchedStudents.length;
    const pages = Math.max(1, Math.ceil(total / limitNum));
    const start = (pageNum - 1) * limitNum;
    const paginatedStudents = searchedStudents.slice(start, start + limitNum);

    const response: ApiResponse = {
      success: true,
      message: 'Previous year due students retrieved successfully',
      data: {
        students: paginatedStudents,
        previousAcademicYear: previousYearName,
        currentAcademicYear: currentYear?.name || allAcademicYears[0]?.name || null,
        totalStudents: dueStudents.length,
        totalDueAmount: Number(totalDueAmount.toFixed(3)),
        pagination: { page: pageNum, limit: limitNum, total, pages }
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Previous year due students error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Failed to fetch previous year due students'
    };
    res.status(500).json(response);
  }
});

export default router;