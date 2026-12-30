import express from 'express';
import { Account } from '../models/Account';
import { AccountTransaction } from '../models/AccountTransaction';
import { Branch } from '../models/Branch';
import { Income } from '../models/Income';
import { ActivityLog } from '../models/ActivityLog';
import { authenticate, checkPermission } from '../middleware/auth';
import { AuthenticatedRequest, ApiResponse } from '../types';

import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { toEndOfDay } from '../utils/dateRange';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

// @desc    Get all accounts
// @route   GET /api/accounts
// @access  Private
router.get('/', checkPermission('accounting', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const { accountType, isActive = 'true' } = req.query;
    
    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    if (accountType) filter.accountType = accountType;
    if (isActive) filter.isActive = isActive === 'true';

    const accounts = await Account.find(filter).sort({ accountName: 1 });

    const response: ApiResponse = {
      success: true,
      message: 'Accounts retrieved successfully',
      data: accounts
    };

    res.json(response);
  } catch (error) {
    console.error('Get accounts error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading accounts. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Create new account
// @route   POST /api/accounts
// @access  Private
router.post('/', checkPermission('accounting', 'create'), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      accountName,
      accountType,
      accountNumber,
      bankName,
      branchName,
      ifscCode,
      description
    } = req.body;
    const openingBalance = Number(req.body.openingBalance || 0);

    // Validate required fields
    if (!accountName || !accountType) {
      const response: ApiResponse = {
        success: false,
        message: 'Account name and type are required'
      };
      return res.status(400).json(response);
    }

    // Bank accounts should have bank details
    if (accountType === 'bank' && !accountNumber) {
      const response: ApiResponse = {
        success: false,
        message: 'Account number is required for bank accounts'
      };
      return res.status(400).json(response);
    }

    if (!Number.isFinite(openingBalance) || openingBalance < 0) {
      return res.status(400).json({ success: false, message: 'Opening balance must be zero or more' });
    }

    // Money is matched to accounts by branch, so an account without one would never be used
    const { organizationId, branchId } = getOrgBranchForCreate(req);
    const branch = branchId && await Branch.findOne({ _id: branchId, ...(organizationId && { organizationId }) }).select('organizationId');
    if (!branch) {
      return res.status(400).json({ success: false, message: 'Choose the branch this account belongs to' });
    }
    const scope = { organizationId: branch.organizationId, branchId: branch._id };

    const account = new Account({
      accountName,
      accountType,
      accountNumber,
      bankName,
      branchName,
      ifscCode,
      openingBalance,
      currentBalance: openingBalance,
      description,
      ...scope,
      createdBy: req.user!._id
    });

    await account.save();

    // Create opening balance transaction if > 0
    if (openingBalance > 0) {
      await AccountTransaction.create({
        transactionDate: new Date(),
        accountId: account._id,
        transactionType: 'credit',
        amount: openingBalance,
        referenceType: 'opening_balance',
        description: `Opening balance for ${accountName}`,
        balanceBefore: 0,
        balanceAfter: openingBalance,
        ...scope,
        createdBy: req.user!._id
      });
    }

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'CREATE',
      module: 'Accounts',
      details: `Created ${accountType} account: ${accountName}`,
      ipAddress: req.ip,
      branchId: account.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Account created successfully',
      data: account
    };

    res.status(201).json(response);
  } catch (error) {
    console.error('Create account error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while creating the account. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get account transactions
// @route   GET /api/accounts/:id/transactions
// @access  Private
router.get('/:id/transactions', checkPermission('accounting', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const { page = 1, limit = 50, startDate, endDate, isReconciled } = req.query;

    const account = await Account.findById(id);
    if (!account) {
      const response: ApiResponse = {
        success: false,
        message: 'Account was not found.'
      };
      return res.status(404).json(response);
    }

    // Check org + branch access
    if (req.user!.role === 'org_admin' && account.organizationId?.toString() !== req.user!.organizationId?.toString()) {
      const response: ApiResponse = {
        success: false,
        message: 'You do not have access to this account.'
      };
      return res.status(403).json(response);
    }
    if (!['platform_admin', 'org_admin'].includes(req.user!.role) && req.user!.branchId?.toString() !== account.branchId?.toString()) {
      const response: ApiResponse = {
        success: false,
        message: 'You do not have access to this account.'
      };
      return res.status(403).json(response);
    }

    const filter: any = { accountId: id };

    if (startDate && endDate) {
      filter.transactionDate = {
        $gte: new Date(startDate as string),
        $lte: toEndOfDay(endDate)
      };
    }

    if (isReconciled !== undefined) {
      filter.isReconciled = isReconciled === 'true';
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [transactions, total] = await Promise.all([
      AccountTransaction.find(filter)
        .sort({ transactionDate: -1 })
        .skip(skip)
        .limit(Number(limit)),
      AccountTransaction.countDocuments(filter)
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Account transactions retrieved successfully',
      data: {
        account,
        transactions
      },
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: (Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1)
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get account transactions error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading transactions. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Reconcile transactions
// @route   POST /api/accounts/:id/reconcile
// @access  Private
router.post('/:id/reconcile', checkPermission('accounting', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const { transactionIds, reconciledDate = new Date() } = req.body;

    if (!transactionIds || !Array.isArray(transactionIds) || transactionIds.length === 0) {
      const response: ApiResponse = {
        success: false,
        message: 'Transaction IDs are required'
      };
      return res.status(400).json(response);
    }

    const account = await Account.findById(id);
    if (!account) {
      const response: ApiResponse = {
        success: false,
        message: 'Account was not found.'
      };
      return res.status(404).json(response);
    }

    // Check org + branch access
    if (req.user!.role === 'org_admin' && account.organizationId?.toString() !== req.user!.organizationId?.toString()) {
      const response: ApiResponse = { success: false, message: 'You do not have access to this account.' };
      return res.status(403).json(response);
    }
    if (!['platform_admin', 'org_admin'].includes(req.user!.role) && req.user!.branchId?.toString() !== account.branchId?.toString()) {
      const response: ApiResponse = { success: false, message: 'You do not have access to this account.' };
      return res.status(403).json(response);
    }

    // Update transactions
    const result = await AccountTransaction.updateMany(
      {
        _id: { $in: transactionIds },
        accountId: id,
        isReconciled: false
      },
      {
        $set: {
          isReconciled: true,
          reconciledDate: new Date(reconciledDate)
        }
      }
    );

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Accounts',
      details: `Reconciled ${result.modifiedCount} transactions for account: ${account.accountName}`,
      ipAddress: req.ip,
      branchId: account.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: `Successfully reconciled ${result.modifiedCount} transactions`,
      data: { reconciledCount: result.modifiedCount }
    };

    res.json(response);
  } catch (error) {
    console.error('Reconcile transactions error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while reconciling transactions. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Update account
// @route   PUT /api/accounts/:id
// @access  Private
router.put('/:id', checkPermission('accounting', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    // Balances, type and branch are fixed: the account's transactions depend on them
    const updateData: any = {};
    for (const field of ['accountName', 'accountNumber', 'bankName', 'branchName', 'ifscCode', 'description', 'isActive']) {
      if (req.body[field] !== undefined) updateData[field] = req.body[field];
    }
    if (updateData.accountName !== undefined && !String(updateData.accountName).trim()) {
      return res.status(400).json({ success: false, message: 'Account name is required' });
    }

    const updateFilter: any = { _id: id };
    Object.assign(updateFilter, getOrgBranchFilter(req));

    if (updateData.accountNumber !== undefined && !String(updateData.accountNumber).trim()
      && await Account.exists({ ...updateFilter, accountType: 'bank' })) {
      return res.status(400).json({ success: false, message: 'Account number is required for bank accounts' });
    }

    const account = await Account.findOneAndUpdate(updateFilter, updateData, { new: true });

    if (!account) {
      const response: ApiResponse = {
        success: false,
        message: 'Account was not found.'
      };
      return res.status(404).json(response);
    }

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Accounts',
      details: `Updated account: ${account.accountName}`,
      ipAddress: req.ip,
      branchId: account.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Account updated successfully',
      data: account
    };

    res.json(response);
  } catch (error) {
    console.error('Update account error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while updating the account. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Delete an account that has never been used
// @route   DELETE /api/accounts/:id
// @access  Private
router.delete('/:id', checkPermission('accounting', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const account = await Account.findOne({ ...getOrgBranchFilter(req), _id: req.params.id });
    if (!account) {
      return res.status(404).json({ success: false, message: 'Account was not found.' });
    }

    const used = await AccountTransaction.exists({ accountId: account._id, referenceType: { $ne: 'opening_balance' } })
      || await Income.exists({ accountId: account._id });
    if (used) {
      return res.status(400).json({
        success: false,
        message: 'This account has transactions, so it cannot be deleted. Close it instead.'
      });
    }

    await account.deleteOne();
    await AccountTransaction.deleteMany({ accountId: account._id });

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'DELETE',
      module: 'Accounts',
      details: `Deleted ${account.accountType} account: ${account.accountName}`,
      ipAddress: req.ip,
      branchId: account.branchId
    });

    res.json({ success: true, message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the account. Please try again.' });
  }
});

export default router;
