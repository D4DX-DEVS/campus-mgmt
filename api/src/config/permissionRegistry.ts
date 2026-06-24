/**
 * Permission Registry — single source of truth for every permission module
 * that can be granted to a role (module × create/read/update/delete).
 *
 * Drives:
 *  - the Role permission-matrix UI on the frontend (GET /api/roles/registry)
 *  - validation when creating/updating roles
 *
 * `feature` links a module to its parent feature key so the UI can grey out
 * modules whose feature is disabled for the organization.
 */

export type PermissionAction = 'create' | 'read' | 'update' | 'delete';

export const PERMISSION_ACTIONS: PermissionAction[] = ['create', 'read', 'update', 'delete'];

export type PermissionCategory =
  | 'people'
  | 'academics'
  | 'exams'
  | 'learning'
  | 'attendance'
  | 'finance'
  | 'accounting'
  | 'operations'
  | 'communication'
  | 'system';

export const PERMISSION_CATEGORIES: { key: PermissionCategory; label: string }[] = [
  { key: 'people', label: 'People' },
  { key: 'academics', label: 'Academics' },
  { key: 'exams', label: 'Exams & Assessment' },
  { key: 'learning', label: 'Learning (LMS)' },
  { key: 'attendance', label: 'Attendance & Leave' },
  { key: 'finance', label: 'Finance' },
  { key: 'accounting', label: 'Accounting' },
  { key: 'operations', label: 'Operations' },
  { key: 'communication', label: 'Communication' },
  { key: 'system', label: 'System & Administration' },
];

export interface PermissionModuleDef {
  /** Permission module key as used by checkPermission()/user.permissions */
  module: string;
  label: string;
  description?: string;
  category: PermissionCategory;
  /** Parent feature key (featureRegistry) — undefined for always-on system modules */
  feature?: string;
}

export const PERMISSION_MODULES: PermissionModuleDef[] = [
  // ── People ────────────────────────────────────────────────────────────
  { module: 'students', label: 'Students', description: 'Student records and profiles', category: 'people', feature: 'students' },
  { module: 'promotions', label: 'Student Promotion', description: 'Promote students between classes', category: 'people', feature: 'students' },
  { module: 'staff', label: 'Staff', description: 'Staff records and categories', category: 'people', feature: 'staff' },
  { module: 'departments', label: 'Departments', category: 'people', feature: 'staff' },
  { module: 'designations', label: 'Designations', category: 'people', feature: 'staff' },

  // ── Academics ─────────────────────────────────────────────────────────
  { module: 'classes', label: 'Classes', description: 'Classes, subjects and academic setup', category: 'academics', feature: 'academics' },
  { module: 'divisions', label: 'Divisions', category: 'academics', feature: 'academics' },
  { module: 'textbooks', label: 'Textbooks & Indents', category: 'academics', feature: 'academics' },
  { module: 'timetable', label: 'Timetable', category: 'academics', feature: 'academics' },

  // ── Exams ─────────────────────────────────────────────────────────────
  { module: 'exams', label: 'Exams', description: 'Exam schedules and configuration', category: 'exams', feature: 'exams' },
  { module: 'marks', label: 'Marks & Progress Cards', category: 'exams', feature: 'exams' },

  // ── Learning ──────────────────────────────────────────────────────────
  { module: 'lms', label: 'LMS Content', description: 'Chapters, content library and assessments', category: 'learning', feature: 'lms' },
  { module: 'homework', label: 'Homework', description: 'Assign and manage daily homework', category: 'learning' },

  // ── Attendance ────────────────────────────────────────────────────────
  { module: 'attendance', label: 'Attendance', category: 'attendance', feature: 'attendance' },
  { module: 'leave_requests', label: 'Leave Requests', category: 'attendance', feature: 'attendance' },

  // ── Finance ───────────────────────────────────────────────────────────
  { module: 'fees', label: 'Fees', description: 'Fee collection, structures and types', category: 'finance', feature: 'finance' },
  { module: 'payroll', label: 'Payroll', category: 'finance', feature: 'finance' },
  { module: 'expenses', label: 'Expenses', category: 'finance', feature: 'finance' },
  { module: 'income', label: 'Income', category: 'finance', feature: 'finance' },

  // ── Accounting ────────────────────────────────────────────────────────
  { module: 'accounting', label: 'Accounting', description: 'Day book, ledger and balance sheet', category: 'accounting', feature: 'accounting' },
  { module: 'reports', label: 'Reports & Analytics', category: 'accounting', feature: 'reports' },

  // ── Operations ────────────────────────────────────────────────────────
  { module: 'admissions', label: 'Admissions & Forms', category: 'operations', feature: 'admissions' },
  { module: 'calendar', label: 'Academic Calendar', category: 'operations', feature: 'calendar' },
  { module: 'library', label: 'Library', category: 'operations', feature: 'library' },
  { module: 'hostel', label: 'Hostel', category: 'operations', feature: 'hostel' },
  { module: 'health', label: 'Health Records', category: 'operations', feature: 'health' },
  { module: 'inventory', label: 'Inventory & Assets', category: 'operations', feature: 'inventory' },
  { module: 'discipline', label: 'Discipline', category: 'operations', feature: 'discipline' },
  { module: 'transport_routes', label: 'Transport Routes', category: 'operations', feature: 'transport' },

  // ── Communication ─────────────────────────────────────────────────────
  { module: 'communication', label: 'Communication', description: 'Email / WhatsApp notifications', category: 'communication', feature: 'communication' },
  { module: 'chat', label: 'Internal Messaging', category: 'communication', feature: 'chat' },
  { module: 'ai', label: 'AI Assistant', description: 'Access the AI Studio tools page', category: 'communication', feature: 'ai' },

  // ── System ────────────────────────────────────────────────────────────
  { module: 'activity_logs', label: 'Activity Logs', category: 'system' },
];

/** Set of valid module keys, for validation */
export const PERMISSION_MODULE_KEYS = new Set(PERMISSION_MODULES.map((m) => m.module));
