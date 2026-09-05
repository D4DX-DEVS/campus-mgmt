export type UserRole = 'platform_admin' | 'org_admin' | 'branch_admin' | 'accountant' | 'teacher' | 'staff' | 'student' | 'parent';

export interface Organization {
  id: string;
  _id?: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  /** Organization identity logo (login page, org-level branding). Managed by Platform Admin → Organizations. */
  logo?: string;
  /** Legacy field, retained for backward compatibility only — not the organization's main logo. */
  receiptLogo?: string;
  currency?: string;
  currencySymbol?: string;
  status: 'active' | 'inactive';
  subscriptionPlan?: string;
  maxBranches?: number;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  _id?: string;
  email: string;
  mobile: string;
  pin?: string;
  name: string;
  role: UserRole;
  /** Dynamic role template assignment (Role document id) */
  roleId?: string | { _id: string; name: string; baseRole: UserRole; isSystem?: boolean } | null;
  /** Display name of the assigned role */
  roleName?: string;
  organizationId?: string;
  branchId?: string;
  permissions: Permission[];
  studentId?: string;
  linkedStudentIds?: string[];
  staffId?: string;
  status: 'active' | 'inactive';
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  createdAt?: string;
  lastLogin?: string;
}

export interface Branch {
  id: string;
  _id?: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  principalName?: string;
  establishedDate: string;
  organizationId: string;
  status: 'active' | 'inactive';
  createdAt: string;
  createdBy: string;
}

export interface Permission {
  module: string;
  actions: ('create' | 'read' | 'update' | 'delete')[];
}

export interface LoginCredentials {
  mobile: string;
  pin: string;
}

export interface Student {
  id: string;
  _id?: string;
  admissionNo: string;
  name: string;
  class: string;
  section: string;
  dateOfBirth: string;
  dateOfAdmission: string;
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string;
  address: string;
  transport: 'school' | 'own' | 'none';
  transportRoute?: string;
  status: 'active' | 'inactive';
  isStaffChild?: boolean;
  createdAt: string;
}

export interface Staff {
  id: string;
  employeeId: string;
  name: string;
  designation: string;
  department: string;
  dateOfJoining: string;
  phone: string;
  email: string;
  address: string;
  salary: number;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface FeeTypeConfig {
  _id: string;
  name: string;
  isCommon: boolean;
  isActive: boolean;
  branchId: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeeStructure {
  id: string;
  title: string;
  feeTypeId: string;
  feeTypeName: string;
  isCommon: boolean;
  classId?: string;
  className?: string;
  amount: number;
  staffDiscountPercent?: number;
  academicYear: string;
  isActive: boolean;
  branchId: string;
  createdAt: string;
}

export interface FeePayment {
  id: string;
  _id?: string;
  receiptNo: string;
  studentId: string;
  studentName: string;
  class: string;
  className?: string;
  feeItems?: Array<{ feeStructureId?: string; title: string; feeType: string; amount: number }>;
  feeType?: string;
  amount?: number;
  totalAmount: number;
  discountAmount?: number;
  discountNote?: string;
  paymentDate: string;
  paymentMethod: 'cash' | 'bank' | 'online';
  status: 'paid' | 'partial' | 'pending' | 'cancelled';
  remarks?: string;
  academicYear?: string;
  feeMonth?: string;
  feeMonths?: string[];
  createdBy: string;
  createdAt: string;
  editHistory?: Array<{
    editedAt: string;
    editedBy: string;
    editedByName: string;
    reason: string;
    previousValues: { studentId?: string; studentName?: string; paymentMethod?: string; paymentDate: string; remarks?: string; academicYear?: string; feeMonth?: string; discountAmount?: number; discountNote?: string };
    newValues: { studentId?: string; studentName?: string; paymentMethod?: string; paymentDate: string; remarks?: string; academicYear?: string; feeMonth?: string; discountAmount?: number; discountNote?: string };
  }>;
  cancellation?: { cancelledAt: string; cancelledBy: string; cancelledByName: string; reason: string };
}

export interface PayrollEntry {
  id: string;
  staffId: string;
  staffName: string;
  month: string;
  year: number;
  basicSalary: number;
  allowances: number;
  deductions: number;
  deductionDescription?: string;
  netSalary: number;
  paymentDate: string;
  paymentMethod: 'cash' | 'bank';
  status: 'paid' | 'pending';
  createdAt: string;
}

export interface Expense {
  id: string;
  voucherNo: string;
  date: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: 'cash' | 'bank';
  approvedBy: string;
  remarks?: string;
  createdAt: string;
}

export interface TextBook {
  id: string;
  bookCode: string;
  title: string;
  subject: string;
  class: string;
  publisher: string;
  price: number;
  quantity: number;
  available: number;
  academicYear: string;
}

export interface BookIssue {
  id: string;
  bookId: string;
  bookTitle: string;
  studentId: string;
  studentName: string;
  issueDate: string;
  returnDate?: string;
  status: 'issued' | 'returned';
}

export interface Class {
  id: string;
  name: string;
  description?: string;
  academicYear: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface Division {
  id: string;
  classId: string;
  className: string;
  name: string;
  capacity: number;
  classTeacherId?: string;
  classTeacherName?: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  description?: string;
  code: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface IncomeCategory {
  id: string;
  name: string;
  description?: string;
  code: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface Department {
  _id: string;
  name: string;
  description?: string;
  code: string;
  headOfDepartment?: string;
  status: 'active' | 'inactive';
  branchId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: string;
  module: string;
  details: string;
  timestamp: string;
  ipAddress?: string;
}

// ── Feature Registry ──

export const ALL_FEATURE_KEYS = [
  'students',
  'staff',
  'academics',
  'exams',
  'lms',
  'attendance',
  'finance',
  'accounting',
  'transport',
  'reports',
  'admissions',
  'calendar',
  'library',
  'hostel',
  'health',
  'inventory',
  'discipline',
  'communication',
  'chat',
  'ai',
] as const;

export type FeatureKey = (typeof ALL_FEATURE_KEYS)[number];

export type FeatureCategory = 'core' | 'learning' | 'finance' | 'operations' | 'engagement';

export interface FeatureRegistryItem {
  key: FeatureKey;
  label: string;
  description: string;
  category?: FeatureCategory;
  modules: string[];
}

// ── Roles & Permissions (RBAC) ──

export type BaseRole = Exclude<UserRole, 'platform_admin'>;

export interface Role {
  _id: string;
  name: string;
  key: string;
  description?: string;
  baseRole: BaseRole;
  permissions: Permission[];
  organizationId?: string | null;
  isSystem: boolean;
  status: 'active' | 'inactive';
  assignedUserCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PermissionModuleDef {
  module: string;
  label: string;
  description?: string;
  category: string;
  feature?: string;
}

export interface RoleRegistry {
  categories: { key: string; label: string }[];
  modules: PermissionModuleDef[];
  baseRoles: { value: BaseRole; label: string; description: string }[];
}
