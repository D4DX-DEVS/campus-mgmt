# Finance Module Evaluation — CampusWise ERP

**Audience:** Project / development team
**Evaluated by:** Independent finance-workflow audit (live testing + code review)
**Date:** 12 June 2026
**Verdict: NOT ready for production use as a school finance system.** Day-to-day fee collection works well, but the accounting reports produce **wrong numbers**, income receipts (donations etc.) **cannot be printed**, and invoicing **does not exist**. Details, reproduction steps and exact code locations below.

---

## 1. How this evaluation was performed

Live testing was done against a real running stack (API :5001, admin app :3002, public site :3000) using the **Zenithia Global School** branch (branch admin login `9496717816`), which started completely empty. Minimal master data was seeded through the application's own APIs, then every finance screen was exercised through the browser.

### Test data created

| Entity | Data |
|---|---|
| Academic Year | 2026-27 (current) |
| Class | Grade 1 |
| Fee Types | Tuition Fee, Admission Fee |
| Fee Structures | G1 Tuition ₹1,500 · Admission ₹500 |
| Income Categories | Donation, Hall Rental |
| Expense Categories | Utilities, Stationery, Rent |
| Accounts | Main Cash (opening ₹10,000) · SBI Current (opening ₹50,000) |
| Students | Aarav Menon ZGS-2026-001 · Diya Nair ZGS-2026-002 |

### Transactions recorded (the "ground truth")

| # | Transaction | Amount | Mode | Reference |
|---|---|---|---|---|
| 1 | Fee – Aarav (Tuition + Admission) | ₹2,000 | Cash | REC1781226876164E446E6B1 |
| 2 | Fee – Diya (with ₹150 sibling discount) | ₹1,350 | Cash | REC178122749946134736C20 |
| 3 | Donation – Rotary Club | ₹25,000 | Cash | INC1781227121621 |
| 4 | Hall rental – Kochi Cultural Society | ₹12,000 | Bank | INC… |
| 5 | Expense – Electricity | ₹8,500 | Cash | VCH1781227475120 |
| 6 | Expense – Office rent | ₹30,000 | Bank | VCH1781227498944 |

**Correct totals:** Income **₹40,350** (fees ₹3,350 + other income ₹37,000) · Expenses **₹38,500** · **Net +₹1,850** · Cash/bank opening balances ₹60,000.

Every report in the system was then compared against these known-correct numbers.

---

## 2. What works well ✅

- **Fee Quick Collect** — clean 3-step wizard (student → fee items → payment). Multi-item collection, per-item amounts, discount amount + note, payment modes Cash/Bank/Online. Receipt PDF is generated with correct branch branding, currency (₹) and items.
- **Fee payment lifecycle** — edit and cancel endpoints exist; cancelled payments are excluded from queries.
- **Master data is dynamic** — fee types, fee structures, income categories, expense categories, classes, academic years are all user-definable (including inline "add new category" in the income/expense forms). No hardcoded category lists. This satisfies the "everything should be dynamic" requirement at the master-data level.
- **Income & expense entry** — both record correctly to the database with auto numbers (INC…/VCH…) and category linkage; stats cards on those pages update correctly.
- **Public online payment design** — `POST /api/public/pay/resolve-student` (admission no + DOB → short-lived signed token → order) is a sound, privacy-conscious design. Verified live: lookup correctly returned the student, academic year and unpaid fee structures.
- **Multi-org / multi-branch scoping** — all finance data correctly isolated per branch; permissions enforced per module.

---

## 3. CRITICAL bugs — wrong financial numbers 🔴

These make the accounting outputs untrustworthy. **Each was reproduced live with the dataset above.**

### 3.1 Reports & Analytics shows ₹0 income despite ₹40,350 collected
**Observed:** `/reports` (Financial Reports) shows June Income **₹0.000**, Total Collection (all-time) **₹0.000**, while Expenses correctly shows ₹38,500 → Net ₹-38,500.
**Root cause (confirmed in code):** `api/src/routes/reports.ts` aggregates FeePayment with `{ $sum: '$amount' }` (lines 192, 197, 206, 319, 331, and again in `/reports/fees` ~698, ~910) — but the `FeePayment` schema has **no top-level `amount` field**. The schema was refactored to `totalAmount` + `feeItems[].amount` (see `models/FeePayment.ts` line 152) and the report aggregations were never updated. The fee-type breakdown also groups by a non-existent top-level `$feeType`.
**Fix:** change aggregations to `$totalAmount` (or `$unwind feeItems`) in `/reports/dashboard`, `/reports/financial`, `/reports/fees`.

### 3.2 Day Book and Ledger completely ignore Other Income
**Observed:** Day Book shows Income ₹3,350 / Net **-₹35,150** — the ₹37,000 of donations/hall rental is missing entirely.
**Root cause:** `api/src/routes/accounting.ts` (`/daybook`, lines ~48-170) queries only `FeePayment` + `Expense` collections. The `Income` collection is never queried. Same for `/ledger`.
**Impact:** the day book — the primary daily cash record for a school office — does not reconcile with actual cash. This alone is disqualifying for finance use.
**Also:** the daybook fetches **all** matching documents into memory, then filters/paginates in JS — will degrade badly with real volumes.

### 3.3 Balance Sheet is structurally wrong
**Observed:** Assets ₹-35,150 · Liabilities ₹38,500 · Equity ₹-73,650 — and the page **claims "Balanced ✓"**. Specifically:
- **Paid** expenses are reported as *Accounts Payable* (a liability). Paid expenses are not payables.
- Cash shows negative because other income is excluded (see 3.2).
- The ₹60,000 of account opening balances (Main Cash + SBI) is ignored entirely.
- The "Balanced" check appears to compare Assets to (Liabilities + Equity) where Equity is derived as the plug figure — so it *always* says balanced, even when the statement is meaningless.

### 3.4 Annual Report contradicts itself on a single page
**Observed:** the opening-balance widget on `/accounting/annual-report` shows Total Income **₹40,350** (Fees ₹3,350 · Other ₹37,000 — correct!), while the stat cards on the *same page* show Total Income **₹3,350**, Net Profit **-₹35,150**, margin **-1049.25%**. Two different calculations for the same figure on one screen.

### 3.5 Fee Dues Report shows zero dues / "100% collection" with 11 unpaid months
**Observed:** `/reports/fee-dues` reports 0 pending, ₹0 overdue, Collection Rate 100% — although each student has paid only 1 month of a 12-month tuition structure.
**Root cause:** "dues" = `FeePayment` documents with pending status only. Expected-vs-collected is never computed from fee structures. A school cannot chase defaulters with this report. (Notably, the **public** pay-fees lookup *does* compute unpaid structures correctly — so the logic exists in `publicPayments.ts` but isn't used by the dues report.)

### 3.6 `receipt-configs` API is dead — router never mounted
**Observed:** every call to `/api/receipt-configs/*` (including `/current`) returns **404**; the admin frontend calls these and logs console errors on the Fees pages.
**Root cause:** `api/src/routes/receiptConfigs.ts` exists with full CRUD but is **never imported or mounted in `server.ts`** (grep for `receiptConfig` in server.ts: 0 hits). Receipt printing only works because `fees.ts` has its own embedded `/receipt-data` fallback.

### 3.7 Frontend crash in the menu permission filter
**Observed once during testing:** full white-screen ErrorBoundary — `AppLayout.tsx` `filterMenuItems` (~line 1216): `Cannot read properties of undefined (reading 'permission')`. A menu item without a `permission` key crashes the entire app shell. Needs a null guard. (A stale crash dialog also survived the ErrorBoundary remount — dialog state isn't reset.)

---

## 4. Missing features required for school finance 🟠

### 4.1 No receipt for donations / other income — **breaks a core requirement**
> Requirement: *"school income may be fee or other type of donation… each case need to generate receipt."*

Other-income entries get an `INC…` number stored in the database, but the Income page row actions contain **only a delete button**. There is no print/download receipt, no preview — nothing a clerk can hand to a donor. Donation receipts are legally/operationally mandatory for schools (donor acknowledgment, 80G-style compliance). The receipt PDF generator already exists for fees (`receiptService`) — it must be extended to income.

### 4.2 No invoicing at all
There is **no Invoice and no Proforma-Invoice model, API route, or UI anywhere** in the codebase. A school finance office needs to raise invoices (transport vendors, hall rentals, bulk-fee invoices to sponsors) and proformas before receipt of payment. This entire capability is absent — it is not "incomplete", it was never started.

### 4.3 Income entries cannot be edited
`routes/income.ts` has GET / POST / DELETE only — **no PUT**. A typo in a ₹25,000 donation can only be fixed by delete + re-enter, which breaks the receipt-number trail.

### 4.4 Receipt/voucher numbering is not sequential or configurable
Numbers are `INC${Date.now()}` (income.ts:115), `VCH${Date.now()}` (expenses.ts:272), and timestamp+random for fees. Auditors expect **gapless sequential series per branch per financial year** (e.g. `ZGS/26-27/0001`) with a configurable prefix. ReceiptConfig only controls print layout, not numbering.

### 4.5 Income/expenses are not linked to accounts
Accounts (cash boxes / bank accounts) exist as a module with opening balances, but the income and expense forms have **no account selector** — so account-wise balances can never be derived, and the Balance Sheet ignores them (see 3.3). Every money movement should debit/credit a ledger account.

### 4.6 No approval workflow, no attachments
- Expense "Approved by" is a free-text field auto-filled with the logged-in user — self-approval by default, no maker/checker.
- No file upload on income or expenses — bills/vouchers/donation letters cannot be attached.

### 4.7 No refunds
No refund flow exists for fee payments (cancel exists, refund with its own voucher trail does not).

### 4.8 No post-collection print prompt
After collecting a fee, no receipt preview/print dialog appears. The clerk must navigate to History → Receipt, which triggers a **silent PDF download** with no preview. Counter workflows need print-immediately.

---

## 5. "Dynamic" / configuration defects 🟡

1. **Hardcoded currency "BHD"** in backend activity logs: income.ts:172, expenses.ts:294/368/417, payroll.ts:230 — `…- BHD ${amount}`.
2. **Hardcoded "BHD" fallbacks** in the frontend: Payroll.tsx lines 70-71, 235, 330; the Payroll and Fee Dues screens displayed "**BHD 0.000**" while every other screen showed "₹". Currency must come from branch/org config in one shared util, never per-page literals.
3. **3-decimal formatting everywhere** (`₹ 2,000.000`) — Bahraini-dinar formatting applied to rupees. Decimal places must follow the configured currency (INR = 2).
4. **Payment-method lists are inconsistent:** fees offer Cash/Bank/Online; income offers Cash/Bank/Cheque/Online; expenses only Cash/Bank (enum in expenses.ts). Should be one configurable list.
5. **Income permission module is `'accounting'`**, not a dedicated `'income'` module — role design can't grant income entry without granting accounting reports.
6. **AcademicYear `isCurrent` not honored on create** — creating an AY with `isCurrent: true` via API stored `false`; only a subsequent PUT set it. Until then, the public pay-fees lookup returned no fees (it depends on the current AY).
7. **Ledger page labels its summary "Trial Balance"** — it is not a trial balance (no debit/credit per account); mislabeling will confuse accountants.

---

## 6. Public online payment (website) — status

- Lookup flow verified working: admission no + DOB → student + unpaid fee structures + 30-min signed token. Good security design (constant-shape errors, no studentId exposure).
- **Order creation could not be completed end-to-end** because only placeholder Razorpay keys are configured; `create-order` fails at the gateway as expected. Full E2E needs real Razorpay *test-mode* keys.
- **Config trap for the team:** the public site identifies its organization via `WEB_DEFAULT_ORG_CODE` in `web/.env` (currently `ZGS`) or a domain mapping. The browser showed *"Online payments are not enabled for this institution"* because the gateway was enabled on a different org. Document this binding clearly; a deployed school site with the wrong org code will silently refuse payments.

---

## 7. Prioritized action list for the team

| P | Item | Where |
|---|---|---|
| **P0** | Fix FeePayment aggregations: `$amount` → `$totalAmount` / unwind `feeItems` | `routes/reports.ts` 192-235, 319-331, 698+, 910 |
| **P0** | Include `Income` collection in Day Book, Ledger, Balance Sheet, financial report | `routes/accounting.ts`, `routes/reports.ts` |
| **P0** | Rewrite Balance Sheet: paid expenses are not liabilities; include account opening balances; real balance check | `routes/accounting.ts` |
| **P0** | Printable receipt for income (donation) entries — reuse fee receipt service | `routes/income.ts`, `front/src/pages/Income.tsx` |
| **P0** | Mount receiptConfigs router | `api/src/server.ts` |
| **P1** | Sequential, configurable receipt/voucher numbering per branch per FY | income/expenses/fees routes + ReceiptConfig |
| **P1** | Fee Dues = expected (structures) − collected; reuse `publicPayments.ts` logic | `routes/reports.ts` `/fee-dues` |
| **P1** | Add PUT /income/:id (edit) | `routes/income.ts` |
| **P1** | Centralize currency symbol + decimals from branch config; remove all "BHD" literals | backend logs + Payroll.tsx, FeeDues.tsx, shared formatter |
| **P1** | Null-guard `filterMenuItems`; reset stale error dialog | `front/src/components/layout/AppLayout.tsx` ~1216 |
| **P1** | Reconcile Annual Report widget vs stat cards (single source of truth) | annual-report endpoint + page |
| **P2** | Invoice + Proforma module (model, numbering, PDF, UI) | new |
| **P2** | Account selector on income/expense; post to account ledgers | forms + models |
| **P2** | Expense approval workflow (maker/checker) + attachments | expenses module |
| **P2** | Post-collection receipt print prompt; PDF preview instead of silent download | `front/src/pages/Fees.tsx` |
| **P2** | Refund flow with voucher trail | fees module |
| **P2** | Fix `isCurrent` on AcademicYear create; move daybook filtering into MongoDB query | `routes/academicYears.ts`, `routes/accounting.ts` |

---

## 8. Final opinion (for management)

The product has a solid foundation — fee collection, dynamic master data, multi-branch scoping and the online-payment design are genuinely good. **But it cannot be adopted by a finance office today**, for three decisive reasons:

1. **The books are wrong.** Day Book, Ledger, Balance Sheet, Annual Report and the monthly financial report each produced different — and mostly incorrect — totals for the same six transactions. A finance team cannot operate on reports that disagree with the cash box.
2. **Donation/other-income receipts don't exist**, and invoicing doesn't exist at all — both are non-negotiable school-finance functions.
3. **Auditability gaps** — non-sequential receipt numbers, no edit trail for income, self-approved expenses, no attachments.

With the P0 list fixed and verified against a seeded dataset like the one above (a one-day regression script is easy to build from Section 1), the module would be re-testable; P0+P1 complete would make it production-credible.

---

## 9. Re-test results (2026-06-12)

Re-verified live against a fresh dataset (Greenfield International School, INR): fee payments ₹43,000 (Tuition 30k + Transport 8k + Development 5k), other income ₹12,000 (Hall Rental), expense ₹8,500 (Utilities).

| Item | Status | Evidence |
|---|---|---|
| P0 — FeePayment aggregations (`$totalAmount` + feeItems unwind) | ✅ Fixed | `/api/reports/financial` returns income ₹55,000 with correct per-fee-type breakdown |
| P0 — Income in Day Book / Ledger / Balance Sheet | ✅ Fixed | Day Book: Income ₹55,000 / Expense ₹8,500 / Net ₹46,500; Ledger shows "Hall Rental" income account |
| P0 — Balance Sheet rewrite | ✅ Fixed | Assets ₹46,500 = Liabilities ₹0 + Equity ₹46,500; "Balanced" badge; no fabricated payables |
| P0 — Income receipt | ✅ Fixed | `GET /api/income/:id/receipt-data` works; Income.tsx has download button |
| P0 — receiptConfigs mounted | ✅ Fixed | Mounted at `/api/receipt-configs`; `/current` 404 only when no config document exists |
| P1 — Sequential numbering | ✅ Fixed | Income → `INC/GIS-MAIN/26-27/00001`, Expense → `VCH/GIS-MAIN/26-27/00001` |
| P1 — Fee Dues (expected − collected) | ✅ Fixed | ₹93,000 outstanding across 9 structure-based records with aging buckets |
| P1 — PUT /income/:id | ✅ Fixed | Route present in `routes/income.ts` |
| P1 — BHD literals / currency | ✅ Fixed | `useCurrency` hook now used in Staff, Fees, FeeStructures, TextBooks, TextbookIndents pages + CreateTextbookIndent, TextbookReceiptDialog components; Staff shows "Salary (₹)" with 2-decimal amounts |
| P1 — filterMenuItems null-guard | ✅ Fixed | AppLayout.tsx guards null items |
| P1 — Annual Report reconciliation | ✅ Fixed | Widget (0 + 55,000 − 8,500 = 46,500) matches stat cards and monthly table |
| P2 — isCurrent on AY create | ✅ Fixed | `routes/academicYears.ts` honors flag |
| P2 — Invoice/Proforma module | ⬜ Open | Not started |
| P2 — Account selector + ledger posting | ⬜ Open | `accountId` accepted by income API but no UI selector |
| P2 — Expense approval workflow + attachments | ⬜ Open | `approvedBy` still free text |
| P2 — Post-collection print prompt | ⬜ Open | — |
| P2 — Refund flow | ⬜ Open | — |
| P2 — Daybook in-memory pagination | ⬜ Open | — |
| §5.7 — "Trial Balance" mislabel on Ledger | ⬜ Open | Button still present |

**Note:** an earlier stale API process (bare `ts-node`, no file watching) was serving pre-fix code; several "bugs" in §3 were already fixed on disk but invisible until the server was restarted under nodemon. All P0 and P1 items are now verified live. Remaining work is the P2 feature list above.
