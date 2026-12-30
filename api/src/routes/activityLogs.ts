import express from 'express';
import { ActivityLog } from '../models/ActivityLog';
import { authenticate, checkPermission } from '../middleware/auth';
import { validateQuery } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse, QueryParams } from '../types';
import Joi from 'joi';

import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { toEndOfDay } from '../utils/dateRange';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

// Validation schemas
const queryActivityLogsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(20),
  search: Joi.string().optional().allow(''),
  userId: Joi.string().optional().allow(''),
  userRole: Joi.string().valid('platform_admin', 'org_admin', 'branch_admin', 'accountant', 'teacher', 'staff').optional(),
  module: Joi.string().optional().allow(''),
  action: Joi.string().optional().allow(''),
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
  sortBy: Joi.string().valid('timestamp', 'userName', 'module', 'action').default('timestamp'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc')
});

// @desc    Get all activity logs
// @route   GET /api/activity-logs
// @access  Private
router.get('/', checkPermission('activity_logs', 'read'), validateQuery(queryActivityLogsSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search = '',
      userId = '',
      userRole = '',
      module = '',
      action = '',
      startDate,
      endDate,
      sortBy = 'timestamp',
      sortOrder = 'desc'
    } = req.query as QueryParams;

    // Build filter object
    const filter: any = {};

    // Org + Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    if (search) {
      filter.$or = [
        { userName: { $regex: escapeRegex(search), $options: 'i' } },
        { module: { $regex: escapeRegex(search), $options: 'i' } },
        { action: { $regex: escapeRegex(search), $options: 'i' } },
        { details: { $regex: escapeRegex(search), $options: 'i' } }
      ];
    }

    if (userId) filter.userId = userId;
    if (userRole) filter.userRole = userRole;
    if (module) filter.module = { $regex: escapeRegex(module), $options: 'i' };
    if (action) filter.action = { $regex: escapeRegex(action), $options: 'i' };

    if (startDate && endDate) {
      filter.timestamp = {
        $gte: new Date(startDate as string),
        $lte: toEndOfDay(endDate)
      };
    } else if (startDate) {
      filter.timestamp = { $gte: new Date(startDate as string) };
    } else if (endDate) {
      filter.timestamp = { $lte: toEndOfDay(endDate) };
    }

    // Calculate pagination
    const skip = (page - 1) * limit;
    const sortOptions: any = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    // Execute query
    const [logs, total] = await Promise.all([
      ActivityLog.find(filter)
        .populate('userId', 'name email')
        .populate('organizationId', 'name code')
        .populate('branchId', 'name code')
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .lean(),
      ActivityLog.countDocuments(filter)
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Activity logs retrieved successfully',
      data: logs,
      pagination: {
        page,
        limit,
        total,
        pages: (limit > 0 ? Math.ceil(total / limit) : 1)
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get activity logs error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading activity logs. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get activity log by ID
// @route   GET /api/activity-logs/:id
// @access  Private
router.get('/:id', checkPermission('activity_logs', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const log = await ActivityLog.findOne(filter)
      .populate('userId', 'name email mobile role')
      .populate('branchId', 'name code');

    if (!log) {
      const response: ApiResponse = {
        success: false,
        message: 'Activity log was not found.'
      };
      return res.status(404).json(response);
    }

    const response: ApiResponse = {
      success: true,
      message: 'Activity log retrieved successfully',
      data: log
    };

    res.json(response);
  } catch (error) {
    console.error('Get activity log error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading activity log. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get activity log statistics
// @route   GET /api/activity-logs/stats/overview
// @access  Private
router.get('/stats/overview', checkPermission('activity_logs', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const currentDate = new Date();
    const startOfDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
    const startOfWeek = new Date(currentDate.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);

    const [
      totalLogs,
      todayLogs,
      weekLogs,
      monthLogs,
      moduleStats,
      actionStats,
      userRoleStats,
      recentActivity
    ] = await Promise.all([
      ActivityLog.countDocuments(filter),
      ActivityLog.countDocuments({ ...filter, timestamp: { $gte: startOfDay } }),
      ActivityLog.countDocuments({ ...filter, timestamp: { $gte: startOfWeek } }),
      ActivityLog.countDocuments({ ...filter, timestamp: { $gte: startOfMonth } }),
      ActivityLog.aggregate([
        { $match: filter },
        { $group: { _id: '$module', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ]),
      ActivityLog.aggregate([
        { $match: filter },
        { $group: { _id: '$action', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ]),
      ActivityLog.aggregate([
        { $match: filter },
        { $group: { _id: '$userRole', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      ActivityLog.find(filter)
        .sort({ timestamp: -1 })
        .limit(10)
        .select('userName userRole module action details timestamp')
        .lean()
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Activity log statistics retrieved successfully',
      data: {
        totalLogs,
        todayLogs,
        weekLogs,
        monthLogs,
        moduleStats,
        actionStats,
        userRoleStats,
        recentActivity
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get activity log stats error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading activity log statistics. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get user activity logs
// @route   GET /api/activity-logs/user/:userId
// @access  Private
router.get('/user/:userId', checkPermission('activity_logs', 'read'), validateQuery(queryActivityLogsSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = req.params;
    const {
      page = 1,
      limit = 20,
      module = '',
      action = '',
      startDate,
      endDate,
      sortBy = 'timestamp',
      sortOrder = 'desc'
    } = req.query as QueryParams;

    // Build filter object
    const filter: any = { userId };

    // Org + Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    if (module) filter.module = { $regex: escapeRegex(module), $options: 'i' };
    if (action) filter.action = { $regex: escapeRegex(action), $options: 'i' };

    if (startDate && endDate) {
      filter.timestamp = {
        $gte: new Date(startDate as string),
        $lte: toEndOfDay(endDate)
      };
    } else if (startDate) {
      filter.timestamp = { $gte: new Date(startDate as string) };
    } else if (endDate) {
      filter.timestamp = { $lte: toEndOfDay(endDate) };
    }

    // Calculate pagination
    const skip = (page - 1) * limit;
    const sortOptions: any = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    // Execute query
    const [logs, total] = await Promise.all([
      ActivityLog.find(filter)
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .lean(),
      ActivityLog.countDocuments(filter)
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'User activity logs retrieved successfully',
      data: logs,
      pagination: {
        page,
        limit,
        total,
        pages: (limit > 0 ? Math.ceil(total / limit) : 1)
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get user activity logs error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading user activity logs. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Delete old activity logs (cleanup)
// @route   DELETE /api/activity-logs/cleanup
// @access  Private (Super Admin only)
router.delete('/cleanup', checkPermission('activity_logs', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    // Only super admin can perform cleanup
    if (!['platform_admin', 'org_admin'].includes(req.user!.role)) {
      const response: ApiResponse = {
        success: false,
        message: 'Only super admin can perform log cleanup'
      };
      return res.status(403).json(response);
    }

    const days = Number(req.query.days ?? 20);
    if (!Number.isFinite(days) || days < 1) {
      return res.status(400).json({ success: false, message: 'Days must be 1 or more.' });
    }
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const result = await ActivityLog.deleteMany({
      timestamp: { $lt: cutoffDate },
      ...getOrgBranchFilter(req)
    });

    // Log the cleanup activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'CLEANUP',
      module: 'ActivityLogs',
      details: `Cleaned up ${result.deletedCount} activity logs older than ${days} days`,
      ipAddress: req.ip,
      organizationId: req.user!.organizationId
    });

    const response: ApiResponse = {
      success: true,
      message: `Successfully deleted ${result.deletedCount} old activity logs`,
      data: {
        deletedCount: result.deletedCount,
        cutoffDate,
        daysOld: Number(days)
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Cleanup activity logs error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong during log cleanup. Please try again.'
    };
    res.status(500).json(response);
  }
});

export default router;