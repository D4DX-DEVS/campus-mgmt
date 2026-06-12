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

import { getOrgBranchFilter } from '../utils/orgFilter';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

const generateReference = (prefix: string) => {
  const suffix = randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}${Date.now()}${suffix}`;
};

const roundCurrency = (amount: number) => Number(amount.toFixed(3));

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
  paymentMethod: payment.paymentMethod,
  paymentDate: new Date(payment.paymentDate),
  remarks: payment.remarks || undefined,
  academicYear: payment.academicYear || undefined,
  feeMonth: payment.feeMonth || undefined,
  discountAmount: payment.discountAmount != null ? payment.discountAmount : undefined,
  discountNote: payment.discountNote || undefined,
});

const normalizeEditablePaymentSnapshot = (snapshot: ReturnType<typeof getEditablePaymentSnapshot>) => ({
  paymentMethod: snapshot.paymentMethod,
  paymentDate: new Date(snapshot.paymentDate).toISOString(),
  remarks: snapshot.remarks || '',
  academicYear: snapshot.academicYear || '',
  feeMonth: snapshot.feeMonth || '',
  discountAmount: snapshot.discountAmount ?? 0,
  discountNote: snapshot.discountNote || '',
});

export const createFeePaymentRecord = async ({
  req,
  student,
  feeItems,
  paymentMethod,
  remarks,
  academicYear,
  feeMonth,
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
  paymentDate?: string;
  discountAmount?: number;
  discountNote?: string;
}) => {
  const subtotal = roundCurrency(
    feeItems.reduce((sum: number, item: any) => sum + (item.amount || 0), 0)
  );
  const discount = roundCurrency(Math.max(0, discountAmount || 0));
  const totalAmount = roundCurrency(Math.max(0, subtotal - discount));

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
    feeMonth,
    organizationId: req.user!.organizationId,
    branchId: req.user!.branchId || student.branchId,
    createdBy: req.user!._id
  });

  await feePayment.save();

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

  await ActivityLog.create({
    userId: req.user!._id,
    userName: req.user!.name,
    userRole: req.user!.role,
    action: 'CREATE',
    module: 'Fees',
    details: `Recorded fee payment: ${feePayment.receiptNo} - ${student.name} - Subtotal: ${currencyLabel} ${subtotal.toFixed(3)}${discountLog} (${feeDetails})`,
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
        { studentName: { $regex: search, $options: 'i' } },
        { receiptNo: { $regex: search, $options: 'i' } },
        { className: { $regex: search, $options: 'i' } },
        { class: { $regex: search, $options: 'i' } }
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
    if (status) filter.status = status;
    if (academicYear) filter.academicYear = academicYear;
    if (feeMonth) filter.feeMonth = feeMonth;
    filter.status = { $ne: 'cancelled' };

    if (startDate && endDate) {
      filter.paymentDate = {
        $gte: new Date(startDate as string),
        $lte: new Date(endDate as string)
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
      feeMonth: feeMonth || '',
    };

    const payments = await FeePayment.find(filter).select('feeItems').lean();
    const paidFeeStructureIds = payments.flatMap((p: any) =>
      (p.feeItems || []).map((item: any) => String(item.feeStructureId)).filter(Boolean)
    );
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

    const filter: any = {};

    Object.assign(filter, getOrgBranchFilter(req));

    if (academicYear) filter.academicYear = academicYear;
    if (feeMonth) filter.feeMonth = feeMonth;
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
    const { studentId, feeItems, paymentMethod, remarks, academicYear, feeMonth, paymentDate, discountAmount, discountNote } = req.body;

    // Validate student exists
    const student = await Student.findById(studentId);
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

    // Check for duplicate fee payments (same student + fee structure + period)
    const feeStructureIds = feeItems.map((item: any) => item.feeStructureId).filter(Boolean);
    if (feeStructureIds.length > 0) {
      const duplicateFilter: any = {
        studentId: student._id,
        status: { $ne: 'cancelled' },
        'feeItems.feeStructureId': { $in: feeStructureIds },
        academicYear: academicYear || '',
        feeMonth: feeMonth || '',
      };
      const existing = await FeePayment.findOne(duplicateFilter).lean();
      if (existing) {
        const paidTitles = (existing as any).feeItems
          .filter((item: any) => feeStructureIds.some((id: any) => id?.toString() === item.feeStructureId?.toString()))
          .map((item: any) => item.title)
          .join(', ');
        const response: ApiResponse = {
          success: false,
          message: `Fee already paid: ${paidTitles}`
        };
        return res.status(409).json(response);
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

    const students = await Student.find({ _id: { $in: studentIds } }).lean();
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

    const createdPayments = [];

    for (const payment of payments) {
      const student = studentMap.get(String(payment.studentId));
      if (!student) {
        continue;
      }

      // Check for duplicate fee payments for this student
      const feeStructureIds = payment.feeItems.map((item: any) => item.feeStructureId).filter(Boolean);
      if (feeStructureIds.length > 0) {
        const existing = await FeePayment.findOne({
          studentId: student._id,
          status: { $ne: 'cancelled' },
          'feeItems.feeStructureId': { $in: feeStructureIds },
          academicYear: academicYear || '',
          feeMonth: feeMonth || '',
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
      }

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

    const student = payment.studentId as any;
    const subtotalAmount = (payment.feeItems || []).reduce((sum: number, item: any) => sum + (item.amount || 0), 0);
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
      paymentMethod,
      paymentDate,
      remarks,
      academicYear,
      feeMonth,
      discountAmount,
      discountNote,
      reason,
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

    const previousValues = getEditablePaymentSnapshot(payment);
    const parsedDiscountAmount = discountAmount != null && discountAmount !== '' ? Math.max(0, parseFloat(String(discountAmount)) || 0) : undefined;
    const nextValues = {
      paymentMethod,
      paymentDate: nextPaymentDate,
      remarks: String(remarks || '').trim() || undefined,
      academicYear: String(academicYear || '').trim() || undefined,
      feeMonth: String(feeMonth || '').trim() || undefined,
      discountAmount: parsedDiscountAmount,
      discountNote: String(discountNote || '').trim() || undefined,
    };

    if (JSON.stringify(normalizeEditablePaymentSnapshot(previousValues)) === JSON.stringify(normalizeEditablePaymentSnapshot(nextValues))) {
      const response: ApiResponse = {
        success: false,
        message: 'No payment details were changed'
      };
      return res.status(400).json(response);
    }

    payment.paymentMethod = nextValues.paymentMethod;
    payment.paymentDate = nextValues.paymentDate;
    payment.remarks = nextValues.remarks;
    payment.academicYear = nextValues.academicYear;
    payment.feeMonth = nextValues.feeMonth;
    const newDiscount = parsedDiscountAmount !== undefined ? parsedDiscountAmount : 0;
    payment.discountAmount = newDiscount;
    payment.discountNote = nextValues.discountNote;
    // Recalculate totalAmount so it always equals sum(feeItems) - discountAmount
    const feeItemsSum = roundCurrency((payment.feeItems || []).reduce((s: number, item: any) => s + (item.amount || 0), 0));
    payment.totalAmount = roundCurrency(Math.max(0, feeItemsSum - newDiscount));
    payment.editHistory = payment.editHistory || [];
    payment.editHistory.push({
      editedAt: new Date(),
      editedBy: req.user!._id,
      editedByName: req.user!.name,
      reason: trimmedReason,
      previousValues,
      newValues: nextValues,
    } as any);
    await payment.save();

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
    const { feeMonth, classId, academicYear } = req.query;
    const orgBranchFilter = getOrgBranchFilter(req);

    if (!feeMonth || typeof feeMonth !== 'string') {
      return res.status(400).json({ success: false, message: 'feeMonth is required' });
    }

    const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    if (!MONTH_NAMES.includes(feeMonth)) {
      return res.status(400).json({ success: false, message: 'Invalid feeMonth value' });
    }

    const emptySummary = { totalStudents: 0, pendingCount: 0, paidCount: 0, totalDueAmount: 0, totalPaidAmount: 0 };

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
        data: { month: feeMonth, academicYear: null, status: 'no_academic_year', message: 'No academic year configured. Please set up an academic year first.', pending: [], paid: [], summary: emptySummary }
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
          pending: [], paid: [], summary: emptySummary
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
          pending: [], paid: [], summary: emptySummary
        }
      });
    }

    // Get active students
    const studentFilter: any = { ...orgBranchFilter, status: 'active' };
    if (classId) studentFilter.classId = classId;

    const students = await Student.find(studentFilter)
      .select('_id name admissionNo classId class section branchId guardianPhone guardianEmail guardianName isStaffChild')
      .lean();

    if (students.length === 0) {
      return res.json({
        success: true,
        message: 'Monthly due students retrieved successfully',
        data: { month: feeMonth, academicYear: targetAcademicYear, status: 'ok', pending: [], paid: [], summary: emptySummary }
      });
    }

    // Get fee structures for this academic year
    const uniqueClassIds = [...new Set(students.map((s: any) => s.classId?.toString()).filter(Boolean))];
    const feeStructures = await FeeStructure.find({
      ...orgBranchFilter,
      academicYear: targetAcademicYear,
      isActive: true,
      $or: [
        { classId: { $in: uniqueClassIds } },
        { isCommon: true }
      ]
    }).lean();

    if (feeStructures.length === 0) {
      return res.json({
        success: true,
        message: 'No fee structures found for this academic year',
        data: { month: feeMonth, academicYear: targetAcademicYear, status: 'ok', pending: [], paid: [], summary: emptySummary }
      });
    }

    // Get all payments for this month and academic year
    const studentIds = students.map((s: any) => s._id);
    const payments = await FeePayment.find({
      ...orgBranchFilter,
      studentId: { $in: studentIds },
      academicYear: targetAcademicYear,
      feeMonth: feeMonth,
      status: { $ne: 'cancelled' }
    }).select('studentId feeItems totalAmount').lean();

    // Build map: studentId -> Set of paid feeStructureIds + total paid
    const paidFeeMap = new Map<string, Set<string>>();
    const paidAmountMap = new Map<string, number>();
    for (const payment of payments as any[]) {
      const sid = payment.studentId.toString();
      if (!paidFeeMap.has(sid)) paidFeeMap.set(sid, new Set());
      if (!paidAmountMap.has(sid)) paidAmountMap.set(sid, 0);
      paidAmountMap.set(sid, paidAmountMap.get(sid)! + (payment.totalAmount || 0));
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
        if (f.isCommon) return true;
        return f.classId?.toString() === classIdStr;
      });

      if (applicableFees.length === 0) continue;

      const paidIds = paidFeeMap.get(student._id.toString()) || new Set<string>();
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
        const totalDueAmount = unpaidFees.reduce((sum: number, f: any) => {
          let amount = f.amount || 0;
          if (student.isStaffChild && f.staffDiscountPercent) {
            amount = amount * (1 - f.staffDiscountPercent / 100);
          }
          return sum + amount;
        }, 0);

        pendingStudents.push({
          ...studentBase,
          unpaidFees: unpaidFees.map((f: any) => ({
            feeStructureId: f._id,
            title: f.title,
            feeType: f.feeTypeName || f.feeType,
            amount: f.amount,
            discountedAmount: student.isStaffChild && f.staffDiscountPercent
              ? Number((f.amount * (1 - f.staffDiscountPercent / 100)).toFixed(3))
              : f.amount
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

    const response: ApiResponse = {
      success: true,
      message: 'Monthly due students retrieved successfully',
      data: {
        month: feeMonth,
        academicYear: targetAcademicYear,
        status: 'ok',
        pending: pendingStudents,
        paid: paidStudents,
        summary: {
          totalStudents: pendingStudents.length + paidStudents.length,
          pendingCount: pendingStudents.length,
          paidCount: paidStudents.length,
          totalDueAmount: Number(totalDueAmount.toFixed(3)),
          totalPaidAmount: Number(totalPaidAmount.toFixed(3))
        }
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
    const { classId } = req.query;
    const orgBranchFilter = getOrgBranchFilter(req);

    // Fetch all academic years for this org/branch sorted by startDate desc
    const allAcademicYears = await AcademicYear.find(orgBranchFilter)
      .sort({ startDate: -1 })
      .lean();

    if (allAcademicYears.length < 2) {
      return res.json({
        success: true,
        message: 'No previous academic year found',
        data: { students: [], previousAcademicYear: null, totalStudents: 0, totalDueAmount: 0 }
      });
    }

    // Determine current and previous academic year
    const currentYear = allAcademicYears.find((y: any) => y.isCurrent);
    let previousYear: any = null;

    if (currentYear) {
      const currentIndex = allAcademicYears.findIndex((y: any) => y._id.toString() === currentYear._id.toString());
      if (currentIndex < allAcademicYears.length - 1) {
        previousYear = allAcademicYears[currentIndex + 1];
      }
    } else {
      // No current year marked — use the second most recent
      previousYear = allAcademicYears[1];
    }

    if (!previousYear) {
      return res.json({
        success: true,
        message: 'No previous academic year found',
        data: { students: [], previousAcademicYear: null, totalStudents: 0, totalDueAmount: 0 }
      });
    }

    const previousYearName: string = previousYear.name;

    // Get active students (optionally filtered by class)
    const studentFilter: any = { ...orgBranchFilter, status: 'active' };
    if (classId) studentFilter.classId = classId;

    const students = await Student.find(studentFilter)
      .select('_id name admissionNo classId class section branchId guardianPhone guardianEmail guardianName isStaffChild')
      .lean();

    if (students.length === 0) {
      return res.json({
        success: true,
        message: 'Previous year due students retrieved successfully',
        data: { students: [], previousAcademicYear: previousYearName, totalStudents: 0, totalDueAmount: 0 }
      });
    }

    // Get fee structures for the previous academic year
    const uniqueClassIds = [...new Set(students.map((s: any) => s.classId?.toString()).filter(Boolean))];
    const feeStructures = await FeeStructure.find({
      ...orgBranchFilter,
      academicYear: previousYearName,
      isActive: true,
      $or: [
        { classId: { $in: uniqueClassIds } },
        { isCommon: true }
      ]
    }).lean();

    if (feeStructures.length === 0) {
      return res.json({
        success: true,
        message: 'No fee structures found for previous academic year',
        data: { students: [], previousAcademicYear: previousYearName, totalStudents: 0, totalDueAmount: 0 }
      });
    }

    // Get all payments for the previous academic year for these students
    const studentIds = students.map((s: any) => s._id);
    const payments = await FeePayment.find({
      ...orgBranchFilter,
      studentId: { $in: studentIds },
      academicYear: previousYearName,
      status: { $ne: 'cancelled' }
    }).select('studentId feeItems').lean();

    // Build map: studentId -> Set of paid feeStructureIds
    const paidFeeMap = new Map<string, Set<string>>();
    for (const payment of payments as any[]) {
      const sid = payment.studentId.toString();
      if (!paidFeeMap.has(sid)) paidFeeMap.set(sid, new Set());
      for (const item of (payment.feeItems || [])) {
        if (item.feeStructureId) {
          paidFeeMap.get(sid)!.add(item.feeStructureId.toString());
        }
      }
    }

    // Find students with at least one unpaid fee structure
    const dueStudents: any[] = [];

    for (const student of students as any[]) {
      const classIdStr = student.classId?.toString();

      const applicableFees = feeStructures.filter((f: any) => {
        if (f.isCommon) return true;
        return f.classId?.toString() === classIdStr;
      });

      if (applicableFees.length === 0) continue;

      const paidIds = paidFeeMap.get(student._id.toString()) || new Set<string>();
      const unpaidFees = applicableFees.filter((f: any) => !paidIds.has(f._id.toString()));

      if (unpaidFees.length === 0) continue;

      const totalDueAmount = unpaidFees.reduce((sum: number, f: any) => {
        let amount = f.amount || 0;
        if (student.isStaffChild && f.staffDiscountPercent) {
          amount = amount * (1 - f.staffDiscountPercent / 100);
        }
        return sum + amount;
      }, 0);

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
          amount: f.amount,
          discountedAmount: student.isStaffChild && f.staffDiscountPercent
            ? Number((f.amount * (1 - f.staffDiscountPercent / 100)).toFixed(3))
            : f.amount
        })),
        totalDueAmount: Number(totalDueAmount.toFixed(3))
      });
    }

    const totalDueAmount = dueStudents.reduce((sum, s) => sum + s.totalDueAmount, 0);

    const response: ApiResponse = {
      success: true,
      message: 'Previous year due students retrieved successfully',
      data: {
        students: dueStudents,
        previousAcademicYear: previousYearName,
        currentAcademicYear: currentYear?.name || allAcademicYears[0]?.name || null,
        totalStudents: dueStudents.length,
        totalDueAmount: Number(totalDueAmount.toFixed(3))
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