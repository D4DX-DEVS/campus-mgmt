/**
 * teacherOwnership.test.ts
 *
 * Unit tests for the teacherOwnership utility functions.
 * Tests the core ownership logic in isolation without requiring a DB connection.
 */

import {
  teacherCanAccessClass,
  teacherCanAccessSubject,
  TEACHER_FORBIDDEN,
  authorizeTeacherMyAllocations,
  TEACHER_ONLY_ENDPOINT,
  TEACHER_STAFF_NOT_FOUND,
  groupAllocationsByClass,
  groupAllocationsBySubject,
  teacherCanAccessLmsContent,
  teacherCanMutateLmsContent,
  filterLmsContentForTeacher,
  buildTeacherClassSubjectMongoFilter,
  applyTeacherClassSubjectFilter,
} from '../utils/teacherOwnership';
import type { TeacherContext } from '../utils/teacherOwnership';

// Sample ObjectId strings (valid MongoDB ObjectId format)
const CLASS_A = '000000000000000000000001';
const CLASS_B = '000000000000000000000002';
const DIV_A1 = '000000000000000000000011';
const DIV_A2 = '000000000000000000000012';
const SUB_MATH = '000000000000000000000021';
const SUB_SCI = '000000000000000000000022';
const SUB_ENG = '000000000000000000000023';

type Allocations = TeacherContext['allocations'];

// ─────────────────────────────────────────────────────────────────────────────
// teacherCanAccessClass
// ─────────────────────────────────────────────────────────────────────────────
describe('teacherCanAccessClass', () => {
  describe('subject teacher with division', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
    ];

    it('allows access to assigned class+division', () => {
      expect(teacherCanAccessClass(allocations, CLASS_A, DIV_A1)).toBe(true);
    });

    it('allows access to assigned class without specifying division', () => {
      // Query without divisionId = class-level query, should be allowed
      expect(teacherCanAccessClass(allocations, CLASS_A)).toBe(true);
    });

    it('rejects access to wrong class', () => {
      expect(teacherCanAccessClass(allocations, CLASS_B, DIV_A1)).toBe(false);
    });

    it('rejects access to wrong division within assigned class', () => {
      expect(teacherCanAccessClass(allocations, CLASS_A, DIV_A2)).toBe(false);
    });
  });

  describe('class teacher (no division/subject constraint)', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, isClassTeacher: true },
    ];

    it('allows access to assigned class without division', () => {
      expect(teacherCanAccessClass(allocations, CLASS_A)).toBe(true);
    });

    it('allows access to any division of assigned class', () => {
      expect(teacherCanAccessClass(allocations, CLASS_A, DIV_A1)).toBe(true);
      expect(teacherCanAccessClass(allocations, CLASS_A, DIV_A2)).toBe(true);
    });

    it('rejects access to unassigned class', () => {
      expect(teacherCanAccessClass(allocations, CLASS_B)).toBe(false);
    });
  });

  describe('teacher with no allocations', () => {
    const allocations: Allocations = [];

    it('rejects access to any class', () => {
      expect(teacherCanAccessClass(allocations, CLASS_A)).toBe(false);
      expect(teacherCanAccessClass(allocations, CLASS_B)).toBe(false);
    });
  });

  describe('teacher with multiple classes', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
      { classId: CLASS_B, divisionId: DIV_A1, subjectId: SUB_SCI, isClassTeacher: false },
    ];

    it('allows access to each assigned class', () => {
      expect(teacherCanAccessClass(allocations, CLASS_A, DIV_A1)).toBe(true);
      expect(teacherCanAccessClass(allocations, CLASS_B, DIV_A1)).toBe(true);
    });

    it('rejects access to unassigned division in CLASS_A', () => {
      expect(teacherCanAccessClass(allocations, CLASS_A, DIV_A2)).toBe(false);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// teacherCanAccessSubject
// ─────────────────────────────────────────────────────────────────────────────
describe('teacherCanAccessSubject', () => {
  describe('subject teacher', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
    ];

    it('allows access to assigned subject in assigned class+division', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_MATH, DIV_A1)).toBe(true);
    });

    it('allows access to assigned subject without division (class-level query)', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_MATH)).toBe(true);
    });

    it('rejects access to unassigned subject in same class', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_SCI, DIV_A1)).toBe(false);
    });

    it('rejects access to assigned subject in wrong class', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_B, SUB_MATH, DIV_A1)).toBe(false);
    });

    it('rejects access to assigned subject in wrong division', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_MATH, DIV_A2)).toBe(false);
    });
  });

  describe('class teacher (isClassTeacher = true)', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, isClassTeacher: true },
    ];

    it('allows access to any subject in assigned class', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_MATH)).toBe(true);
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_SCI)).toBe(true);
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_ENG)).toBe(true);
    });

    it('allows access to any subject in any division of assigned class', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_MATH, DIV_A1)).toBe(true);
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_SCI, DIV_A2)).toBe(true);
    });

    it('rejects access to any subject in unassigned class', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_B, SUB_MATH)).toBe(false);
    });
  });

  describe('mixed allocations (subject teacher + class teacher)', () => {
    const allocations: Allocations = [
      // Subject teacher for Math in Class A, Division 1
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
      // Class teacher for Class B
      { classId: CLASS_B, isClassTeacher: true },
    ];

    it('allows Math in Class A Div 1', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_MATH, DIV_A1)).toBe(true);
    });

    it('rejects Science in Class A Div 1 (not class teacher of A)', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_SCI, DIV_A1)).toBe(false);
    });

    it('allows any subject in Class B (is class teacher)', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_B, SUB_MATH)).toBe(true);
      expect(teacherCanAccessSubject(allocations, CLASS_B, SUB_SCI)).toBe(true);
      expect(teacherCanAccessSubject(allocations, CLASS_B, SUB_ENG)).toBe(true);
    });
  });

  describe('teacher with no allocations', () => {
    const allocations: Allocations = [];

    it('rejects access to any subject', () => {
      expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_MATH)).toBe(false);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// TEACHER_FORBIDDEN format
// ─────────────────────────────────────────────────────────────────────────────
describe('TEACHER_FORBIDDEN', () => {
  it('has the correct project-standard format', () => {
    expect(TEACHER_FORBIDDEN).toEqual({
      success: false,
      message: expect.any(String),
    });
    expect(TEACHER_FORBIDDEN.success).toBe(false);
    expect(typeof TEACHER_FORBIDDEN.message).toBe('string');
    expect(TEACHER_FORBIDDEN.message.length).toBeGreaterThan(0);
  });

  it('does not contain sensitive information', () => {
    // message should not leak teacher IDs, allocation IDs, etc.
    const msg = TEACHER_FORBIDDEN.message.toLowerCase();
    expect(msg).not.toContain('objectid');
    expect(msg).not.toContain('_id');
    expect(msg).not.toContain('teacherId');
    expect(msg).not.toContain('staffid');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Bulk-save subject filtering logic (pure logic test)
// ─────────────────────────────────────────────────────────────────────────────
describe('Bulk-save subject filtering (Option A logic)', () => {
  /**
   * Simulate the filtering logic from POST /bulk-save:
   * - Build authorizedSubjectIds from teacherCanAccessSubject
   * - Filter subjects array to only those authorized
   * - Return 403 (empty) if none authorized
   */
  function filterAuthorizedSubjects(
    allocations: Allocations,
    classId: string,
    subjects: Array<{ subjectId: string }>,
    divisionId?: string
  ): { authorized: Array<{ subjectId: string }>; allForbidden: boolean } {
    const authorizedIds = new Set<string>();
    for (const sd of subjects) {
      if (teacherCanAccessSubject(allocations, classId, sd.subjectId, divisionId)) {
        authorizedIds.add(sd.subjectId);
      }
    }
    const authorized = subjects.filter(sd => authorizedIds.has(sd.subjectId));
    return { authorized, allForbidden: authorized.length === 0 };
  }

  const allocations: Allocations = [
    { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
    { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_SCI, isClassTeacher: false },
  ];

  const subjects = [
    { subjectId: SUB_MATH },
    { subjectId: SUB_SCI },
    { subjectId: SUB_ENG },  // not allocated
  ];

  it('only saves subjects the teacher is allocated to', () => {
    const { authorized } = filterAuthorizedSubjects(allocations, CLASS_A, subjects, DIV_A1);
    expect(authorized).toHaveLength(2);
    expect(authorized.map(s => s.subjectId)).toContain(SUB_MATH);
    expect(authorized.map(s => s.subjectId)).toContain(SUB_SCI);
    expect(authorized.map(s => s.subjectId)).not.toContain(SUB_ENG);
  });

  it('returns 403 condition when none of the submitted subjects are authorized', () => {
    const { allForbidden } = filterAuthorizedSubjects(
      allocations,
      CLASS_A,
      [{ subjectId: SUB_ENG }], // teacher not allocated to English
      DIV_A1
    );
    expect(allForbidden).toBe(true);
  });

  it('returns 403 condition when class is unassigned', () => {
    const { allForbidden } = filterAuthorizedSubjects(
      allocations,
      CLASS_B,  // teacher has no allocations for CLASS_B
      subjects,
      DIV_A1
    );
    expect(allForbidden).toBe(true);
  });

  it('saves all subjects for a class teacher', () => {
    const classTeacherAllocs: Allocations = [
      { classId: CLASS_A, isClassTeacher: true },
    ];
    const { authorized, allForbidden } = filterAuthorizedSubjects(classTeacherAllocs, CLASS_A, subjects);
    expect(allForbidden).toBe(false);
    expect(authorized).toHaveLength(3); // all three subjects allowed for class teacher
  });

  it('returns 403 condition for a class teacher accessing wrong class', () => {
    const classTeacherAllocs: Allocations = [
      { classId: CLASS_A, isClassTeacher: true },
    ];
    const { allForbidden } = filterAuthorizedSubjects(classTeacherAllocs, CLASS_B, subjects);
    expect(allForbidden).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// IDOR prevention: teacher directly changing classId
// ─────────────────────────────────────────────────────────────────────────────
describe('IDOR prevention via ownership check', () => {
  const allocations: Allocations = [
    { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
  ];

  it('rejects when teacher tries to access a different classId than their allocation', () => {
    // Simulates: teacher sends classId=CLASS_B in request body/query (IDOR attempt)
    const requestedClassId = CLASS_B; // not assigned
    expect(teacherCanAccessClass(allocations, requestedClassId)).toBe(false);
  });

  it('rejects when teacher tries to access a different subjectId', () => {
    // Simulates: teacher sends subjectId=SUB_ENG (not their subject)
    const requestedSubjectId = SUB_ENG;
    expect(teacherCanAccessSubject(allocations, CLASS_A, requestedSubjectId, DIV_A1)).toBe(false);
  });

  it('rejects when teacher tries to access a different divisionId', () => {
    // Simulates: teacher sends divisionId=DIV_A2 (not their division)
    expect(teacherCanAccessClass(allocations, CLASS_A, DIV_A2)).toBe(false);
    expect(teacherCanAccessSubject(allocations, CLASS_A, SUB_MATH, DIV_A2)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Non-teacher roles (admin/VP/exam coordinator behavior)
// The route handlers only call ownership checks when role === 'teacher'.
// We test the guard condition itself here.
// ─────────────────────────────────────────────────────────────────────────────
describe('Non-teacher role behavior (ownership check bypass)', () => {
  /**
   * Simulate the route-level guard: only execute ownership check if role is 'teacher'.
   * Other roles (including VP, Principal, Exam Coordinator, org_admin, branch_admin, etc.)
   * skip the check entirely.
   */
  function shouldCheckOwnership(role: string): boolean {
    return role === 'teacher';
  }

  const nonTeacherRoles = [
    'org_admin',
    'branch_admin',
    'platform_admin',
    'accountant',
    'staff',
    'student',
    'parent',
  ];

  for (const role of nonTeacherRoles) {
    it(`does not enforce ownership for role: ${role}`, () => {
      expect(shouldCheckOwnership(role)).toBe(false);
    });
  }

  it('enforces ownership for role: teacher', () => {
    expect(shouldCheckOwnership('teacher')).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/lms/teacher/my-allocations — teacher-only guard
// ─────────────────────────────────────────────────────────────────────────────
describe('authorizeTeacherMyAllocations (LMS My Allocations)', () => {
  const staff = { _id: '000000000000000000000099' };

  const nonTeacherRoles = [
    'org_admin',
    'branch_admin',
    'platform_admin',
    'accountant',
    'staff',
    'student',
    'parent',
  ];

  for (const role of nonTeacherRoles) {
    it(`returns 403 for role: ${role}`, () => {
      expect(authorizeTeacherMyAllocations(role, staff)).toEqual({
        ok: false,
        status: 403,
        body: TEACHER_ONLY_ENDPOINT,
      });
    });
  }

  it('returns 403 when the teacher has no matching Staff profile', () => {
    expect(authorizeTeacherMyAllocations('teacher', null)).toEqual({
      ok: false,
      status: 403,
      body: TEACHER_STAFF_NOT_FOUND,
    });
  });

  it('allows a teacher with a Staff profile (allocations come from TeacherAllocation)', () => {
    const result = authorizeTeacherMyAllocations('teacher', staff);
    expect(result.ok).toBe(true);
  });

  it('does not use client-supplied classId/subjectId for authorization', () => {
    const result = authorizeTeacherMyAllocations('teacher', staff);
    expect(result.ok).toBe(true);
    expect(result).not.toHaveProperty('classId');
    expect(result).not.toHaveProperty('subjectId');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/lms/teacher/my-classes — unique classes from TeacherAllocation
// ─────────────────────────────────────────────────────────────────────────────
describe('groupAllocationsByClass (LMS My Classes)', () => {
  const classMeta = {
    [CLASS_A]: { name: 'Grade 10', academicYear: '2025-26' },
    [CLASS_B]: { name: 'Grade 11', academicYear: '2025-26' },
  };
  const divisionMeta = {
    [DIV_A1]: { name: 'A' },
    [DIV_A2]: { name: 'B' },
  };

  it('returns one class for a teacher with a single allocation', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
    ];
    const result = groupAllocationsByClass(allocations, classMeta, divisionMeta);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      classId: CLASS_A,
      className: 'Grade 10',
      academicYear: '2025-26',
      isClassTeacher: false,
      divisions: [{ divisionId: DIV_A1, divisionName: 'A' }],
    });
  });

  it('returns each allocated class once when the teacher has multiple classes', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
      { classId: CLASS_B, divisionId: DIV_A1, subjectId: SUB_SCI, isClassTeacher: true },
    ];
    const result = groupAllocationsByClass(allocations, classMeta, divisionMeta);
    expect(result).toHaveLength(2);
    expect(result.map((c) => c.classId).sort()).toEqual([CLASS_A, CLASS_B].sort());
    expect(result.find((c) => c.classId === CLASS_B)?.isClassTeacher).toBe(true);
  });

  it('collapses multiple divisions/subjects in the same class into one class record', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_SCI, isClassTeacher: false },
      { classId: CLASS_A, divisionId: DIV_A2, subjectId: SUB_MATH, isClassTeacher: false },
    ];
    const result = groupAllocationsByClass(allocations, classMeta, divisionMeta);
    expect(result).toHaveLength(1);
    expect(result[0].classId).toBe(CLASS_A);
    expect(result[0].divisions).toHaveLength(2);
    expect(result[0].divisions.map((d) => d.divisionId).sort()).toEqual([DIV_A1, DIV_A2].sort());
  });

  it('marks isClassTeacher true if any allocation for that class is a class-teacher row', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, isClassTeacher: true },
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
    ];
    const result = groupAllocationsByClass(allocations, classMeta, divisionMeta);
    expect(result).toHaveLength(1);
    expect(result[0].isClassTeacher).toBe(true);
  });

  it('returns an empty list when the teacher has no allocations', () => {
    expect(groupAllocationsByClass([], classMeta, divisionMeta)).toEqual([]);
  });

  it('drops classes that are not in the org/branch-scoped Class lookup', () => {
    const CLASS_OTHER_ORG = '000000000000000000000099';
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
      { classId: CLASS_OTHER_ORG, isClassTeacher: false },
    ];
    const scopedClassMeta = { [CLASS_A]: classMeta[CLASS_A] };
    const result = groupAllocationsByClass(allocations, scopedClassMeta, divisionMeta);
    expect(result).toHaveLength(1);
    expect(result[0].classId).toBe(CLASS_A);
    expect(result.map((c) => c.classId)).not.toContain(CLASS_OTHER_ORG);
  });

  it('only groups the allocations already filtered by academicYear', () => {
    const yearFiltered: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
    ];
    const result = groupAllocationsByClass(yearFiltered, classMeta, divisionMeta);
    expect(result).toHaveLength(1);
    expect(result[0].classId).toBe(CLASS_A);
    expect(result[0].academicYear).toBe('2025-26');
    expect(result.map((c) => c.classId)).not.toContain(CLASS_B);
  });
});

describe('authorizeTeacherMyAllocations (LMS My Classes)', () => {
  const staff = { _id: '000000000000000000000099' };

  it('returns 403 when a non-teacher calls the teacher-only endpoint', () => {
    expect(authorizeTeacherMyAllocations('org_admin', staff)).toEqual({
      ok: false,
      status: 403,
      body: TEACHER_ONLY_ENDPOINT,
    });
  });

  it('returns 403 when the teacher has no matching Staff profile', () => {
    expect(authorizeTeacherMyAllocations('teacher', null)).toEqual({
      ok: false,
      status: 403,
      body: TEACHER_STAFF_NOT_FOUND,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/lms/teacher/my-subjects — unique subjects from TeacherAllocation
// ─────────────────────────────────────────────────────────────────────────────
describe('groupAllocationsBySubject (LMS My Subjects)', () => {
  const classMeta = {
    [CLASS_A]: { name: 'Grade 10', academicYear: '2025-26' },
    [CLASS_B]: { name: 'Grade 11', academicYear: '2025-26' },
  };
  const divisionMeta = {
    [DIV_A1]: { name: 'A' },
    [DIV_A2]: { name: 'B' },
  };
  const subjectMeta = {
    [SUB_MATH]: { name: 'Mathematics', code: 'MATH' },
    [SUB_SCI]: { name: 'Science', code: 'SCI' },
    [SUB_ENG]: { name: 'English', code: 'ENG' },
  };
  const classSubjectIds = {
    [CLASS_A]: [SUB_MATH, SUB_SCI, SUB_ENG],
    [CLASS_B]: [SUB_MATH, SUB_SCI],
  };

  it('returns one subject for a single subject-teacher allocation', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
    ];
    const result = groupAllocationsBySubject(allocations, subjectMeta, classMeta, divisionMeta);
    expect(result).toHaveLength(1);
    expect(result[0].subjectId).toBe(SUB_MATH);
    expect(result[0].subjectName).toBe('Mathematics');
    expect(result[0].subjectCode).toBe('MATH');
    expect(result[0].classes).toHaveLength(1);
    expect(result[0].classes[0]).toMatchObject({
      classId: CLASS_A,
      className: 'Grade 10',
      isClassTeacher: false,
    });
    expect(result[0].classes[0].divisions).toEqual([{ divisionId: DIV_A1, divisionName: 'A' }]);
  });

  it('returns multiple allocated subjects', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_SCI, isClassTeacher: false },
    ];
    const result = groupAllocationsBySubject(allocations, subjectMeta, classMeta, divisionMeta);
    expect(result).toHaveLength(2);
    expect(result.map((s) => s.subjectId).sort()).toEqual([SUB_MATH, SUB_SCI].sort());
  });

  it('collapses the same subject across multiple divisions into one subject record', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
      { classId: CLASS_A, divisionId: DIV_A2, subjectId: SUB_MATH, isClassTeacher: false },
    ];
    const result = groupAllocationsBySubject(allocations, subjectMeta, classMeta, divisionMeta);
    expect(result).toHaveLength(1);
    expect(result[0].subjectId).toBe(SUB_MATH);
    expect(result[0].classes).toHaveLength(1);
    expect(result[0].classes[0].divisions.map((d) => d.divisionId).sort()).toEqual([DIV_A1, DIV_A2].sort());
  });

  it('returns the same subject under multiple classes without duplicating the subject', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
      { classId: CLASS_B, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
    ];
    const result = groupAllocationsBySubject(allocations, subjectMeta, classMeta, divisionMeta);
    expect(result).toHaveLength(1);
    expect(result[0].subjectId).toBe(SUB_MATH);
    expect(result[0].classes.map((c) => c.classId).sort()).toEqual([CLASS_A, CLASS_B].sort());
  });

  it('gives a class teacher all subjects linked to the allocated class via classIds', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, isClassTeacher: true },
    ];
    const result = groupAllocationsBySubject(
      allocations,
      subjectMeta,
      classMeta,
      divisionMeta,
      classSubjectIds
    );
    expect(result.map((s) => s.subjectId).sort()).toEqual([SUB_ENG, SUB_MATH, SUB_SCI].sort());
    expect(result.every((s) => s.classes.every((c) => c.classId === CLASS_A && c.isClassTeacher))).toBe(true);
  });

  it('does not give a class teacher subjects from an unallocated class', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, isClassTeacher: true },
    ];
    const result = groupAllocationsBySubject(
      allocations,
      subjectMeta,
      classMeta,
      divisionMeta,
      classSubjectIds
    );
    expect(result.every((s) => s.classes.every((c) => c.classId !== CLASS_B))).toBe(true);
    expect(result.some((s) => s.classes.some((c) => c.classId === CLASS_B))).toBe(false);
  });

  it('does not give a subject teacher an unallocated subject', () => {
    const allocations: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
    ];
    const result = groupAllocationsBySubject(allocations, subjectMeta, classMeta, divisionMeta, classSubjectIds);
    expect(result.map((s) => s.subjectId)).toEqual([SUB_MATH]);
    expect(result.map((s) => s.subjectId)).not.toContain(SUB_SCI);
    expect(result.map((s) => s.subjectId)).not.toContain(SUB_ENG);
  });

  it('returns an empty list when the teacher has no allocations', () => {
    expect(groupAllocationsBySubject([], subjectMeta, classMeta, divisionMeta, classSubjectIds)).toEqual([]);
  });

  it('drops subjects and classes that are not in the org/branch-scoped lookups', () => {
    const SUB_OTHER_ORG = '000000000000000000000088';
    const CLASS_OTHER_ORG = '000000000000000000000099';
    const allocations: Allocations = [
      { classId: CLASS_A, subjectId: SUB_MATH, isClassTeacher: false },
      { classId: CLASS_A, subjectId: SUB_OTHER_ORG, isClassTeacher: false },
      { classId: CLASS_OTHER_ORG, subjectId: SUB_SCI, isClassTeacher: false },
    ];
    const result = groupAllocationsBySubject(allocations, subjectMeta, classMeta, divisionMeta);
    expect(result).toHaveLength(1);
    expect(result[0].subjectId).toBe(SUB_MATH);
    expect(result.map((s) => s.subjectId)).not.toContain(SUB_OTHER_ORG);
    expect(result[0].classes.map((c) => c.classId)).not.toContain(CLASS_OTHER_ORG);
  });

  it('only groups the allocations already filtered by academicYear', () => {
    const yearFiltered: Allocations = [
      { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
    ];
    const result = groupAllocationsBySubject(yearFiltered, subjectMeta, classMeta, divisionMeta);
    expect(result).toHaveLength(1);
    expect(result[0].subjectId).toBe(SUB_MATH);
    expect(result.map((s) => s.subjectId)).not.toContain(SUB_SCI);
  });
});

describe('authorizeTeacherMyAllocations (LMS My Subjects)', () => {
  const staff = { _id: '000000000000000000000099' };

  it('returns 403 when a non-teacher calls the teacher-only endpoint', () => {
    expect(authorizeTeacherMyAllocations('branch_admin', staff)).toEqual({
      ok: false,
      status: 403,
      body: TEACHER_ONLY_ENDPOINT,
    });
  });

  it('returns 403 when the teacher has no matching Staff profile', () => {
    expect(authorizeTeacherMyAllocations('teacher', null)).toEqual({
      ok: false,
      status: 403,
      body: TEACHER_STAFF_NOT_FOUND,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// LMS Chapters / Materials ownership
// Chapter and LessonContent are class+subject documents (no divisionId field).
// ─────────────────────────────────────────────────────────────────────────────
describe('LMS chapter/material ownership', () => {
  const subjectTeacher: Allocations = [
    { classId: CLASS_A, divisionId: DIV_A1, subjectId: SUB_MATH, isClassTeacher: false },
  ];
  const classTeacher: Allocations = [
    { classId: CLASS_A, isClassTeacher: true },
  ];
  const catalog = [
    { id: 'ch-math-a', classId: CLASS_A, subjectId: SUB_MATH },
    { id: 'ch-sci-a', classId: CLASS_A, subjectId: SUB_SCI },
    { id: 'ch-math-b', classId: CLASS_B, subjectId: SUB_MATH },
  ];

  it('allows a teacher to access a chapter for an allocated subject/class', () => {
    expect(teacherCanAccessLmsContent(subjectTeacher, CLASS_A, SUB_MATH)).toBe(true);
  });

  it('denies a chapter from another class', () => {
    expect(teacherCanAccessLmsContent(subjectTeacher, CLASS_B, SUB_MATH)).toBe(false);
  });

  it('denies a chapter for an unallocated subject', () => {
    expect(teacherCanAccessLmsContent(subjectTeacher, CLASS_A, SUB_SCI)).toBe(false);
  });

  it('respects division-specific allocations when a division context is present', () => {
    expect(teacherCanAccessLmsContent(subjectTeacher, CLASS_A, SUB_MATH, DIV_A1)).toBe(true);
    expect(teacherCanAccessLmsContent(subjectTeacher, CLASS_A, SUB_MATH, DIV_A2)).toBe(false);
  });

  it('allows a class teacher to access subjects in their allocated class', () => {
    expect(teacherCanAccessLmsContent(classTeacher, CLASS_A, SUB_MATH)).toBe(true);
    expect(teacherCanAccessLmsContent(classTeacher, CLASS_A, SUB_SCI)).toBe(true);
    expect(teacherCanAccessLmsContent(classTeacher, CLASS_A, SUB_ENG)).toBe(true);
  });

  it('denies a class teacher access to another class', () => {
    expect(teacherCanAccessLmsContent(classTeacher, CLASS_B, SUB_MATH)).toBe(false);
  });

  it('denies a teacher with no allocations', () => {
    expect(teacherCanAccessLmsContent([], CLASS_A, SUB_MATH)).toBe(false);
  });

  it('does not apply teacher ownership logic to non-teacher roles', () => {
    const shouldCheckOwnership = (role: string) => role === 'teacher';
    expect(shouldCheckOwnership('org_admin')).toBe(false);
    expect(shouldCheckOwnership('branch_admin')).toBe(false);
    expect(shouldCheckOwnership('staff')).toBe(false);
    expect(shouldCheckOwnership('teacher')).toBe(true);
  });

  it('returns the standard 403 body when Staff profile is missing', () => {
    expect(authorizeTeacherMyAllocations('teacher', null)).toEqual({
      ok: false,
      status: 403,
      body: TEACHER_STAFF_NOT_FOUND,
    });
  });

  it('denies an update that moves content to an unauthorized class/subject', () => {
    expect(teacherCanMutateLmsContent(
      subjectTeacher,
      { classId: CLASS_A, subjectId: SUB_MATH },
      { classId: CLASS_B, subjectId: SUB_MATH }
    )).toBe(false);
    expect(teacherCanMutateLmsContent(
      subjectTeacher,
      { classId: CLASS_A, subjectId: SUB_MATH },
      { subjectId: SUB_SCI }
    )).toBe(false);
  });

  it('allows an update that stays on an authorized class/subject', () => {
    expect(teacherCanMutateLmsContent(
      subjectTeacher,
      { classId: CLASS_A, subjectId: SUB_MATH }
    )).toBe(true);
  });

  it('denies delete of content belonging to another class/subject', () => {
    expect(teacherCanMutateLmsContent(
      subjectTeacher,
      { classId: CLASS_B, subjectId: SUB_MATH }
    )).toBe(false);
    expect(teacherCanMutateLmsContent(
      subjectTeacher,
      { classId: CLASS_A, subjectId: SUB_SCI }
    )).toBe(false);
  });

  it('list filtering hides unauthorized chapters/content', () => {
    const visible = filterLmsContentForTeacher(subjectTeacher, catalog);
    expect(visible.map((c) => c.id)).toEqual(['ch-math-a']);
    expect(visible.map((c) => c.id)).not.toContain('ch-sci-a');
    expect(visible.map((c) => c.id)).not.toContain('ch-math-b');

    const classVisible = filterLmsContentForTeacher(classTeacher, catalog);
    expect(classVisible.map((c) => c.id).sort()).toEqual(['ch-math-a', 'ch-sci-a'].sort());
    expect(classVisible.map((c) => c.id)).not.toContain('ch-math-b');

    expect(filterLmsContentForTeacher([], catalog)).toEqual([]);
  });

  it('builds a class+subject Mongo filter that excludes unallocated combinations', () => {
    const filter = buildTeacherClassSubjectMongoFilter(subjectTeacher);
    expect(filter.$or).toHaveLength(1);
    expect(String(filter.$or[0].classId)).toBe(CLASS_A);
    expect(String(filter.$or[0].subjectId)).toBe(SUB_MATH);

    const classFilter = buildTeacherClassSubjectMongoFilter(classTeacher);
    expect(classFilter.$or).toHaveLength(1);
    expect(String(classFilter.$or[0].classId)).toBe(CLASS_A);
    expect(classFilter.$or[0].subjectId).toBeUndefined();

    expect(buildTeacherClassSubjectMongoFilter([])).toEqual({ _id: { $in: [] } });
  });

  it('merges ownership $or with an existing search $or via $and', () => {
    const filter: Record<string, any> = {
      $or: [{ name: /algebra/i }],
    };
    applyTeacherClassSubjectFilter(filter, subjectTeacher);
    expect(filter.$or).toBeUndefined();
    expect(filter.$and).toHaveLength(2);
  });
});
