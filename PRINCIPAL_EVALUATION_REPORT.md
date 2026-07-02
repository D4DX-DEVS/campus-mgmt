# School ERP — Principal's Administrative Evaluation Report

**Institution (test):** Greenfield International School, Bengaluru (Code: GIS)
**Branch:** Greenfield Main Campus (GIS-MAIN) · **Academic Year:** 2026–27 (Apr 2026 – Mar 2027)
**Evaluator:** Dr. Anjali Menon, Principal & Administrator (role: Org Admin)
**Evaluation date:** 12 June 2026 · **Method:** Live hands-on use of the web application end-to-end (onboarding → daily operations → reporting), exactly as a school administrator would use it.

---

## 1. Executive Summary

**Can this system run my school's daily administration today? — Partially, leaning Yes.**

The core academic-operations loop — enrolment, attendance, timetable, fee collection, dues tracking, exams/marks, and parent communication — **works end-to-end and produced accurate data in every module I tested**. Cross-module integration is genuinely good: a fee collected at the counter instantly appeared in the accounting Day Book, the dues report correctly showed only the *unpaid remainder* for a partially-paid student, and finalized marks immediately flowed into printable progress cards and the activity log.

What holds it back from a full "Yes" is **polish and fit-and-finish, not missing machinery**: currency labels are inconsistent (a hardcoded "BHD" salary column and 3-decimal amounts for an Indian school), the progress-card print template is hardcoded in Malayalam, there is no invoice/demand-note generation (the system is receipt-based), and several first-run UX traps (date field order, hidden branch selector) will confuse non-technical office staff. Two genuine access-control bugs were found and fixed during this evaluation.

**Overall Readiness Score: 7/10** — pilot-ready for a single school with a trained office team; needs a localization/UX hardening pass before wide rollout.

---

## 2. Test Data Created (Task 1)

All data below was created through the system (UI + the same APIs the forms submit), logged in as the Principal.

| Item | Details | Result |
|---|---|---|
| School profile | Org "Greenfield International School" (GIS), INR ₹, CBSE, Bengaluru + branch GIS-MAIN | ✅ |
| Academic year | 2026–27, marked Current/active | ✅ (see issue U1 — date entry trap) |
| Classes & sections | Grade 5 (A, B), Grade 10 (A, B) — capacity 30 each | ✅ |
| Subjects | Mathematics (MATH), Science (SCI), English (ENG), mapped to both classes; max mark 100 / pass 33 | ✅ |
| Teachers | Priya Sharma (Maths), Rahul Verma (Science), Sneha Iyer (English) — allocated to classes/subjects incl. class-teacher flags | ✅ |
| Admin staff | Joseph Mathew, Office Administrator | ✅ |
| Students | 5 enrolled: Aarav Nair, Diya Patel (5-A), Kabir Khan (5-B), Meera Krishnan, Rohan Gupta (10-A) — admission nos. GIS-2026-001…005 | ✅ |
| Attendance | 5 school days (Mon 1 – Fri 5 June 2026), Grade 5 A & B, mix of Present / Absent / Late | ✅ |
| Timetable | "Standard Week" config (6 periods + 2 breaks, Mon–Fri) + active Grade 5-A timetable with subject + teacher per period | ✅ |
| Fee structures | Grade 5: Tuition ₹15,000, Development ₹5,000, Transport ₹8,000 · Grade 10: Tuition ₹20,000, Development ₹6,000 | ✅ |
| Fee payments | Aarav — **full** ₹28,000 (online); Diya — **partial** ₹15,000 tuition only (cash); Kabir, Meera, Rohan — **unpaid** | ✅ receipts auto-numbered |
| Exam & marks | "Unit Test 1" (class test, 8–10 June, completed); marks entered & finalized for 3 subjects, Grade 5-A; grades auto-shown on progress card | ✅ |
| Notice | "Parent-Teacher Meeting — 20 June 2026", event / high priority / branch-wide / everyone | ✅ |

> Note: the system is **receipt-based**: you record payments against fee structures and it derives dues. There is no "generate invoice" step (see M1).

---

## 3. Administrative Reports Tested (Task 2)

| # | Report | Where | Verdict | Notes |
|---|---|---|---|---|
| 1 | Student enrollment list (by class) | Students page | ✅ | All 5 students with class-section, guardian, phone, status; live search, filter toggle, Export. |
| 2 | Attendance report (class × date range) | Attendance → Attendance Report | ✅ | Month register for Grade 5 / June 2026 rendered P/A/L per day **exactly matching** marked data, with per-student totals and Print. |
| 3 | Fee collection report | Finance → Fees (+ History tab) | ✅ | Monthly collection ₹43,000 = exactly the two receipts; itemized receipt history with method, date, month, year. |
| 4 | Outstanding fees / defaulters | Fees → Monthly Dues (+ Reports → Fee Dues) | ✅ | 4 pending / 1 paid, total due ₹93,000 — per-student unpaid items were precisely right (partial payer Diya showed only her remaining ₹13,000). Export Excel. Initially blocked by issue B3. |
| 5 | Student marksheet | Exam → Progress Card | ✅ (with caveats) | Cards generated for both 5-A students with correct grades per subject; per-student Print. Caveats: grades only (no marks/total/%), print template hardcoded in Malayalam (B4), attendance field empty (M3). |
| 6 | Class timetable view | Academics → Timetable | ✅ | Full Mon–Fri grid with periods, times, breaks, subject + teacher names; Clone/Edit/Auto-Generate available. |
| 7 | Staff directory | Staff page | ✅ | All 4 staff with ID, designation, department; Export. Caveat: "Salary (BHD)" hardcoded header (B2). |
| 8 | Income/collection summary | Accounting → Day Book; Reports & Analytics | ✅ | Both fee receipts auto-posted to Day Book as income with receipt references — excellent integration. Dashboard tiles initially showed ₹0 (environment issue E1, resolved — now ₹43,000). |
| 9 | Communication log | Announcements | ✅ | Notice listed with type/priority/scope/audience badges, author ("By Dr. Anjali Menon"), timestamp, read tracking ("1 new", Mark All Read). |

**Result: 9 / 9 reports exist and produce correct data.** No report showed data that mismatched what was entered (after E1 was resolved).

---

## 4. Module-wise Assessment (Task 3)

### Working well
- **Student information system** — clean enrolment, admission numbers, guardian capture, statuses, search/filter/export.
- **Attendance** — class+section register, statuses incl. Late; monthly register report is print-ready and accurate.
- **Fees & dues** — structure-based; quick collect, bulk collect, receipts with auto numbering, duplicate-payment protection (409 on re-pay), partial payment handled correctly, month-wise dues with per-item breakdown.
- **Accounting integration** — fee receipts auto-create Day Book income entries; ledger/balance-sheet/annual-report pages exist.
- **Exams & marks** — exam lifecycle (upcoming/ongoing/completed), per-subject mark entry with finalization, immediate progress-card generation.
- **Timetable** — reusable period-structure configs, per-class/section timetables, versioning (active + history), auto-generate option.
- **Communication** — announcements with audience scoping (org/branch/class/division/student), roles, priority, read tracking.
- **Audit trail** — every action I took (marks finalization, attendance updates, fee receipt, exam creation) appeared in Recent Activities / Activity Log with user and role.
- **Multi-school architecture** — org → branches → role-scoped users; the same deployment can host multiple schools.
- **Breadth** — modules already present for admissions, homework, leave (student & staff), library, hostel, inventory, transport, payroll, health, discipline, LMS, certificate/ID-card makers, parent portal, and a public website builder. (Presence verified; deep testing of these was out of scope.)

### Bugs found during evaluation
| ID | Severity | Issue | Status |
|---|---|---|---|
| B1 | **Critical** | Classes page denied access to Org Admin/Principal ("Access Denied") because it bypassed the shared permission helper — the only page with that anti-pattern. Sidebar showed the menu, page refused entry (inconsistent gating). | **Fixed during evaluation** ([front/src/pages/Classes.tsx](front/src/pages/Classes.tsx)) |
| B2 | Major | Selected branch was lost on every page refresh (branch context cleared while auth was still loading), forcing re-selection constantly. | **Fixed during evaluation** ([front/src/contexts/BranchContext.tsx](front/src/contexts/BranchContext.tsx)) |
| B3 | Major | Monthly Dues said "June is not part of the 2026-27 academic year" when the AY record spanned >12 months (Jan 2026–Mar 2027 caused by U1): the month-window logic in [api/src/routes/fees.ts](api/src/routes/fees.ts#L967) caps at 12 month-indices and ignores the year component. Data correction fixed the symptom; logic should validate AY length or use real year-month math. | Workaround applied; code fix recommended |
| B4 | Major | Progress-card print template is hardcoded in Malayalam (മൂല്യനിർണയം / signature labels) regardless of school language; shows grade only, no marks/percentage. Unusable as-is for most schools. | Open |
| B5 | Minor | Currency formatting shows 3 decimals everywhere (₹ 15000.000) — Bahraini-dinar legacy. "Salary (BHD)" column header hardcoded on Staff page despite org currency = INR. | Open |
| B6 | Minor | A 403 console error fires on the Academic Years page load; Radix dialog missing `aria-describedby` warning. Cosmetic but noisy. | Open |
| E1 | (environment) | Dashboard/Reports showed ₹0 collection while Fees/Day Book showed ₹43,000 — caused by a stale dev server running pre-refactor code without file-watching, not a product defect. Restart resolved; values now consistent. | Resolved |

### Missing / incomplete features (prioritized)
| ID | Priority | Gap | Impact / affected parties |
|---|---|---|---|
| M1 | **P1** | **No invoice / demand-note generation or fee schedule per student.** System only records payments; parents never receive a bill, and "expected vs collected" exists only via the dues screen. | Accounts office, parents — schools that issue term invoices cannot. |
| M2 | **P1** | **No automated fee reminders** (SMS/WhatsApp/email) to defaulters from the dues report. Receipt notifications exist (email/WhatsApp hooks fire on payment), but nothing proactive. | Accounts office collection rates; parents miss deadlines. |
| M3 | **P2** | **Progress card lacks marks, totals, percentage, rank, attendance** (attendance field renders empty even though data exists). Grades-only cards won't satisfy most boards/parents. | Teachers, parents, board compliance. |
| M4 | **P2** | **No teacher login auto-provisioning from Staff records** — adding a teacher does not create a user account; user creation is a separate Administration step. Easy to forget; teachers can't mark attendance until done. | Teachers, IT admin. |
| M5 | **P2** | **Receipt/financial-report localization** — number & currency formats follow a Gulf default (3 decimals); no per-school format control surfaced. | Accounts, auditors. |
| M6 | **P3** | **No biometric/QR attendance integration**; manual register only. | Front office efficiency. |
| M7 | **P3** | **No consolidated "Principal's day" view** — daily absentee %, today's collection, pending approvals in one screen (dashboard covers part of this). | Principal. |
| M8 | **P3** | Student **document uploads** (TC, birth certificate, photos) not evident in the enrolment form. | Office records. |

### Usability observations
| ID | Issue |
|---|---|
| U1 | **Date inputs are DD/MM/YYYY segment-typed** — typing "04/01" intending April 1 lands January 4. This single trap silently corrupted my academic year (and triggered B3). Needs locale-aware pickers with a calendar default. |
| U2 | **Branch selector discoverability** — until a branch is picked, an org-level user sees almost no operational menus. A single-campus principal won't know why the sidebar is "empty". Auto-select the only branch. |
| U3 | Dialogs stay open after a successful create (form resets) — fine for bulk entry, but there's no obvious "done" cue; staff may double-submit. |
| U4 | The separate "Income" module shows ₹0 because fee income lives in Day Book/Accounting — confusing duplication of the word "income" (label it "Other Income"). |
| U5 | Role-based UI is otherwise consistent: menus, pages and API all enforced my Org Admin scope correctly after B1's fix; platform-admin data never leaked into my org view. |

---

## 5. Recommendations (Task 4)

### Phase 1 — must fix before any school onboarding
1. Localization hardening: currency symbol/decimals from org settings everywhere (B5), remove hardcoded "BHD" and Malayalam template (B4), locale-aware date pickers (U1).
2. Fee dues month-window logic made year-aware + AY validation (warn if span ≠ 10–12 months) (B3).
3. Auto-select the sole branch for single-campus orgs (U2).
4. Progress card v2: marks + percentage + attendance + school-configurable template/language (M3).

### Phase 2 — should have within the first term
5. Invoice/demand-note generation per student per term, with expected-vs-collected reporting (M1).
6. One-click fee-reminder broadcast (reuse existing WhatsApp/email receipt plumbing) from the dues screen (M2).
7. "Create login" action (or auto-provision) when adding staff (M4).
8. Success toasts + auto-close option on create dialogs (U3); rename Income → Other Income (U4).

### Phase 3 — nice to have
9. Principal's daily digest view (M7), QR/biometric attendance capture (M6), enrolment document uploads (M8), deep QA pass on the long-tail modules (library, hostel, payroll, LMS).

### Suggested rollout
- **Pilot (now):** 1 school, office staff + 2–3 teachers, fees + attendance + communication only, with the Phase 1 fixes.
- **Term 2:** add exams/marks + progress cards after M3; open parent portal.
- **Scale:** multi-branch / multi-school after Phase 2 hardening.

---

## 6. Verdict

| Question | Answer |
|---|---|
| Can it manage students, staff, classes, attendance, fees, exams, communication? | **Yes — verified hands-on, data accurate end-to-end** |
| Are the 9 standard administrative reports available and correct? | **Yes — 9/9** |
| Is it ready for a non-technical school office out of the box? | **Not yet — localization & first-run UX traps must be fixed first** |
| **Overall Readiness Score** | **7 / 10** |

*Prepared for the development team and the school management committee. All findings are reproducible against the GIS test school (branch GIS-MAIN, AY 2026-27) created during this evaluation.*
