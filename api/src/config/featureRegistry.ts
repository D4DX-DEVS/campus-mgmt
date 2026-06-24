/**
 * Feature Registry — single source of truth for all toggleable feature modules.
 *
 * Each feature key maps to:
 *  - label / description for UI
 *  - routePrefixes: API route prefixes governed by this feature
 *  - modules: permission-module names that belong to this feature (used for sidebar filtering on frontend)
 */

export const FEATURE_KEYS = [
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
  // ── Operations ──
  'admissions',
  'calendar',
  'library',
  'hostel',
  'health',
  'inventory',
  'discipline',
  // ── Communication & Engagement ──
  'communication',
  'chat',
  'ai',
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

/**
 * Categories group features in the settings UI for a clearer experience.
 * Order here defines the order categories are shown.
 */
export type FeatureCategory = 'core' | 'learning' | 'finance' | 'operations' | 'engagement';

export const FEATURE_CATEGORIES: { key: FeatureCategory; label: string }[] = [
  { key: 'core', label: 'Core Management' },
  { key: 'learning', label: 'Teaching & Learning' },
  { key: 'finance', label: 'Finance & Accounts' },
  { key: 'operations', label: 'Operations' },
  { key: 'engagement', label: 'Communication & Engagement' },
];

export interface FeatureDefinition {
  key: FeatureKey;
  label: string;
  description: string;
  category: FeatureCategory;
  routePrefixes: string[];
  modules: string[];
}

export const FEATURE_REGISTRY: Record<FeatureKey, FeatureDefinition> = {
  students: {
    key: 'students',
    label: 'Student Management',
    description: 'Student records, admissions, profiles and promotions',
    category: 'core',
    routePrefixes: ['/api/students', '/api/promotions'],
    modules: ['students', 'promotions'],
  },
  staff: {
    key: 'staff',
    label: 'Staff Management',
    description: 'Staff information, departments, designations and categories',
    category: 'core',
    routePrefixes: ['/api/staff', '/api/staff-categories', '/api/departments', '/api/designations'],
    modules: ['staff', 'staff_categories', 'departments', 'designations'],
  },
  academics: {
    key: 'academics',
    label: 'Academic Setup',
    description: 'Classes, divisions, subjects, textbooks and academic years',
    category: 'core',
    routePrefixes: ['/api/classes', '/api/divisions', '/api/subjects', '/api/textbooks', '/api/textbook-indents', '/api/academic-years', '/api/timetable-configs', '/api/timetables'],
    modules: ['classes', 'divisions', 'subjects', 'textbooks', 'textbook_indents', 'academic_years', 'timetable', 'timetable_configs'],
  },
  exams: {
    key: 'exams',
    label: 'Exam & Assessment',
    description: 'Exams, mark entry, scores, progress cards',
    category: 'core',
    routePrefixes: ['/api/exams', '/api/marks'],
    modules: ['exams', 'marks'],
  },
  lms: {
    key: 'lms',
    label: 'Learning Management',
    description: 'Content library, chapters, assessments and quizzes',
    category: 'learning',
    routePrefixes: ['/api/lms'],
    modules: ['lms'],
  },
  attendance: {
    key: 'attendance',
    label: 'Attendance',
    description: 'Daily attendance marking, reports and leave requests',
    category: 'core',
    routePrefixes: ['/api/attendance', '/api/leave-requests'],
    modules: ['attendance', 'leave_requests'],
  },
  finance: {
    key: 'finance',
    label: 'Finance',
    description: 'Fee management, payroll, expenses, income and receipt configuration',
    category: 'finance',
    routePrefixes: ['/api/fees', '/api/fee-structures', '/api/fee-type-configs', '/api/payroll', '/api/expenses', '/api/expense-categories', '/api/income-categories', '/api/income', '/api/receipt-configs', '/api/payments', '/api/coupons'],
    modules: ['fees', 'fee_structures', 'fee_type_configs', 'payroll', 'expenses', 'expense_categories', 'income_categories', 'income', 'receipt_configs'],
  },
  accounting: {
    key: 'accounting',
    label: 'Accounting',
    description: 'Day book, ledger, balance sheet and annual reports',
    category: 'finance',
    routePrefixes: ['/api/accounting', '/api/accounts'],
    modules: ['accounting', 'accounts'],
  },
  transport: {
    key: 'transport',
    label: 'Transport',
    description: 'Transport routes and stop management',
    category: 'operations',
    routePrefixes: ['/api/transport-routes'],
    modules: ['transport_routes'],
  },
  reports: {
    key: 'reports',
    label: 'Reports & Analytics',
    description: 'Fee reports, transport reports and analytics',
    category: 'finance',
    routePrefixes: ['/api/reports'],
    modules: ['reports'],
  },
  // ── Operations ──────────────────────────────────────────────────────────
  admissions: {
    key: 'admissions',
    label: 'Admissions & Forms',
    description: 'Admission enquiries, custom public forms and lead pipeline',
    category: 'operations',
    routePrefixes: ['/api/admissions', '/api/forms'],
    modules: ['admissions'],
  },
  calendar: {
    key: 'calendar',
    label: 'Academic Calendar',
    description: 'Events, holidays and academic calendar management',
    category: 'operations',
    routePrefixes: ['/api/calendar'],
    modules: ['calendar'],
  },
  library: {
    key: 'library',
    label: 'Library',
    description: 'Book catalogue, issue/return and reading history',
    category: 'operations',
    routePrefixes: ['/api/library'],
    modules: ['library'],
  },
  hostel: {
    key: 'hostel',
    label: 'Hostel',
    description: 'Hostel rooms, allocations and occupancy tracking',
    category: 'operations',
    routePrefixes: ['/api/hostel'],
    modules: ['hostel'],
  },
  health: {
    key: 'health',
    label: 'Health Records',
    description: 'Student health records and medical incidents',
    category: 'operations',
    routePrefixes: ['/api/health'],
    modules: ['health'],
  },
  inventory: {
    key: 'inventory',
    label: 'Inventory & Assets',
    description: 'Inventory items, stock and asset management',
    category: 'operations',
    routePrefixes: ['/api/inventory'],
    modules: ['inventory'],
  },
  discipline: {
    key: 'discipline',
    label: 'Discipline',
    description: 'Discipline records and incident resolution',
    category: 'operations',
    routePrefixes: ['/api/discipline'],
    modules: ['discipline'],
  },
  // ── Communication & Engagement ──────────────────────────────────────────
  communication: {
    key: 'communication',
    label: 'Communication',
    description: 'Email and WhatsApp notifications to parents and staff',
    category: 'engagement',
    routePrefixes: ['/api/communication'],
    modules: ['communication'],
  },
  chat: {
    key: 'chat',
    label: 'Internal Messaging',
    description: 'Internal 1:1 and group chat between staff, parents and students',
    category: 'engagement',
    routePrefixes: ['/api/chat'],
    modules: ['chat'],
  },
  ai: {
    key: 'ai',
    label: 'AI Assistant',
    description: 'AI-powered drafting, question generation, analytics and insights across modules',
    category: 'engagement',
    routePrefixes: ['/api/ai'],
    modules: ['ai'],
  },
};

/**
 * Build a lookup: route prefix → feature key.
 * Used by the featureAccess middleware to quickly resolve which feature a request belongs to.
 */
export const ROUTE_TO_FEATURE: Map<string, FeatureKey> = new Map();
for (const def of Object.values(FEATURE_REGISTRY)) {
  for (const prefix of def.routePrefixes) {
    ROUTE_TO_FEATURE.set(prefix, def.key);
  }
}

/**
 * Build a lookup: module name → feature key.
 * Used by the frontend to map menu items to feature keys.
 */
export const MODULE_TO_FEATURE: Map<string, FeatureKey> = new Map();
for (const def of Object.values(FEATURE_REGISTRY)) {
  for (const mod of def.modules) {
    MODULE_TO_FEATURE.set(mod, def.key);
  }
}
