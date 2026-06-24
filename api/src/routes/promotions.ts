import express from 'express';
import { Types } from 'mongoose';
import { Student } from '../models/Student';
import { Class } from '../models/Class';
import { Division } from '../models/Division';
import { ActivityLog } from '../models/ActivityLog';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest } from '../types';
import Joi from 'joi';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';

const router = express.Router();
router.use(authenticate);

const promotionSchema = Joi.object({
  fromAcademicYear: Joi.string().required(),
  toAcademicYear: Joi.string().required(),
  promotions: Joi.array().items(Joi.object({
    studentId: Joi.string().required(),
    toClassId: Joi.string().required(),
    toDivisionId: Joi.string().optional().allow('', null),
    status: Joi.string().valid('promoted', 'detained', 'tc_issued').default('promoted')
  })).required(),
  branchId: Joi.string().optional()
});

// GET /api/promotions/preview — Get students eligible for promotion
router.get('/preview', checkPermission('promotions', 'read'), async (req: AuthenticatedRequest, res) => {
  const { academicYear, classId } = req.query;
  if (!academicYear) return res.status(400).json({ success: false, message: 'academicYear required' });

  const filter: any = { status: 'active' };
  Object.assign(filter, getOrgBranchFilter(req));

  // Get classes for this academic year
  const classFilter: any = { academicYear, status: 'active' };
  Object.assign(classFilter, getOrgBranchFilter(req));
  if (classId && Types.ObjectId.isValid(classId as string)) {
    classFilter._id = new Types.ObjectId(classId as string);
  }
  const classes = await Class.find(classFilter).sort({ name: 1 });

  // Get students grouped by class
  const result = [];
  for (const cls of classes) {
    const studentFilter = { ...filter, classId: cls._id };
    const students = await Student.find(studentFilter)
      .select('name admissionNo class section classId')
      .sort({ name: 1 });
    result.push({
      class: cls,
      students
    });
  }

  res.json({ success: true, data: result });
});

// POST /api/promotions/promote — Execute promotion
router.post('/promote', checkPermission('promotions', 'update'), validate(promotionSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    const { fromAcademicYear, toAcademicYear, promotions } = req.body;

    let promotedCount = 0;
    let detainedCount = 0;
    let tcCount = 0;

    for (const promo of promotions) {
      try {
        if (promo.status === 'promoted') {
          const targetClass = await Class.findById(promo.toClassId);
          let targetDivision = (promo.toDivisionId && Types.ObjectId.isValid(promo.toDivisionId))
            ? await Division.findById(promo.toDivisionId)
            : null;

          if (!targetClass) continue;

          // Fetch the current student to record from-class info in history
          const currentStudent = await Student.findById(promo.studentId);
          if (!currentStudent) continue;

          const studentUpdate: any = {
            classId: new Types.ObjectId(promo.toClassId),
            class: targetClass.name,
            section: targetDivision?.name || '',
            lastPromotedAt: new Date(),
            lastPromotedYear: toAcademicYear,
            $push: {
              promotionHistory: {
                fromClass: currentStudent.class,
                toClass: targetClass.name,
                fromSection: currentStudent.section || '',
                toSection: targetDivision?.name || '',
                fromAcademicYear,
                toAcademicYear,
                status: 'promoted',
                promotedAt: new Date(),
                promotedBy: req.user?.name || ''
              }
            }
          };

          // Update branchId if the target class belongs to a different branch
          if (targetClass.branchId) {
            studentUpdate.branchId = targetClass.branchId;
          }

          await Student.findByIdAndUpdate(promo.studentId, studentUpdate);
          promotedCount++;
        } else if (promo.status === 'detained') {
          // Record that student was evaluated but detained (stays in same class)
          await Student.findByIdAndUpdate(promo.studentId, {
            lastPromotedAt: new Date(),
            lastPromotedYear: fromAcademicYear,
            $push: {
              promotionHistory: {
                fromClass: (await Student.findById(promo.studentId))?.class || '',
                toClass: (await Student.findById(promo.studentId))?.class || '',
                fromAcademicYear,
                toAcademicYear,
                status: 'detained',
                promotedAt: new Date(),
                promotedBy: req.user?.name || ''
              }
            }
          });
          detainedCount++;
        } else if (promo.status === 'tc_issued') {
          const currentStudent = await Student.findById(promo.studentId);
          await Student.findByIdAndUpdate(promo.studentId, {
            status: 'inactive',
            lastPromotedAt: new Date(),
            lastPromotedYear: fromAcademicYear,
            $push: {
              promotionHistory: {
                fromClass: currentStudent?.class || '',
                toClass: '',
                fromAcademicYear,
                toAcademicYear,
                status: 'tc_issued',
                promotedAt: new Date(),
                promotedBy: req.user?.name || ''
              }
            }
          });
          tcCount++;
        }
      } catch (innerErr) {
        console.error(`Error processing student ${promo.studentId}:`, innerErr);
        // Continue processing other students even if one fails
      }
    }

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'promote',
      module: 'promotions',
      details: `Promoted ${promotedCount} students from ${fromAcademicYear} to ${toAcademicYear}. Detained: ${detainedCount}. TC Issued: ${tcCount}`,
      ...orgBranch
    });

    res.json({
      success: true,
      message: `Promoted ${promotedCount} students. Detained: ${detainedCount}. TC Issued: ${tcCount}.`,
      data: { promoted: promotedCount, detained: detainedCount, tcIssued: tcCount }
    });
  } catch (err) {
    console.error('Promotion error:', err);
    res.status(500).json({ success: false, message: 'Something went wrong during promotion. Please try again.' });
  }
});

// POST /api/promotions/revert/:studentId — Revert last promotion
router.post('/revert/:studentId', checkPermission('promotions', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const { studentId } = req.params;
    const orgBranch = getOrgBranchForCreate(req);

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const history: any[] = (student as any).promotionHistory || [];
    // Find the index of the last 'promoted' entry (search from end)
    let lastPromotionIdx = -1;
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].status === 'promoted') {
        lastPromotionIdx = i;
        break;
      }
    }

    if (lastPromotionIdx === -1) {
      return res.status(400).json({ success: false, message: 'No promotion history found to revert.' });
    }

    const lastPromotion = history[lastPromotionIdx];

    // Restore the previous class/section
    const fromClassName = lastPromotion.fromClass;
    const fromSection = lastPromotion.fromSection || '';

    // Find the class document matching fromClass name (prefer same branch)
    const classFilter: any = { name: fromClassName, status: 'active' };
    Object.assign(classFilter, getOrgBranchFilter(req));
    const fromClassDoc = await Class.findOne(classFilter) || await Class.findOne({ name: fromClassName, status: 'active' });

    // Remove only the specific promoted entry (not just the last element)
    const newHistory = history.filter((_: any, i: number) => i !== lastPromotionIdx);

    // Find the last remaining promoted entry for tracking
    const lastRemaining = [...newHistory].reverse().find((h: any) => h.status === 'promoted');

    const revertSetFields: any = {
      class: fromClassName,
      section: fromSection,
      promotionHistory: newHistory,
      lastPromotedAt: lastRemaining?.promotedAt || null,
      lastPromotedYear: lastRemaining?.toAcademicYear || null,
    };

    if (fromClassDoc) {
      revertSetFields.classId = fromClassDoc._id;
      if (fromClassDoc.branchId) revertSetFields.branchId = fromClassDoc.branchId;
    }

    await Student.findByIdAndUpdate(studentId, { $set: revertSetFields });

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'revert_promotion',
      module: 'promotions',
      details: `Reverted promotion for ${student.name}: ${lastPromotion.toClass} → ${fromClassName}`,
      ...orgBranch
    });

    res.json({
      success: true,
      message: `Promotion reverted. ${student.name} moved back to ${fromClassName}${fromSection ? ' - ' + fromSection : ''}.`
    });
  } catch (err) {
    console.error('Revert promotion error:', err);
    res.status(500).json({ success: false, message: 'Something went wrong while reverting promotion. Please try again.' });
  }
});

export default router;
