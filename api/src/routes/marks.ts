import express from 'express';
import { Types } from 'mongoose';
import { MarkSheet } from '../models/MarkSheet';
import { Exam } from '../models/Exam';
import { Subject } from '../models/Subject';
import { Student } from '../models/Student';
import { Class } from '../models/Class';
import { Division } from '../models/Division';
import { ActivityLog } from '../models/ActivityLog';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import Joi from 'joi';
import { getOrgBranchFilter } from '../utils/orgFilter';

const router = express.Router();
router.use(authenticate);

const markEntrySchema = Joi.object({
  studentId: Joi.string().required(),
  studentName: Joi.string().required(),
  admissionNo: Joi.string().required(),
  mark: Joi.number().allow(null).default(null),
  grade: Joi.string().allow('').default(''),
  remarks: Joi.string().allow('').optional()
});

const saveMarkSheetSchema = Joi.object({
  examId: Joi.string().required(),
  subjectId: Joi.string().required(),
  classId: Joi.string().required(),
  divisionId: Joi.string().optional().allow('', null),
  examDate: Joi.date().optional().allow(null),
  entries: Joi.array().items(markEntrySchema).required(),
  isFinalized: Joi.boolean().default(false),
  branchId: Joi.string().optional()
});

const bulkMarkEntrySchema = Joi.object({
  examId: Joi.string().required(),
  classId: Joi.string().required(),
  divisionId: Joi.string().optional().allow('', null),
  subjects: Joi.array().items(Joi.object({
    subjectId: Joi.string().required(),
    entries: Joi.array().items(Joi.object({
      studentId: Joi.string().required(),
      mark: Joi.number().allow(null).default(null),
      grade: Joi.string().allow('').default('')
    })).required()
  })).required(),
  isFinalized: Joi.boolean().default(false),
  branchId: Joi.string().optional()
});

// GET /api/marks/sheet — Get mark sheet for a specific exam+subject+class+division
router.get('/sheet', checkPermission('marks', 'read'), async (req: AuthenticatedRequest, res) => {
  const { examId, subjectId, classId, divisionId } = req.query;
  if (!examId || !classId) return res.status(400).json({ success: false, message: 'examId and classId are required' });

  const filter: any = {
    examId: new Types.ObjectId(examId as string),
    classId: new Types.ObjectId(classId as string)
  };
  Object.assign(filter, getOrgBranchFilter(req));
  if (subjectId && Types.ObjectId.isValid(subjectId as string)) filter.subjectId = new Types.ObjectId(subjectId as string);
  if (divisionId && Types.ObjectId.isValid(divisionId as string)) filter.divisionId = new Types.ObjectId(divisionId as string);

  const sheets = await MarkSheet.find(filter).sort({ subjectName: 1 });
  res.json({ success: true, data: sheets });
});

// GET /api/marks/students — Get students for mark entry prefill
router.get('/students', checkPermission('marks', 'read'), async (req: AuthenticatedRequest, res) => {
  const { classId, divisionId } = req.query;
  if (!classId) return res.status(400).json({ success: false, message: 'Please select a class.' });

  const studentFilter: any = { status: 'active' };
  Object.assign(studentFilter, getOrgBranchFilter(req));

  // Look up class and find matching students
  const cls = await Class.findById(classId);
  if (!cls) return res.status(404).json({ success: false, message: 'Class was not found.' });

  studentFilter.classId = new Types.ObjectId(classId as string);
  if (divisionId && Types.ObjectId.isValid(divisionId as string)) {
    const div = await Division.findById(divisionId);
    if (div) studentFilter.section = div.name;
  }

  const students = await Student.find(studentFilter)
    .select('name admissionNo classId class section')
    .sort({ name: 1 });

  res.json({ success: true, data: students });
});

/**
 * Save the marks of one subject. Marks are stored on one sheet per division, even when the whole
 * class is entered at once, so a student never has two marks for the same exam and subject.
 * Returns the saved sheets, or an error message and status.
 */
async function saveSubjectMarks(req: AuthenticatedRequest, params: {
  exam: any; subject: any; cls: any; div: any; entries: any[]; isFinalized: boolean; examDate?: Date;
}): Promise<{ sheets: any[] } | { error: string; status: number }> {
  const { exam, subject, cls, div, entries, isFinalized, examDate } = params;
  const school = { organizationId: cls.organizationId, branchId: cls.branchId };

  const invalid = entries.find((e) => e.mark != null && (e.mark < 0 || e.mark > subject.maxMark));
  if (invalid) {
    return { status: 400, error: `${subject.name}: ${invalid.studentName || 'a mark'} must be between 0 and ${subject.maxMark}.` };
  }

  const [students, divisions] = await Promise.all([
    Student.find({ _id: { $in: entries.map((e) => e.studentId) }, classId: cls._id }).select('section').lean(),
    Division.find({ classId: cls._id }).select('name').lean()
  ]);
  const divisionByName = new Map(divisions.map((d: any) => [d.name, d]));
  const divisionByStudent = new Map(students.map((s: any) => [String(s._id), divisionByName.get(s.section) || null]));

  const groups = new Map<string, { division: any; entries: any[] }>();
  for (const entry of entries) {
    const division = div || divisionByStudent.get(String(entry.studentId)) || null;
    const key = String(division?._id || '');
    if (!groups.has(key)) groups.set(key, { division, entries: [] });
    groups.get(key)!.entries.push(entry);
  }

  const sameSubject = { examId: exam._id, subjectId: subject._id, classId: cls._id, branchId: cls.branchId };
  const isAdmin = ['platform_admin', 'org_admin', 'branch_admin'].includes(req.user!.role);
  if (!isAdmin && await MarkSheet.exists({
    ...sameSubject,
    isFinalized: true,
    'entries.studentId': { $in: entries.map((e) => e.studentId) }
  })) {
    return { status: 409, error: `${subject.name} marks are finalized. Ask an admin to change them.` };
  }

  const sheets: any[] = [];
  for (const group of groups.values()) {
    const divisionId = group.division?._id || null;
    const sheet = await MarkSheet.findOneAndUpdate(
      { ...sameSubject, divisionId },
      {
        $set: {
          examName: exam.name,
          subjectName: subject.name,
          className: cls.name,
          divisionName: group.division?.name,
          academicYear: exam.academicYear,
          maxMark: subject.maxMark,
          passMark: subject.passMark,
          ...(examDate && { examDate }),
          entries: group.entries,
          isFinalized,
          organizationId: school.organizationId,
          updatedBy: req.user!._id
        },
        $setOnInsert: { createdBy: req.user!._id }
      },
      { new: true, upsert: true, runValidators: true }
    );
    await MarkSheet.updateMany(
      { ...sameSubject, _id: { $ne: sheet!._id } },
      { $pull: { entries: { studentId: { $in: group.entries.map((e) => e.studentId) } } } } as any
    );
    sheets.push(sheet);
  }
  return { sheets };
}

// POST /api/marks/save — Save or update a mark sheet
router.post('/save', checkPermission('marks', 'create'), validate(saveMarkSheetSchema), async (req: AuthenticatedRequest, res) => {
  const { examId, subjectId, classId, divisionId, examDate, entries, isFinalized } = req.body;
  const scope = getOrgBranchFilter(req);

  // Look up names
  const [exam, subject, cls, div] = await Promise.all([
    Exam.findOne({ _id: examId, ...scope }),
    Subject.findOne({ _id: subjectId, ...scope }),
    Class.findOne({ _id: classId, ...scope }),
    divisionId ? Division.findOne({ _id: divisionId, classId }) : null
  ]);

  if (!exam) return res.status(404).json({ success: false, message: 'Exam was not found.' });
  if (!subject) return res.status(404).json({ success: false, message: 'Subject was not found.' });
  if (!cls) return res.status(404).json({ success: false, message: 'Class was not found.' });
  if (divisionId && !div) return res.status(404).json({ success: false, message: 'Division was not found.' });

  const result = await saveSubjectMarks(req, { exam, subject, cls, div, entries, isFinalized: !!isFinalized, examDate });
  if ('error' in result) return res.status(result.status).json({ success: false, message: result.error });

  await ActivityLog.create({
    userId: req.user!._id,
    userName: req.user!.name,
    userRole: req.user!.role,
    action: isFinalized ? 'finalize' : 'update',
    module: 'marks',
    details: `${isFinalized ? 'Finalized' : 'Saved'} marks for ${exam.name} - ${subject.name} - ${cls.name}${div ? ' ' + div.name : ''}`,
    organizationId: cls.organizationId,
    branchId: cls.branchId
  });

  res.json({ success: true, message: isFinalized ? 'Marks finalized' : 'Marks saved', data: result.sheets[0] });
});

// POST /api/marks/bulk-save — Save marks for multiple subjects at once
router.post('/bulk-save', checkPermission('marks', 'create'), validate(bulkMarkEntrySchema), async (req: AuthenticatedRequest, res) => {
  const { examId, classId, divisionId, subjects, isFinalized } = req.body;
  const scope = getOrgBranchFilter(req);

  const [exam, cls, div] = await Promise.all([
    Exam.findOne({ _id: examId, ...scope }),
    Class.findOne({ _id: classId, ...scope }),
    divisionId ? Division.findOne({ _id: divisionId, classId }) : null
  ]);

  if (!exam) return res.status(404).json({ success: false, message: 'Exam was not found.' });
  if (!cls) return res.status(404).json({ success: false, message: 'Class was not found.' });
  if (divisionId && !div) return res.status(404).json({ success: false, message: 'Division was not found.' });

  // Get all students for this class/division to lookup names
  const studentFilter: any = { classId: cls._id, status: 'active', ...scope };
  if (div) studentFilter.section = div.name;
  const students = await Student.find(studentFilter).select('name admissionNo');
  const studentMap = new Map(students.map(s => [s._id.toString(), s]));

  const savedSheets: any[] = [];
  const problems: string[] = [];
  for (const subjectData of subjects) {
    const subject = await Subject.findOne({ _id: subjectData.subjectId, ...scope });
    if (!subject) continue;

    const entries = subjectData.entries
      .filter((e: any) => studentMap.has(e.studentId))
      .map((e: any) => ({
        studentId: e.studentId,
        studentName: studentMap.get(e.studentId)!.name,
        admissionNo: studentMap.get(e.studentId)!.admissionNo,
        mark: e.mark ?? null,
        grade: e.grade || ''
      }));

    const result = await saveSubjectMarks(req, { exam, subject, cls, div, entries, isFinalized: !!isFinalized });
    if ('error' in result) problems.push(result.error);
    else savedSheets.push(...result.sheets);
  }

  if (savedSheets.length > 0) {
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'bulk_save',
      module: 'marks',
      details: `Bulk saved marks for ${exam.name} - ${cls.name}${div ? ' ' + div.name : ''} (${subjects.length - problems.length} subjects)`,
      organizationId: cls.organizationId,
      branchId: cls.branchId
    });
  }

  if (problems.length > 0) {
    const saved = savedSheets.length > 0 ? ' The other subjects were saved.' : '';
    return res.status(400).json({ success: false, message: `${problems.join(' ')}${saved}` });
  }
  res.json({ success: true, message: `Marks saved for ${subjects.length} subjects`, data: savedSheets });
});

// GET /api/marks/consolidated — Get all marks for a class/division in an exam (for report/print)
router.get('/consolidated', checkPermission('marks', 'read'), async (req: AuthenticatedRequest, res) => {
  const { examId, classId, divisionId, academicYear } = req.query;
  if (!examId || !classId) return res.status(400).json({ success: false, message: 'examId and classId required' });

  const filter: any = {
    examId: new Types.ObjectId(examId as string),
    classId: new Types.ObjectId(classId as string)
  };
  Object.assign(filter, getOrgBranchFilter(req));
  if (divisionId && Types.ObjectId.isValid(divisionId as string)) {
    filter.divisionId = new Types.ObjectId(divisionId as string);
  }
  if (academicYear) filter.academicYear = academicYear;

  const sheets = await MarkSheet.find(filter).sort({ subjectName: 1 });

  // Build consolidated data: studentId -> { name, admissionNo, marks: { subjectName: { mark, grade } } }
  const studentMap: Record<string, any> = {};
  const subjects: string[] = [];

  for (const sheet of sheets) {
    if (!subjects.includes(sheet.subjectName)) subjects.push(sheet.subjectName);
    for (const entry of sheet.entries) {
      const sid = entry.studentId.toString();
      if (!studentMap[sid]) {
        studentMap[sid] = {
          studentId: sid,
          studentName: entry.studentName,
          admissionNo: entry.admissionNo,
          marks: {},
          total: 0,
          percentage: 0
        };
      }
      studentMap[sid].marks[sheet.subjectName] = {
        mark: entry.mark,
        grade: entry.grade,
        maxMark: sheet.maxMark,
        passMark: sheet.passMark
      };
    }
  }

  // Calculate totals from each student's own subjects; every division has its own sheet
  for (const student of Object.values(studentMap)) {
    const marks: any[] = Object.values(student.marks);
    const outOf = marks.reduce((sum, m) => sum + m.maxMark, 0);
    student.total = marks.reduce((sum, m) => sum + (m.mark || 0), 0);
    student.percentage = outOf > 0 ? Math.round((student.total / outOf) * 100 * 100) / 100 : 0;
  }
  const totalMaxMarks = [...new Map(sheets.map((s) => [s.subjectName, s.maxMark])).values()]
    .reduce((sum, maxMark) => sum + maxMark, 0);

  const consolidated = Object.values(studentMap).sort((a, b) => a.studentName.localeCompare(b.studentName));

  res.json({
    success: true,
    data: {
      subjects,
      students: consolidated,
      totalMaxMarks,
      examName: sheets[0]?.examName || '',
      className: sheets[0]?.className || '',
      divisionName: sheets[0]?.divisionName || '',
      academicYear: sheets[0]?.academicYear || ''
    }
  });
});

// GET /api/marks/student-report — Get all marks for a student across exams
router.get('/student-report', checkPermission('marks', 'read'), async (req: AuthenticatedRequest, res) => {
  const { studentId, academicYear } = req.query;
  if (!studentId) return res.status(400).json({ success: false, message: 'studentId required' });

  const filter: any = { 'entries.studentId': new Types.ObjectId(studentId as string) };
  Object.assign(filter, getOrgBranchFilter(req));
  if (academicYear) filter.academicYear = academicYear;

  const sheets = await MarkSheet.find(filter).sort({ examName: 1, subjectName: 1 });

  // Group by exam
  const examMap: Record<string, any> = {};
  for (const sheet of sheets) {
    const examKey = String(sheet.examId); // different exams can share a name
    if (!examMap[examKey]) {
      examMap[examKey] = { examName: sheet.examName, subjects: [], total: 0, totalMax: 0 };
    }
    const entry = sheet.entries.find(e => e.studentId.toString() === studentId);
    if (entry) {
      examMap[examKey].subjects.push({
        subjectName: sheet.subjectName,
        mark: entry.mark,
        grade: entry.grade,
        maxMark: sheet.maxMark,
        passMark: sheet.passMark
      });
      if (entry.mark != null) {
        examMap[examKey].total += entry.mark;
        examMap[examKey].totalMax += sheet.maxMark;
      }
    }
  }

  res.json({ success: true, data: Object.values(examMap) });
});

// GET /api/marks/progress-report — Multi-exam aggregated data for progress card
router.get('/progress-report', checkPermission('marks', 'read'), async (req: AuthenticatedRequest, res) => {
  const { classId, divisionId, examIds, academicYear } = req.query;
  if (!classId || !examIds) return res.status(400).json({ success: false, message: 'classId and examIds required' });

  const examIdArr = (examIds as string).split(',').filter(id => Types.ObjectId.isValid(id));
  if (examIdArr.length === 0) return res.status(400).json({ success: false, message: 'No valid examIds' });

  const filter: any = {
    examId: { $in: examIdArr.map(id => new Types.ObjectId(id)) },
    classId: new Types.ObjectId(classId as string)
  };
  Object.assign(filter, getOrgBranchFilter(req));
  if (divisionId && Types.ObjectId.isValid(divisionId as string)) {
    filter.divisionId = new Types.ObjectId(divisionId as string);
  }
  if (academicYear) filter.academicYear = academicYear;

  const sheets = await MarkSheet.find(filter).sort({ examName: 1, subjectName: 1 });

  const examNames: string[] = [];
  const subjectNames: string[] = [];
  const studentMap: Record<string, any> = {};

  for (const sheet of sheets) {
    if (!examNames.includes(sheet.examName)) examNames.push(sheet.examName);
    if (!subjectNames.includes(sheet.subjectName)) subjectNames.push(sheet.subjectName);

    for (const entry of sheet.entries) {
      const sid = entry.studentId.toString();
      if (!studentMap[sid]) {
        studentMap[sid] = {
          studentId: sid,
          studentName: entry.studentName,
          admissionNo: entry.admissionNo,
          grades: {}
        };
      }
      if (!studentMap[sid].grades[sheet.examName]) {
        studentMap[sid].grades[sheet.examName] = {};
      }
      studentMap[sid].grades[sheet.examName][sheet.subjectName] = {
        mark: entry.mark,
        grade: entry.grade
      };
    }
  }

  const students = Object.values(studentMap).sort((a, b) => a.studentName.localeCompare(b.studentName));

  res.json({
    success: true,
    data: {
      exams: examNames,
      subjects: subjectNames,
      students,
      className: sheets[0]?.className || '',
      divisionName: sheets[0]?.divisionName || '',
      academicYear: sheets[0]?.academicYear || academicYear || ''
    }
  });
});

export default router;
