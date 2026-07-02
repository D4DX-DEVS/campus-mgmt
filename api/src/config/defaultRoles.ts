/**
 * Default Roles — the system role templates seeded for the whole platform.
 *
 * Every organization automatically sees these roles. They are marked
 * `isSystem: true` (organizationId = null), cannot be edited or deleted,
 * but can be duplicated into an organization-scoped custom role and adjusted.
 *
 * `baseRole` maps each role to one of the core access levels used across the
 * codebase (route guards, branch/org isolation, portal selection):
 *   org_admin    → full organization access (bypasses module permissions)
 *   branch_admin → full branch access (bypasses module permissions)
 *   accountant / teacher / staff → branch user, governed by module permissions
 *   student / parent → portal users
 */
import { UserRole, IPermission } from '../types';

export interface DefaultRoleDef {
  key: string;
  name: string;
  description: string;
  baseRole: Exclude<UserRole, 'platform_admin'>;
  permissions: IPermission[];
}

const CRUD: IPermission['actions'] = ['create', 'read', 'update', 'delete'];
const RW: IPermission['actions'] = ['create', 'read', 'update'];
const R: IPermission['actions'] = ['read'];

export const DEFAULT_ROLES: DefaultRoleDef[] = [
  {
    key: 'principal',
    name: 'Principal / School Head',
    description: 'Full access to everything in the organization, all branches and settings.',
    baseRole: 'org_admin',
    permissions: [], // org_admin bypasses module permission checks
  },
  {
    key: 'branch_administrator',
    name: 'Branch Administrator',
    description: 'Full access to a single branch — people, academics, finance and operations.',
    baseRole: 'branch_admin',
    permissions: [], // branch_admin bypasses module permission checks
  },
  {
    key: 'vice_principal',
    name: 'Vice Principal / Academic Coordinator',
    description: 'Manages academics, exams, attendance and discipline; views students, staff and reports.',
    baseRole: 'staff',
    permissions: [
      { module: 'students', actions: R },
      { module: 'staff', actions: R },
      { module: 'classes', actions: CRUD },
      { module: 'divisions', actions: CRUD },
      { module: 'timetable', actions: CRUD },
      { module: 'textbooks', actions: CRUD },
      { module: 'exams', actions: CRUD },
      { module: 'marks', actions: CRUD },
      { module: 'attendance', actions: CRUD },
      { module: 'leave_requests', actions: CRUD },
      { module: 'discipline', actions: CRUD },
      { module: 'calendar', actions: CRUD },
      { module: 'lms', actions: CRUD },
      { module: 'homework', actions: CRUD },
      { module: 'promotions', actions: ['read', 'update'] },
      { module: 'reports', actions: R },
      { module: 'communication', actions: RW },
      { module: 'chat', actions: RW },
    ],
  },
  {
    key: 'accountant',
    name: 'Accountant',
    description: 'Manages fees, payroll, expenses, income and the books of account.',
    baseRole: 'accountant',
    permissions: [
      { module: 'fees', actions: CRUD },
      { module: 'payroll', actions: CRUD },
      { module: 'expenses', actions: CRUD },
      { module: 'income', actions: CRUD },
      { module: 'accounting', actions: CRUD },
      { module: 'reports', actions: R },
      { module: 'students', actions: R },
      { module: 'staff', actions: R },
    ],
  },
  {
    key: 'teacher',
    name: 'Teacher',
    description: 'Classes, attendance, marks, homework and learning content for assigned classes.',
    baseRole: 'teacher',
    permissions: [
      { module: 'classes', actions: R },
      { module: 'students', actions: R },
      { module: 'attendance', actions: RW },
      { module: 'leave_requests', actions: RW },
      { module: 'exams', actions: R },
      { module: 'marks', actions: RW },
      { module: 'lms', actions: CRUD },
      { module: 'homework', actions: CRUD },
      { module: 'timetable', actions: R },
      { module: 'textbooks', actions: R },
      { module: 'calendar', actions: R },
      { module: 'chat', actions: RW },
    ],
  },
  {
    key: 'front_office',
    name: 'Front Office / Receptionist',
    description: 'Handles admissions, enquiries, visitor communication and student registration.',
    baseRole: 'staff',
    permissions: [
      { module: 'admissions', actions: CRUD },
      { module: 'students', actions: RW },
      { module: 'calendar', actions: R },
      { module: 'communication', actions: RW },
      { module: 'chat', actions: RW },
      { module: 'fees', actions: R },
    ],
  },
  {
    key: 'hr_manager',
    name: 'HR Manager',
    description: 'Staff records, departments, designations, payroll and staff leave.',
    baseRole: 'staff',
    permissions: [
      { module: 'staff', actions: CRUD },
      { module: 'departments', actions: CRUD },
      { module: 'designations', actions: CRUD },
      { module: 'payroll', actions: CRUD },
      { module: 'leave_requests', actions: CRUD },
      { module: 'attendance', actions: R },
      { module: 'reports', actions: R },
    ],
  },
  {
    key: 'exam_coordinator',
    name: 'Exam Coordinator',
    description: 'Plans exams, manages mark entry and publishes progress cards.',
    baseRole: 'staff',
    permissions: [
      { module: 'exams', actions: CRUD },
      { module: 'marks', actions: CRUD },
      { module: 'classes', actions: R },
      { module: 'students', actions: R },
      { module: 'reports', actions: R },
      { module: 'calendar', actions: RW },
    ],
  },
  {
    key: 'librarian',
    name: 'Librarian',
    description: 'Book catalogue, issue/return and reading history.',
    baseRole: 'staff',
    permissions: [
      { module: 'library', actions: CRUD },
      { module: 'students', actions: R },
      { module: 'staff', actions: R },
    ],
  },
  {
    key: 'transport_manager',
    name: 'Transport Manager',
    description: 'Transport routes, stops and student transport assignment.',
    baseRole: 'staff',
    permissions: [
      { module: 'transport_routes', actions: CRUD },
      { module: 'students', actions: R },
      { module: 'reports', actions: R },
    ],
  },
  {
    key: 'hostel_warden',
    name: 'Hostel Warden',
    description: 'Hostel rooms, allocations, occupancy and resident wellbeing.',
    baseRole: 'staff',
    permissions: [
      { module: 'hostel', actions: CRUD },
      { module: 'students', actions: R },
      { module: 'health', actions: R },
      { module: 'discipline', actions: RW },
    ],
  },
  {
    key: 'health_officer',
    name: 'Nurse / Health Officer',
    description: 'Student health records, incidents and medical follow-ups.',
    baseRole: 'staff',
    permissions: [
      { module: 'health', actions: CRUD },
      { module: 'students', actions: R },
    ],
  },
  {
    key: 'store_keeper',
    name: 'Store Keeper',
    description: 'Inventory, stock and asset management.',
    baseRole: 'staff',
    permissions: [
      { module: 'inventory', actions: CRUD },
      { module: 'reports', actions: R },
    ],
  },
  {
    key: 'student',
    name: 'Student',
    description: 'Student portal — own attendance, marks, fees, homework and learning.',
    baseRole: 'student',
    permissions: [],
  },
  {
    key: 'parent',
    name: 'Parent / Guardian',
    description: 'Parent portal — linked children’s attendance, marks, fees and communication.',
    baseRole: 'parent',
    permissions: [],
  },
];
