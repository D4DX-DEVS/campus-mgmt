import express from 'express';
import { Types } from 'mongoose';
import { authenticate } from '../middleware/auth';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { Student } from '../models/Student';
import { Attendance } from '../models/Attendance';
import { MarkSheet } from '../models/MarkSheet';
import { FeePayment } from '../models/FeePayment';
import { FeeStructure } from '../models/FeeStructure';
import { AcademicYear } from '../models/AcademicYear';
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

/**
 * Middleware: ensure the caller is a student and resolve their student record.
 */
async function requireStudent(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) {
  if (req.user?.role !== 'student') {
    return res.status(403).json({ success: false, message: 'Access denied. Student role required.' });
  }
  if (!req.user.studentId) {
    return res.status(400).json({ success: false, message: 'No student profile linked to this account.' });
  }
  next();
}

router.use(requireStudent);

// ─── GET /my-profile — Student's own profile ─────────────────────────
router.get('/my-profile', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await Student.findById(req.user!.studentId)
      .select('-__v')
      .lean();

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student profile was not found.' });
    }

    res.json({ success: true, data: student });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /my-attendance — Student's own attendance ───────────────────
router.get('/my-attendance', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await Student.findById(req.user!.studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student was not found.' });
    }

    const { month, year } = req.query;
    const m = Number(month) || new Date().getMonth() + 1;
    const y = Number(year) || new Date().getFullYear();

    const startDate = new Date(y, m - 1, 1);
    const endDate = new Date(y, m, 0, 23, 59, 59);

    const records = await Attendance.find({
      'records.studentId': new Types.ObjectId(req.user!.studentId as string),
      classId: student.classId,
      date: { $gte: startDate, $lte: endDate },
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
    })
      .sort({ date: 1, updatedAt: 1 })
      .lean();

    // Extract only this student's record from each day
    // Keep the latest sheet per day, in case a student is on two
    const sheetByDay = new Map(records.map((rec: any) => [new Date(rec.date).getTime(), rec]));
    const dailyAttendance = [...sheetByDay.values()].map((rec: any) => {
      const myRecord = rec.records?.find(
        (r: any) => r.studentId?.toString() === req.user!.studentId?.toString()
      );
      return {
        date: rec.date,
        status: myRecord?.status || 'absent',
      };
    });

    // Summary
    const summary = {
      total: dailyAttendance.length,
      present: dailyAttendance.filter((d: any) => d.status === 'present').length,
      absent: dailyAttendance.filter((d: any) => d.status === 'absent').length,
      late: dailyAttendance.filter((d: any) => d.status === 'late').length,
      halfDay: dailyAttendance.filter((d: any) => d.status === 'half_day').length,
    };

    res.json({
      success: true,
      data: {
        month: m,
        year: y,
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

// ─── GET /my-marks — Student's exam marks/grades ─────────────────────
router.get('/my-marks', async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = req.user!.studentId as string;
    const { academicYear } = req.query;

    const filter: any = {
      'entries.studentId': new Types.ObjectId(studentId),
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
    };
    if (academicYear) filter.academicYear = academicYear;

    const sheets = await MarkSheet.find(filter).sort({ examName: 1, subjectName: 1 }).lean();

    // Group by exam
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
        (e: any) => e.studentId?.toString() === studentId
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

// ─── GET /my-fees — Student's fee payments & dues ────────────────────
router.get('/my-fees', async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = req.user!.studentId as string;
    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student was not found.' });
    }

    // Get all payments for this student
    const payments = await FeePayment.find({
      studentId: new Types.ObjectId(studentId),
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
      status: { $ne: 'cancelled' },
    })
      .sort({ paymentDate: -1 })
      .lean();

    // Get current academic year
    const currentAY = await AcademicYear.findOne({
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
      isCurrent: true,
    }).lean();

    // Get fee structures applicable to this student's class
    let feeStructures: any[] = [];
    if (currentAY) {
      feeStructures = (await FeeStructure.find({
        organizationId: req.user!.organizationId,
        branchId: req.user!.branchId,
        academicYear: currentAY.name,
        isActive: true,
        $or: [
          { isCommon: true },
          { classId: student.classId },
        ],
      }).lean()).filter((fs: any) => isTransportFeeDue(fs, student));
    }

    // Fees that fall due each month vs paid; yearly and one-time fees are not monthly
    const totalStructureAmount = feeStructures.filter(isMonthly).reduce((sum: number, fs: any) => sum + (fs.amount || 0), 0);
    const totalPaid = payments.reduce((sum: number, p: any) => sum + (p.totalAmount || 0), 0);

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
        summary: {
          totalDue: totalStructureAmount,
          totalPaid,
          balance,
        },
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/student-portal/my-books — my library borrow / read history
router.get('/my-books', async (req: AuthenticatedRequest, res) => {
  try {
    const issues = await BookIssue.find({ borrowerType: 'student', borrowerId: new Types.ObjectId(req.user!.studentId as string) })
      .sort({ issueDate: -1 })
      .lean();
    const summary = {
      total: issues.length,
      issued: issues.filter((i: any) => i.status === 'issued').length,
      returned: issues.filter((i: any) => i.status === 'returned').length,
      overdue: issues.filter((i: any) => i.status === 'issued' && i.dueDate && new Date(i.dueDate) < new Date()).length,
    };
    res.json({ success: true, data: { issues, summary } } as ApiResponse);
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

// ─── GET /my-chapters — Chapters for student's class ──────────────────
router.get('/my-chapters', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await Student.findById(req.user!.studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student was not found.' });
    }

    const chapters = await Chapter.find({
      classId: student.classId,
      status: 'active',
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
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

// ─── GET /my-chapters/:chapterId/content — Published content for a chapter ──
router.get('/my-chapters/:chapterId/content', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await Student.findById(req.user!.studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student was not found.' });
    }

    const chapter = await Chapter.findOne({
      _id: req.params.chapterId,
      classId: student.classId,
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
    }).lean();
    if (!chapter) {
      return res.status(404).json({ success: false, message: 'Chapter was not found.' });
    }

    const content = await LessonContent.find({
      chapterId: chapter._id,
      status: 'published',
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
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

// ─── POST /my-content-progress — Track viewed/completed content ───────
router.post('/my-content-progress', async (req: AuthenticatedRequest, res) => {
  try {
    const { contentId, completionPercentage, isCompleted } = req.body;
    if (!contentId || !Types.ObjectId.isValid(contentId)) {
      return res.status(400).json({ success: false, message: 'A valid contentId is required.' });
    }

    const content = await LessonContent.findOne({
      _id: contentId,
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
    }).lean();
    if (!content) {
      return res.status(404).json({ success: false, message: 'Content was not found.' });
    }

    const update: any = {
      studentId: req.user!.studentId,
      contentId,
      chapterId: content.chapterId,
      subjectId: content.subjectId,
      classId: content.classId,
      isCompleted: !!isCompleted,
      videoProgress: completionPercentage,
      lastAccessedAt: new Date(),
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
      $inc: { accessCount: 1 },
    };
    if (isCompleted) update.completedAt = new Date();

    await ContentProgress.findOneAndUpdate(
      { studentId: req.user!.studentId, contentId, branchId: req.user!.branchId },
      update,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.json({ success: true, message: 'Progress updated' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /my-assessments — Published assessments for student's class ──
router.get('/my-assessments', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await Student.findById(req.user!.studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student was not found.' });
    }

    const assessments = await LmsAssessment.find({
      classId: student.classId,
      status: 'published',
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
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

// ─── GET /my-assessments/:id — Single assessment detail ───────────────
router.get('/my-assessments/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await Student.findById(req.user!.studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student was not found.' });
    }

    const a: any = await LmsAssessment.findOne({
      _id: req.params.id,
      classId: student.classId,
      status: 'published',
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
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

// ─── POST /my-assessments/:id/submit — Submit assessment answers ──────
router.post('/my-assessments/:id/submit', async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = req.user!.studentId as string;
    const assessment: any = await LmsAssessment.findOne({
      _id: req.params.id,
      status: 'published',
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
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
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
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

// ─── GET /my-assessments/:id/submissions — My attempts for an assessment ──
router.get('/my-assessments/:id/submissions', async (req: AuthenticatedRequest, res) => {
  try {
    const assessment: any = await LmsAssessment.findOne({
      _id: req.params.id,
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
    }).lean();
    if (!assessment) {
      return res.status(404).json({ success: false, message: 'Assessment was not found.' });
    }

    const submissions = await StudentSubmission.find({
      assessmentId: assessment._id,
      studentId: req.user!.studentId,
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

// ─── GET /my-lms-progress — Overall LMS progress summary ──────────────
router.get('/my-lms-progress', async (req: AuthenticatedRequest, res) => {
  try {
    const student = await Student.findById(req.user!.studentId).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student was not found.' });
    }

    const filter = {
      classId: student.classId,
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId,
    };

    const [totalContent, completedContent, totalAssessments, submissions] = await Promise.all([
      LessonContent.countDocuments({ ...filter, status: 'published' }),
      ContentProgress.countDocuments({ studentId: req.user!.studentId, classId: student.classId, isCompleted: true }),
      LmsAssessment.countDocuments({ ...filter, status: 'published' }),
      StudentSubmission.find({ studentId: req.user!.studentId }).lean(),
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
