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
import { Division } from '../models/Division';
import { LeaveRequest } from '../models/LeaveRequest';
import { BookIssue } from '../models/BookIssue';
import { Chapter } from '../models/Chapter';
import { LessonContent } from '../models/LessonContent';
import { ContentProgress } from '../models/ContentProgress';
import { LmsAssessment } from '../models/LmsAssessment';
import { StudentSubmission } from '../models/StudentSubmission';
import { academicYearMonths, isMonthly, currentFeeMonth, paidMonthsByStructure } from '../utils/feeMonths';
import { isTransportFeeDue } from '../utils/transportFees';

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

/** Students store their division by name; homework and timetables use its id. */
async function findDivisionId(student: any) {
  if (!student.section) return null;
  const division = await Division.findOne({ classId: student.classId, name: student.section }).select('_id').lean();
  return division?._id || null;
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
      .sort({ date: 1, updatedAt: 1 })
      .lean();

    // Keep the latest sheet per day, in case a student is on two
    const sheetByDay = new Map(records.map((rec: any) => [new Date(rec.date).getTime(), rec]));
    const daily = [...sheetByDay.values()].map((rec: any) => {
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
      feeStructures = (await FeeStructure.find({
        organizationId: student.organizationId,
        branchId: student.branchId,
        academicYear: currentAY.name,
        isActive: true,
        $or: [{ isCommon: true }, { classId: student.classId }],
      }).lean()).filter((fs: any) => isTransportFeeDue(fs, student));
    }

    // Yearly and one-time fees are not part of what falls due each month
    const totalDue = feeStructures.filter(isMonthly).reduce(
      (sum: number, fs: any) => sum + (fs.amount || 0),
      0
    );
    const totalPaid = payments.reduce(
      (sum: number, p: any) => sum + (p.totalAmount || 0),
      0
    );

    // What is still unpaid for the current month
    const feeMonth = currentFeeMonth();
    const paidMonths = paidMonthsByStructure(payments, currentAY?.name || '', feeStructures);
    const balance = feeStructures
      .filter((fs: any) => !paidMonths.get(String(fs._id))?.has(feeMonth))
      .reduce((sum: number, fs: any) => sum + (fs.amount || 0), 0);

    res.json({
      success: true,
      data: {
        studentName: student.name,
        className: student.class,
        admissionNo: student.admissionNo,
        academicYear: currentAY?.name || '',
        feeMonth,
        feeMonths: currentAY ? academicYearMonths(currentAY) : [],
        payments,
        feeStructures: feeStructures.map((fs: any) => ({
          ...fs,
          paidMonths: [...(paidMonths.get(String(fs._id)) || [])],
        })),
        summary: { totalDue, totalPaid, balance },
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

    const divisionId = await findDivisionId(student);
    const homework = await Homework.find({
      classId: student.classId,
      // Homework without a division is for the whole class
      divisionId: { $in: [null, divisionId] },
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

    const divisionId = await findDivisionId(student);
    const timetable = await Timetable.findOne({
      classId: student.classId,
      ...(divisionId && { divisionId }),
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

// ─── LMS: helpers ──────────────────────────────────────────────────────
function sanitizeQuestion(q: any) {
  return {
    _id: String(q.questionNumber),
    questionType: q.questionType,
    questionText: q.questionText,
    options: (q.options || []).map((o: any) => o.text),
    marks: q.marks,
    orderIndex: q.questionNumber,
  };
}

function isAutoGradable(questionType: string) {
  return questionType === 'mcq' || questionType === 'true_false' || questionType === 'fill_blank';
}

function gradeAnswer(question: any, answerText: string | undefined) {
  if (answerText == null) return { isCorrect: false, marksAwarded: 0 };
  if (question.questionType === 'mcq' || question.questionType === 'true_false') {
    const correctOption = (question.options || []).find((o: any) => o.isCorrect);
    const isCorrect = !!correctOption && correctOption.text === answerText;
    return { isCorrect, marksAwarded: isCorrect ? question.marks : 0 };
  }
  if (question.questionType === 'fill_blank') {
    const isCorrect = (question.correctAnswer || '').trim().toLowerCase() === answerText.trim().toLowerCase();
    return { isCorrect, marksAwarded: isCorrect ? question.marks : 0 };
  }
  return { isCorrect: false, marksAwarded: 0 };
}

// ─── GET /child/:id/chapters — Chapters for the child's class ─────────
router.get('/child/:id/chapters', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Child not found or not linked to your account.' });
    }

    const chapters = await Chapter.find({
      classId: (student as any).classId,
      status: 'active',
      organizationId: req.user!.organizationId,
    })
      .populate('subjectId', 'name')
      .sort({ subjectId: 1, chapterNumber: 1 })
      .lean();

    const data = chapters.map((c: any) => ({
      _id: c._id,
      subjectId: c.subjectId?._id || c.subjectId,
      subjectName: c.subjectId?.name || '',
      classId: c.classId,
      name: c.name,
      chapterNumber: c.chapterNumber,
      description: c.description || '',
      status: c.status,
      createdAt: c.createdAt,
    }));

    res.json({ success: true, data });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/chapters/:chapterId/content — Published content ───
router.get('/child/:id/chapters/:chapterId/content', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Child not found or not linked to your account.' });
    }

    const chapter = await Chapter.findOne({
      _id: req.params.chapterId,
      classId: (student as any).classId,
      organizationId: req.user!.organizationId,
    }).lean();
    if (!chapter) {
      return res.status(404).json({ success: false, message: 'Chapter was not found.' });
    }

    const content = await LessonContent.find({
      chapterId: chapter._id,
      status: 'published',
      organizationId: req.user!.organizationId,
    })
      .sort({ sortOrder: 1 })
      .lean();

    const data = content.map((c: any) => ({
      _id: c._id,
      chapterId: c.chapterId,
      title: c.title,
      description: c.body || '',
      contentType: c.contentType,
      contentUrl: c.fileUrl || c.externalUrl || c.meetingUrl || '',
      thumbnailUrl: c.thumbnailUrl,
      duration: c.duration,
      orderIndex: c.sortOrder,
      isReleased: c.status === 'published',
      createdAt: c.createdAt,
    }));

    res.json({ success: true, data });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /child/:id/content-progress — Track viewed/completed content ─
router.post('/child/:id/content-progress', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Child not found or not linked to your account.' });
    }

    const { contentId, completionPercentage, isCompleted } = req.body;
    if (!contentId || !Types.ObjectId.isValid(contentId)) {
      return res.status(400).json({ success: false, message: 'A valid contentId is required.' });
    }

    const content = await LessonContent.findOne({
      _id: contentId,
      organizationId: req.user!.organizationId,
    }).lean();
    if (!content) {
      return res.status(404).json({ success: false, message: 'Content was not found.' });
    }

    const update: any = {
      studentId: req.params.id,
      contentId,
      chapterId: content.chapterId,
      subjectId: content.subjectId,
      classId: content.classId,
      isCompleted: !!isCompleted,
      videoProgress: completionPercentage,
      lastAccessedAt: new Date(),
      organizationId: content.organizationId,
      branchId: content.branchId,
      $inc: { accessCount: 1 },
    };
    if (isCompleted) update.completedAt = new Date();

    await ContentProgress.findOneAndUpdate(
      { studentId: req.params.id, contentId, branchId: content.branchId },
      update,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.json({ success: true, message: 'Progress updated' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/assessments — Published assessments for child's class ──
router.get('/child/:id/assessments', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Child not found or not linked to your account.' });
    }

    const assessments = await LmsAssessment.find({
      classId: (student as any).classId,
      status: 'published',
      organizationId: req.user!.organizationId,
    })
      .sort({ createdAt: -1 })
      .lean();

    const data = assessments.map((a: any) => ({
      _id: a._id,
      title: a.title,
      description: a.instructions || '',
      chapterId: a.chapterId,
      subjectId: a.subjectId,
      classId: a.classId,
      assessmentType: a.assessmentType,
      totalMarks: a.totalMarks,
      duration: a.duration,
      dueDate: null,
      questions: (a.questions || []).map(sanitizeQuestion),
      settings: a.settings,
      status: a.status,
    }));

    res.json({ success: true, data });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/assessments/:assessmentId — Single assessment detail ──
router.get('/child/:id/assessments/:assessmentId', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Child not found or not linked to your account.' });
    }

    const a: any = await LmsAssessment.findOne({
      _id: req.params.assessmentId,
      classId: (student as any).classId,
      status: 'published',
      organizationId: req.user!.organizationId,
    }).lean();
    if (!a) {
      return res.status(404).json({ success: false, message: 'Assessment was not found.' });
    }

    res.json({
      success: true,
      data: {
        _id: a._id,
        title: a.title,
        description: a.instructions || '',
        chapterId: a.chapterId,
        subjectId: a.subjectId,
        classId: a.classId,
        assessmentType: a.assessmentType,
        totalMarks: a.totalMarks,
        duration: a.duration,
        dueDate: null,
        questions: (a.questions || []).map(sanitizeQuestion),
        settings: a.settings,
        status: a.status,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /child/:id/assessments/:assessmentId/submit — Submit answers ──
router.post('/child/:id/assessments/:assessmentId/submit', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Child not found or not linked to your account.' });
    }
    const studentId = req.params.id;

    const assessment: any = await LmsAssessment.findOne({
      _id: req.params.assessmentId,
      status: 'published',
      organizationId: req.user!.organizationId,
    }).lean();
    if (!assessment) {
      return res.status(404).json({ success: false, message: 'Assessment was not found.' });
    }

    const previousAttempts = await StudentSubmission.find({
      assessmentId: assessment._id,
      studentId,
    }).lean();

    if (previousAttempts.length > 0 && !assessment.settings?.allowRetake) {
      return res.status(400).json({ success: false, message: 'Retake is not allowed for this assessment.' });
    }
    const maxRetakes = assessment.settings?.maxRetakes ?? 1;
    if (previousAttempts.length >= maxRetakes) {
      return res.status(400).json({ success: false, message: 'Maximum attempts reached.' });
    }

    const submittedAnswers: { questionId: string; answer?: string }[] = req.body.answers || [];
    const answerByQuestionId = new Map(submittedAnswers.map((a) => [a.questionId, a.answer]));

    let allAutoGradable = true;
    let totalMarksAwarded = 0;
    const answers = (assessment.questions || []).map((q: any) => {
      const answerText = answerByQuestionId.get(String(q.questionNumber));
      if (!isAutoGradable(q.questionType)) {
        allAutoGradable = false;
        return {
          questionNumber: q.questionNumber,
          selectedOption: q.questionType === 'mcq' || q.questionType === 'true_false' ? answerText : undefined,
          textAnswer: q.questionType !== 'mcq' && q.questionType !== 'true_false' ? answerText : undefined,
        };
      }
      const { isCorrect, marksAwarded } = gradeAnswer(q, answerText);
      totalMarksAwarded += marksAwarded;
      return {
        questionNumber: q.questionNumber,
        selectedOption: q.questionType === 'fill_blank' ? undefined : answerText,
        textAnswer: q.questionType === 'fill_blank' ? answerText : undefined,
        isCorrect,
        marksAwarded,
      };
    });

    const attemptNumber = previousAttempts.length + 1;
    const isGraded = allAutoGradable;
    const percentage = assessment.totalMarks > 0 ? (totalMarksAwarded / assessment.totalMarks) * 100 : 0;

    const submission = await StudentSubmission.create({
      assessmentId: assessment._id,
      studentId,
      submissionType: 'mixed',
      answers,
      attemptNumber,
      status: isGraded ? 'graded' : 'submitted',
      submittedAt: new Date(),
      ...(isGraded
        ? {
            totalMarksAwarded,
            percentage,
            isPassed: totalMarksAwarded >= assessment.passingMarks,
            gradedAt: new Date(),
          }
        : {}),
      organizationId: assessment.organizationId,
      branchId: assessment.branchId,
    });

    res.status(201).json({
      success: true,
      message: 'Assessment submitted',
      data: {
        _id: submission._id,
        assessmentId: submission.assessmentId,
        studentId: submission.studentId,
        answers: (submission.answers || []).map((a: any) => ({
          questionId: String(a.questionNumber),
          answer: a.selectedOption ?? a.textAnswer ?? null,
          marksAwarded: a.marksAwarded,
        })),
        marksObtained: submission.totalMarksAwarded,
        totalMarks: assessment.totalMarks,
        status: submission.status,
        submittedAt: submission.submittedAt,
        gradedAt: submission.gradedAt,
        attemptNumber: submission.attemptNumber,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/assessments/:assessmentId/submissions — Attempts ───
router.get('/child/:id/assessments/:assessmentId/submissions', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Child not found or not linked to your account.' });
    }

    const assessment: any = await LmsAssessment.findOne({
      _id: req.params.assessmentId,
      organizationId: req.user!.organizationId,
    }).lean();
    if (!assessment) {
      return res.status(404).json({ success: false, message: 'Assessment was not found.' });
    }

    const submissions = await StudentSubmission.find({
      assessmentId: assessment._id,
      studentId: req.params.id,
    })
      .sort({ attemptNumber: -1 })
      .lean();

    const data = submissions.map((s: any) => ({
      _id: s._id,
      assessmentId: s.assessmentId,
      studentId: s.studentId,
      answers: (s.answers || []).map((a: any) => ({
        questionId: String(a.questionNumber),
        answer: a.selectedOption ?? a.textAnswer ?? null,
        marksAwarded: a.marksAwarded,
      })),
      marksObtained: s.totalMarksAwarded,
      totalMarks: assessment.totalMarks,
      status: s.status,
      submittedAt: s.submittedAt,
      gradedAt: s.gradedAt,
      attemptNumber: s.attemptNumber,
    }));

    res.json({ success: true, data });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /child/:id/lms-progress — Overall LMS progress summary ───────
router.get('/child/:id/lms-progress', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await resolveChild(req, req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Child not found or not linked to your account.' });
    }

    const filter = {
      classId: (student as any).classId,
      organizationId: req.user!.organizationId,
    };

    const [totalContent, completedContent, totalAssessments, submissions] = await Promise.all([
      LessonContent.countDocuments({ ...filter, status: 'published' }),
      ContentProgress.countDocuments({ studentId: req.params.id, classId: (student as any).classId, isCompleted: true }),
      LmsAssessment.countDocuments({ ...filter, status: 'published' }),
      StudentSubmission.find({ studentId: req.params.id }).lean(),
    ]);

    const gradedSubmissions = submissions.filter((s: any) => s.status === 'graded' && s.percentage != null);
    const averageScore = gradedSubmissions.length
      ? gradedSubmissions.reduce((sum: number, s: any) => sum + s.percentage, 0) / gradedSubmissions.length
      : 0;

    res.json({
      success: true,
      data: {
        totalContent,
        completedContent,
        totalAssessments,
        assessmentsAttempted: new Set(submissions.map((s: any) => s.assessmentId.toString())).size,
        averageScore,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
