import express from 'express';
import { Income } from '../models/Income';
import { ActivityLog } from '../models/ActivityLog';
import { Account } from '../models/Account';
import { AccountTransaction } from '../models/AccountTransaction';
import { Organization } from '../models/Organization';
import { Branch } from '../models/Branch';
import { authenticate, checkPermission } from '../middleware/auth';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { resolveSettings } from '../utils/resolveSettings';
import { getNextNumber } from '../utils/sequence';
import { getAuthorisedSignatureUrl } from '../utils/authorisedSignature';

import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { toEndOfDay } from '../utils/dateRange';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

// @desc    Get all income entries
// @route   GET /api/income
// @access  Private
router.get('/', checkPermission('income', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      category = '',
      paymentMethod = '',
      startDate = '',
      endDate = ''
    } = req.query;

    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    if (search) {
      filter.$or = [
        { receiptNo: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { receivedFrom: { $regex: search, $options: 'i' } }
      ];
    }

    if (category) filter.category = category;
    if (paymentMethod) filter.paymentMethod = paymentMethod;

    if (startDate && endDate) {
      filter.date = {
        $gte: new Date(startDate as string),
        $lte: toEndOfDay(endDate)
      };
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [incomes, total] = await Promise.all([
      Income.find(filter)
        .sort({ date: -1 })
        .skip(skip)
        .limit(Number(limit))
        .populate('accountId', 'accountName accountType'),
      Income.countDocuments(filter)
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Income entries retrieved successfully',
      data: incomes,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: (Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1)
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get income error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading income entries. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Create new income entry
// @route   POST /api/income
// @access  Private
router.post('/', checkPermission('income', 'create'), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      date,
      category,
      description,
      amount,
      paymentMethod,
      receivedFrom,
      contactInfo,
      accountId,
      remarks
    } = req.body;

    // Validate required fields
    if (!category || !description || !amount || !receivedFrom) {
      const response: ApiResponse = {
        success: false,
        message: 'Category, description, amount, and source are required'
      };
      return res.status(400).json(response);
    }

    // Resolve org + branch context (supports user.branchId, body.branchId, and query.branchId)
    const orgBranch = getOrgBranchForCreate(req);

    // Generate sequential receipt number (per branch, per fiscal year)
    const incomeDate = date ? new Date(date) : new Date();
    const receiptNo = await getNextNumber('INC', orgBranch.branchId?.toString(), incomeDate);

    const income = new Income({
      receiptNo,
      date: incomeDate,
      category,
      description,
      amount: Number(amount),
      paymentMethod,
      receivedFrom,
      contactInfo,
      accountId,
      remarks,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId,
      createdBy: req.user!._id
    });

    await income.save();

    // Update account balance if accountId provided
    if (accountId) {
      const account = await Account.findById(accountId);
      if (account) {
        const balanceBefore = account.currentBalance;
        const balanceAfter = balanceBefore + Number(amount);

        // Update account balance
        account.currentBalance = balanceAfter;
        await account.save();

        // Create account transaction
        await AccountTransaction.create({
          transactionDate: income.date,
          accountId,
          transactionType: 'credit',
          amount: Number(amount),
          referenceType: 'adjustment',
          referenceId: income._id,
          referenceNo: income.receiptNo,
          description: `Income: ${description}`,
          balanceBefore,
          balanceAfter,
          organizationId: orgBranch.organizationId,
          branchId: orgBranch.branchId,
          createdBy: req.user!._id
        });
      }
    }

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'CREATE',
      module: 'Income',
      details: `Recorded income: ${receiptNo} - ${category} - ${amount}`,
      ipAddress: req.ip,
      branchId: income.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Income recorded successfully',
      data: income
    };

    res.status(201).json(response);
  } catch (error) {
    console.error('Create income error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while recording the income. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get income statistics
// @route   GET /api/income/stats
// @access  Private
router.get('/stats/overview', checkPermission('income', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    const [
      totalIncome,
      monthlyIncome,
      categoryStats
    ] = await Promise.all([
      Income.aggregate([
        { $match: filter },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }
      ]),
      Income.aggregate([
        { $match: { ...filter, date: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }
      ]),
      Income.aggregate([
        { $match: filter },
        { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } }
      ])
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Income statistics retrieved successfully',
      data: {
        totalIncome: totalIncome[0] || { total: 0, count: 0 },
        monthlyIncome: monthlyIncome[0] || { total: 0, count: 0 },
        categoryStats
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get income stats error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading income statistics. Please try again.'
    };
    res.status(500).json(response);
  }
});

// Shared org/branch access check for a single income document
const getIncomeAccessError = (req: AuthenticatedRequest, income: any): string | null => {
  if (req.user!.role === 'org_admin' && income.organizationId?.toString() !== req.user!.organizationId?.toString()) {
    return 'You do not have access to this income entry.';
  }
  if (!['platform_admin', 'org_admin'].includes(req.user!.role) && req.user!.branchId?.toString() !== income.branchId?.toString()) {
    return 'You do not have access to this income entry.';
  }
  return null;
};

// @desc    Update income entry
// @route   PUT /api/income/:id
// @access  Private
router.put('/:id', checkPermission('income', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;

    const income = await Income.findById(id);
    if (!income) {
      const response: ApiResponse = { success: false, message: 'Income entry was not found.' };
      return res.status(404).json(response);
    }

    const accessError = getIncomeAccessError(req, income);
    if (accessError) {
      return res.status(403).json({ success: false, message: accessError });
    }

    const { date, category, description, amount, paymentMethod, receivedFrom, contactInfo, accountId, remarks } = req.body;

    if (amount !== undefined && (isNaN(Number(amount)) || Number(amount) <= 0)) {
      return res.status(400).json({ success: false, message: 'Amount must be a positive number.' });
    }

    const oldAmount = income.amount;
    const oldAccountId = income.accountId?.toString();
    const newAmount = amount !== undefined ? Number(amount) : oldAmount;
    const newAccountId = accountId !== undefined ? (accountId || undefined) : income.accountId;

    // Reverse old account posting if the account or amount changed
    const accountChanged = (newAccountId?.toString() || '') !== (oldAccountId || '');
    const amountChanged = newAmount !== oldAmount;
    if (oldAccountId && (accountChanged || amountChanged)) {
      const oldAccount = await Account.findById(oldAccountId);
      if (oldAccount) {
        oldAccount.currentBalance -= oldAmount;
        await oldAccount.save();
      }
      await AccountTransaction.deleteOne({ referenceType: 'adjustment', referenceId: income._id });
    }

    // Apply updates
    if (date !== undefined) income.date = new Date(date);
    if (category !== undefined) income.category = category;
    if (description !== undefined) income.description = description;
    if (amount !== undefined) income.amount = newAmount;
    if (paymentMethod !== undefined) income.paymentMethod = paymentMethod;
    if (receivedFrom !== undefined) income.receivedFrom = receivedFrom;
    if (contactInfo !== undefined) income.contactInfo = contactInfo;
    if (accountId !== undefined) income.accountId = accountId || undefined;
    if (remarks !== undefined) income.remarks = remarks;
    await income.save();

    // Post to the (new) account if needed
    if (income.accountId && (accountChanged || amountChanged)) {
      const account = await Account.findById(income.accountId);
      if (account) {
        const balanceBefore = account.currentBalance;
        const balanceAfter = balanceBefore + income.amount;
        account.currentBalance = balanceAfter;
        await account.save();

        await AccountTransaction.create({
          transactionDate: income.date,
          accountId: income.accountId,
          transactionType: 'credit',
          amount: income.amount,
          referenceType: 'adjustment',
          referenceId: income._id,
          referenceNo: income.receiptNo,
          description: `Income: ${income.description}`,
          balanceBefore,
          balanceAfter,
          organizationId: income.organizationId,
          branchId: income.branchId,
          createdBy: req.user!._id
        });
      }
    }

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Income',
      details: `Updated income: ${income.receiptNo} - ${income.category} - ${income.amount}`,
      ipAddress: req.ip,
      branchId: income.branchId
    });

    const populated = await Income.findById(income._id).populate('accountId', 'accountName accountType');

    const response: ApiResponse = {
      success: true,
      message: 'Income entry updated successfully',
      data: populated
    };
    res.json(response);
  } catch (error) {
    console.error('Update income error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while updating the income entry. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get receipt data for an income entry (donations, rentals, etc.)
// @route   GET /api/income/:id/receipt-data
// @access  Private
router.get('/:id/receipt-data', checkPermission('income', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const income = await Income.findById(req.params.id);
    if (!income) {
      return res.status(404).json({ success: false, message: 'Income entry was not found.' });
    }

    const accessError = getIncomeAccessError(req, income);
    if (accessError) {
      return res.status(403).json({ success: false, message: accessError });
    }

    const receiptBranch = income.branchId ? await Branch.findById(income.branchId).lean() : null;
    const receiptOrg = income.organizationId ? await Organization.findById(income.organizationId).lean() : null;
    const settings = resolveSettings(receiptOrg || {}, receiptBranch);
    const authorisedSignature = await getAuthorisedSignatureUrl(income.organizationId);

    // Shape mirrors the fee receipt-data contract so the same PDF template can render it
    const receiptData = {
      receiptNo: income.receiptNo,
      transactionId: income.receiptNo,
      receiptType: 'income',
      studentName: income.receivedFrom,
      receivedFrom: income.receivedFrom,
      class: income.category,
      admissionNo: income.contactInfo || '',
      feeType: income.category,
      feeItems: [{ title: income.description, feeType: income.category, amount: income.amount }],
      amount: income.amount,
      totalAmount: income.amount,
      subtotalAmount: income.amount,
      discountAmount: 0,
      discountNote: '',
      paymentMethod: income.paymentMethod,
      paymentDate: income.date,
      remarks: income.remarks,
      status: 'paid',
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

    res.json({ success: true, message: 'Receipt data retrieved successfully', data: receiptData });
  } catch (error) {
    console.error('Get income receipt data error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading the receipt. Please try again.' });
  }
});

// @desc    Delete income entry
// @route   DELETE /api/income/:id
// @access  Private
router.delete('/:id', checkPermission('income', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;

    const income = await Income.findById(id);
    if (!income) {
      const response: ApiResponse = {
        success: false,
        message: 'Income entry was not found.'
      };
      return res.status(404).json(response);
    }

    // Check org + branch access
    const accessError = getIncomeAccessError(req, income);
    if (accessError) {
      return res.status(403).json({ success: false, message: accessError });
    }

    // Reverse account transaction if exists
    if (income.accountId) {
      const account = await Account.findById(income.accountId);
      if (account) {
        account.currentBalance -= income.amount;
        await account.save();

        // Mark transaction as reversed (or delete it)
        await AccountTransaction.deleteOne({
          referenceType: 'adjustment',
          referenceId: income._id
        });
      }
    }

    await income.deleteOne();

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'DELETE',
      module: 'Income',
      details: `Deleted income: ${income.receiptNo} - ${income.category}`,
      ipAddress: req.ip,
      branchId: income.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Income entry deleted successfully'
    };

    res.json(response);
  } catch (error) {
    console.error('Delete income error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while deleting the income entry. Please try again.'
    };
    res.status(500).json(response);
  }
});

export default router;
