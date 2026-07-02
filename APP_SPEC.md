# Campus Management — Mobile App Specification

> **Audience:** Mobile app team building the iOS/Android companion app for the **Campus Management** (a.k.a. d4mediaCampus / CampusWise) school-management platform.
>
> This document captures every backend capability, role, workflow and screen needed to deliver an end-to-end mobile experience. Keep it bookmarked — it is the source of truth for what the platform exposes today.

---

## 1. Product Overview

**Campus Management** is a multi-tenant, multi-branch SaaS for K-12 schools and educational organizations. It covers the full lifecycle of running a campus — from admissions and academics to finance, communication, transport, hostel, library, LMS and a public school website with online fee payments.

### High-level surfaces in the codebase

| Surface | Stack | Purpose |
|---|---|---|
| **`api/`** | Node.js + Express + MongoDB (Mongoose) | The single REST backend powering everything. JWT-based auth. Multi-tenant by `organizationId` + `branchId`. |
| **`front/`** | Vite + React + TypeScript + Tailwind + shadcn/ui | The web admin / staff / teacher / student / parent portal (single SPA, role-aware). |
| **`web/`** | Next.js 14 (App Router) | The multi-tenant **public** school website (host → org via DomainMapping) — also handles public online fee payments. |
| **`shared/`** | TS package | Shared Mongoose models used by `api/` and `web/`. |

The **mobile app being scoped here is a companion to `front/`** — it will replace/augment the web portals for Students, Parents, Teachers, Staff and (optionally) Admins via the same REST API.

### Multi-tenancy model

```
PlatformAdmin
   └── Organization (a school group / brand)
          └── Branch (a campus — has its own students, staff, fees, etc.)
                 ├── Students
                 ├── Staff (Teacher, Accountant, etc.)
                 └── Configurations (classes, divisions, subjects, fees, …)
```

- A **User account** belongs to ONE *home* organization but can have additional **`OrgMembership`** records granting access to other organizations (multi-org login + "Switch Organization" flow).
- **Branch-scoping**: every operational document (Student, FeePayment, Attendance, …) is tagged with both `organizationId` and `branchId`. The API enforces isolation: a branch user can NEVER read another branch's data.
- `org_admin` users can switch between branches in their org via a "Selected Branch" header (`selected_branch_id` in localStorage → injected as `?branchId=` query param).

---

## 2. Authentication & Identity

### Login (`POST /api/auth/login`)

Body:
```json
{ "mobile": "9876543210", "pin": "1234" }
```

**Login is mobile-number + 4–6-digit PIN based** (not email/password). PINs are bcrypt-hashed at rest. Legacy data may contain mobile numbers with country codes — the server tries an exact match first, then a suffix regex match, so the app can accept input either way.

Successful response (`data` field):
```json
{
  "token": "<JWT>",
  "user": {
    "id": "...",
    "name": "...",
    "email": "...",
    "mobile": "...",
    "role": "student" | "parent" | "teacher" | "staff" | "accountant" | "branch_admin" | "org_admin" | "platform_admin",
    "roleId": "...",             // dynamic role doc id
    "roleName": "Vice Principal", // human-readable
    "organizationId": "...",
    "branchId": "...",
    "studentId": "...",          // for role=student
    "permissions": [ { "module": "fees", "actions": ["create","read","update","delete"] } ],
    "status": "active",
    "lastLogin": "..."
  },
  "organizations": [             // every org the account can access
    { "organizationId": "...", "name": "...", "code": "...", "logo": "...", "role": "org_admin", "isHome": true }
  ]
}
```

JWT lifetime is configurable (default **7 days**). Refresh = re-login (no refresh-token endpoint).

### Platform admin login

`POST /api/auth/admin-login` — same shape, but only accepts users with `role: 'platform_admin'`. Use only on an internal/admin build of the app (or hide behind a settings toggle).

### Account states & gates

The login endpoint rejects with a clear message if any of:
- mobile/PIN mismatch → "Incorrect mobile number or PIN."
- `status !== 'active'` → "Account is inactive."
- `approvalStatus === 'pending'` → "Your account is pending approval."
- `approvalStatus === 'rejected'` → "Your account access has been rejected."

### Other auth endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/auth/profile` | Refresh the current user from the token. Use on app cold-start to validate token + reload permissions. |
| `PUT /api/auth/change-pin` | Body `{ currentPin, newPin }`. |
| `POST /api/auth/logout` | Server-side activity log only — the client still needs to clear the token. |
| `GET /api/auth/organizations` | List orgs the account can access. |
| `POST /api/auth/switch-org` | `{ organizationId }` → returns a NEW token bound to that org context. App must replace the stored token and re-bootstrap. |

### Authorization model

Every authenticated request:
1. Bearer JWT in `Authorization` header.
2. Server resolves the effective `role`, `permissions`, `organizationId`, `branchId` based on the active org (home org **or** active OrgMembership).
3. **Org isolation**: any `organizationId` in body/query/params that doesn't match the active org → `403`.
4. **Branch isolation** (for non-org-admin roles): any `branchId` not matching the user's branch → `403`.

### Roles (the eight base roles)

| Role | Scope | Bypasses module permissions? |
|---|---|---|
| `platform_admin` | Entire platform — all orgs | ✅ |
| `org_admin` | Whole organization, all branches | ✅ |
| `branch_admin` | One branch — all modules | ✅ |
| `accountant` | One branch — finance + read on students/staff | ❌ — uses `permissions[]` |
| `teacher` | One branch — academics for assigned classes | ❌ |
| `staff` | One branch — depends on module permissions | ❌ |
| `student` | One student profile (their own record) | ❌ — portal-only |
| `parent` | Linked children only | ❌ — portal-only |

### Custom roles & dynamic permissions

Beyond the base 8 roles, the platform supports **dynamic role documents** seeded as `DEFAULT_ROLES` (`api/src/config/defaultRoles.ts`):

- Principal / School Head, Branch Administrator, Vice Principal, Accountant, Teacher, Front Office, HR Manager, Exam Coordinator, Librarian, Transport Manager, Hostel Warden, Health Officer, Store Keeper, Student, Parent.
- Org admins can clone any system role into a **custom org-scoped role** and edit its module permissions.
- The user's effective `permissions[]` (module + actions) is what the app must use to **decide which menus / screens to show**.

### Permission shape

```ts
type Permission = {
  module: string;                                  // e.g. 'fees', 'attendance', 'lms'
  actions: ('create' | 'read' | 'update' | 'delete')[];
};
```

### Modules used in `permissions[]`

`students`, `staff`, `fees`, `payroll`, `expenses`, `income`, `accounting`, `textbooks`, `reports`, `classes`, `divisions`, `subjects`, `exams`, `marks`, `attendance`, `leave_requests`, `homework`, `timetable`, `lms`, `chat`, `communication`, `admissions`, `calendar`, `hostel`, `health`, `inventory`, `discipline`, `library`, `transport_routes`, `departments`, `designations`, `promotions`, `activity_logs`, `ai`.

> Note: `org_admin` and `branch_admin` bypass module checks. For all other roles the app MUST hide a feature when the user lacks the required `(module, action)` permission.

---

## 3. Suggested App Personas & Top-level Flow

Because the same API powers many roles, design the app as **role-aware** with a single login. After login, route the user to the right "home tab" based on `role`:

| Role | Suggested home tab |
|---|---|
| `student` | **My Academic** (attendance / marks / homework / fees / LMS / timetable) |
| `parent` | **My Children** (child picker → child dashboard) |
| `teacher` | **Today** (timetable + classes to mark attendance + homework + LMS) |
| `accountant` | **Finance** (fees, expenses, payroll, daybook) |
| `branch_admin` / `org_admin` | **Dashboard** (KPIs, recent activity, quick links) |

Always show: **Announcements / What's New**, **Chat / Messages**, **Profile**, **Switch organization** (if `organizations.length > 1`), **Change PIN**, **Logout**.

---

## 4. Module-by-Module Feature Inventory

The platform has ~30 functional modules. Below, each subsection lists: what the module is, primary endpoints, and what the mobile app should expose for the relevant personas.

### 4.1 Organization & Branch (admin only)
- `GET/POST/PUT/DELETE /api/organizations`, `GET /api/organizations/my-organization`
- `GET/POST/PUT /api/branches` (with `?branchId=` filter)
- **Mobile**: settings screen showing current org name/logo, active branch, branch switcher (org_admin only). For platform_admin, an "Organizations" list screen.

### 4.2 Users, Roles & Permissions (admin only)
- `GET /api/users`, `POST /api/auth/register`, `PUT /api/users/:id`, `DELETE /api/users/:id`
- `GET/POST/PUT/DELETE /api/roles` — manage custom roles.
- **Mobile**: User Access screen — list users, approve pending users (`approvalStatus === 'pending'`), invite new users, reset PIN. Roles management can be web-only if mobile scope is tight.

### 4.3 Students (`/api/students`)
Fields (see `Student` model — `api/src/models/Student.ts`):

```
admissionNo, name, classId, class, section, dateOfBirth, dateOfAdmission,
fatherName/Phone/Email/JobCompany, motherName/Phone/Email/JobCompany,
guardianName/Phone/Email (legacy), gender, address,
transport: 'school'|'own'|'none', transportRoute, transportHistory[],
status: 'active'|'inactive'|'suspended'|'tc_issued',
tcIssued, tcNumber, tcDate, tcReason,
suspensionDate, suspensionReason, suspensionEndDate,
isStaffChild, lastPromotedAt, lastPromotedYear, promotionHistory[],
branchId, organizationId,
transferredFromBranchId, transferredToBranchId, transferredFromAdmissionNo
```

Endpoints:
- `GET /api/students` — paginated, filter by `class`, `section`, `status`, `transport`, `gender`, search.
- `GET /api/students/:id`
- `POST /api/students`, `PUT /api/students/:id`, `DELETE /api/students/:id`
- `GET /api/students/stats/overview` — totals + breakdowns.
- `GET /api/students/next-admission-no?classId=…&divisionName=…` — autoincremented next admission no.
- `POST /api/students/:id/transfer` — issue TC (internal or external transfer).
- `POST /api/students/:id/suspend` / `POST /api/students/:id/revoke-suspension`
- `POST /api/promotions/bulk` — bulk-promote / detain / issue TC across an academic year.

**Mobile**:
- Admin/teacher screens: searchable student list, profile card (parents, contacts, transport), TC dialog, suspend/revoke.
- Student persona: `GET /api/student-portal/my-profile` for the student's own record.
- Parent persona: `GET /api/parent-portal/children` then `GET /api/parent-portal/child/:id/profile`.

### 4.4 Staff (`/api/staff`)
`employeeId, name, category, designation, department, dateOfJoining, phone, email, address, salary, salaryHistory[], documents[], status, separation*`.

Endpoints:
- `GET/POST/PUT/DELETE /api/staff`
- `GET /api/staff/:id` (profile w/ docs, salary history)
- Increment salary, upload documents, mark separation (terminated/resigned).
- Supporting: `/api/departments`, `/api/designations`, `/api/staff-categories`.

**Mobile**: Staff directory (search), staff profile with documents, "My profile" for teacher/staff persona.

### 4.5 Academic Setup
- **Classes** `/api/classes` — `name, description, academicYear, status`.
- **Divisions (Sections)** `/api/divisions` — `classId, name, capacity, classTeacherId/Name`.
- **Subjects** `/api/subjects` — `name, code, classIds[], maxMark, passMark, isOptional`.
- **Academic Years** `/api/academic-years` — `name, startDate, endDate, isCurrent`.
- **Teacher Allocations** `/api/teacher-allocations` — which teacher teaches which class/subject.

### 4.6 Attendance (`/api/attendance`)
- One **Attendance document per (class, section, date, branch)**, containing a `records[]` array of `{ studentId, status: 'present'|'absent'|'late'|'half_day' }`.
- Endpoints: list, get-by-date, mark/upsert, edit, generate report.

**Mobile (teacher persona)**:
- "Mark Attendance" screen — pick class+section+date → see roster → tap present/absent for each → submit.
- Report screen — pivot by day or by student.

**Mobile (student persona)**:
- `GET /api/student-portal/my-attendance?month=&year=` → returns `daily[]` + `summary { total, present, absent, late, halfDay }`.

**Mobile (parent persona)**: `GET /api/parent-portal/child/:id/attendance`.

### 4.7 Exams, Marks & Progress Card
- **Exams** `/api/exams` — `name, academicYear, examType, startDate, endDate, status`.
- **Marks** `/api/marks` — a **MarkSheet** = `{ examId, subjectId, classId, divisionId, academicYear, maxMark, passMark, entries: [{ studentId, mark, grade, remarks }], isFinalized }`.
- **Progress Card** UI aggregates marks across exams + subjects.

**Mobile**:
- Teacher: list exams → choose subject+class → enter marks → finalize.
- Student: `GET /api/student-portal/my-marks` → returns grouped-by-exam payload with subjects, total, totalMax, grade.
- Parent: `GET /api/parent-portal/child/:id/marks`.
- Progress card PDF can be fetched as a server-rendered URL (web-side).

### 4.8 Homework (`/api/homework`)
Fields: `classId, divisionId, subjectId, subjectName, date, dueDate, title, description, attachmentUrl, assignedBy`.

**Mobile**:
- Teacher: list homework, post new homework (with file attachment), edit/delete.
- Student/Parent: "My Homework" list filtered by class/division/dueDate.

### 4.9 Timetable
- **Timetable Configs** `/api/timetable-configs` — period definitions (number of periods, period times, days, etc.).
- **Timetable** `/api/timetables` — cells = `{ day, periodIndex, subjectId, teacherId, classId, divisionId }`.
- "My Timetable" (student) and "Teacher Timetable" (teacher) views are read-only filters.

**Mobile**:
- Student: `GET /api/timetables?classId=&divisionId=` → weekly grid.
- Teacher: `GET /api/timetables?teacherId=` → weekly schedule.

### 4.10 LMS (Learning Management — `/api/lms`)
Hierarchy:
- **Chapter** — `subjectId, classId, name, chapterNumber, description, status`.
- **LessonContent** — files uploaded to DigitalOcean Spaces (`doSpacesService`). Types include video, audio, image, document, link.
- **ClassContentAssignment** — schedule when a chapter/content is released to a class.
- **ContentProgress** — student × content, completion %.
- **LmsAssessment** — quizzes / assignments / online exams. Question types: `mcq`, `true_false`, `short_answer`, `long_answer`, `fill_blank`. Settings: shuffle questions/options, show results immediately/after due date/manually, allow retake, max retakes.
- **QuestionPool** — reusable question bank.
- **StudentSubmission** — attempt records for assessments.

**Mobile (teacher / admin)**: manage chapters, upload content, schedule release, build assessments (potentially web-only if complex), view submissions and progress.

**Mobile (student)**:
- "My Learning" — list of chapters/content released to my class.
- Tap content → render video/audio/PDF/image; mark progress on completion.
- "Attempt Quiz" — render questions, timer (if `duration`), submit answers, show results based on `settings.showResults`.

### 4.11 Fees (the most commercially important module)
Models:
- **FeeTypeConfig** `/api/fee-type-configs` — named fee categories (Tuition, Transport, Exam, …) — `isCommon`, `isActive`.
- **FeeStructure** `/api/fee-structures` — `{ title, feeTypeId, feeTypeName, isCommon, classId, className, amount, academicYear, isActive, staffDiscountPercent, transportDistanceGroup }`.
- **FeePayment** `/api/fees` — receipts. Fields:
  - `receiptNo` (auto), `studentId`, `classId`, `feeItems[]` (each line = `{ feeStructureId, title, feeType, amount }`), `totalAmount`, `discountAmount`, `discountNote`, `paymentDate`, `paymentMethod: 'cash'|'bank'|'online'`, `status: 'paid'|'partial'|'pending'|'cancelled'`, `academicYear`, `feeMonth`, `feeMonths[]`, `editHistory[]`, `cancellation`.
- **Coupons** `/api/coupons` — discount codes for online fee payments.
- **ReceiptConfig** `/api/receipt-configs` — branch-level receipt header/footer/logo/signature.

Endpoints:
- `GET /api/fees` — list payments, paginated + filtered.
- `POST /api/fees` — record a new payment (cash/bank).
- `PUT /api/fees/:id` — edit payment (server records `editHistory`).
- `POST /api/fees/:id/cancel` — cancel with reason.
- `GET /api/fees/:id/receipt-pdf` (or similar) — printable receipt.
- `GET /api/fees/dues` / `/api/reports/fee-dues` — outstanding dues per student.

**Online payments** (`/api/payments` + `/api/public/pay/*`):
- Each Organization has `paymentGateway: { provider: 'razorpay'|'stripe', enabled, publicPaymentsEnabled, keyId, keySecret (encrypted), webhookSecret, … }`.
- Flow:
  1. Pick student + select `feeStructureIds[]` (+ optional `couponCode`, `feeMonth`).
  2. Server creates a `PaymentOrder` draft, validates eligibility (no duplicates, structure applies to class, coupon valid).
  3. App calls `POST /api/payments/order` → returns gateway order id + key for the SDK.
  4. App opens Razorpay/Stripe SDK with that order.
  5. Server verifies via webhook (`POST /api/payments/webhook` — raw body) AND optional client signature endpoint.
  6. Server records a `FeePayment` and (if configured) sends receipt by email + WhatsApp.

**Mobile (accountant)**: full fee module — record cash/bank payments, view dues, cancel, edit (with reason), generate receipt PDF.

**Mobile (student / parent)**:
- `GET /api/student-portal/my-fees` / `GET /api/parent-portal/child/:id/fees` → returns `payments[]`, `feeStructures[]` (current AY), and `summary { totalDue, totalPaid, balance }`.
- Tap a structure (or multiple) → "Pay Now" → opens Razorpay/Stripe SDK using `/api/payments/order` (use the same logic as the public site at `web/`).
- After success, refresh the list.

### 4.12 Payroll, Expenses, Income, Accounting (Accountant persona)
- **Payroll** `/api/payroll` — monthly entries per staff `{ basicSalary, allowances, deductions, netSalary, paymentMethod, status }`.
- **Expenses** `/api/expenses` + categories `/api/expense-categories`.
- **Income** `/api/income` + categories `/api/income-categories`.
- **Accounting** `/api/accounting` — Day Book, Ledger, Fee Details, Balance Sheet, Annual Report, Discount Report.
- **Opening Balance** `/api/opening-balance`.

**Mobile**: dedicated Finance tab for accountants. Capture receipts/expenses on the go, see today's daybook, monthly summaries.

### 4.13 Textbooks & Textbook Indents
- **TextBook** `/api/textbooks` — inventory of school textbooks per class/subject.
- **TextbookIndent** `/api/textbook-indents` — record of books issued to a student with quantity, price, paymentStatus.
- **Mobile**: list inventory, issue books to student (with payment), record returns.

### 4.14 Library (`/api/library`)
- **LibraryBook** — catalogue (title, author, isbn, category, totalCopies, availableCopies, …).
- **BookIssue** — issue/return records (per `borrowerType: student|staff`, `borrowerId`, `issueDate`, `dueDate`, `returnDate`, `status`).
- **Mobile (librarian)**: scan barcode → issue/return; per-student history.
- **Mobile (student)**: `GET /api/student-portal/my-books` — issued + returned + overdue counts.
- **Mobile (parent)**: `GET /api/parent-portal/child/:id/books`.

### 4.15 Transport
- **TransportRoute** — `routeName, routeCode, classFees[], useDistanceGroups, vehicles[], stops[]`.
- **Mobile**: route list, vehicle/driver details, optional map view of stops if `lat/lng` provided.
- (Student transport assignment lives on the Student record under `transport` + `transportRoute`.)

### 4.16 Hostel (`/api/hostel`)
- Rooms, allocations, occupancy, residents.
- **Mobile**: warden screen — list rooms, assign students, mark vacancy.

### 4.17 Health Records (`/api/health`)
- Per-student health incidents/medications.
- **Mobile**: nurse/health officer screen.

### 4.18 Inventory & Assets (`/api/inventory`)
- Stock items, categories, issue/return.

### 4.19 Discipline (`/api/discipline`)
- Per-student discipline log (incident, action taken, follow-up).

### 4.20 Admissions / Forms (`/api/admissions`, `/api/forms`)
- **Admission** pipeline: `enquiry → application → interview → offered → admitted → rejected → withdrawn`. Source: `walk_in | website | referral | phone | social | other`.
- **Forms** — generic form builder (also used for website enquiry forms). `FormResponse` stores submissions.
- **Mobile (front office)**: capture new enquiry, update status, schedule follow-ups, convert admitted enquiry → Student.

### 4.21 Leave Requests
- **Student leave** `/api/leave-requests` — student/parent submits → class teacher/principal approves.
- **Staff leave** `/api/staff-leave-requests` — staff submits → manager/HR approves.
- States: `pending | approved | rejected`.
- **Mobile**: "My Leave" (apply) for student/staff; "Approvals" inbox for approvers.

### 4.22 Communication (`/api/communication`)
- Sends Email and/or WhatsApp through configured providers (Nodemailer SMTP + WhatsApp Business API).
- Endpoints: `POST /api/communication/email`, `POST /api/communication/whatsapp`, `GET /api/communication/log`, `GET /api/communication/config` (which channels are enabled).
- **Mobile**: compose email/WA from a student/parent profile; view delivery log.

### 4.23 Announcements (`/api/announcements`)
- Targeted notices: `targetScope: 'organization' | 'branch' | 'class' | 'division' | 'student'`; `targetRoles: 'students'|'teachers'|'staff'|'all'`; `priority: low|normal|high|urgent`; `type: general|academic|event|emergency`; optional `attachmentUrl` and `expiresAt`.
- Per-user **`readBy[]`** marks read state.
- **Mobile**: announcement feed on the home tab, bell badge with unread count; mark-as-read on open. Compose flow for staff with the create permission.

### 4.24 Chat / Messages (`/api/chat`)
- **Directory**: `GET /api/chat/directory?search=` — users I can DM (parents/students can only message staff; staff scoped to their branch / org as applicable).
- **Conversations**: create 1:1 or group, list, fetch messages, send message.
- **Mobile**: 1:1 + group messaging, push notifications on new message (server doesn't include push out-of-the-box — see §6).

### 4.25 Calendar (Academic) `/api/calendar`
- Events: holidays, exams, ptm, sports, custom.
- **Mobile**: month grid, event detail, push reminder option.

### 4.26 What's New / Platform Updates (`/api/platform-updates`)
- Release notes / changelog visible to admins.
- **Mobile**: "What's New" screen in settings (admins only).

### 4.27 Help (`/api/help`)
- Help center: categories + articles. **Mobile**: in-app Help/FAQ.

### 4.28 AI Studio (`/api/ai`)
- Wraps Google Gemini (`@google/generative-ai`). Provides:
  - "Copilot Agent" — natural-language queries over the school data (intents in `analyticsIntents.ts`).
  - Content generation helpers for the maker tools (certificates, letters, posters).
- Usage logged in `AiUsageLog`.
- **Mobile**: optional "Ask Campus" chat → posts user prompt + structured context to `/api/ai/...` and streams back the response. Phase-2 feature.

### 4.29 Reports (`/api/reports`)
- Fee Dues, Transport Report, and module-specific reports (attendance, exam, payroll).
- **Mobile**: simple "Reports" tab for admins/accountants showing the top 4–5 reports with filterable date ranges and a "Download PDF/CSV" action (server returns a downloadable URL or a file blob).

### 4.30 Website & Public Payments (`web/` Next.js)
- The Next.js site (`web/`) is **not** part of the mobile app's surface, but the mobile app's "online fee payment" flow MUST be wire-compatible with the public payment endpoints (`/api/public/pay/*`) so anonymous parents can pay without logging in if needed.

### 4.31 Activity Log (`/api/activity-logs`)
- Audit trail of every meaningful action (LOGIN, CREATE/UPDATE/DELETE on each module).
- **Mobile (admin)**: activity feed filtered by user/module/date.

### 4.32 Domain Management (`/api/domains`)
- Maps custom hostnames → organizations for the public site. Mobile app does **not** need this; the API uses Netlify DNS integration for provisioning.

### 4.33 Makers / Design Studio (web-only)
- Certificate maker, ID card maker, letter generator, poster, progress report, notice board, photo frame.
- These are heavy editor UIs — keep them web-only and just deep-link from the app if needed.

---

## 5. Detailed Persona → Screens Mapping

### 5.1 Student app (the largest portal cohort)

Home tabs / drawer:

1. **Home / Today**
   - Today's timetable
   - Pending homework (count + list)
   - Recent announcements
   - Quick links: My Attendance, My Marks, My Fees, My Library Books
2. **Academics**
   - My Attendance (`GET /api/student-portal/my-attendance`)
   - My Marks (`GET /api/student-portal/my-marks`) — grouped by exam
   - My Homework (filter homework by my class/division)
   - My Timetable (weekly grid)
   - Progress Card (PDF link)
3. **LMS / My Learning**
   - Chapters by subject → released content
   - Open quiz attempts (`AttemptQuiz` flow)
4. **Fees**
   - Outstanding dues + payment history (`GET /api/student-portal/my-fees`)
   - **Pay Now** button → Razorpay/Stripe SDK via `/api/payments/order`
5. **Library**
   - My Books (`GET /api/student-portal/my-books`)
6. **Leave**
   - Apply for leave / see status
7. **Messages**
   - Chat with teachers/staff (`/api/chat/*`)
8. **Announcements**
   - Feed
9. **Profile**
   - My profile (read), Change PIN, Logout

### 5.2 Parent app

Top-level: **Child picker** (`GET /api/parent-portal/children`) → all subsequent screens reflect the selected child.

For each child:
- Profile (`/child/:id/profile`)
- Attendance (`/child/:id/attendance?month=&year=`)
- Marks (`/child/:id/marks`)
- Fees (`/child/:id/fees`) — pay using `/api/payments/order`
- Books (`/child/:id/books`)
- Homework (filter by child's class/division)
- Announcements relevant to that child's branch/class
- Messages with the child's teachers

Also: settings (change PIN, switch org, logout).

### 5.3 Teacher app

1. **Today**
   - My schedule for today (next period, room, subject, class)
   - Quick action: "Mark Attendance for Period N"
2. **My Classes** — list of allocated classes/sections
   - For each class: roster, attendance history, marks entry, homework list
3. **Homework** — create, list, attach files, view submissions (LMS)
4. **LMS**
   - Manage chapters & content for my subjects
   - Build assessments (or hand off to web)
   - View submissions, grade short/long-answer questions
   - Progress dashboard
5. **My Leave** (apply, see status)
6. **Announcements** — view + create (if permitted)
7. **Messages**
8. **Profile**

### 5.4 Accountant app

1. **Dashboard** — today's collection, dues, expense vs income
2. **Fees**
   - List students → record payment (cash/bank/online)
   - Multi-line `feeItems`, multi-month `feeMonths[]`, optional `discountAmount/Note`
   - Edit payment (must supply reason — stored in `editHistory[]`)
   - Cancel payment with reason
   - Generate / share receipt PDF
3. **Payroll** — generate monthly payroll for staff
4. **Expenses** — add expense with category, payment method
5. **Income** — record other income
6. **Accounting** — day book, ledger, balance sheet, discount report
7. **Reports** — fee dues, transport, etc.

### 5.5 Branch admin / Org admin app

Reuse all of the above plus:
- **People** — Students, Staff
- **Academic Setup** — Classes, Divisions, Subjects, Academic Years, Teacher Allocations
- **Operations** — Admissions, Forms, Hostel, Health, Inventory, Discipline, Library, Communication
- **Settings** — Branch settings, fee types/structures, role/permission management (lite mobile view), branding (logo/colors), receipt config
- **Reports & Activity Log**

> Pragmatic recommendation: build the **Student + Parent + Teacher** experiences first; admin/accountant flows are heavier and can ship in v2 or stay on the web app.

---

## 6. Cross-cutting App Concerns

### 6.1 API base URL & environments

- Configure `API_BASE_URL` per environment (dev/staging/prod). Production URL is the one Railway / production deploys to (held in `front/.env` as `VITE_API_URL`).
- The mobile app should expose a hidden settings switch in dev/QA builds to override the URL.

### 6.2 Standard response envelope

Every endpoint returns:
```json
{
  "success": true,
  "message": "Human-readable message",
  "data": { /* payload */ },
  "pagination": { "page": 1, "limit": 20, "total": 134, "pages": 7 },
  "errors": [ { "field": "mobile", "message": "Required" } ]
}
```

`401` responses indicate the token is invalid/expired — the app must log the user out and route to login. The web client uses this exact rule.

### 6.3 Pagination & filtering

List endpoints accept:
- `page`, `limit` (limit `0` often disables pagination on small lists)
- `search` (case-insensitive regex over name-like fields)
- `sortBy`, `sortOrder: 'asc'|'desc'`
- Module-specific filters (see model section).

### 6.4 Branch context header

For `org_admin` users with a selected branch, the web client appends `?branchId=<id>` to every request. Mobile should:
- Persist `selectedBranchId` in secure storage.
- Inject it via an HTTP interceptor exactly like `front/src/lib/api.ts:35` does.

### 6.5 File uploads

- `POST /api/upload` is generic image/file upload returning a URL.
- LMS content uploads (`/api/lms/...`) accept multipart (`multer` memory storage, 50 MB limit, allowed types: jpeg/jpg/png/gif/webp/svg/pdf/doc/docx/ppt/pptx/xls/xlsx/mp4/webm/ogg/mp3/wav). Files are stored in DigitalOcean Spaces.

### 6.6 Push notifications

The backend currently does **NOT** ship FCM/APNs push. The app should:
1. Capture a device token (FCM/APNs) on login.
2. POST it to a new endpoint (to be added — e.g. `POST /api/users/me/devices`) — coordinate with the backend team to add this table.
3. Subscribe to topics like `org:<orgId>:announcements`, `user:<userId>:chat`, `student:<studentId>:attendance`.
4. The backend should fan out pushes when an `Announcement` is created, a chat message is sent, attendance/marks are published, etc. **This is net-new work.** Plan it explicitly.

### 6.7 Offline & caching strategy

- Cache static-ish read calls (students, staff, classes) with short TTLs.
- Cache the user profile + permissions on disk for instant cold-start; refresh via `GET /api/auth/profile` in the background.
- Fee receipts, marks, attendance summaries are good candidates for "stale-while-revalidate".
- Writes (mark attendance, post homework, record payment) should be online-only — never queue financial writes locally.

### 6.8 Branding / Theming

- Each organization has theme tokens on the Organization document: `primaryColor, secondaryColor, accentColor, bgColor, textColor, themePreset (1-4), fontFamily, logo, sidebarLogo, receiptLogo, favicon, tagline, metaDescription, ogImage, socialLinks`.
- The app should fetch the org branding (`GET /api/organizations/my-organization`) on login and re-skin the app accordingly (logo on the splash/login screen, primary color on buttons/header).

### 6.9 Currency & localization

- Currency is per-org (`Organization.currency`, default `BHD`; `currencySymbol`, default `BD`). Branches can override.
- Use Intl number formatting; show the symbol with the configured currency code.
- Most strings are English-only in the codebase today.

### 6.10 Rate limits

- Global: 500 req per 15 min in production (5000 in dev).
- Auth endpoints: 30 attempts per 15 min per IP. Show the friendly "Too many login attempts" message verbatim.

### 6.11 Security

- All endpoints under `/api/*` require Bearer JWT except public ones (`/api/auth/login`, `/api/auth/admin-login`, `/api/public/*`, `/api/health`, `/api/payments/webhook`, and unauthenticated form submissions on the public site).
- The server enforces org and branch isolation; the app can trust 403s but should also gate UI based on `role` + `permissions[]`.
- Never log PINs. Never store the raw PIN — only send it on login/change-pin.

### 6.12 Activity log

Most write operations are recorded server-side in `ActivityLog`. The app doesn't need to do anything; admins can review via `GET /api/activity-logs`.

---

## 7. Data Model Quick Reference

> Source of truth: `api/src/models/*` and `api/src/types/index.ts`.

| Collection | Key shape |
|---|---|
| `User` | `{ email, mobile (unique), pin (bcrypt), name, role, roleId, permissions[], organizationId, branchId, studentId, linkedStudentIds[], status, approvalStatus, staffId, lastLogin }` |
| `Role` | `{ name, key, baseRole, permissions[], organizationId|null, isSystem, status }` |
| `OrgMembership` | grants a user access to a non-home org with a role |
| `Organization` | full org doc (branding, payment gateway, currency, etc. — see §6.8) |
| `Branch` | branch-level overrides on org defaults |
| `Student` | see §4.3 |
| `Staff` | see §4.4 |
| `Class` / `Division` / `Subject` / `AcademicYear` | academic setup |
| `Attendance` | one doc per class+section+date, with `records[]` |
| `Exam` / `MarkSheet` | exam + per-subject marks |
| `Homework` | per-class assignments |
| `Timetable` / `TimetableConfig` | weekly schedule |
| `Chapter` / `LessonContent` / `LmsAssessment` / `StudentSubmission` / `QuestionPool` / `ClassContentAssignment` / `ContentProgress` | LMS |
| `FeeTypeConfig` / `FeeStructure` / `FeePayment` / `Coupon` / `PaymentOrder` / `ReceiptConfig` | Fees + online pay |
| `Payroll` / `Expense` / `Income` / `Account` / `AccountTransaction` / `OpeningBalance` / `ExpenseCategory` / `IncomeCategory` | Finance |
| `TextBook` / `TextbookIndent` | Textbooks |
| `LibraryBook` / `BookIssue` | Library |
| `TransportRoute` | Transport |
| `Hostel` / `Health` / `Inventory` / `Discipline` | Operations |
| `Admission` / `Form` / `FormResponse` | Admissions & forms |
| `LeaveRequest` / `StaffLeaveRequest` | Leaves |
| `Announcement` | Notifications/announcements |
| `Conversation` / `ChatMessage` | Chat |
| `MessageLog` | email/WA delivery log |
| `CalendarEvent` | Academic calendar |
| `PlatformUpdate` | Changelog |
| `HelpCategory` / `HelpArticle` | Help center |
| `ActivityLog` | Audit log |
| `AiUsageLog` | AI usage |
| `DomainMapping` / `WebsiteContent` / `WebsiteSections` / `WebsitePage` | Public site |
| `ContactMessage` | Public contact form submissions |

---

## 8. Endpoint Cheat Sheet (read this when wiring services)

Auth: `POST /api/auth/login`, `POST /api/auth/admin-login`, `POST /api/auth/register`, `GET /api/auth/profile`, `PUT /api/auth/change-pin`, `POST /api/auth/logout`, `GET /api/auth/organizations`, `POST /api/auth/switch-org`.

People: `/api/users`, `/api/students` (+ `/stats/overview`, `/next-admission-no`, `/:id/transfer`, `/:id/suspend`, `/:id/revoke-suspension`), `/api/staff`.

Academics: `/api/classes`, `/api/divisions`, `/api/subjects`, `/api/academic-years`, `/api/exams`, `/api/marks`, `/api/promotions`, `/api/attendance`, `/api/timetables`, `/api/timetable-configs`, `/api/teacher-allocations`, `/api/homework`.

LMS: `/api/lms/*` (chapters, content, assessments, question-pools, submissions, schedule, progress, reports).

Fees: `/api/fees`, `/api/fee-structures`, `/api/fee-type-configs`, `/api/coupons`, `/api/receipt-configs`, `/api/payments` (+ `/order`, `/verify`, `/webhook`), `/api/public/pay/*`.

Finance: `/api/payroll`, `/api/expenses`, `/api/expense-categories`, `/api/income`, `/api/income-categories`, `/api/accounting/*`, `/api/opening-balance`, `/api/accounts`.

Operations: `/api/admissions`, `/api/forms`, `/api/calendar`, `/api/hostel`, `/api/health`, `/api/inventory`, `/api/discipline`, `/api/library`, `/api/communication`, `/api/textbooks`, `/api/textbook-indents`, `/api/transport-routes`.

Portals: `/api/student-portal/{my-profile, my-attendance, my-marks, my-fees, my-books}`, `/api/parent-portal/{children, child/:id/{profile,attendance,marks,fees,books}}`.

Messaging: `/api/announcements`, `/api/chat/{directory, conversations, conversations/:id/messages}`, `/api/communication/{email, whatsapp, log, config}`.

Org / Admin: `/api/organizations` (+ `/my-organization`), `/api/branches`, `/api/roles`, `/api/domains`, `/api/help`, `/api/platform-updates`, `/api/activity-logs`, `/api/features`, `/api/signatories`, `/api/org-templates`, `/api/upload`, `/api/ai/*`.

---

## 9. Validation & Edge Cases (don't skip)

- **Mobile number formats**: server tries exact, then suffix regex. The app should accept formats with/without country code. Prefer storing without country code; the user types as they always have.
- **Approval gate**: parents/students self-registered or imported with `approvalStatus: 'pending'` cannot log in. The app must surface the exact pending/rejected message.
- **`linkedStudentIds`**: parents must have at least one linked student. If `linkedStudentIds.length === 0`, parent portal endpoints return `data: []` — handle the empty state gracefully ("No children linked yet — contact your school admin.").
- **Branch switch**: switching organizations issues a new token AND `selected_branch_id` must be cleared from storage (see `front/src/contexts/AuthContext.tsx:135`).
- **Duplicate fee payments**: the server rejects paying the same fee structure twice for the same academic year + fee month (excluding cancelled). Pre-validate on the client OR handle the error message gracefully.
- **Edit / cancel fee payments**: both require a `reason`. The app must collect it before submitting; the server stores `editHistory[]` and `cancellation`.
- **Attendance uniqueness**: one record per (classId, section, date, branch). Editing an existing day's attendance is an upsert, not a create.
- **Online payment Idempotency**: the gateway webhook is the source of truth. Don't optimistically mark the payment as paid on the device — wait for `/api/payments/verify` (or refresh `/my-fees`).
- **Currency rounding**: `roundCurrency` in `payments.ts` uses 3 decimals (BHD has 3 decimals). The app should format amounts with the org's `currency` (BHD/USD/INR — varying decimals).

---

## 10. Suggested App Architecture

- **Framework**: React Native (Expo) or Flutter — either fits the scope. Both can reuse the same REST.
- **State**: React Query (or Riverpod / Bloc for Flutter) — the web uses TanStack Query and the patterns map 1:1.
- **Auth**: Bearer JWT in secure storage (Keychain/Keystore). Auto-attach via an HTTP interceptor; on `401` clear and redirect to login.
- **Navigation**: bottom-tab + drawer; tabs vary by role.
- **Theming**: pull org branding from `GET /api/organizations/my-organization` after login; expose as a theme provider.
- **Forms**: React Hook Form + Zod (or equivalent) — server uses Joi; map error responses (`errors[].field`/`message`) onto form fields.
- **Crash & analytics**: Sentry + Posthog/Mixpanel — track screen views by role to drive prioritization.
- **CI**: Use the existing GitHub workflow style; ship preview builds via Expo EAS or Firebase App Distribution.

---

## 11. Phased Roadmap (recommended)

**Phase 1 — Student & Parent (highest user count, simplest writes)**
- Login + role routing + org switcher + change PIN
- Profile, Attendance, Marks, Homework, Timetable, Library books
- Announcements feed
- Online fee payment (Razorpay/Stripe SDK)
- Chat with teachers/staff
- Push notification scaffolding (device-token registration endpoint)

**Phase 2 — Teacher**
- Today / schedule
- Attendance marking
- Homework create + LMS content view
- Marks entry (subject-by-subject)
- Leave apply + approvals inbox
- LMS submissions review

**Phase 3 — Accountant**
- Fee collection (cash/bank/online) + edit/cancel with reason
- Receipt PDF
- Daybook + dues + reports

**Phase 4 — Admin (branch / org)**
- Students & Staff CRUD
- Admissions pipeline
- Communication compose (email/WhatsApp)
- Activity log
- Branch + branding settings
- Reports & analytics

**Phase 5 — Polish**
- Offline caching, deeper push notifications, AI Copilot, calendar integration, certificate/letter generators (link out to web).

---

## 12. Open Questions to Confirm with the Backend Team

1. **Push notifications** — no endpoint exists today. We need a `POST /api/users/me/devices` (register), `DELETE /api/users/me/devices/:id` (unregister), and server-side fan-out when announcements/chat/attendance/fees change.
2. **File downloads** — receipt PDFs, progress cards: confirm whether they're returned as URLs or binary blobs, and authentication mechanism (token in query vs header).
3. **Razorpay / Stripe mobile SDK** — confirm the gateway order payload returned by `/api/payments/order` matches the React Native/Flutter SDK's expectations (currency code, amount in smallest unit, prefilled customer fields).
4. **Refresh tokens** — the JWT lifetime is 7 days; do we want sliding-refresh or device-bound long-lived tokens for mobile?
5. **Biometric unlock** — wrap the stored token behind FaceID/Touch ID? (Standard pattern.)
6. **PIN policy** — minimum 4 / max 6 digits today; is that final?
7. **Localization** — any languages beyond English required at launch?
8. **App store icons / splash / brand assets** — which org's brand is the launcher icon? (For a single-tenant build per school, that's clear. For a multi-tenant build, use the platform-wide CampusWise brand.)

---

**Last updated**: 2026-06-29 — derived from a full pass over `api/`, `front/`, `web/` and `shared/` source. Update this file as the backend gains new modules.
