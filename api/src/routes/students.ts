import express from 'express';
import { Types } from 'mongoose';
import { Student } from '../models/Student';
import { Class } from '../models/Class';
import { Division } from '../models/Division';
import { Branch } from '../models/Branch';
import { ActivityLog } from '../models/ActivityLog';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import { createStudentSchema, updateStudentSchema, queryStudentsSchema, bulkImportRowSchema } from '../validations/student';
import { AuthenticatedRequest, ApiResponse, QueryParams } from '../types';
import { generateNextAdmissionNo } from '../utils/admissionNo';

import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

// @desc    Get all students
// @route   GET /api/students
// @access  Private
router.get('/', checkPermission('students', 'read'), validateQuery(queryStudentsSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      branchId = '',
      class: studentClass = '',
      classId = '',
      section = '',
      status = '',
      transport = '',
      gender = '',
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query as QueryParams;

    // Build filter object
    const filter: any = {};

    // Organization & Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    // Override branch if explicitly requested (for org/platform admins)
    if (['platform_admin', 'org_admin'].includes(req.user!.role) && branchId) {
      if (!Types.ObjectId.isValid(branchId)) {
        const response: ApiResponse = {
          success: false,
          message: 'The selected branch ID is not valid.'
        };
        return res.status(400).json(response);
      }
      filter.branchId = new Types.ObjectId(branchId);
    }

    if (search) {
      filter.$or = [
        { name: { $regex: escapeRegex(search), $options: 'i' } },
        { admissionNo: { $regex: escapeRegex(search), $options: 'i' } },
        { guardianName: { $regex: escapeRegex(search), $options: 'i' } }
      ];
    }

    if (classId) filter.classId = classId;
    else if (studentClass) filter.class = studentClass;
    if (section) filter.section = section;
    if (status) filter.status = status;
    if (transport) filter.transport = transport;
    if (gender) filter.gender = gender;

    const { promoted, promotedYear } = req.query as any;
    if (promoted === 'true') {
      filter.lastPromotedAt = { $exists: true, $ne: null };
    } else if (promoted === 'false') {
      const notPromotedCondition = { $or: [{ lastPromotedAt: { $exists: false } }, { lastPromotedAt: null }] };
      if (filter.$or) {
        // Combine with existing $or (from search) using $and
        filter.$and = [{ $or: filter.$or }, notPromotedCondition];
        delete filter.$or;
      } else {
        filter.$or = notPromotedCondition.$or;
      }
    }
    if (promotedYear) filter.lastPromotedYear = promotedYear;

    // Calculate pagination
    const skip = (page - 1) * limit;
    const sortOptions: any = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    // Execute query
    const [students, total] = await Promise.all([
      Student.find(filter)
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .lean(),
      Student.countDocuments(filter)
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Students retrieved successfully',
      data: students,
      pagination: {
        page,
        limit,
        total,
        pages: (limit > 0 ? Math.ceil(total / limit) : 1)
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get students error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading students. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get next admission number for a class+division
// @route   GET /api/students/next-admission-no
// @access  Private
router.get('/next-admission-no', checkPermission('students', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const { classId, divisionName = '' } = req.query as { classId: string; divisionName?: string };

    if (!classId) {
      const response: ApiResponse = {
        success: false,
        message: 'Please select a class.'
      };
      return res.status(400).json(response);
    }

    const classDoc = await Class.findById(classId);
    if (!classDoc) {
      const response: ApiResponse = { success: false, message: 'The selected class was not found.' };
      return res.status(404).json(response);
    }

    // Build prefix: className (no spaces) + divisionName (if any) + first 4 digits of academicYear
    const classNamePart = classDoc.name.replace(/\s+/g, '').toUpperCase();
    const divisionPart = divisionName && divisionName.trim() ? String(divisionName).toUpperCase() : '';
    const yearPart = String(classDoc.academicYear).replace(/[^0-9]/g, '').substring(0, 4);
    const prefix = `${classNamePart}${divisionPart}${yearPart}`;

    // Find highest existing sequence number with this prefix
    const existing = await Student.find(
      { organizationId: classDoc.organizationId, admissionNo: { $regex: `^${prefix}\\d+$` } },
      { admissionNo: 1 }
    ).lean();

    let maxSeq = 0;
    for (const s of existing) {
      const numPart = s.admissionNo.slice(prefix.length);
      const num = parseInt(numPart, 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
    }

    const nextNo = `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;

    const response: ApiResponse = {
      success: true,
      message: 'Next admission number generated',
      data: { admissionNo: nextNo, prefix }
    };
    res.json(response);
  } catch (error) {
    console.error('Next admission no error:', error);
    const response: ApiResponse = { success: false, message: 'Something went wrong while generating the admission number. Please try again.' };
    res.status(500).json(response);
  }
});

// @desc    Get student by ID
// @route   GET /api/students/:id
// @access  Private
router.get('/:id', checkPermission('students', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };

    // Organization & branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    const student = await Student.findOne(filter);

    if (!student) {
      const response: ApiResponse = {
        success: false,
        message: 'Student not found. They may have been deleted or you may not have access.'
      };
      return res.status(404).json(response);
    }

    const response: ApiResponse = {
      success: true,
      message: 'Student retrieved successfully',
      data: student
    };

    res.json(response);
  } catch (error) {
    console.error('Get student error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading the student details. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Create new student
// @route   POST /api/students
// @access  Private
router.post('/', checkPermission('students', 'create'), validate(createStudentSchema), async (req: AuthenticatedRequest, res) => {
  try {
    // Get class information
    const classInfo = await Class.findById(req.body.class);
    if (!classInfo) {
      const response: ApiResponse = {
        success: false,
        message: 'The selected class was not found. Please select a valid class.'
      };
      return res.status(400).json(response);
    }

    // Use class's branchId if available, otherwise use selected branch context
    const orgBranch = getOrgBranchForCreate(req);
    const branchId = classInfo.branchId || orgBranch.branchId;

    if (!branchId) {
      const response: ApiResponse = {
        success: false,
        message: 'Branch information is missing. Please select a branch before creating a student.'
      };
      return res.status(400).json(response);
    }

    // Admission numbers are unique within a school
    const organizationId = orgBranch.organizationId || classInfo.organizationId;
    if (await Student.exists({ organizationId, admissionNo: req.body.admissionNo })) {
      const response: ApiResponse = {
        success: false,
        message: 'A student with this Admission Number already exists. Please check and try again.'
      };
      return res.status(400).json(response);
    }

    // Create student with branch ID, organization ID and class information
    const studentData = {
      ...req.body,
      classId: req.body.class,
      class: classInfo.name,
      organizationId,
      branchId: branchId
    };

    const student = new Student(studentData);
    await student.save();

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'CREATE',
      module: 'Students',
      details: `Created student: ${student.name} (${student.admissionNo})`,
      ipAddress: req.ip,
      organizationId: student.organizationId,
      branchId: student.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Student created successfully',
      data: student
    };

    res.status(201).json(response);
  } catch (error) {
    console.error('Create student error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while creating the student. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Update student
// @route   PUT /api/students/:id
// @access  Private
router.put('/:id', checkPermission('students', 'update'), validate(updateStudentSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };

    // Org + Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    // Handle class update if provided
    let updateData = { ...req.body };
    if (req.body.class) {
      const classInfo = await Class.findById(req.body.class);
      if (!classInfo) {
        const response: ApiResponse = {
          success: false,
          message: 'The selected class was not found. Please select a valid class.'
        };
        return res.status(400).json(response);
      }
      updateData.classId = req.body.class;
      updateData.class = classInfo.name;
    }

    // Fetch the current student to detect transport changes before updating
    const existingStudent = await Student.findOne(filter);
    if (!existingStudent) {
      const response: ApiResponse = {
        success: false,
        message: 'Student was not found.'
      };
      return res.status(404).json(response);
    }

    // If transport type or route is changing, push the old value to history
    const newTransport = req.body.transport;
    const newTransportRoute = req.body.transportRoute;
    const newDistanceGroup = req.body.transportDistanceGroup;
    const transportChanged =
      (newTransport !== undefined && newTransport !== existingStudent.transport) ||
      (newTransportRoute !== undefined && newTransportRoute !== (existingStudent.transportRoute || '')) ||
      (newDistanceGroup !== undefined && newDistanceGroup !== (existingStudent.transportDistanceGroup || ''));

    if (transportChanged) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      // Close out the old transport record in history (effective until yesterday)
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const historyEntry = {
        transport: existingStudent.transport,
        transportRoute: existingStudent.transportRoute || '',
        transportDistanceGroup: existingStudent.transportDistanceGroup || '',
        effectiveFrom: existingStudent.dateOfAdmission || existingStudent.createdAt,
        effectiveTo: yesterday,
        changedBy: req.user?.name || ''
      };
      updateData.$push = { transportHistory: historyEntry };
      // Remove $push from the main spread to avoid conflicts
      const { $push, ...fieldsOnly } = updateData;
      updateData = { ...fieldsOnly, $push };
    }

    const student = await Student.findOneAndUpdate(
      filter,
      updateData,
      { new: true, runValidators: true }
    );

    if (!student) {
      const response: ApiResponse = {
        success: false,
        message: 'Student was not found.'
      };
      return res.status(404).json(response);
    }

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Students',
      details: transportChanged
        ? `Updated student: ${student.name} (${student.admissionNo}). Transport changed from '${existingStudent.transport}' to '${newTransport}'.`
        : `Updated student: ${student.name} (${student.admissionNo})`,
      ipAddress: req.ip,
      branchId: student.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Student updated successfully',
      data: student
    };

    res.json(response);
  } catch (error) {
    console.error('Update student error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while updating the student. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Delete student
// @route   DELETE /api/students/:id
// @access  Private
router.delete('/:id', checkPermission('students', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };

    // Org + Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    const student = await Student.findOneAndDelete(filter);

    if (!student) {
      const response: ApiResponse = {
        success: false,
        message: 'Student was not found.'
      };
      return res.status(404).json(response);
    }

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'DELETE',
      module: 'Students',
      details: `Deleted student: ${student.name} (${student.admissionNo})`,
      ipAddress: req.ip,
      branchId: student.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Student deleted successfully'
    };

    res.json(response);
  } catch (error) {
    console.error('Delete student error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while deleting the student. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get student statistics
// @route   GET /api/students/stats
// @access  Private
router.get('/stats/overview', checkPermission('students', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};

    // Org + Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    const [
      totalStudents,
      activeStudents,
      inactiveStudents,
      transportStats,
      classStats
    ] = await Promise.all([
      Student.countDocuments(filter),
      Student.countDocuments({ ...filter, status: 'active' }),
      Student.countDocuments({ ...filter, status: 'inactive' }),
      Student.aggregate([
        { $match: filter },
        { $group: { _id: '$transport', count: { $sum: 1 } } }
      ]),
      Student.aggregate([
        { $match: filter },
        { $group: { _id: '$class', count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ])
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Student statistics retrieved successfully',
      data: {
        total: totalStudents,
        active: activeStudents,
        inactive: inactiveStudents,
        transportStats,
        classStats
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get student stats error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading statistics. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Promote students to next class
// @route   POST /api/students/promote
// @access  Private
router.post('/promote', checkPermission('students', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const { studentIds, targetClassId, targetDivisionId, academicYear } = req.body;

    if (!studentIds || !Array.isArray(studentIds) || studentIds.length === 0) {
      const response: ApiResponse = {
        success: false,
        message: 'Please select at least one student for promotion.'
      };
      return res.status(400).json(response);
    }

    if (!targetClassId) {
      const response: ApiResponse = {
        success: false,
        message: 'Target class is required'
      };
      return res.status(400).json(response);
    }

    // Verify target class and optional division exist
    const { organizationId } = getOrgBranchFilter(req);
    const targetClass = await Class.findOne({ _id: targetClassId, ...(organizationId && { organizationId }) });
    if (!targetClass) {
      const response: ApiResponse = {
        success: false,
        message: 'Target class was not found. Please select a valid class for promotion.'
      };
      return res.status(404).json(response);
    }

    let targetDivision: any = null;
    if (targetDivisionId && Types.ObjectId.isValid(targetDivisionId)) {
      const Division = require('../models/Division').Division;
      targetDivision = await Division.findOne({ _id: targetDivisionId, classId: targetClassId });
    }

    const promoted = [];
    const failed = [];

    for (const studentId of studentIds) {
      try {
        const studentFilter: any = { _id: studentId };
        Object.assign(studentFilter, getOrgBranchFilter(req));
        const student = await Student.findOne(studentFilter);
        if (!student) {
          failed.push({ studentId, reason: 'Student was not found.' });
          continue;
        }
        if (String(student.organizationId) !== String(targetClass.organizationId)) {
          failed.push({ studentId, reason: 'The target class belongs to another organization.' });
          continue;
        }
        if (String(student.classId) === String(targetClass._id)) {
          failed.push({ studentId, reason: 'Student is already in this class.' });
          continue;
        }

        // Store old class info for logging
        const oldClassName = student.class;

        // Update student class, name, section and branch, recording promotion history
        const updateFields: any = {
          classId: targetClassId,
          class: targetClass.name,
          section: targetDivision?.name || '',
          lastPromotedAt: new Date(),
          lastPromotedYear: academicYear || String(new Date().getFullYear()),
          $push: {
            promotionHistory: {
              fromClass: student.class,
              fromClassId: student.classId,
              fromBranchId: student.branchId,
              toClass: targetClass.name,
              fromSection: student.section || '',
              toSection: targetDivision?.name || '',
              toAcademicYear: academicYear || String(new Date().getFullYear()),
              status: 'promoted',
              promotedAt: new Date(),
              promotedBy: req.user?.name || ''
            }
          }
        };
        if (targetClass.branchId) {
          updateFields.branchId = targetClass.branchId;
        }

        await Student.findByIdAndUpdate(studentId, updateFields, { new: true });

        // Log activity
        await ActivityLog.create({
          userId: req.user!._id,
          userName: req.user!.name,
          userRole: req.user!.role,
          action: 'promote_student',
          module: 'student',
          details: `Promoted student ${student.name} from ${oldClassName} to ${targetClass.name}${targetDivision ? ' - ' + targetDivision.name : ''}`,
          branchId: updateFields.branchId || student.branchId,
          ipAddress: req.ip
        });

        promoted.push({
          studentId: student._id,
          name: student.name,
          admissionNo: student.admissionNo
        });
      } catch (error) {
        failed.push({ studentId, reason: 'Update failed' });
      }
    }

    const response: ApiResponse = {
      success: true,
      message: `Promoted ${promoted.length} student(s)${failed.length > 0 ? `, ${failed.length} failed` : ''}`,
      data: {
        promoted,
        failed,
        summary: {
          total: studentIds.length,
          success: promoted.length,
          failed: failed.length
        }
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Promote students error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while promoting students. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Transfer student and generate TC
// @route   POST /api/students/:id/transfer
// @access  Private
router.post('/:id/transfer', checkPermission('students', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const { transferSchoolName, transferDate, reason, remarks, tcNumber, transferType, destinationBranchId } = req.body;
    const isInternal = transferType === 'internal';

    // ── Validate destinationBranchId for internal transfers ──────────────
    if (isInternal) {
      if (!destinationBranchId || !Types.ObjectId.isValid(destinationBranchId)) {
        return res.status(400).json({ success: false, message: 'Please select a valid destination branch.' } as ApiResponse);
      }
    }

    const transferFilter: any = { _id: req.params.id };
    Object.assign(transferFilter, getOrgBranchFilter(req));

    const student = await Student.findOne(transferFilter)
      .populate('classId', 'name academicYear')
      .populate('branchId', 'name address phone email');

    if (!student) {
      const response: ApiResponse = {
        success: false,
        message: 'Student was not found.'
      };
      return res.status(404).json(response);
    }

    if (student.status === 'tc_issued') {
      return res.status(400).json({ success: false, message: 'A transfer certificate has already been issued for this student.' });
    }

    if (isInternal) {
      // Same-org validation
      const destBranch = await Branch.findOne({
        _id: destinationBranchId,
        organizationId: student.organizationId,
        status: 'active'
      });

      if (!destBranch) {
        return res.status(400).json({ success: false, message: 'Destination branch not found or does not belong to your organization.' } as ApiResponse);
      }

      if (String(destBranch._id) === String(student.branchId)) {
        return res.status(400).json({ success: false, message: 'Destination branch must be different from the current branch.' } as ApiResponse);
      }

      // ── Match class in destination branch ────────────────────────────
      const sourceClass = student.classId as any; // populated
      const sourceClassName: string = sourceClass?.name || student.class;

      // Try to match by same academic year first, then any active class with that name
      let destClass = await Class.findOne({
        name: { $regex: `^${escapeRegex(sourceClassName)}$`, $options: 'i' },
        branchId: destBranch._id,
        status: 'active',
        academicYear: sourceClass?.academicYear
      });

      if (!destClass) {
        // Fallback: any active class with the same name in destination branch
        destClass = await Class.findOne({
          name: { $regex: `^${escapeRegex(sourceClassName)}$`, $options: 'i' },
          branchId: destBranch._id,
          status: 'active'
        }).sort({ createdAt: -1 });
      }

      if (!destClass) {
        return res.status(400).json({
          success: false,
          message: `No active class named "${sourceClassName}" was found in the destination branch. Please ensure the class exists there before transferring.`
        } as ApiResponse);
      }

      // ── Match division (if student has one) ───────────────────────────
      let matchedDivisionName = '';
      if (student.section && student.section.trim()) {
        const destDivision = await Division.findOne({
          name: { $regex: `^${escapeRegex(student.section.trim())}$`, $options: 'i' },
          classId: destClass._id,
          branchId: destBranch._id,
          status: 'active'
        });
        matchedDivisionName = destDivision ? destDivision.name : '';
      }

      // ── Generate new admission number for destination branch ──────────
      const newAdmissionNo = await generateNextAdmissionNo(destClass, matchedDivisionName || undefined);

      // ── Create the new student record in the destination branch ───────
      const newStudent = new Student({
        admissionNo: newAdmissionNo,
        name: student.name,
        classId: destClass._id,
        class: destClass.name,
        section: matchedDivisionName,
        dateOfBirth: student.dateOfBirth,
        dateOfAdmission: transferDate ? new Date(transferDate) : new Date(),
        fatherName: student.fatherName,
        fatherPhone: student.fatherPhone,
        fatherEmail: student.fatherEmail,
        fatherJobCompany: student.fatherJobCompany,
        motherName: student.motherName,
        motherPhone: student.motherPhone,
        motherEmail: student.motherEmail,
        motherJobCompany: student.motherJobCompany,
        guardianName: student.guardianName,
        guardianPhone: student.guardianPhone,
        guardianEmail: student.guardianEmail,
        gender: student.gender,
        address: student.address,
        transport: student.transport,
        transportRoute: student.transportRoute,
        isStaffChild: student.isStaffChild,
        status: 'active',
        branchId: destBranch._id,
        organizationId: student.organizationId,
        transferredFromBranchId: student.branchId,
        transferredFromAdmissionNo: student.admissionNo
      });

      await newStudent.save();

      // ── Get org info for TC header ─────────────────────────────────────
      const org = await require('../models/Organization').Organization.findById(student.organizationId);

      // ── Mark source student as TC issued ──────────────────────────────
      const finalTcNumber = tcNumber || `TC-${student.admissionNo}-${Date.now()}`;
      student.status = 'tc_issued';
      student.tcIssued = true;
      student.tcNumber = finalTcNumber;
      student.tcDate = transferDate ? new Date(transferDate) : new Date();
      student.tcReason = reason || '';
      (student as any).transferredToBranchId = destBranch._id;
      await student.save();

      // ── Build TC data ──────────────────────────────────────────────────
      const transferCertificate = {
        tcNumber: finalTcNumber,
        studentName: student.name,
        admissionNo: student.admissionNo,
        class: student.class,
        section: student.section,
        gender: student.gender,
        dateOfBirth: student.dateOfBirth,
        dateOfAdmission: student.dateOfAdmission,
        transferDate: transferDate ? new Date(transferDate) : new Date(),
        transferSchoolName: destBranch.name,
        reason: reason || '',
        remarks: remarks || '',
        fatherName: student.fatherName,
        motherName: student.motherName,
        guardianName: student.guardianName,
        guardianContact: student.fatherPhone || student.guardianPhone,
        address: student.address,
        school: {
          name: (student.branchId as any)?.name || 'School Name',
          address: (student.branchId as any)?.address || '',
          phone: (student.branchId as any)?.phone || '',
          email: (student.branchId as any)?.email || '',
        },
        organization: {
          name: org?.name || '',
          logo: org?.logo || '',
        },
        generatedDate: new Date(),
        generatedBy: req.user!.name || req.user!.mobile
      };

      // ── Activity logs ──────────────────────────────────────────────────
      await ActivityLog.create({
        userId: req.user!._id,
        userName: req.user!.name,
        userRole: req.user!.role,
        action: 'transfer_student',
        module: 'student',
        details: `Internal branch transfer — TC issued for ${student.name} (TC#: ${finalTcNumber}) → ${destBranch.name} (${newAdmissionNo})`,
        branchId: student.branchId,
        organizationId: student.organizationId,
        ipAddress: req.ip
      });

      await ActivityLog.create({
        userId: req.user!._id,
        userName: req.user!.name,
        userRole: req.user!.role,
        action: 'CREATE',
        module: 'Students',
        details: `Student enrolled via internal transfer from ${(student.branchId as any)?.name || 'previous branch'}: ${newStudent.name} (${newAdmissionNo})`,
        branchId: destBranch._id,
        organizationId: student.organizationId,
        ipAddress: req.ip
      });

      return res.json({
        success: true,
        message: `Transfer certificate issued and student enrolled in ${destBranch.name} successfully`,
        data: {
          student: {
            _id: student._id,
            name: student.name,
            admissionNo: student.admissionNo,
            status: student.status
          },
          newStudent: {
            _id: newStudent._id,
            name: newStudent.name,
            admissionNo: newStudent.admissionNo,
            branchId: destBranch._id,
            branchName: destBranch.name,
            class: newStudent.class,
            section: newStudent.section,
            status: newStudent.status
          },
          transferCertificate
        }
      } as ApiResponse);
    }

    // ── EXTERNAL TRANSFER (original flow) ─────────────────────────────────
    // Get org info for TC header
    const org = await require('../models/Organization').Organization.findById(student.organizationId);

    // Generate TC number if not provided
    const finalTcNumber = tcNumber || `TC-${student.admissionNo}-${Date.now()}`;

    // Create transfer certificate data
    const transferCertificate = {
      tcNumber: finalTcNumber,
      studentName: student.name,
      admissionNo: student.admissionNo,
      class: student.class,
      section: student.section,
      gender: student.gender,
      dateOfBirth: student.dateOfBirth,
      dateOfAdmission: student.dateOfAdmission,
      transferDate: transferDate || new Date(),
      transferSchoolName: transferSchoolName || 'Not Specified',
      reason: reason || '',
      remarks: remarks || '',
      fatherName: student.fatherName,
      motherName: student.motherName,
      guardianName: student.guardianName,
      guardianContact: student.fatherPhone || student.guardianPhone,
      address: student.address,
      school: {
        name: (student.branchId as any)?.name || 'School Name',
        address: (student.branchId as any)?.address || '',
        phone: (student.branchId as any)?.phone || '',
        email: (student.branchId as any)?.email || '',
      },
      organization: {
        name: org?.name || '',
        logo: org?.logo || '',
      },
      generatedDate: new Date(),
      generatedBy: req.user!.name || req.user!.mobile
    };

    // Update student with TC fields
    student.status = 'tc_issued';
    student.tcIssued = true;
    student.tcNumber = finalTcNumber;
    student.tcDate = transferDate || new Date();
    student.tcReason = reason || '';
    await student.save();

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'transfer_student',
      module: 'student',
      details: `TC issued for ${student.name} (TC#: ${finalTcNumber})`,
      branchId: student.branchId,
      ipAddress: req.ip
    });

    const response: ApiResponse = {
      success: true,
      message: 'Transfer certificate issued successfully',
      data: {
        student: {
          _id: student._id,
          name: transferCertificate.studentName,
          admissionNo: student.admissionNo,
          status: student.status
        },
        transferCertificate
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Transfer student error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while generating the transfer certificate. Please try again.'
    };
    res.status(500).json(response);
  }
});

// ── SUSPENSION ──────────────────────────────────────────────────────

// @desc    Suspend a student
// @route   POST /api/students/:id/suspend
// @access  Private
router.post('/:id/suspend', checkPermission('students', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const { suspensionReason, suspensionDate, suspensionEndDate } = req.body;

    if (!suspensionReason) {
      return res.status(400).json({ success: false, message: 'Please provide a reason for suspending this student.' } as ApiResponse);
    }

    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));

    const student = await Student.findOne(filter);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student was not found.' } as ApiResponse);
    }

    if (student.status === 'suspended') {
      return res.status(400).json({ success: false, message: 'Student is already suspended' } as ApiResponse);
    }

    student.status = 'suspended';
    student.suspensionDate = suspensionDate || new Date();
    student.suspensionReason = suspensionReason;
    if (suspensionEndDate) student.suspensionEndDate = suspensionEndDate;
    await student.save();

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'suspend_student',
      module: 'student',
      details: `Suspended student ${student.name}: ${suspensionReason}`,
      branchId: student.branchId,
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'Student suspended successfully', data: student } as ApiResponse);
  } catch (error) {
    console.error('Suspend student error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while suspending the student. Please try again.' } as ApiResponse);
  }
});

// @desc    Revoke student suspension
// @route   POST /api/students/:id/revoke-suspension
// @access  Private
// @desc    Bulk import students from parsed Excel rows
// @route   POST /api/students/bulk-import
// @access  Private

router.post('/bulk-import', checkPermission('students', 'create'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = req.body.students;

    if (!Array.isArray(rows) || rows.length === 0) {
      const response: ApiResponse = { success: false, message: 'No student rows were provided.' };
      return res.status(400).json(response);
    }

    if (rows.length > 500) {
      const response: ApiResponse = { success: false, message: 'You can import up to 500 students at a time.' };
      return res.status(400).json(response);
    }

    const orgBranch = getOrgBranchForCreate(req);
    const results: Array<{ row: number; success: boolean; admissionNo?: string; name?: string; message?: string }> = [];
    let createdCount = 0;

    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i] || {};
      const rowNum = Number(raw.__row) || i + 2; // Excel row number (header is row 1)

      try {
        const className = String(raw.class || '').trim();
        if (!className) {
          results.push({ row: rowNum, success: false, message: 'Class is required.' });
          continue;
        }

        // Resolve branch by name if provided, otherwise fall back to the current context branch
        let branchId = orgBranch.branchId;
        const branchName = String(raw.branch || '').trim();
        if (branchName) {
          const branchFilter: any = { name: new RegExp(`^${escapeRegex(branchName)}$`, 'i') };
          if (orgBranch.organizationId) branchFilter.organizationId = orgBranch.organizationId;
          const branchDoc = await Branch.findOne(branchFilter);
          if (!branchDoc) {
            results.push({ row: rowNum, success: false, message: `Branch "${branchName}" was not found.` });
            continue;
          }
          branchId = branchDoc._id;
        }

        const classFilter: any = { name: new RegExp(`^${escapeRegex(className)}$`, 'i') };
        if (orgBranch.organizationId) classFilter.organizationId = orgBranch.organizationId;
        if (branchId) classFilter.branchId = branchId;
        const classInfo = await Class.findOne(classFilter);
        if (!classInfo) {
          results.push({ row: rowNum, success: false, message: `Class "${className}" was not found${branchName ? ` in branch "${branchName}"` : ''}.` });
          continue;
        }

        const resolvedBranchId = classInfo.branchId || branchId;
        if (!resolvedBranchId) {
          results.push({ row: rowNum, success: false, message: 'Branch could not be determined for this row. Please add a Branch column value.' });
          continue;
        }

        const { error, value } = bulkImportRowSchema.validate({
          name: raw.name,
          section: raw.division ?? raw.section ?? '',
          dateOfBirth: raw.dateOfBirth,
          dateOfAdmission: raw.dateOfAdmission,
          fatherName: raw.fatherName,
          fatherPhone: raw.fatherPhone,
          fatherEmail: raw.fatherEmail,
          fatherJobCompany: raw.fatherJobCompany,
          motherName: raw.motherName,
          motherPhone: raw.motherPhone,
          motherEmail: raw.motherEmail,
          motherJobCompany: raw.motherJobCompany,
          gender: String(raw.gender || '').trim().toLowerCase(),
          address: raw.address,
          transport: String(raw.transport || 'none').trim().toLowerCase()
        }, { abortEarly: true, stripUnknown: true });

        if (error) {
          results.push({ row: rowNum, success: false, name: raw.name, message: error.details[0].message });
          continue;
        }

        const admissionNo = await generateNextAdmissionNo(classInfo, value.section);

        const student = new Student({
          ...value,
          admissionNo,
          classId: classInfo._id,
          class: classInfo.name,
          organizationId: orgBranch.organizationId || classInfo.organizationId,
          branchId: resolvedBranchId
        });
        await student.save();

        createdCount++;
        results.push({ row: rowNum, success: true, admissionNo, name: student.name });
      } catch (rowError: any) {
        results.push({ row: rowNum, success: false, name: raw.name, message: rowError.message || 'Failed to create this student.' });
      }
    }

    if (createdCount > 0) {
      await ActivityLog.create({
        userId: req.user!._id,
        userName: req.user!.name,
        userRole: req.user!.role,
        action: 'CREATE',
        module: 'Students',
        details: `Bulk imported ${createdCount} of ${rows.length} student(s)`,
        ipAddress: req.ip,
        organizationId: orgBranch.organizationId,
        branchId: orgBranch.branchId
      });
    }

    const response: ApiResponse = {
      success: true,
      message: `Import complete: ${createdCount} of ${rows.length} student(s) created.`,
      data: { total: rows.length, created: createdCount, failed: rows.length - createdCount, results }
    };
    res.json(response);
  } catch (error) {
    console.error('Bulk import students error:', error);
    const response: ApiResponse = { success: false, message: 'Something went wrong during bulk import. Please try again.' };
    res.status(500).json(response);
  }
});

router.post('/:id/revoke-suspension', checkPermission('students', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));

    const student = await Student.findOne(filter);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student was not found.' } as ApiResponse);
    }

    if (student.status !== 'suspended') {
      return res.status(400).json({ success: false, message: 'Student is not suspended' } as ApiResponse);
    }

    student.status = 'active';
    student.suspensionEndDate = new Date();
    await student.save();

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'revoke_suspension',
      module: 'student',
      details: `Revoked suspension for ${student.name}`,
      branchId: student.branchId,
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'Suspension revoked successfully', data: student } as ApiResponse);
  } catch (error) {
    console.error('Revoke suspension error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while revoking the suspension. Please try again.' } as ApiResponse);
  }
});

export default router;