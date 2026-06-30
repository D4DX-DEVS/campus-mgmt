import express from 'express';
import { Types } from 'mongoose';
import { authenticate } from '../middleware/auth';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { User } from '../models/User';
import { Student } from '../models/Student';
import { Attendance } from '../models/Attendance';
import { MarkSheet } from '../models/MarkSheet';
import { FeePayment } from '../models/FeePayment';
import { FeeStructure } from '../models/FeeStructure';
import { AcademicYear } from '../models/AcademicYear';
import { Timetable } from '../models/Timetable';
import { TimetableConfig } from '../models/TimetableConfig';
import { Homework } from '../models/Homework';
import { Announcement } from '../models/Announcement';
import { LeaveRequest } from '../models/LeaveRequest';

const router = express.Router();
router.use(authenticate);

// ── Middleware: require parent role ────────────────────────────────────────────
async function requireParent(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction,
) {
  if (req.user?.role !== 'parent') {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Parent role required.',
    });
  }
  next();
}

router.use(requireParent);

// ── Helper: verify parent owns the requested student ──────────────────────────
function getOwnedStudentId(
  req: AuthenticatedRequest,
  res: express.Response,
): string | null {
  const studentId = (req.query.studentId || req.body?.studentId) as string | undefined;
  if (!studentId) {
    res.status(400).json({ success: false, message: 'studentId query param is required.' });
    return null;
  }
  const linked: string[] = (req.user as any).linkedStudentIds?.map(
    (id: any) => id.toString(),
  ) ?? [];
  if (!linked.includes(studentId)) {
    res.status(403).json({ success: false, message: 'You are not linked to this student.' });
    return null;
  }
  return studentId;
}

// ─── GET /my-students ─────────────────────────────────────────────────────────
router.get('/my-students', async (req: AuthenticatedRequest, res) => {
  try {
    const user = await User.findById(req.user!._id).lean();
    const ids: any[] = (user as any)?.linkedStudentIds ?? [];
    if (!ids.length) {
      return res.json({ success: true, data: [] });
    }
    const students = await Student.find({ _id: { $in: ids } })
      .select('_id admissionNo name class section status classId')
      .lean();
    res.json({ success: true, data: students });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /my-profile?studentId= ───────────────────────────────────────────────
router.get('/my-profile', async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = getOwnedStudentId(req, res);
    if (!studentId) return;
    const student = await Student.findById(studentId).select('-__v').lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }
    res.json({ success: true, data: student });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /my-attendance?studentId=&month=&year= ───────────────────────────────
router.get('/my-attendance', async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = getOwnedStudentId(req, res);
    if (!studentId) return;
    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const m = Number(req.query.month) || new Date().getMonth() + 1;
    const y = Number(req.query.year)  || new Date().getFullYear();
    const startDate = new Date(y, m - 1, 1);
    const endDate   = new Date(y, m,     0, 23, 59, 59);

    const records = await Attendance.find({
      'records.studentId': new Types.ObjectId(studentId),
      classId: student.classId,
      date: { $gte: startDate, $lte: endDate },
      organizationId: (student as any).organizationId,
      branchId:       (student as any).branchId,
    })
      .sort({ date: 1 })
      .lean();

    const dailyAttendance = records.map((rec: any) => {
      const myRecord = rec.records?.find(
        (r: any) => r.studentId?.toString() === studentId,
      );
      return { date: rec.date, status: myRecord?.status || 'absent' };
    });

    const summary = {
      total:   dailyAttendance.length,
      present: dailyAttendance.filter((d: any) => d.status === 'present').length,
      absent:  dailyAttendance.filter((d: any) => d.status === 'absent').length,
      late:    dailyAttendance.filter((d: any) => d.status === 'late').length,
      halfDay: dailyAttendance.filter((d: any) => d.status === 'half_day').length,
    };

    res.json({
      success: true,
      data: {
        month: m, year: y,
        className: student.class,
        section: student.section,
        daily: dailyAttendance,
        summary,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /my-marks?studentId=&academicYear= ───────────────────────────────────
router.get('/my-marks', async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = getOwnedStudentId(req, res);
    if (!studentId) return;
    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const filter: any = {
      'entries.studentId': new Types.ObjectId(studentId),
      organizationId: (student as any).organizationId,
      branchId:       (student as any).branchId,
    };
    if (req.query.academicYear) filter.academicYear = req.query.academicYear;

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
        (e: any) => e.studentId?.toString() === studentId,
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
          examMap[sheet.examName].total    += entry.mark;
          examMap[sheet.examName].totalMax += sheet.maxMark;
        }
      }
    }
    res.json({ success: true, data: Object.values(examMap) });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /my-fees?studentId= ──────────────────────────────────────────────────
router.get('/my-fees', async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = getOwnedStudentId(req, res);
    if (!studentId) return;
    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const orgId    = (student as any).organizationId;
    const branchId = (student as any).branchId;

    const payments = await FeePayment.find({
      studentId:      new Types.ObjectId(studentId),
      organizationId: orgId,
      branchId,
      status: { $ne: 'cancelled' },
    }).sort({ paymentDate: -1 }).lean();

    const currentAY = await AcademicYear.findOne({
      organizationId: orgId, branchId, isCurrent: true,
    }).lean();

    let feeStructures: any[] = [];
    if (currentAY) {
      feeStructures = await FeeStructure.find({
        organizationId: orgId, branchId,
        academicYear: currentAY.name,
        isActive: true,
        $or: [{ isCommon: true }, { classId: student.classId }],
      }).lean();
    }

    const totalStructureAmount = feeStructures.reduce(
      (sum: number, fs: any) => sum + (fs.amount || 0), 0,
    );
    const totalPaid = payments.reduce(
      (sum: number, p: any) => sum + (p.totalAmount || 0), 0,
    );

    res.json({
      success: true,
      data: {
        studentName:  student.name,
        className:    student.class,
        admissionNo:  student.admissionNo,
        academicYear: currentAY?.name || '',
        payments,
        feeStructures,
        summary: {
          totalDue:  totalStructureAmount,
          totalPaid,
          balance:   totalStructureAmount - totalPaid,
        },
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /my-timetable?studentId= ────────────────────────────────────────────
router.get('/my-timetable', async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = getOwnedStudentId(req, res);
    if (!studentId) return;
    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const timetable = await Timetable.findOne({
      classId:  student.classId,
      status:   'active',
      organizationId: (student as any).organizationId,
      branchId:       (student as any).branchId,
    }).lean();

    if (!timetable) {
      return res.json({ success: true, data: { entries: [], config: null } });
    }

    const config = await TimetableConfig.findById(
      (timetable as any).configId,
    ).lean();

    res.json({
      success: true,
      data: {
        entries: (timetable as any).entries,
        config: config
          ? {
              workingDays:  config.workingDays,
              slots: config.daySchedules?.[0]?.slots ?? [],
            }
          : null,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /my-homework?studentId= ──────────────────────────────────────────────
router.get('/my-homework', async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = getOwnedStudentId(req, res);
    if (!studentId) return;
    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const homework = await Homework.find({
      classId:        student.classId,
      organizationId: (student as any).organizationId,
      branchId:       (student as any).branchId,
    }).sort({ date: -1 }).lean();

    res.json({ success: true, data: homework });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /my-leave-requests?studentId= ───────────────────────────────────────
router.get('/my-leave-requests', async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = getOwnedStudentId(req, res);
    if (!studentId) return;

    const { status } = req.query as any;
    const filter: any = { studentId: new Types.ObjectId(studentId) };
    if (status && status !== 'all') filter.status = status;

    const requests = await LeaveRequest.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: requests });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /my-leave-requests ──────────────────────────────────────────────────
router.post('/my-leave-requests', async (req: AuthenticatedRequest, res) => {
  try {
    const { studentId, fromDate, toDate, reason } = req.body;

    if (!studentId) {
      return res.status(400).json({ success: false, message: 'studentId is required.' });
    }
    if (!fromDate || !toDate || !reason) {
      return res.status(400).json({ success: false, message: 'fromDate, toDate and reason are required.' });
    }

    // Verify parent owns this student
    const linked: string[] = (req.user as any).linkedStudentIds?.map(
      (id: any) => id.toString(),
    ) ?? [];
    if (!linked.includes(studentId)) {
      return res.status(403).json({ success: false, message: 'You are not linked to this student.' });
    }

    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const leaveRequest = await LeaveRequest.create({
      studentId:      new Types.ObjectId(studentId),
      studentName:    student.name,
      classId:        student.classId,
      className:      (student as any).class,
      section:        (student as any).section || '',
      fromDate:       new Date(fromDate),
      toDate:         new Date(toDate),
      reason,
      status:         'pending',
      requestedBy:    new Types.ObjectId(req.user!._id),
      organizationId: (student as any).organizationId,
      branchId:       (student as any).branchId,
    });

    res.status(201).json({ success: true, message: 'Leave request submitted successfully.', data: leaveRequest });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
