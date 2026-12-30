import express from 'express';
import { OpeningBalance } from '../models/OpeningBalance';
import { FeePayment } from '../models/FeePayment';
import { Expense } from '../models/Expense';
import { PayrollEntry } from '../models/PayrollEntry';
import { Income } from '../models/Income';
import { authenticate, checkPermission } from '../middleware/auth';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';

const router = express.Router();
router.use(authenticate);

// GET /api/opening-balance?year=XXXX
router.get('/', checkPermission('accounting', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const year = req.query.year ? Number(req.query.year) : new Date().getFullYear();
    const filter: any = { year };
    Object.assign(filter, getOrgBranchFilter(req));

    const entry = await OpeningBalance.findOne(filter).lean();

    const response: ApiResponse = {
      success: true,
      message: 'Opening balance retrieved',
      data: entry || { year, amount: 0, notes: '' },
    };
    res.json(response);
  } catch (error) {
    console.error('Get opening balance error:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve opening balance' });
  }
});

// POST /api/opening-balance - Create or update opening balance for a year
router.post('/', checkPermission('accounting', 'create'), async (req: AuthenticatedRequest, res) => {
  try {
    const { year, amount, notes } = req.body;

    if (!year || amount === undefined || amount === null) {
      return res.status(400).json({ success: false, message: 'Year and amount are required' });
    }

    const { branchId, organizationId } = getOrgBranchForCreate(req);

    const entry = await OpeningBalance.findOneAndUpdate(
      { year: Number(year), branchId, organizationId },
      {
        year: Number(year),
        amount: Number(amount),
        notes: notes || '',
        branchId,
        organizationId,
        createdBy: req.user!._id,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const response: ApiResponse = {
      success: true,
      message: 'Opening balance saved successfully',
      data: entry,
    };
    res.json(response);
  } catch (error) {
    console.error('Save opening balance error:', error);
    res.status(500).json({ success: false, message: 'Failed to save opening balance' });
  }
});

// GET /api/opening-balance/annual-summary?year=XXXX
// Returns opening balance + all income/expense transactions for the year
router.get('/annual-summary', checkPermission('accounting', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const year = req.query.year ? Number(req.query.year) : new Date().getFullYear();
    const branchFilter: any = {};
    Object.assign(branchFilter, getOrgBranchFilter(req));

    // Fiscal year: April to March (same as accounting routes)
    const startDate = new Date(year, 3, 1);
    const endDate = new Date(year + 1, 2, 31, 23, 59, 59, 999);

    const balanceFilter: any = { year };
    Object.assign(balanceFilter, getOrgBranchFilter(req));

    const [openingBalanceEntry, feeIncome, incomeEntries, expenses, payroll] = await Promise.all([
      OpeningBalance.findOne(balanceFilter).lean(),
      FeePayment.aggregate([
        { $match: { ...branchFilter, paymentDate: { $gte: startDate, $lte: endDate }, status: 'paid' } },
        { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } },
      ]),
      Income.aggregate([
        { $match: { ...branchFilter, date: { $gte: startDate, $lte: endDate } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Expense.aggregate([
        { $match: { ...branchFilter, date: { $gte: startDate, $lte: endDate } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      PayrollEntry.aggregate([
        { $match: { ...branchFilter, paymentDate: { $gte: startDate, $lte: endDate }, status: 'paid' } },
        { $group: { _id: null, total: { $sum: '$netSalary' }, count: { $sum: 1 } } },
      ]),
    ]);

    const openingBalance = (openingBalanceEntry as any)?.amount || 0;
    const totalFeeIncome = feeIncome[0]?.total || 0;
    const totalOtherIncome = incomeEntries[0]?.total || 0;
    const totalIncome = totalFeeIncome + totalOtherIncome;
    const totalExpenses = (expenses[0]?.total || 0) + (payroll[0]?.total || 0);
    const closingBalance = openingBalance + totalIncome - totalExpenses;

    const response: ApiResponse = {
      success: true,
      message: 'Annual summary retrieved',
      data: {
        year,
        fiscalYear: `${year}-${year + 1}`,
        openingBalance,
        totalFeeIncome,
        totalOtherIncome,
        totalIncome,
        totalExpenses,
        closingBalance,
        openingBalanceEntry: openingBalanceEntry || null,
      },
    };
    res.json(response);
  } catch (error) {
    console.error('Annual summary error:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve annual summary' });
  }
});

export default router;
