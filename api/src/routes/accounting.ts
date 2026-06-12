import express from 'express';
import { FeePayment } from '../models/FeePayment';
import { Expense } from '../models/Expense';
import { PayrollEntry } from '../models/PayrollEntry';
import { authenticate, checkPermission } from '../middleware/auth';
import { validateQuery } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import Joi from 'joi';

import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';

const router = express.Router();
router.use(authenticate);

// Helper: set a date-string to end of that day (23:59:59.999 UTC)
const toEndOfDay = (dateStr: string): Date => {
  const d = new Date(dateStr);
  d.setUTCHours(23, 59, 59, 999);
  return d;
};

// Validation schemas
const dateRangeSchema = Joi.object({
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(10),
  transactionType: Joi.string().valid('all', 'income', 'expense').optional(),
  search: Joi.string().allow('').optional(),
});

const ledgerQuerySchema = Joi.object({
  accountType: Joi.string().valid('all', 'fees', 'expenses', 'payroll').optional(),
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(10),
});

const balanceSheetSchema = Joi.object({
  asOfDate: Joi.date().optional(),
});

const annualReportSchema = Joi.object({
  year: Joi.number().integer().min(2000).max(2100).optional(),
});

// GET /api/accounting/daybook - Get day book entries (chronological transactions)
router.get(
  '/daybook',
  checkPermission('accounting', 'read'),
  validateQuery(dateRangeSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { startDate, endDate, page = 1, limit = 10, transactionType = 'all', search = '' } = req.query;
      const skip = (Number(page) - 1) * Number(limit);

      // Build date filter
      const dateFilter: any = {};
      if (startDate) {
        dateFilter.$gte = new Date(startDate as string);
      } else {
        // Default to current month
        const now = new Date();
        dateFilter.$gte = new Date(now.getFullYear(), now.getMonth(), 1);
      }
      if (endDate) {
        dateFilter.$lte = toEndOfDay(endDate as string);
      } else {
        dateFilter.$lte = new Date();
      }

      // Branch filter
      const branchFilter: any = {};
      Object.assign(branchFilter, getOrgBranchFilter(req));

      // Aggregation pipeline to combine all transactions
      const transactions: any[] = [];

      // Fetch fee payments (income)
      if (transactionType === 'all' || transactionType === 'income') {
        const feePayments = await FeePayment.find({
          ...branchFilter,
          paymentDate: dateFilter,
          status: 'paid',
        })
          .populate('studentId', 'name admissionNo')
          .populate('classId', 'name')
          .populate('branchId', 'name')
          .sort({ paymentDate: -1 })
          .lean();

        feePayments.forEach((payment: any) => {
          transactions.push({
            _id: payment._id,
            date: payment.paymentDate,
            type: 'income',
            category: 'Fee Payment',
            description: `Fee payment from ${payment.studentId?.name || 'Unknown'} - Receipt #${payment.receiptNo}`,
            amount: payment.totalAmount || 0,
            paymentMethod: payment.paymentMethod,
            referenceNumber: payment.receiptNo,
            studentName: payment.studentId?.name,
            className: payment.classId?.name,
            branchName: payment.branchId?.name,
          });
        });
      }

      // Fetch expenses
      if (transactionType === 'all' || transactionType === 'expense') {
        const expenses = await Expense.find({
          ...branchFilter,
          date: dateFilter,
        })
          .populate('branchId', 'name')
          .sort({ date: -1 })
          .lean();

        expenses.forEach((expense: any) => {
          transactions.push({
            _id: expense._id,
            date: expense.date,
            type: 'expense',
            category: expense.category || 'Uncategorized',
            description: expense.description,
            amount: expense.amount,
            paymentMethod: expense.paymentMethod,
            referenceNumber: expense.voucherNo,
            branchName: expense.branchId?.name,
          });
        });
      }

      // Sort all transactions by date (descending)
      transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      // Apply search filter
      let filteredTransactions = transactions;
      if (search) {
        const searchLower = (search as string).toLowerCase();
        filteredTransactions = transactions.filter(
          (t) =>
            t.description?.toLowerCase().includes(searchLower) ||
            t.category?.toLowerCase().includes(searchLower) ||
            t.referenceNumber?.toLowerCase().includes(searchLower) ||
            t.studentName?.toLowerCase().includes(searchLower)
        );
      }

      // Pagination
      const total = filteredTransactions.length;
      const paginatedTransactions = filteredTransactions.slice(skip, skip + Number(limit));

      // Calculate totals
      const totalIncome = filteredTransactions
        .filter((t) => t.type === 'income')
        .reduce((sum, t) => sum + t.amount, 0);
      const totalExpense = filteredTransactions
        .filter((t) => t.type === 'expense')
        .reduce((sum, t) => sum + t.amount, 0);

      res.json({
        success: true,
        data: {
          transactions: paginatedTransactions,
          pagination: {
            currentPage: Number(page),
            totalPages: (Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1),
            totalItems: total,
            itemsPerPage: Number(limit),
          },
          summary: {
            totalIncome,
            totalExpense,
            netBalance: totalIncome - totalExpense,
          },
        },
      });
    } catch (error: any) {
      console.error('Error fetching day book:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch day book entries',
        error: error.message,
      });
    }
  }
);

// GET /api/accounting/ledger - Get ledger accounts with balances
router.get(
  '/ledger',
  checkPermission('accounting', 'read'),
  validateQuery(ledgerQuerySchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { accountType = 'all', startDate, endDate, page = 1, limit = 10 } = req.query;
      const skip = (Number(page) - 1) * Number(limit);

      // Build date filter
      const dateFilter: any = {};
      if (startDate) {
        dateFilter.$gte = new Date(startDate as string);
      }
      if (endDate) {
        dateFilter.$lte = toEndOfDay(endDate as string);
      }

      // Branch filter
      const branchFilter: any = {};
      Object.assign(branchFilter, getOrgBranchFilter(req));

      const ledgerAccounts: any[] = [];

      // Fee Income Accounts
      if (accountType === 'all' || accountType === 'fees') {
        const feeQuery: any = { ...branchFilter, status: 'paid' };
        if (Object.keys(dateFilter).length > 0) {
          feeQuery.paymentDate = dateFilter;
        }

        const feeStats = await FeePayment.aggregate([
          { $match: feeQuery },
          {
            $group: {
              _id: null,
              totalAmount: { $sum: '$totalAmount' },
              transactionCount: { $sum: 1 },
            },
          },
        ]);

        ledgerAccounts.push({
          accountName: 'Fee Income',
          accountType: 'income',
          balance: feeStats[0]?.totalAmount || 0,
          transactionCount: feeStats[0]?.transactionCount || 0,
        });
      }

      // Expense Accounts by Category
      if (accountType === 'all' || accountType === 'expenses') {
        const expenseQuery: any = { ...branchFilter };
        if (Object.keys(dateFilter).length > 0) {
          expenseQuery.date = dateFilter;
        }

        const expenseStats = await Expense.aggregate([
          { $match: expenseQuery },
          {
            $group: {
              _id: '$category',
              categoryName: { $first: '$category' },
              totalAmount: { $sum: '$amount' },
              transactionCount: { $sum: 1 },
            },
          },
          { $sort: { totalAmount: -1 } },
        ]);

        expenseStats.forEach((stat) => {
          ledgerAccounts.push({
            accountName: stat.categoryName || 'Uncategorized Expense',
            accountType: 'expense',
            balance: stat.totalAmount,
            transactionCount: stat.transactionCount,
          });
        });
      }

      // Payroll Accounts
      if (accountType === 'all' || accountType === 'payroll') {
        const payrollQuery: any = { ...branchFilter, status: 'paid' };
        if (Object.keys(dateFilter).length > 0) {
          payrollQuery.paymentDate = dateFilter;
        }

        const payrollStats = await PayrollEntry.aggregate([
          { $match: payrollQuery },
          {
            $group: {
              _id: null,
              totalAmount: { $sum: '$netSalary' },
              transactionCount: { $sum: 1 },
            },
          },
        ]);

        ledgerAccounts.push({
          accountName: 'Payroll Expenses',
          accountType: 'expense',
          balance: payrollStats[0]?.totalAmount || 0,
          transactionCount: payrollStats[0]?.transactionCount || 0,
        });
      }

      // Calculate totals
      const totalIncome = ledgerAccounts
        .filter((acc) => acc.accountType === 'income')
        .reduce((sum, acc) => sum + acc.balance, 0);
      const totalExpense = ledgerAccounts
        .filter((acc) => acc.accountType === 'expense')
        .reduce((sum, acc) => sum + acc.balance, 0);

      // Payment method breakdown from real fee payment data
      const feeQueryForPaymentMethod: any = { ...branchFilter, status: 'paid' };
      if (Object.keys(dateFilter).length > 0) {
        feeQueryForPaymentMethod.paymentDate = dateFilter;
      }
      const paymentMethodBreakdown = await FeePayment.aggregate([
        { $match: feeQueryForPaymentMethod },
        {
          $group: {
            _id: '$paymentMethod',
            totalAmount: { $sum: '$totalAmount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { totalAmount: -1 } },
      ]);

      // Expense breakdown by payment method
      const expenseQueryForPaymentMethod: any = { ...branchFilter };
      if (Object.keys(dateFilter).length > 0) {
        expenseQueryForPaymentMethod.date = dateFilter;
      }
      const expensePaymentMethodBreakdown = await Expense.aggregate([
        { $match: expenseQueryForPaymentMethod },
        {
          $group: {
            _id: '$paymentMethod',
            totalAmount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]);

      // Pagination
      const total = ledgerAccounts.length;
      const paginatedAccounts = ledgerAccounts.slice(skip, skip + Number(limit));

      res.json({
        success: true,
        data: {
          accounts: paginatedAccounts,
          pagination: {
            currentPage: Number(page),
            totalPages: (Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1),
            totalItems: total,
            itemsPerPage: Number(limit),
          },
          trialBalance: {
            totalDebit: totalExpense,
            totalCredit: totalIncome,
            difference: totalIncome - totalExpense,
          },
          paymentMethodBreakdown,
          expensePaymentMethodBreakdown,
        },
      });
    } catch (error: any) {
      console.error('Error fetching ledger:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch ledger accounts',
        error: error.message,
      });
    }
  }
);

// GET /api/accounting/account-transactions - Get transactions for a specific ledger account
const accountTransactionsSchema = Joi.object({
  accountName: Joi.string().required(),
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(50),
});

router.get(
  '/account-transactions',
  checkPermission('accounting', 'read'),
  validateQuery(accountTransactionsSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { accountName, startDate, endDate, page = 1, limit = 50 } = req.query;
      const skip = (Number(page) - 1) * Number(limit);

      const branchFilter: any = {};
      Object.assign(branchFilter, getOrgBranchFilter(req));

      const dateFilter: any = {};
      if (startDate) dateFilter.$gte = new Date(startDate as string);
      if (endDate) dateFilter.$lte = toEndOfDay(endDate as string);

      const transactions: any[] = [];

      if (accountName === 'Fee Income') {
        const query: any = { ...branchFilter, status: 'paid' };
        if (Object.keys(dateFilter).length > 0) query.paymentDate = dateFilter;

        const payments = await FeePayment.find(query)
          .populate('studentId', 'name admissionNo phoneNumber')
          .populate('classId', 'name')
          .populate('branchId', 'name')
          .sort({ paymentDate: -1 })
          .lean();

        payments.forEach((p: any) => {
          transactions.push({
            _id: p._id,
            date: p.paymentDate,
            type: 'income',
            category: 'Fee Payment',
            description: `Fee payment from ${p.studentId?.name || 'Unknown'} - Receipt #${p.receiptNo}`,
            amount: p.totalAmount || 0,
            paymentMethod: p.paymentMethod,
            referenceNumber: p.receiptNo,
            studentName: p.studentId?.name,
            admissionNo: p.studentId?.admissionNo,
            phoneNumber: p.studentId?.phoneNumber,
            className: p.classId?.name,
            branchName: p.branchId?.name,
            status: p.status,
            remarks: p.remarks,
          });
        });
      } else if (accountName === 'Payroll Expenses') {
        const query: any = { ...branchFilter, status: 'paid' };
        if (Object.keys(dateFilter).length > 0) query.paymentDate = dateFilter;

        const payrolls = await PayrollEntry.find(query)
          .populate('staffId', 'name employeeId')
          .populate('branchId', 'name')
          .sort({ paymentDate: -1 })
          .lean();

        payrolls.forEach((p: any) => {
          transactions.push({
            _id: p._id,
            date: p.paymentDate,
            type: 'expense',
            category: 'Payroll',
            description: `Salary - ${p.staffName || p.staffId?.name || 'Unknown'} (${p.month} ${p.year})`,
            amount: p.netSalary || 0,
            paymentMethod: p.paymentMethod,
            referenceNumber: '',
            staffName: p.staffName || p.staffId?.name,
            employeeId: p.staffId?.employeeId,
            branchName: p.branchId?.name,
            basicSalary: p.basicSalary,
            allowances: p.allowances,
            deductions: p.deductions,
            month: p.month,
            year: p.year,
          });
        });
      } else {
        // Expense category
        const query: any = { ...branchFilter, category: accountName };
        if (Object.keys(dateFilter).length > 0) query.date = dateFilter;

        const expenses = await Expense.find(query)
          .populate('branchId', 'name')
          .sort({ date: -1 })
          .lean();

        expenses.forEach((e: any) => {
          transactions.push({
            _id: e._id,
            date: e.date,
            type: 'expense',
            category: e.category,
            description: e.description,
            amount: e.amount,
            paymentMethod: e.paymentMethod,
            referenceNumber: e.voucherNo,
            approvedBy: e.approvedBy,
            remarks: e.remarks,
            branchName: e.branchId?.name,
          });
        });
      }

      const total = transactions.length;
      const paginated = transactions.slice(skip, skip + Number(limit));

      res.json({
        success: true,
        data: {
          transactions: paginated,
          pagination: {
            currentPage: Number(page),
            totalPages: Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1,
            totalItems: total,
            itemsPerPage: Number(limit),
          },
        },
      });
    } catch (error: any) {
      console.error('Error fetching account transactions:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch account transactions',
        error: error.message,
      });
    }
  }
);

// GET /api/accounting/fee-details - Get detailed fee analysis
router.get(
  '/fee-details',
  checkPermission('accounting', 'read'),
  validateQuery(dateRangeSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { startDate, endDate, page = 1, limit = 10, search = '' } = req.query;
      const skip = (Number(page) - 1) * Number(limit);

      // Build date filter
      const dateFilter: any = {};
      if (startDate) {
        dateFilter.$gte = new Date(startDate as string);
      }
      if (endDate) {
        dateFilter.$lte = toEndOfDay(endDate as string);
      }

      // Branch filter
      const branchFilter: any = {};
      Object.assign(branchFilter, getOrgBranchFilter(req));

      // Build search filter
      const searchFilter: any = {};
      if (search) {
        searchFilter.$or = [
          { receiptNo: { $regex: search, $options: 'i' } },
          { transactionId: { $regex: search, $options: 'i' } },
        ];
      }

      // Build query
      const query: any = { ...branchFilter, ...searchFilter };
      if (Object.keys(dateFilter).length > 0) {
        query.paymentDate = dateFilter;
      }

      // Fetch fee payments with detailed breakdown
      // Note: divisionId is not in the FeePayment schema — do not populate it
      const feePayments = await FeePayment.find(query)
        .populate('studentId', 'name rollNumber phoneNumber')
        .populate('classId', 'name')
        .populate('branchId', 'name')
        .sort({ paymentDate: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean();

      const total = await FeePayment.countDocuments(query);

      // Calculate detailed breakdown using totalAmount (stored on document) and feeItems array
      const [breakdownSummary, feeTypeBreakdown] = await Promise.all([
        FeePayment.aggregate([
          { $match: query },
          {
            $group: {
              _id: null,
              totalPaid: { $sum: { $ifNull: ['$totalAmount', 0] } },
              paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
              pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
              partialCount: { $sum: { $cond: [{ $eq: ['$status', 'partial'] }, 1, 0] } },
            },
          },
        ]),
        // Derive per-type totals from the feeItems sub-array
        FeePayment.aggregate([
          { $match: query },
          { $unwind: { path: '$feeItems', preserveNullAndEmptyArrays: false } },
          {
            $group: {
              _id: { $toLower: '$feeItems.feeType' },
              total: { $sum: { $ifNull: ['$feeItems.amount', 0] } },
            },
          },
        ]),
      ]);

      // Map per-type totals to the keys the frontend expects
      const feeTypeMap: Record<string, number> = {};
      feeTypeBreakdown.forEach((item: any) => {
        feeTypeMap[item._id] = item.total;
      });

      const breakdown = breakdownSummary[0]
        ? {
            ...breakdownSummary[0],
            totalTuitionFee: feeTypeMap['tuition'] || 0,
            totalTransportFee: feeTypeMap['transport'] || 0,
            totalCocurricularFee: feeTypeMap['cocurricular'] || feeTypeMap['co-curricular'] || 0,
            totalMaintenanceFee: feeTypeMap['maintenance'] || 0,
            totalExamFee: feeTypeMap['exam'] || 0,
            totalTextbookFee: feeTypeMap['textbook'] || 0,
          }
        : null;

      // Payment method breakdown using stored totalAmount
      const paymentMethodBreakdown = await FeePayment.aggregate([
        { $match: query },
        {
          $group: {
            _id: '$paymentMethod',
            count: { $sum: 1 },
            totalAmount: { $sum: { $ifNull: ['$totalAmount', 0] } },
          },
        },
      ]);

      res.json({
        success: true,
        data: {
          feePayments: feePayments.map((payment: any) => ({
            ...payment,
            // Expose receiptNo as receiptNumber for frontend compatibility
            receiptNumber: payment.receiptNo,
            // totalAmount is already stored correctly in the model; don't override it
          })),
          pagination: {
            currentPage: Number(page),
            totalPages: (Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1),
            totalItems: total,
            itemsPerPage: Number(limit),
          },
          breakdown,
          paymentMethodBreakdown,
        },
      });
    } catch (error: any) {
      console.error('Error fetching fee details:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch fee details',
        error: error.message,
      });
    }
  }
);

// GET /api/accounting/balance-sheet - Get balance sheet (assets vs liabilities)
router.get(
  '/balance-sheet',
  checkPermission('accounting', 'read'),
  validateQuery(balanceSheetSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { asOfDate } = req.query;
      const endDate = asOfDate ? toEndOfDay(asOfDate as string) : new Date();

      // Branch filter
      const branchFilter: any = {};
      Object.assign(branchFilter, getOrgBranchFilter(req));

      // Calculate total income (assets)
      const totalFeeIncome = await FeePayment.aggregate([
        {
          $match: {
            ...branchFilter,
            paymentDate: { $lte: endDate },
            status: 'paid',
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$totalAmount' },
          },
        },
      ]);

      // Calculate total expenses (liabilities)
      const totalExpenses = await Expense.aggregate([
        {
          $match: {
            ...branchFilter,
            date: { $lte: endDate },
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$amount' },
          },
        },
      ]);

      // Calculate total payroll (liabilities)
      const totalPayroll = await PayrollEntry.aggregate([
        {
          $match: {
            ...branchFilter,
            paymentDate: { $lte: endDate },
            status: 'paid',
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$netSalary' },
          },
        },
      ]);

      // Calculate pending fees (accounts receivable - asset)
      const pendingFees = await FeePayment.aggregate([
        {
          $match: {
            ...branchFilter,
            paymentDate: { $lte: endDate },
            status: { $in: ['pending', 'partial'] },
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$totalAmount' },
          },
        },
      ]);

      // Calculate pending expenses (accounts payable - liability)
      // Note: Expense model has no status field, so we skip status filter
      const pendingExpenses = await Expense.aggregate([
        {
          $match: {
            ...branchFilter,
            date: { $lte: endDate },
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$amount' },
          },
        },
      ]);

      const feeIncome = totalFeeIncome[0]?.total || 0;
      const expenseAmount = totalExpenses[0]?.total || 0;
      const payrollAmount = totalPayroll[0]?.total || 0;
      const pendingFeesAmount = pendingFees[0]?.total || 0;
      const pendingExpensesAmount = pendingExpenses[0]?.total || 0;

      // Assets
      const assets = {
        cashAndBank: feeIncome - expenseAmount - payrollAmount,
        accountsReceivable: pendingFeesAmount,
        totalAssets: feeIncome - expenseAmount - payrollAmount + pendingFeesAmount,
      };

      // Liabilities
      const liabilities = {
        accountsPayable: pendingExpensesAmount,
        totalLiabilities: pendingExpensesAmount,
      };

      // Equity
      const equity = {
        retainedEarnings: assets.totalAssets - liabilities.totalLiabilities,
        totalEquity: assets.totalAssets - liabilities.totalLiabilities,
      };

      res.json({
        success: true,
        data: {
          asOfDate: endDate,
          assets,
          liabilities,
          equity,
          totalAssetsAndEquity: assets.totalAssets,
          totalLiabilitiesAndEquity: liabilities.totalLiabilities + equity.totalEquity,
          isBalanced: Math.abs(assets.totalAssets - (liabilities.totalLiabilities + equity.totalEquity)) < 0.01,
        },
      });
    } catch (error: any) {
      console.error('Error fetching balance sheet:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch balance sheet',
        error: error.message,
      });
    }
  }
);

// GET /api/accounting/annual-report - Get annual finance report with monthly breakdown
router.get(
  '/annual-report',
  checkPermission('accounting', 'read'),
  validateQuery(annualReportSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { year } = req.query;
      const reportYear = year ? Number(year) : new Date().getFullYear();

      // Fiscal year: April to March
      const startDate = new Date(reportYear, 3, 1); // April 1st
      const endDate = new Date(reportYear + 1, 2, 31); // March 31st

      // Branch filter
      const branchFilter: any = {};
      Object.assign(branchFilter, getOrgBranchFilter(req));

      // Monthly fee income breakdown
      const monthlyFeeIncome = await FeePayment.aggregate([
        {
          $match: {
            ...branchFilter,
            paymentDate: { $gte: startDate, $lte: endDate },
            status: 'paid',
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$paymentDate' },
              month: { $month: '$paymentDate' },
            },
            totalAmount: { $sum: '$totalAmount' },
            transactionCount: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]);

      // Monthly expenses breakdown
      const monthlyExpenses = await Expense.aggregate([
        {
          $match: {
            ...branchFilter,
            date: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$date' },
              month: { $month: '$date' },
            },
            totalAmount: { $sum: '$amount' },
            transactionCount: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]);

      // Monthly payroll breakdown
      const monthlyPayroll = await PayrollEntry.aggregate([
        {
          $match: {
            ...branchFilter,
            paymentDate: { $gte: startDate, $lte: endDate },
            status: 'paid',
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$paymentDate' },
              month: { $month: '$paymentDate' },
            },
            totalAmount: { $sum: '$netSalary' },
            transactionCount: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]);

      // Expense category breakdown
      const expenseByCategory = await Expense.aggregate([
        {
          $match: {
            ...branchFilter,
            date: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: '$category',
            categoryName: { $first: '$category' },
            totalAmount: { $sum: '$amount' },
            transactionCount: { $sum: 1 },
          },
        },
        { $sort: { totalAmount: -1 } },
      ]);

      // Create monthly summary (12 months)
      const monthlySummary = [];
      const monthNames = [
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December',
        'January',
        'February',
        'March',
      ];

      for (let i = 0; i < 12; i++) {
        const monthIndex = (i + 3) % 12; // Start from April (index 3)
        const yearForMonth = i < 9 ? reportYear : reportYear + 1;

        const feeData = monthlyFeeIncome.find(
          (item) => item._id.year === yearForMonth && item._id.month === monthIndex + 1
        );
        const expenseData = monthlyExpenses.find(
          (item) => item._id.year === yearForMonth && item._id.month === monthIndex + 1
        );
        const payrollData = monthlyPayroll.find(
          (item) => item._id.year === yearForMonth && item._id.month === monthIndex + 1
        );

        const income = feeData?.totalAmount || 0;
        const expenses = (expenseData?.totalAmount || 0) + (payrollData?.totalAmount || 0);

        monthlySummary.push({
          month: monthNames[i],
          monthNumber: monthIndex + 1,
          year: yearForMonth,
          income,
          expenses,
          netProfit: income - expenses,
        });
      }

      // Calculate totals
      const totalIncome = monthlySummary.reduce((sum, item) => sum + item.income, 0);
      const totalExpenses = monthlySummary.reduce((sum, item) => sum + item.expenses, 0);
      const netProfit = totalIncome - totalExpenses;

      res.json({
        success: true,
        data: {
          fiscalYear: `${reportYear}-${reportYear + 1}`,
          startDate,
          endDate,
          monthlySummary,
          expenseByCategory,
          summary: {
            totalIncome,
            totalExpenses,
            netProfit,
            profitMargin: totalIncome > 0 ? ((netProfit / totalIncome) * 100).toFixed(2) : 0,
          },
        },
      });
    } catch (error: any) {
      console.error('Error fetching annual report:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch annual report',
        error: error.message,
      });
    }
  }
);

// Validation schema for discount report query
const discountReportSchema = Joi.object({
  academicYear: Joi.string().optional().allow(''),
  feeMonth: Joi.string().optional().allow(''),
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
  classId: Joi.string().optional().allow(''),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(50),
});

// GET /api/accounting/discount-report - Discounts given per student per period
router.get(
  '/discount-report',
  checkPermission('accounting', 'read'),
  validateQuery(discountReportSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { academicYear, feeMonth, startDate, endDate, classId, page = 1, limit = 50 } = req.query;
      const branchFilter: any = {};
      Object.assign(branchFilter, getOrgBranchFilter(req));

      const match: any = {
        ...branchFilter,
        discountAmount: { $gt: 0 },
        status: { $ne: 'cancelled' },
      };

      if (academicYear) match.academicYear = academicYear;
      if (feeMonth) match.feeMonth = feeMonth;
      if (classId) match.classId = classId;

      if (startDate || endDate) {
        match.paymentDate = {};
        if (startDate) match.paymentDate.$gte = new Date(startDate as string);
        if (endDate) {
          const end = new Date(endDate as string);
          end.setUTCHours(23, 59, 59, 999);
          match.paymentDate.$lte = end;
        }
      }

      const skip = (Number(page) - 1) * Number(limit);

      const [rows, totalCountArr, grandTotalArr] = await Promise.all([
        FeePayment.aggregate([
          { $match: match },
          { $sort: { paymentDate: -1 } },
          ...(Number(limit) > 0 ? [{ $skip: skip }, { $limit: Number(limit) }] : []),
          {
            $project: {
              receiptNo: 1,
              studentName: 1,
              className: 1,
              academicYear: 1,
              feeMonth: 1,
              paymentDate: 1,
              paymentMethod: 1,
              discountAmount: 1,
              discountNote: 1,
              totalAmount: 1,
              feeItems: 1,
            },
          },
        ]),
        FeePayment.aggregate([
          { $match: match },
          { $count: 'total' },
        ]),
        FeePayment.aggregate([
          { $match: match },
          { $group: { _id: null, grandTotal: { $sum: '$discountAmount' } } },
        ]),
      ]);

      const total = totalCountArr[0]?.total || 0;
      const grandTotal = grandTotalArr[0]?.grandTotal || 0;

      res.json({
        success: true,
        data: {
          rows,
          grandTotal: Number(grandTotal.toFixed(3)),
        },
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1,
        },
      });
    } catch (error: any) {
      console.error('Discount report error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch discount report',
        error: error.message,
      });
    }
  }
);

export default router;
