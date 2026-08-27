/**
 * teacherOwnership.ts
 *
 * Utility helpers for server-side enforcement of teacher ownership
 * via the existing TeacherAllocation system.
 *
 * Design principles:
 * - Only restricts users with role === 'teacher'.
 * - All other roles (org_admin, branch_admin, VP, Principal, Exam Coordinator,
 *   Accountant, staff, etc.) are NOT affected and fall through.
 * - Uses the same Staff lookup pattern already in teacherAllocations.ts.
 * - Uses the same getOrgBranchFilter scoping already used throughout.
 */

import { Types } from 'mongoose';
import { Staff } from '../models/Staff';
import { TeacherAllocation } from '../models/TeacherAllocation';
import { AuthenticatedRequest } from '../types';
import { getOrgBranchFilter } from './orgFilter';

export interface TeacherContext {
  staffId: Types.ObjectId;
  allocations: {
    classId: string;
    divisionId?: string;
    subjectId?: string;
    isClassTeacher: boolean;
  }[];
}

/**
 * Resolve the Staff record for the currently authenticated teacher,
 * using the same lookup pattern as teacherAllocations.ts and timetables.ts.
 *
 * Returns null if no active Staff record is found.
 */
export async function resolveTeacherStaff(req: AuthenticatedRequest): Promise<any | null> {
  return Staff.findOne({
    email: req.user!.email,
    branchId: req.user!.branchId,
    status: 'active',
  }).lean() as any;
}

/**
 * Load the teacher's active TeacherAllocation records for the current
 * org/branch context, optionally filtered by academicYear.
 */
export async function resolveTeacherAllocations(
  req: AuthenticatedRequest,
  staffId: Types.ObjectId,
  academicYear?: string
): Promise<TeacherContext['allocations']> {
  const filter: any = { teacherId: staffId };
  Object.assign(filter, getOrgBranchFilter(req));
  if (academicYear) filter.academicYear = academicYear;

  const allocs = await TeacherAllocation.find(filter)
    .select('classId divisionId subjectId isClassTeacher')
    .lean() as any[];

  return allocs.map((a: any) => ({
    classId: String(a.classId),
    divisionId: a.divisionId ? String(a.divisionId) : undefined,
    subjectId: a.subjectId ? String(a.subjectId) : undefined,
    isClassTeacher: !!a.isClassTeacher,
  }));
}

/**
 * Check whether a teacher has access to a given class (and optionally division).
 *
 * A teacher may access a class if they have ANY allocation for that classId,
 * regardless of subject or division (they may be a class teacher or subject teacher).
 *
 * If divisionId is also provided, the teacher must have at least one allocation
 * matching that class+division combo (or a class-level allocation with no divisionId).
 */
export function teacherCanAccessClass(
  allocations: TeacherContext['allocations'],
  classId: string,
  divisionId?: string
): boolean {
  const classStr = String(classId);
  const divStr = divisionId ? String(divisionId) : undefined;

  return allocations.some((a) => {
    if (a.classId !== classStr) return false;
    // If divisionId is specified, the allocation must match it
    // or the allocation must not have a divisionId constraint (class-level)
    if (divStr && a.divisionId && a.divisionId !== divStr) return false;
    return true;
  });
}

/**
 * Check whether a teacher has access to a specific subject within a class.
 *
 * A teacher may access a subject if:
 * - They have an allocation for that classId+subjectId, OR
 * - They are a class teacher for that class (isClassTeacher === true) —
 *   class teachers are responsible for the whole class.
 */
export function teacherCanAccessSubject(
  allocations: TeacherContext['allocations'],
  classId: string,
  subjectId: string,
  divisionId?: string
): boolean {
  const classStr = String(classId);
  const subjectStr = String(subjectId);
  const divStr = divisionId ? String(divisionId) : undefined;

  return allocations.some((a) => {
    if (a.classId !== classStr) return false;
    // Division must match if specified (or allocation has no division constraint)
    if (divStr && a.divisionId && a.divisionId !== divStr) return false;
    // Class teacher: access to all subjects in this class
    if (a.isClassTeacher) return true;
    // Subject teacher: must match subjectId
    if (a.subjectId === subjectStr) return true;
    return false;
  });
}

/**
 * Standard 403 response using the project's existing format.
 */
export const TEACHER_FORBIDDEN = {
  success: false,
  message: 'You do not have permission to access this class or subject.',
} as const;

export const TEACHER_ONLY_ENDPOINT = {
  success: false,
  message: 'This endpoint is only available to teachers.',
} as const;

export const TEACHER_STAFF_NOT_FOUND = {
  success: false,
  message: 'Staff profile not found. Ensure your email matches your staff record.',
} as const;

/**
 * Guard for teacher-only LMS endpoints such as GET /api/lms/teacher/my-allocations.
 * Non-teacher roles are rejected here so existing LMS routes stay unchanged.
 */
export function authorizeTeacherMyAllocations(
  role: string | undefined,
  staff: unknown
): { ok: true } | { ok: false; status: 403; body: { success: false; message: string } } {
  if (role !== 'teacher') {
    return { ok: false, status: 403, body: TEACHER_ONLY_ENDPOINT };
  }
  if (!staff) {
    return { ok: false, status: 403, body: TEACHER_STAFF_NOT_FOUND };
  }
  return { ok: true };
}

export interface TeacherClassMeta {
  name: string;
  academicYear?: string;
}

export interface TeacherDivisionMeta {
  name: string;
}

export interface TeacherMyClass {
  classId: string;
  className: string;
  academicYear?: string;
  isClassTeacher: boolean;
  divisions: { divisionId: string; divisionName?: string }[];
}

/**
 * Collapse TeacherAllocation rows into unique classes for GET /api/lms/teacher/my-classes.
 *
 * classMeta / divisionMeta must already be org/branch-scoped (from Class/Division
 * queries that used getOrgBranchFilter). Allocations whose classId is not in
 * classMeta are dropped so another org/branch is never exposed.
 */
export function groupAllocationsByClass(
  allocations: TeacherContext['allocations'],
  classMeta: Record<string, TeacherClassMeta>,
  divisionMeta: Record<string, TeacherDivisionMeta> = {}
): TeacherMyClass[] {
  const byClass = new Map<string, { isClassTeacher: boolean; divisionIds: Set<string> }>();

  for (const a of allocations) {
    if (!classMeta[a.classId]) continue;

    let entry = byClass.get(a.classId);
    if (!entry) {
      entry = { isClassTeacher: false, divisionIds: new Set() };
      byClass.set(a.classId, entry);
    }
    if (a.isClassTeacher) entry.isClassTeacher = true;
    if (a.divisionId) entry.divisionIds.add(a.divisionId);
  }

  return Array.from(byClass.entries())
    .map(([classId, entry]) => {
      const meta = classMeta[classId];
      const divisions = Array.from(entry.divisionIds).map((divisionId) => ({
        divisionId,
        divisionName: divisionMeta[divisionId]?.name,
      }));
      return {
        classId,
        className: meta.name,
        academicYear: meta.academicYear,
        isClassTeacher: entry.isClassTeacher,
        divisions,
      };
    })
    .sort((a, b) => a.className.localeCompare(b.className));
}

export interface TeacherSubjectMeta {
  name: string;
  code: string;
}

export interface TeacherMySubjectClass {
  classId: string;
  className: string;
  academicYear?: string;
  isClassTeacher: boolean;
  divisions: { divisionId: string; divisionName?: string }[];
}

export interface TeacherMySubject {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  classes: TeacherMySubjectClass[];
}

/**
 * Collapse TeacherAllocation rows into unique subjects for GET /api/lms/teacher/my-subjects.
 *
 * - Subject-teacher rows contribute only their allocated subjectId.
 * - Class-teacher rows contribute every subject listed for that class in classSubjectIds
 *   (built from Subject.classIds after an org/branch-scoped Subject query).
 * - Subjects/classes missing from the scoped meta maps are dropped.
 */
export function groupAllocationsBySubject(
  allocations: TeacherContext['allocations'],
  subjectMeta: Record<string, TeacherSubjectMeta>,
  classMeta: Record<string, TeacherClassMeta>,
  divisionMeta: Record<string, TeacherDivisionMeta> = {},
  classSubjectIds: Record<string, string[]> = {}
): TeacherMySubject[] {
  type ClassAcc = { isClassTeacher: boolean; divisionIds: Set<string> };
  const bySubject = new Map<string, Map<string, ClassAcc>>();

  const add = (
    subjectId: string,
    classId: string,
    divisionId: string | undefined,
    asClassTeacher: boolean
  ) => {
    if (!subjectMeta[subjectId] || !classMeta[classId]) return;

    let classes = bySubject.get(subjectId);
    if (!classes) {
      classes = new Map();
      bySubject.set(subjectId, classes);
    }

    let classAcc = classes.get(classId);
    if (!classAcc) {
      classAcc = { isClassTeacher: false, divisionIds: new Set() };
      classes.set(classId, classAcc);
    }
    if (asClassTeacher) classAcc.isClassTeacher = true;
    if (divisionId) classAcc.divisionIds.add(divisionId);
  };

  for (const a of allocations) {
    if (!classMeta[a.classId]) continue;

    if (a.isClassTeacher) {
      for (const subjectId of classSubjectIds[a.classId] || []) {
        add(subjectId, a.classId, a.divisionId, true);
      }
    }
    if (a.subjectId) {
      add(a.subjectId, a.classId, a.divisionId, false);
    }
  }

  return Array.from(bySubject.entries())
    .map(([subjectId, classes]) => {
      const sub = subjectMeta[subjectId];
      return {
        subjectId,
        subjectName: sub.name,
        subjectCode: sub.code,
        classes: Array.from(classes.entries())
          .map(([classId, acc]) => {
            const cls = classMeta[classId];
            return {
              classId,
              className: cls.name,
              academicYear: cls.academicYear,
              isClassTeacher: acc.isClassTeacher,
              divisions: Array.from(acc.divisionIds).map((divisionId) => ({
                divisionId,
                divisionName: divisionMeta[divisionId]?.name,
              })),
            };
          })
          .sort((a, b) => a.className.localeCompare(b.className)),
      };
    })
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
}

export type TeacherOwnershipKind =
  | { kind: 'not_teacher' }
  | { kind: 'staff_not_found' }
  | { kind: 'teacher'; allocations: TeacherContext['allocations'] };

/**
 * Resolve whether the current user is a teacher with a Staff profile and allocations.
 * Non-teachers get kind 'not_teacher' so existing LMS routes stay unrestricted.
 */
export async function resolveTeacherOwnership(
  req: AuthenticatedRequest,
  academicYear?: string
): Promise<TeacherOwnershipKind> {
  if (req.user!.role !== 'teacher') return { kind: 'not_teacher' };
  const staff = await resolveTeacherStaff(req);
  if (!staff) return { kind: 'staff_not_found' };
  const allocations = await resolveTeacherAllocations(req, staff._id, academicYear);
  return { kind: 'teacher', allocations };
}

/**
 * Mongo filter for Chapter / LessonContent list queries.
 * Class teachers match the whole class; subject teachers match class+subject.
 * Empty allocations match nothing.
 */
export function buildTeacherClassSubjectMongoFilter(
  allocations: TeacherContext['allocations']
): Record<string, any> {
  if (!allocations.length) return { _id: { $in: [] } };

  const seen = new Set<string>();
  const or: Record<string, any>[] = [];

  for (const a of allocations) {
    if (a.isClassTeacher) {
      const key = `class:${a.classId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      or.push({ classId: new Types.ObjectId(a.classId) });
    } else if (a.subjectId) {
      const key = `subj:${a.classId}:${a.subjectId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      or.push({
        classId: new Types.ObjectId(a.classId),
        subjectId: new Types.ObjectId(a.subjectId),
      });
    }
  }

  if (!or.length) return { _id: { $in: [] } };
  return { $or: or };
}

/**
 * Merge teacher class/subject ownership into an existing query filter without
 * clobbering a search $or already on the filter.
 */
export function applyTeacherClassSubjectFilter(
  filter: Record<string, any>,
  allocations: TeacherContext['allocations']
): void {
  const ownership = buildTeacherClassSubjectMongoFilter(allocations);
  if (ownership.$or && filter.$or) {
    const searchOr = filter.$or;
    delete filter.$or;
    filter.$and = [...(filter.$and || []), { $or: searchOr }, { $or: ownership.$or }];
    return;
  }
  Object.assign(filter, ownership);
}

export function teacherCanAccessLmsContent(
  allocations: TeacherContext['allocations'],
  classId: string,
  subjectId: string,
  divisionId?: string
): boolean {
  return teacherCanAccessSubject(allocations, classId, subjectId, divisionId);
}

/**
 * Update/delete guard: existing record must be owned, and any intended
 * class/subject change must also be owned.
 */
export function teacherCanMutateLmsContent(
  allocations: TeacherContext['allocations'],
  existing: { classId: string; subjectId: string },
  intended?: { classId?: string; subjectId?: string }
): boolean {
  if (!teacherCanAccessSubject(allocations, existing.classId, existing.subjectId)) return false;
  const classId = intended?.classId ?? existing.classId;
  const subjectId = intended?.subjectId ?? existing.subjectId;
  return teacherCanAccessSubject(allocations, classId, subjectId);
}

export function filterLmsContentForTeacher<T extends { classId: string; subjectId: string }>(
  allocations: TeacherContext['allocations'],
  items: T[]
): T[] {
  return items.filter((item) => teacherCanAccessSubject(allocations, item.classId, item.subjectId));
}
