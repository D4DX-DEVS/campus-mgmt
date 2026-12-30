import express from 'express';
import { Student } from '../models/Student';
import { Staff } from '../models/Staff';
import { FeePayment } from '../models/FeePayment';
import { PayrollEntry } from '../models/PayrollEntry';
import { Expense } from '../models/Expense';
import { Income } from '../models/Income';
import { FeeStructure } from '../models/FeeStructure';
import { AcademicYear } from '../models/AcademicYear';
import { TextBook } from '../models/TextBook';
import { ActivityLog } from '../models/ActivityLog';
import { Organization } from '../models/Organization';
import { Branch } from '../models/Branch';
import { User } from '../models/User';
import { authenticate, authorize, checkPermission } from '../middleware/auth';
import { validateQuery } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import Joi from 'joi';

import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { toEndOfDay } from '../utils/dateRange';
import { currentFeeMonth, paidMonthsByStructure } from '../utils/feeMonths';
import { isTransportFeeDue } from '../utils/transportFees';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

// Validation schemas
const dateRangeSchema = Joi.object({
  startDate: Joi.date().required(),
  endDate: Joi.date().required(),
  format: Joi.string().valid('json', 'csv').default('json')
});

const financialReportSchema = Joi.object({
  startDate: Joi.date().required(),
  endDate: Joi.date().required(),
  includeBreakdown: Joi.boolean().default(true),
  format: Joi.string().valid('json', 'csv').default('json')
});

// @desc    Get platform admin dashboard (god-level overview)
// @route   GET /api/reports/platform-dashboard
// @access  Private (platform_admin only)
router.get('/platform-dashboard', authorize('platform_admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const [
      orgStats,
      branchStats,
      userStats,
      studentCount,
      recentOrgs,
      recentActivity
    ] = await Promise.all([
      // Organization stats
      Organization.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            inactive: { $sum: { $cond: [{ $eq: ['$status', 'inactive'] }, 1, 0] } }
          }
        }
      ]),

      // Branch stats (grouped by org)
      Branch.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } }
          }
        }
      ]),

      // User stats (grouped by role)
      User.aggregate([
        { $match: { status: 'active' } },
        {
          $group: {
            _id: '$role',
            count: { $sum: 1 }
          }
        }
      ]),

      // Total students across platform
      Student.countDocuments({ status: 'active' }),

      // Recent organizations with branch count
      Organization.find()
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
        .then(async (orgs) => {
          const enriched = await Promise.all(
            orgs.map(async (org) => {
              const branchCount = await Branch.countDocuments({ organizationId: org._id });
              const userCount = await User.countDocuments({ organizationId: org._id });
              return { ...org, branchCount, userCount };
            })
          );
          return enriched;
        }),

      // Recent activity across all orgs
      ActivityLog.find()
        .sort({ timestamp: -1 })
        .limit(10)
        .select('userName userRole module action details timestamp')
        .lean()
    ]);

    const usersByRole: Record<string, number> = {};
    let totalUsers = 0;
    for (const stat of userStats) {
      usersByRole[stat._id] = stat.count;
      totalUsers += stat.count;
    }

    res.json({
      success: true,
      message: 'Platform dashboard retrieved successfully',
      data: {
        organizations: orgStats[0] || { total: 0, active: 0, inactive: 0 },
        branches: branchStats[0] || { total: 0, active: 0 },
        users: { total: totalUsers, byRole: usersByRole },
        students: { active: studentCount },
        recentOrganizations: recentOrgs,
        recentActivities: recentActivity,
        generatedAt: new Date()
      }
    });
  } catch (error) {
    console.error('Get platform dashboard error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading platform dashboard. Please try again.' });
  }
});

// @desc    Get dashboard overview report
// @route   GET /api/reports/dashboard
// @access  Private
router.get('/dashboard', checkPermission('reports', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const currentDate = new Date();
    const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const startOfYear = new Date(currentDate.getFullYear(), 0, 1);

    const [
      studentStats,
      staffStats,
      feeStats,
      expenseStats,
      textbookStats,
      recentActivities
    ] = await Promise.all([
      // Student Statistics
      Student.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            inactive: { $sum: { $cond: [{ $eq: ['$status', 'inactive'] }, 1, 0] } }
          }
        }
      ]),

      // Staff Statistics
      Staff.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            totalSalary: { $sum: '$salary' }
          }
        }
      ]),

      // Fee Statistics
      FeePayment.aggregate([
        { $match: { ...filter, status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: null,
            totalCollection: { $sum: { $ifNull: ['$totalAmount', '$amount'] } },
            monthlyCollection: {
              $sum: {
                $cond: [
                  { $gte: ['$paymentDate', startOfMonth] },
                  { $ifNull: ['$totalAmount', '$amount'] },
                  0
                ]
              }
            },
            yearlyCollection: {
              $sum: {
                $cond: [
                  { $gte: ['$paymentDate', startOfYear] },
                  { $ifNull: ['$totalAmount', '$amount'] },
                  0
                ]
              }
            }
          }
        }
      ]),

      // Expense Statistics
      Expense.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalExpenses: { $sum: '$amount' },
            monthlyExpenses: {
              $sum: {
                $cond: [
                  { $gte: ['$date', startOfMonth] },
                  '$amount',
                  0
                ]
              }
            },
            yearlyExpenses: {
              $sum: {
                $cond: [
                  { $gte: ['$date', startOfYear] },
                  '$amount',
                  0
                ]
              }
            }
          }
        }
      ]),

      // Textbook Statistics
      TextBook.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalBooks: { $sum: '$quantity' },
            availableBooks: { $sum: '$available' },
            totalValue: { $sum: { $multiply: ['$quantity', '$price'] } }
          }
        }
      ]),

      // Recent Activities
      ActivityLog.find(filter)
        .sort({ timestamp: -1 })
        .limit(10)
        .select('userName userRole module action details timestamp')
        .lean()
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Dashboard report retrieved successfully',
      data: {
        students: studentStats[0] || { total: 0, active: 0, inactive: 0 },
        staff: staffStats[0] || { total: 0, active: 0, totalSalary: 0 },
        fees: feeStats[0] || { totalCollection: 0, monthlyCollection: 0, yearlyCollection: 0 },
        expenses: expenseStats[0] || { totalExpenses: 0, monthlyExpenses: 0, yearlyExpenses: 0 },
        textbooks: textbookStats[0] || { totalBooks: 0, availableBooks: 0, totalValue: 0 },
        recentActivities,
        generatedAt: new Date()
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get dashboard report error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading dashboard report. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get financial report
// @route   GET /api/reports/financial
// @access  Private
router.get('/financial', checkPermission('reports', 'read'), validateQuery(financialReportSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { startDate, endDate, includeBreakdown } = req.query;
    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const dateFilter = {
      $gte: new Date(startDate as string),
      $lte: toEndOfDay(endDate)
    };

    const [
      feeCollection,
      otherIncome,
      expenses,
      payrollExpenses,
      feeBreakdown,
      otherIncomeBreakdown,
      expenseBreakdown
    ] = await Promise.all([
      // Fee Collection
      FeePayment.aggregate([
        { $match: { ...filter, paymentDate: dateFilter, status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: { $ifNull: ['$totalAmount', '$amount'] } },
            totalTransactions: { $sum: 1 }
          }
        }
      ]),

      // Other Income (donations, rentals, etc.)
      Income.aggregate([
        { $match: { ...filter, date: dateFilter } },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: '$amount' },
            totalTransactions: { $sum: 1 }
          }
        }
      ]),

      // General Expenses
      Expense.aggregate([
        { $match: { ...filter, date: dateFilter } },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: '$amount' },
            totalTransactions: { $sum: 1 }
          }
        }
      ]),

      // Payroll Expenses
      PayrollEntry.aggregate([
        { $match: { ...filter, paymentDate: dateFilter } },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: '$netSalary' },
            totalTransactions: { $sum: 1 }
          }
        }
      ]),

      // Fee Breakdown (if requested) — group by fee item type
      includeBreakdown ? FeePayment.aggregate([
        { $match: { ...filter, paymentDate: dateFilter, status: { $ne: 'cancelled' } } },
        { $unwind: '$feeItems' },
        {
          $group: {
            _id: { $ifNull: ['$feeItems.feeType', '$feeItems.title'] },
            totalAmount: { $sum: '$feeItems.amount' },
            totalTransactions: { $sum: 1 }
          }
        },
        { $sort: { totalAmount: -1 } }
      ]) : [],

      // Other Income Breakdown (if requested)
      includeBreakdown ? Income.aggregate([
        { $match: { ...filter, date: dateFilter } },
        {
          $group: {
            _id: '$category',
            totalAmount: { $sum: '$amount' },
            totalTransactions: { $sum: 1 }
          }
        },
        { $sort: { totalAmount: -1 } }
      ]) : [],

      // Expense Breakdown (if requested)
      includeBreakdown ? Expense.aggregate([
        { $match: { ...filter, date: dateFilter } },
        {
          $group: {
            _id: '$category',
            totalAmount: { $sum: '$amount' },
            totalTransactions: { $sum: 1 }
          }
        },
        { $sort: { totalAmount: -1 } }
      ]) : []
    ]);

    const totalIncome = (feeCollection[0]?.totalAmount || 0) + (otherIncome[0]?.totalAmount || 0);
    const totalExpenses = (expenses[0]?.totalAmount || 0) + (payrollExpenses[0]?.totalAmount || 0);
    const netProfit = totalIncome - totalExpenses;

    const response: ApiResponse = {
      success: true,
      message: 'Financial report retrieved successfully',
      data: {
        period: {
          startDate,
          endDate
        },
        summary: {
          totalIncome,
          totalExpenses,
          netProfit,
          profitMargin: totalIncome > 0 ? ((netProfit / totalIncome) * 100).toFixed(2) : 0
        },
        income: {
          feeCollection: feeCollection[0] || { totalAmount: 0, totalTransactions: 0 },
          otherIncome: otherIncome[0] || { totalAmount: 0, totalTransactions: 0 },
          breakdown: includeBreakdown ? feeBreakdown : undefined,
          otherIncomeBreakdown: includeBreakdown ? otherIncomeBreakdown : undefined
        },
        expenses: {
          generalExpenses: expenses[0] || { totalAmount: 0, totalTransactions: 0 },
          payrollExpenses: payrollExpenses[0] || { totalAmount: 0, totalTransactions: 0 },
          breakdown: includeBreakdown ? expenseBreakdown : undefined
        },
        generatedAt: new Date()
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get financial report error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading financial report. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get student report
// @route   GET /api/reports/students
// @access  Private
router.get('/students', checkPermission('reports', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const [
      totalStats,
      classStats,
      transportStats,
      admissionTrend,
      ageDistribution
    ] = await Promise.all([
      // Total Statistics
      Student.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            inactive: { $sum: { $cond: [{ $eq: ['$status', 'inactive'] }, 1, 0] } }
          }
        }
      ]),

      // Class-wise Statistics
      Student.aggregate([
        { $match: filter },
        {
          $group: {
            _id: { class: '$class', section: '$section' },
            count: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } }
          }
        },
        { $sort: { '_id.class': 1, '_id.section': 1 } }
      ]),

      // Transport Statistics
      Student.aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$transport',
            count: { $sum: 1 }
          }
        }
      ]),

      // Admission Trend (last 12 months)
      Student.aggregate([
        { $match: filter },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' }
            },
            count: { $sum: 1 }
          }
        },
        { $sort: { '_id.year': -1, '_id.month': -1 } },
        { $limit: 12 }
      ]),

      // Age Distribution
      Student.aggregate([
        { $match: filter },
        {
          $addFields: {
            age: {
              $floor: {
                $divide: [
                  { $subtract: [new Date(), '$dateOfBirth'] },
                  365.25 * 24 * 60 * 60 * 1000
                ]
              }
            }
          }
        },
        {
          $group: {
            _id: {
              $switch: {
                branches: [
                  { case: { $lt: ['$age', 5] }, then: 'Under 5' },
                  { case: { $lt: ['$age', 8] }, then: '5-7 years' },
                  { case: { $lt: ['$age', 11] }, then: '8-10 years' },
                  { case: { $lt: ['$age', 14] }, then: '11-13 years' },
                  { case: { $lt: ['$age', 17] }, then: '14-16 years' }
                ],
                default: '17+ years'
              }
            },
            count: { $sum: 1 }
          }
        }
      ])
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Student report retrieved successfully',
      data: {
        summary: totalStats[0] || { total: 0, active: 0, inactive: 0 },
        classStats,
        transportStats,
        admissionTrend,
        ageDistribution,
        generatedAt: new Date()
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get student report error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading student report. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get staff report
// @route   GET /api/reports/staff
// @access  Private
router.get('/staff', checkPermission('reports', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const [
      totalStats,
      departmentStats,
      salaryStats,
      experienceStats
    ] = await Promise.all([
      // Total Statistics
      Staff.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            totalSalary: { $sum: '$salary' },
            avgSalary: { $avg: '$salary' }
          }
        }
      ]),

      // Department-wise Statistics
      Staff.aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$department',
            count: { $sum: 1 },
            totalSalary: { $sum: '$salary' },
            avgSalary: { $avg: '$salary' }
          }
        },
        { $sort: { count: -1 } }
      ]),

      // Salary Distribution
      Staff.aggregate([
        { $match: filter },
        {
          $group: {
            _id: {
              $switch: {
                branches: [
                  { case: { $lt: ['$salary', 20000] }, then: 'Below 20K' },
                  { case: { $lt: ['$salary', 40000] }, then: '20K-40K' },
                  { case: { $lt: ['$salary', 60000] }, then: '40K-60K' },
                  { case: { $lt: ['$salary', 80000] }, then: '60K-80K' }
                ],
                default: 'Above 80K'
              }
            },
            count: { $sum: 1 }
          }
        }
      ]),

      // Experience Distribution
      Staff.aggregate([
        { $match: filter },
        {
          $addFields: {
            experience: {
              $floor: {
                $divide: [
                  { $subtract: [new Date(), '$dateOfJoining'] },
                  365.25 * 24 * 60 * 60 * 1000
                ]
              }
            }
          }
        },
        {
          $group: {
            _id: {
              $switch: {
                branches: [
                  { case: { $lt: ['$experience', 1] }, then: 'Less than 1 year' },
                  { case: { $lt: ['$experience', 3] }, then: '1-3 years' },
                  { case: { $lt: ['$experience', 5] }, then: '3-5 years' },
                  { case: { $lt: ['$experience', 10] }, then: '5-10 years' }
                ],
                default: '10+ years'
              }
            },
            count: { $sum: 1 }
          }
        }
      ])
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Staff report retrieved successfully',
      data: {
        summary: totalStats[0] || { total: 0, active: 0, totalSalary: 0, avgSalary: 0 },
        departmentStats,
        salaryStats,
        experienceStats,
        generatedAt: new Date()
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get staff report error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading staff report. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get fee collection report
// @route   GET /api/reports/fees
// @access  Private
router.get('/fees', checkPermission('reports', 'read'), validateQuery(dateRangeSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { startDate, endDate } = req.query;
    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const dateFilter = {
      $gte: new Date(startDate as string),
      $lte: toEndOfDay(endDate)
    };

    const [
      totalCollection,
      feeTypeStats,
      paymentMethodStats,
      classWiseStats,
      dailyCollection
    ] = await Promise.all([
      // Total Collection
      FeePayment.aggregate([
        { $match: { ...filter, paymentDate: dateFilter, status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: { $ifNull: ['$totalAmount', '$amount'] } },
            totalTransactions: { $sum: 1 }
          }
        }
      ]),

      // Fee Type Statistics — group by fee item type
      FeePayment.aggregate([
        { $match: { ...filter, paymentDate: dateFilter, status: { $ne: 'cancelled' } } },
        { $unwind: '$feeItems' },
        {
          $group: {
            _id: { $ifNull: ['$feeItems.feeType', '$feeItems.title'] },
            totalAmount: { $sum: '$feeItems.amount' },
            totalTransactions: { $sum: 1 }
          }
        },
        { $sort: { totalAmount: -1 } }
      ]),

      // Payment Method Statistics
      FeePayment.aggregate([
        { $match: { ...filter, paymentDate: dateFilter, status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: '$paymentMethod',
            totalAmount: { $sum: { $ifNull: ['$totalAmount', '$amount'] } },
            totalTransactions: { $sum: 1 }
          }
        }
      ]),

      // Class-wise Statistics
      FeePayment.aggregate([
        { $match: { ...filter, paymentDate: dateFilter, status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: { $ifNull: ['$className', '$class'] },
            totalAmount: { $sum: { $ifNull: ['$totalAmount', '$amount'] } },
            totalTransactions: { $sum: 1 }
          }
        },
        { $sort: { totalAmount: -1 } }
      ]),

      // Daily Collection Trend
      FeePayment.aggregate([
        { $match: { ...filter, paymentDate: dateFilter, status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: {
              year: { $year: '$paymentDate' },
              month: { $month: '$paymentDate' },
              day: { $dayOfMonth: '$paymentDate' }
            },
            totalAmount: { $sum: { $ifNull: ['$totalAmount', '$amount'] } },
            totalTransactions: { $sum: 1 }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
      ])
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Fee collection report retrieved successfully',
      data: {
        period: { startDate, endDate },
        summary: totalCollection[0] || { totalAmount: 0, totalTransactions: 0 },
        feeTypeStats,
        paymentMethodStats,
        classWiseStats,
        dailyCollection,
        generatedAt: new Date()
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get fee collection report error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading fee collection report. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get fee dues report (pending/overdue fees)
// @route   GET /api/reports/fee-dues
// @access  Private
router.get('/fee-dues', checkPermission('reports', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = req.query.limit != null ? parseInt(req.query.limit as string) : 20;

    // Org + Branch filter
    const orgFilter: any = {};
    Object.assign(orgFilter, getOrgBranchFilter(req));

    const currentDate = new Date();

    // ---------- 1. Structure-based dues: expected (fee structures) vs collected (payments) ----------
    const currentYears = await AcademicYear.find({ ...orgFilter, isCurrent: true }).lean();
    const ayNameByBranch = new Map<string, string>();
    currentYears.forEach((ay: any) => ayNameByBranch.set(String(ay.branchId), ay.name));

    const studentFilter: any = { ...orgFilter, status: 'active' };
    if (req.query.classId) studentFilter.classId = req.query.classId;
    if (req.query.divisionId) studentFilter.divisionId = req.query.divisionId;

    const [students, structures, paymentsForPaidSet] = await Promise.all([
      Student.find(studentFilter)
        .select('admissionNo name classId branchId guardianPhone guardianEmail transport transportDistanceGroup')
        .populate('classId', 'name')
        .lean(),
      currentYears.length > 0
        ? FeeStructure.find({
            ...orgFilter,
            isActive: true,
            academicYear: { $in: currentYears.map((ay: any) => ay.name) }
          }).lean()
        : [],
      FeePayment.find({ ...orgFilter, status: { $ne: 'cancelled' } })
        .select('studentId feeItems.feeStructureId feeItems.title feeMonth feeMonths academicYear paymentDate')
        .lean()
    ]);

    // A fee is due unless it is settled for the current month
    const feeMonth = currentFeeMonth();
    const paymentsByStudent = new Map<string, any[]>();
    for (const payment of paymentsForPaidSet as any[]) {
      const id = String(payment.studentId);
      if (!paymentsByStudent.has(id)) paymentsByStudent.set(id, []);
      paymentsByStudent.get(id)!.push(payment);
    }

    const structureDues: any[] = [];
    for (const student of students as any[]) {
      const branchAYName = ayNameByBranch.get(String(student.branchId));
      if (!branchAYName) continue;
      const paidMonths = paidMonthsByStructure(paymentsByStudent.get(String(student._id)) || [], branchAYName, structures);
      for (const fs of structures as any[]) {
        if (String(fs.branchId) !== String(student.branchId)) continue;
        if (fs.academicYear !== branchAYName) continue;
        const applicable = fs.isCommon || (fs.classId && String(fs.classId) === String(student.classId?._id || student.classId));
        if (!applicable || !isTransportFeeDue(fs, student)) continue;
        if (paidMonths.get(String(fs._id))?.has(feeMonth)) continue;

        structureDues.push({
          _id: `${student._id}-${fs._id}`,
          student: {
            _id: student._id,
            admissionNo: student.admissionNo,
            name: student.name,
            guardianPhone: student.guardianPhone,
            guardianEmail: student.guardianEmail
          },
          class: student.classId,
          className: (student.classId as any)?.name || '',
          amount: fs.amount || 0,
          paymentDate: null,
          feeType: fs.feeTypeName || fs.title,
          remarks: fs.title,
          daysDue: 0,
          agingBucket: 'Not Due Yet',
          isOverdue: false,
          source: 'structure'
        });
      }
    }

    // ---------- 2. Legacy dues: recorded-but-unpaid FeePayment documents ----------
    const pendingFilter: any = { ...orgFilter, status: 'pending' };
    if (req.query.classId) pendingFilter.classId = req.query.classId;
    if (req.query.divisionId) pendingFilter.divisionId = req.query.divisionId;

    const pendingFees = await FeePayment.find(pendingFilter)
      .populate('studentId', 'admissionNo name class section guardianPhone guardianEmail')
      .populate('classId', 'name')
      .sort({ paymentDate: -1 })
      .lean();

    const agingBucketFor = (daysDue: number) => {
      if (daysDue > 90) return '90+ Days';
      if (daysDue > 60) return '61-90 Days';
      if (daysDue > 30) return '31-60 Days';
      if (daysDue > 0) return '1-30 Days';
      return 'Not Due Yet';
    };

    const legacyDues = (pendingFees as any[]).map(fee => {
      const paymentDate = new Date(fee.paymentDate);
      const daysDue = Math.floor((currentDate.getTime() - paymentDate.getTime()) / (1000 * 60 * 60 * 24));
      return {
        _id: fee._id,
        student: fee.studentId,
        class: fee.classId,
        className: fee.className || (fee.classId as any)?.name || '',
        amount: fee.totalAmount || 0,
        paymentDate: fee.paymentDate,
        feeType: (fee.feeItems?.[0]?.feeType) || '',
        remarks: fee.remarks,
        daysDue,
        agingBucket: agingBucketFor(daysDue),
        isOverdue: daysDue > 0,
        source: 'pending_payment'
      };
    });

    // ---------- 3. Combine, summarise, paginate ----------
    const allDues = [...legacyDues, ...structureDues];
    const total = allDues.length;
    const skip = (page - 1) * limit;
    const dues = limit > 0 ? allDues.slice(skip, skip + limit) : allDues;

    const totalDueAmount = allDues.reduce((sum, due) => sum + (due.amount || 0), 0);
    const overdueAmount = allDues.filter(d => d.isOverdue).reduce((sum, due) => sum + (due.amount || 0), 0);
    const totalStudents = new Set(allDues.map(d => String((d.student as any)?._id || d.student))).size;

    // Aging analysis
    const agingAnalysis = {
      'Not Due Yet': { count: 0, amount: 0 },
      '1-30 Days': { count: 0, amount: 0 },
      '31-60 Days': { count: 0, amount: 0 },
      '61-90 Days': { count: 0, amount: 0 },
      '90+ Days': { count: 0, amount: 0 },
    };
    allDues.forEach(due => {
      const bucket = agingAnalysis[due.agingBucket as keyof typeof agingAnalysis];
      bucket.count++;
      bucket.amount += (due.amount || 0);
    });

    // Class-wise breakdown
    const classWiseMap = new Map<string, { count: number; amount: number }>();
    allDues.forEach(due => {
      const key = due.className || 'Unassigned';
      const entry = classWiseMap.get(key) || { count: 0, amount: 0 };
      entry.count++;
      entry.amount += (due.amount || 0);
      classWiseMap.set(key, entry);
    });
    const classWiseData = [...classWiseMap.entries()]
      .map(([name, v]) => ({ _id: name, count: v.count, amount: v.amount }))
      .sort((a, b) => a._id.localeCompare(b._id));

    const response: ApiResponse = {
      success: true,
      message: 'Fee dues report fetched successfully',
      data: {
        dues,
        summary: {
          totalDueAmount,
          overdueAmount,
          totalStudents,
          totalRecords: total,
          overdueRecords: allDues.filter(d => d.isOverdue).length,
        },
        agingAnalysis,
        classWiseBreakdown: classWiseData.map((item: any) => ({
          class: item._id,
          count: item.count,
          amount: item.amount,
        })),
      },
      pagination: {
        page,
        limit,
        total,
        pages: (limit > 0 ? Math.ceil(total / limit) : 1)
      }
    };
    res.json(response);
  } catch (error) {
    console.error('Get fee dues report error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading fee dues report. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get transport report
// @route   GET /api/reports/transport
// @access  Private
router.get('/transport', checkPermission('reports', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = req.query.limit != null ? parseInt(req.query.limit as string) : 50;
    const transportType = req.query.transportType as string; // 'school', 'own', 'none'
    
    const filter: any = { status: 'active' };

    // Org + Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    // Filter by transport type if specified
    if (transportType && ['school', 'own', 'none'].includes(transportType)) {
      filter.transport = transportType;
    }

    // Calculate skip for pagination
    const skip = (page - 1) * limit;

    // Get paginated students with transport information
    const [students, total] = await Promise.all([
      Student.find(filter)
        .populate('classId', 'name')
        .select('admissionNo name class section transport transportRoute guardianPhone')
        .sort({ class: 1, section: 1, name: 1 })
        .skip(skip)
        .limit(limit),
      Student.countDocuments(filter)
    ]);

    // Get all students for statistics (without pagination)
    const allStudentsFilter: any = { status: 'active' };
    Object.assign(allStudentsFilter, getOrgBranchFilter(req));
    
    const allStudents = await Student.find(allStudentsFilter)
      .populate('classId', 'name')
      .select('transport classId transportRoute admissionNo name class section guardianPhone');

    // Transport statistics
    const transportStats = {
      total: allStudents.length,
      schoolTransport: allStudents.filter(s => s.transport === 'school').length,
      ownTransport: allStudents.filter(s => s.transport === 'own').length,
      noTransport: allStudents.filter(s => s.transport === 'none').length,
    };

    // Route-wise breakdown
    const routeWiseData = allStudents
      .filter(s => s.transport === 'school' && s.transportRoute)
      .reduce((acc: any, student) => {
        const routeName = student.transportRoute || 'Unknown';
        
        if (!acc[routeName]) {
          acc[routeName] = {
            routeName,
            students: [],
            count: 0,
          };
        }
        
        acc[routeName].count++;
        
        return acc;
      }, {});

    // Class-wise transport breakdown
    const classWiseData = allStudents.reduce((acc: any, student) => {
      const className = (student.classId as any)?.name || 'Unknown';
      if (!acc[className]) {
        acc[className] = {
          total: 0,
          schoolTransport: 0,
          ownTransport: 0,
          noTransport: 0,
        };
      }
      acc[className].total++;
      if (student.transport === 'school') acc[className].schoolTransport++;
      else if (student.transport === 'own') acc[className].ownTransport++;
      else acc[className].noTransport++;
      return acc;
    }, {});

    const response: ApiResponse = {
      success: true,
      message: 'Transport report fetched successfully',
      data: {
        statistics: transportStats,
        routeWiseBreakdown: Object.values(routeWiseData),
        classWiseBreakdown: Object.entries(classWiseData).map(([className, data]: [string, any]) => ({
          class: className,
          ...data,
        })),
        students: {
          schoolTransport: students.filter(s => s.transport === 'school').map(s => ({
            admissionNo: s.admissionNo,
            name: s.name,
            class: s.class,
            division: s.section,
            route: s.transportRoute || 'Not Assigned',
            guardianContact: s.guardianPhone,
          })),
          ownTransport: students.filter(s => s.transport === 'own').map(s => ({
            admissionNo: s.admissionNo,
            name: s.name,
            class: s.class,
            division: s.section,
            guardianContact: s.guardianPhone,
          })),
        },
      },
      pagination: {
        page,
        limit,
        total,
        pages: (limit > 0 ? Math.ceil(total / limit) : 1)
      }
    };
    res.json(response);
  } catch (error) {
    console.error('Get transport report error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading transport report. Please try again.'
    };
    res.status(500).json(response);
  }
});

export default router;