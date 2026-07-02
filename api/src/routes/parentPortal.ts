import express from 'express';
import { Types } from 'mongoose';
import { authenticate } from '../middleware/auth';
import { AuthenticatedRequest } from '../types';
import { Student } from '../models/Student';
import { Attendance } from '../models/Attendance';
import { MarkSheet } from '../models/MarkSheet';
import { FeePayment } from '../models/FeePayment';
import { FeeStructure } from '../models/FeeStructure';
import { AcademicYear } from '../models/AcademicYear';
import { Timetable } from '../models/Timetable';
import { TimetableConfig } from '../models/TimetableConfig';
import { Homework } from '../models/Homework';
import { LeaveRequest } from '../models/LeaveRequest';
import { BookIssue } from '../models/BookIssue';

const router = express.Router();
router.use(authenticate);

// ── Helper functions ───────────────────────────────────────────────────────────

/**
 * Ensure the caller is a parent and resolve the list of linked student ids.
 */
function getLinkedIds(req: AuthenticatedRequest): string[] {
  return (req.user?.linkedStudentIds || []).map((id) => String(id));
}

/**
 * Middleware: require parent role
 */

async function requireParent(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  if (req.user?.role !== 'parent') {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Parent role required.',
    });
  }
  next();
}

/**
 * Verify a child id belongs to the parent and return the student doc.
 */
async function resolveChild(req: AuthenticatedRequest, childId: string) {
  const linked = getLinkedIds(req);
  if (!linked.includes(String(childId))) return null;
  return Student.findById(childId).lean();
}

// Apply parent middleware to all routes
router.use(requireParent);

// ─── GET /children — all linked children ─────────────────────────────
router.get('/children', async (req: AuthenticatedRequest, res) => {
  try {
    const linked = getLinkedIds(req);
    if (linked.length === 0) {
      return res.json({ success: true, data: [] });
    }
    const children = await Student.find({
      _id: { $in: linked.map((id) => new Types.ObjectId(id)) },
    })
      .select('name admissionNo class section rollNumber photo gender classId')
      .lean();
    res.json({ success: true, data: children });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/profile ──────────────────────────────────────────
router.get('/child/:id/profile', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Child not found or not linked to your account.',
      });
    }
    res.json({ success: true, data: student });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/attendance ───────────────────────────────────────
router.get('/child/:id/attendance', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Child not found or not linked to your account.',
      });
    }

    const { month, year } = req.query;
    const m = Number(month) || new Date().getMonth() + 1;
    const y = Number(year) || new Date().getFullYear();
    const startDate = new Date(y, m - 1, 1);
    const endDate = new Date(y, m, 0, 23, 59, 59);

    const records = await Attendance.find({
      'records.studentId': new Types.ObjectId(req.params.id),
      classId: student.classId,
      date: { $gte: startDate, $lte: endDate },
      organizationId: student.organizationId,
      branchId: student.branchId,
    })
      .sort({ date: 1 })
      .lean();

    const daily = records.map((rec: any) => {
      const mine = rec.records?.find(
        (r: any) => r.studentId?.toString() === String(req.params.id)
      );
      return { date: rec.date, status: mine?.status || 'absent' };
    });

    const summary = {
      total: daily.length,
      present: daily.filter((d: any) => d.status === 'present').length,
      absent: daily.filter((d: any) => d.status === 'absent').length,
      late: daily.filter((d: any) => d.status === 'late').length,
      halfDay: daily.filter((d: any) => d.status === 'half_day').length,
    };

    res.json({
      success: true,
      data: {
        month: m,
        year: y,
        className: student.class,
        section: student.section,
        daily,
        summary,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/marks ────────────────────────────────────────────
router.get('/child/:id/marks', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Child not found or not linked to your account.',
      });
    }

    const { academicYear } = req.query;
    const filter: any = {
      'entries.studentId': new Types.ObjectId(req.params.id),
      organizationId: student.organizationId,
      branchId: student.branchId,
    };
    if (academicYear) filter.academicYear = academicYear;

    const sheets = await MarkSheet.find(filter)
      .sort({ examName: 1, subjectName: 1 })
      .lean();

    const examMap: Record<string, any> = {};
    for (const sheet of sheets) {
      if (!examMap[sheet.examName]) {
        examMap[sheet.examName] = {
          examName: sheet.examName,
          academicYear: sheet.academicYear,
          subjects: [],
          total: 0,
          totalMax: 0,
        };
      }
      const entry = (sheet.entries as any[]).find(
        (e: any) => e.studentId?.toString() === String(req.params.id)
      );
      if (entry) {
        examMap[sheet.examName].subjects.push({
          subjectName: sheet.subjectName,
          mark: entry.mark,
          grade: entry.grade,
          maxMark: sheet.maxMark,
          passMark: sheet.passMark,
        });
        if (entry.mark != null) {
          examMap[sheet.examName].total += entry.mark;
          examMap[sheet.examName].totalMax += sheet.maxMark;
        }
      }
    }
    res.json({ success: true, data: Object.values(examMap) });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/fees ─────────────────────────────────────────────
router.get('/child/:id/fees', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Child not found or not linked to your account.',
      });
    }

    const payments = await FeePayment.find({
      studentId: new Types.ObjectId(req.params.id),
      organizationId: student.organizationId,
      branchId: student.branchId,
      status: { $ne: 'cancelled' },
    })
      .sort({ paymentDate: -1 })
      .lean();

    const currentAY = await AcademicYear.findOne({
      organizationId: student.organizationId,
      branchId: student.branchId,
      isCurrent: true,
    }).lean();

    let feeStructures: any[] = [];
    if (currentAY) {
      feeStructures = await FeeStructure.find({
        organizationId: student.organizationId,
        branchId: student.branchId,
        academicYear: currentAY.name,
        isActive: true,
        $or: [{ isCommon: true }, { classId: student.classId }],
      }).lean();
    }

    const totalDue = feeStructures.reduce(
      (sum: number, fs: any) => sum + (fs.amount || 0),
      0
    );
    const totalPaid = payments.reduce(
      (sum: number, p: any) => sum + (p.totalAmount || 0),
      0
    );

    res.json({
      success: true,
      data: {
        studentName: student.name,
        className: student.class,
        admissionNo: student.admissionNo,
        academicYear: currentAY?.name || '',
        payments,
        feeStructures,
        summary: { totalDue, totalPaid, balance: totalDue - totalPaid },
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/homework ─────────────────────────────────────────
router.get('/child/:id/homework', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Child not found or not linked to your account.',
      });
    }

    const homework = await Homework.find({
      classId: student.classId,
      organizationId: student.organizationId,
      branchId: student.branchId,
    })
      .sort({ date: -1 })
      .lean();

    res.json({ success: true, data: homework });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/timetable ────────────────────────────────────────
router.get('/child/:id/timetable', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Child not found or not linked to your account.',
      });
    }

    const timetable = await Timetable.findOne({
      classId: student.classId,
      status: 'active',
      organizationId: student.organizationId,
      branchId: student.branchId,
    }).lean();

    if (!timetable) {
      return res.json({ success: true, data: { entries: [], config: null } });
    }

    const config = await TimetableConfig.findById(
      (timetable as any).configId
    ).lean();

    res.json({
      success: true,
      data: {
        entries: (timetable as any).entries,
        config: config
          ? {
              workingDays: config.workingDays,
              slots: config.daySchedules?.[0]?.slots ?? [],
            }
          : null,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/leave-requests ───────────────────────────────────
router.get('/child/:id/leave-requests', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Child not found or not linked to your account.',
      });
    }

    const { status } = req.query as any;
    const filter: any = { studentId: new Types.ObjectId(req.params.id) };
    if (status && status !== 'all') filter.status = status;

    const requests = await LeaveRequest.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: requests });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /child/:id/leave-requests ──────────────────────────────────
router.post('/child/:id/leave-requests', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Child not found or not linked to your account.',
      });
    }

    const { fromDate, toDate, reason } = req.body;
    if (!fromDate || !toDate || !reason) {
      return res.status(400).json({
        success: false,
        message: 'fromDate, toDate and reason are required.',
      });
    }

    const leaveRequest = await LeaveRequest.create({
      studentId: new Types.ObjectId(req.params.id),
      studentName: student.name,
      classId: student.classId,
      className: (student as any).class,
      section: (student as any).section || '',
      fromDate: new Date(fromDate),
      toDate: new Date(toDate),
      reason,
      status: 'pending',
      requestedBy: new Types.ObjectId(req.user!._id),
      organizationId: student.organizationId,
      branchId: student.branchId,
    });

    res.status(201).json({
      success: true,
      message: 'Leave request submitted successfully.',
      data: leaveRequest,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/books — library borrow / read history ────────────
router.get('/child/:id/books', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Child not found or not linked to your account.',
      });
    }

    const issues = await BookIssue.find({
      borrowerType: 'student',
      borrowerId: new Types.ObjectId(req.params.id),
    })
      .sort({ issueDate: -1 })
      .lean();

    const summary = {
      total: issues.length,
      issued: issues.filter((i: any) => i.status === 'issued').length,
      returned: issues.filter((i: any) => i.status === 'returned').length,
      overdue: issues.filter(
        (i: any) =>
          i.status === 'issued' &&
          i.dueDate &&
          new Date(i.dueDate) < new Date()
      ).length,
    };

    res.json({
      success: true,
      data: { studentName: student.name, issues, summary },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
