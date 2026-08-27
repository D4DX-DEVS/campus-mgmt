import express from 'express';
import mongoose from 'mongoose';
import { Invoice } from '../models/Invoice';
import { Student } from '../models/Student';
import { AcademicYear } from '../models/AcademicYear';
import { ActivityLog } from '../models/ActivityLog';
import { Organization } from '../models/Organization';
import { Branch } from '../models/Branch';
import { authenticate, checkPermission } from '../middleware/auth';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter } from '../utils/orgFilter';
import { getNextNumber } from '../utils/sequence';
import { resolveSettings } from '../utils/resolveSettings';
import { getAuthorisedSignatureUrl } from '../utils/authorisedSignature';
import {
  isFeeMonthName,
  lastDayOfFeeMonth,
  loadUnpaidStructuresForStudent,
  toDateKey,
} from '../utils/feeOutstanding';
import { sumValidInvoicePayments } from '../utils/invoicePayment';
import { ensureInvoicesCollection, logInvoiceError } from '../utils/ensureInvoicesCollection';

const router = express.Router();
router.use(authenticate);

const roundCurrency = (amount: number) => Number((amount || 0).toFixed(3));

const getInvoiceAccessError = (req: AuthenticatedRequest, invoice: any) => {
  if (req.user!.role === 'org_admin' && invoice.organizationId?.toString() !== req.user!.organizationId?.toString()) {
    return 'Access denied to this invoice';
  }

  if (!['platform_admin', 'org_admin'].includes(req.user!.role) && req.user!.branchId?.toString() !== invoice.branchId?.toString()) {
    return 'Access denied to this invoice';
  }

  return null;
};

const studentInScope = (req: AuthenticatedRequest, student: any) => {
  const filter = getOrgBranchFilter(req);
  if (filter.organizationId && student.organizationId?.toString() !== filter.organizationId.toString()) {
    return false;
  }
  if (filter.branchId && student.branchId?.toString() !== filter.branchId.toString()) {
    return false;
  }
  return true;
};

const withComputedAmounts = async (invoice: any) => {
  const totals = await sumValidInvoicePayments(invoice._id, invoice.totalAmount);
  const dueDate = new Date(invoice.dueDate);
  const derivedOverdue = invoice.status === 'issued' && toDateKey(dueDate) < toDateKey(new Date());
  return {
    ...invoice,
    amountPaid: totals.amountPaid,
    balanceDue: totals.balanceDue,
    derivedOverdue,
    linkedPayments: totals.payments,
  };
};

// @desc    List invoices
// @route   GET /api/invoices
// @access  Private (fees:read)
router.get('/', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      status = '',
      academicYear = '',
      feeMonth = '',
      classId = '',
      studentId = '',
    } = req.query;

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 10));

    const filter: any = { ...getOrgBranchFilter(req) };

    if (academicYear) filter.academicYear = academicYear;
    if (feeMonth) filter.feeMonth = feeMonth;
    if (classId) filter.classId = classId;
    if (studentId) filter.studentId = studentId;

    if (status === 'overdue') {
      filter.status = 'issued';
      filter.dueDate = { $lt: new Date(new Date().setHours(0, 0, 0, 0)) };
    } else if (status) {
      filter.status = status;
    }

    if (search) {
      filter.$or = [
        { invoiceNo: { $regex: search, $options: 'i' } },
        { studentName: { $regex: search, $options: 'i' } },
        { admissionNo: { $regex: search, $options: 'i' } },
      ];
    }

    const [invoices, total] = await Promise.all([
      Invoice.find(filter)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Invoice.countDocuments(filter),
    ]);

    const data = await Promise.all(invoices.map((invoice) => withComputedAmounts(invoice)));

    const response: ApiResponse = {
      success: true,
      message: 'Invoices retrieved successfully',
      data,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.max(1, Math.ceil(total / limitNum)),
      },
    };
    res.json(response);
  } catch (error) {
    console.error('List invoices error:', error);
    res.status(500).json({ success: false, message: 'Failed to load invoices' });
  }
});

// @desc    Get invoice
// @route   GET /api/invoices/:id
// @access  Private (fees:read)
router.get('/:id', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice id' });
    }

    const invoice = await Invoice.findById(req.params.id).lean();
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice was not found.' });
    }

    const accessError = getInvoiceAccessError(req, invoice);
    if (accessError) {
      return res.status(403).json({ success: false, message: accessError });
    }

    res.json({
      success: true,
      message: 'Invoice retrieved successfully',
      data: await withComputedAmounts(invoice),
    });
  } catch (error) {
    console.error('Get invoice error:', error);
    res.status(500).json({ success: false, message: 'Failed to load invoice' });
  }
});

// @desc    Invoice PDF payload (school snapshot + computed paid/balance)
// @route   GET /api/invoices/:id/pdf-data
// @access  Private (fees:read)
router.get('/:id/pdf-data', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice id' });
    }

    const invoice = await Invoice.findById(req.params.id).lean();
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice was not found.' });
    }

    const accessError = getInvoiceAccessError(req, invoice);
    if (accessError) {
      return res.status(403).json({ success: false, message: accessError });
    }

    const [branch, org] = await Promise.all([
      Branch.findById(invoice.branchId).lean(),
      Organization.findById(invoice.organizationId).lean(),
    ]);

    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found for this invoice' });
    }

    const settings = resolveSettings(org, branch);
    const authorisedSignature = await getAuthorisedSignatureUrl(invoice.organizationId);
    const computed = await withComputedAmounts(invoice);

    res.json({
      success: true,
      message: 'Invoice PDF data retrieved successfully',
      data: {
        ...computed,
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
          taxNumber: (settings as any).taxId || '',
          registrationNumber: settings.registrationNumber || '',
          footerText: settings.footerText || '',
          authorisedSignature,
        },
      },
    });
  } catch (error) {
    console.error('Invoice PDF data error:', error);
    res.status(500).json({ success: false, message: 'Failed to load invoice PDF data' });
  }
});

// @desc    Generate invoice from currently unpaid applicable fees
// @route   POST /api/invoices
// @access  Private (fees:create)
router.post('/', checkPermission('fees', 'create'), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      studentId,
      academicYear,
      feeMonth,
      feeStructureIds,
      dueDate,
      discountAmount,
      discountNote,
      notes,
    } = req.body;

    if (!studentId) {
      return res.status(400).json({ success: false, message: 'studentId is required' });
    }
    if (!academicYear || typeof academicYear !== 'string') {
      return res.status(400).json({ success: false, message: 'academicYear is required' });
    }
    if (!feeMonth || !isFeeMonthName(String(feeMonth))) {
      return res.status(400).json({ success: false, message: 'A valid feeMonth is required' });
    }

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student was not found.' });
    }
    if (!studentInScope(req, student)) {
      return res.status(403).json({ success: false, message: 'Access denied to this student' });
    }

    const orgBranchFilter = getOrgBranchFilter(req);
    const academicYearDoc = await AcademicYear.findOne({ ...orgBranchFilter, name: academicYear }).lean();
    if (!academicYearDoc) {
      return res.status(400).json({ success: false, message: 'Academic year was not found.' });
    }

    const unpaid = await loadUnpaidStructuresForStudent({
      orgBranchFilter,
      student,
      academicYear,
      feeMonth,
    });

    if (unpaid.length === 0) {
      return res.status(400).json({ success: false, message: 'This student has no unpaid fees for the selected month.' });
    }

    const requestedIds: string[] = Array.isArray(feeStructureIds)
      ? feeStructureIds.map(String).filter(Boolean)
      : [];
    const uniqueRequested = [...new Set(requestedIds)];
    const selected = uniqueRequested.length > 0
      ? unpaid.filter((structure: any) => uniqueRequested.includes(structure._id.toString()))
      : unpaid;

    if (uniqueRequested.length > 0 && selected.length !== uniqueRequested.length) {
      return res.status(400).json({
        success: false,
        message: 'One or more selected fees are not currently unpaid for this student and month.',
      });
    }

    if (selected.length === 0) {
      return res.status(400).json({ success: false, message: 'No unpaid fee items available to invoice.' });
    }

    const structureIds = selected.map((structure: any) => structure._id);
    const duplicate = await Invoice.findOne({
      organizationId: student.organizationId,
      studentId: student._id,
      academicYear,
      feeMonth,
      status: { $in: ['issued', 'paid'] },
      'lineItems.feeStructureId': { $in: structureIds },
    }).lean();

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `An active invoice already exists for one or more of these fees (${(duplicate as any).invoiceNo}). Cancel it first to regenerate.`,
      });
    }

    const lineItems = selected.map((structure: any) => ({
      feeStructureId: structure._id,
      title: structure.title,
      feeType: structure.feeTypeName || structure.feeType,
      amount: roundCurrency(structure.amount || 0),
      transportDistanceGroup: structure.transportDistanceGroup,
    }));

    const subtotal = roundCurrency(lineItems.reduce((sum, item) => sum + item.amount, 0));
    const discount = roundCurrency(Math.max(0, Number(discountAmount) || 0));
    if (discount > subtotal) {
      return res.status(400).json({ success: false, message: 'Discount cannot exceed the invoice subtotal.' });
    }
    const totalAmount = roundCurrency(Math.max(0, subtotal - discount));

    const resolvedDueDate = dueDate
      ? new Date(dueDate)
      : lastDayOfFeeMonth(feeMonth, (academicYearDoc as any).startDate);
    if (Number.isNaN(resolvedDueDate.getTime())) {
      return res.status(400).json({ success: false, message: 'dueDate is invalid' });
    }

    const invoiceNo = await getNextNumber('INV', student.branchId?.toString());

    await ensureInvoicesCollection();

    try {
      const invoice = await Invoice.create({
        invoiceNo,
        organizationId: student.organizationId,
        branchId: student.branchId,
        studentId: student._id,
        studentName: student.name,
        admissionNo: student.admissionNo,
        classId: student.classId,
        className: (student as any).class || '',
        divisionName: (student as any).section || '',
        academicYear,
        feeMonth,
        invoiceDate: new Date(),
        dueDate: resolvedDueDate,
        lineItems,
        subtotal,
        discountAmount: discount,
        discountNote: typeof discountNote === 'string' ? discountNote.trim() : undefined,
        totalAmount,
        status: 'issued',
        notes: typeof notes === 'string' ? notes.trim() : undefined,
        createdBy: req.user!._id,
      });

      await ActivityLog.create({
        userId: req.user!._id,
        userName: req.user!.name,
        userRole: req.user!.role,
        action: 'CREATE',
        module: 'Fees',
        details: `Generated invoice ${invoice.invoiceNo} for ${student.name} (${feeMonth} ${academicYear}) - ${totalAmount}`,
        ipAddress: req.ip,
        branchId: invoice.branchId,
        organizationId: invoice.organizationId,
      }).catch(() => undefined);

      res.status(201).json({
        success: true,
        message: 'Invoice generated successfully',
        data: await withComputedAmounts(invoice.toObject()),
      });
    } catch (createError: any) {
      if (createError?.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'An active invoice already exists for one or more of these fees.',
        });
      }
      throw createError;
    }
  } catch (error) {
    logInvoiceError('Create invoice error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate invoice' });
  }
});

// @desc    Cancel an issued invoice
// @route   POST /api/invoices/:id/cancel
// @access  Private (fees:update)
router.post('/:id/cancel', checkPermission('fees', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice id' });
    }

    const reason = String(req.body.reason || '').trim();
    if (!reason) {
      return res.status(400).json({ success: false, message: 'Please provide a reason for cancelling this invoice.' });
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice was not found.' });
    }

    const accessError = getInvoiceAccessError(req, invoice);
    if (accessError) {
      return res.status(403).json({ success: false, message: accessError });
    }

    if (invoice.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'This invoice is already cancelled.' });
    }

    if (invoice.status === 'paid') {
      return res.status(400).json({
        success: false,
        message: 'Paid invoices cannot be cancelled. Cancel the linked payment first if the receipt must be voided.',
      });
    }

    invoice.status = 'cancelled';
    invoice.cancelledAt = new Date();
    invoice.cancelledBy = req.user!._id as any;
    invoice.cancellationReason = reason;
    await invoice.save();

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Fees',
      details: `Cancelled invoice ${invoice.invoiceNo} - ${invoice.studentName} - Reason: ${reason}`,
      ipAddress: req.ip,
      branchId: invoice.branchId,
      organizationId: invoice.organizationId,
    }).catch(() => undefined);

    res.json({
      success: true,
      message: 'Invoice cancelled successfully',
      data: await withComputedAmounts(invoice.toObject()),
    });
  } catch (error) {
    console.error('Cancel invoice error:', error);
    res.status(500).json({ success: false, message: 'Failed to cancel invoice' });
  }
});

export default router;
