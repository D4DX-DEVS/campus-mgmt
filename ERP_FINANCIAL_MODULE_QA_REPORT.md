# ERP Financial Module — QA & Evaluation Report

**Application:** CampusWise (Campus Management ERP)
**Module under test:** Finance & Accounting (Fees, Income, Expenses, Accounting Reports, Payroll, Public Online Payments)
**Test method:** Live browser testing (Playwright) + API testing + source-code verification of every defect found
**Test branch:** Zenithia Global School (started 100% empty; all data entered through the application itself)
**Date:** 12 June 2026
**Screenshots:** all referenced screenshots are in [evaluation-screenshots/](evaluation-screenshots/)

---

## 1. Executive Summary

### Is this application ready for use? → **NO** (for the finance function, in its current state)

**For the project manager, in one paragraph:** The day-to-day *data entry* side of the finance module works — staff can collect fees, record donations and expenses, and the screens are pleasant and fast. However, the *outputs* of a finance system — the reports the accountant, auditor and management rely on — are either **mathematically wrong** (Profit & Loss shows ₹0 income when ₹40,350 was collected; the Balance Sheet shows negative cash and invents liabilities) or **completely missing** (there is no Invoice module, no Cash Flow report, no Accounts Payable). A finance office cannot run on a system whose books do not match its cash box. The good news: the root causes are identified precisely (down to file and line number, Section 5), most are small fixes, and the data-entry foundation underneath is solid.

**Readiness by area:**

| Area | Ready? |
|---|---|
| Fee collection & receipts | ✅ Yes (minor gaps) |
| Income / expense entry | ⚠️ Partially (no income receipts, no edit) |
| Financial reports & accounting statements | ❌ No — wrong numbers |
| Invoicing / receivables / payables | ❌ No — does not exist |
| Public online fee payment | ⚠️ Design works; needs real gateway keys + config fix |

---

## 2. Test Data Summary

The Zenithia branch began with **zero records**. The following was entered using the application's own forms and APIs (i.e., everything below is data the system itself accepted):

### Master data created
| Type | Records |
|---|---|
| Academic Year | 2026-27 (set as current) |
| Class | Grade 1 |
| Fee Types | Tuition Fee, Admission Fee |
| Fee Structures | Grade 1 Tuition ₹1,500 · Admission Fee ₹500 (common) |
| Income Categories | Donation, Hall Rental |
| Expense Categories | Utilities, Stationery, Rent |
| Accounts | Main Cash (opening ₹10,000) · SBI Current (opening ₹50,000) |
| Students | Aarav Menon (ZGS-2026-001), Diya Nair (ZGS-2026-002) |

### Transactions entered (the "ground truth" every report was checked against)
| # | Transaction | Amount | Method | System Reference |
|---|---|---|---|---|
| 1 | Fee — Aarav (Tuition ₹1,500 + Admission ₹500) | ₹2,000 | Cash | REC1781226876164E446E6B1 |
| 2 | Fee — Diya (Tuition, ₹150 sibling discount) | ₹1,350 | Cash | REC178122749946134736C20 |
| 3 | Donation — Rotary Club of Kochi (library fund) | ₹25,000 | Cash | INC1781227121621 |
| 4 | Hall rental — Kochi Cultural Society | ₹12,000 | Bank | INC1781227499093 |
| 5 | Expense — Electricity bill | ₹8,500 | Cash | VCH1781227475120 |
| 6 | Expense — Building rent | ₹30,000 | Bank | VCH1781227498944 |

### The correct answers (what every report SHOULD show)
| Figure | Correct value |
|---|---|
| Total Income | **₹40,350** (Fees ₹3,350 + Other income ₹37,000) |
| Total Expenses | **₹38,500** |
| Net Surplus | **+₹1,850** |
| Cash in hand (excl. opening) | ₹19,850 (in: ₹28,350 − out: ₹8,500) |
| Bank movement | −₹18,000 (in: ₹12,000 − out: ₹30,000) |
| Total funds incl. ₹60,000 opening balances | **₹61,850** |
| Accounts Receivable | **₹500** (Diya's unpaid Admission Fee) |
| Accounts Payable | **₹0** (all expenses recorded as paid) |

*(A second org, Heavens Pre School, was also seeded with 1 student + 1 fee structure to test the public online-payment flow — see Section 3, row 9.)*

---

## 3. Report Generation Results

| # | Requested Report | Result | What the system produced | Data accuracy | Screenshot |
|---|---|---|---|---|---|
| 1 | **Profit & Loss / Income Statement (2-month)** | ❌ **Failed** | No dedicated P&L page. Closest equivalents: "Monthly Report" on /reports (single-month only — a 2-month period **cannot be selected in the UI**) and the Annual Report. The 2-month period had to be requested via API: it returned **Total Income ₹0, Net ₹-38,500** (true: ₹40,350 / +₹1,850). It even reported "0 amount from 2 transactions" — proof the income field aggregation is broken. | **Wrong** | [01-reports-financial.png](evaluation-screenshots/01-reports-financial.png) |
| 2 | **Balance Sheet (as of today)** | ⚠️ Generated, ❌ wrong | Page renders with Print/CSV/Excel buttons. Shows Cash & Bank **₹-35,150** (true ₹61,850), Accounts Payable **₹38,500** (true ₹0 — these are *paid* expenses), Equity ₹-73,650, ignores ₹60,000 opening balances — and still declares "✓ Balance Sheet is Balanced". | **Wrong** | [03-balance-sheet.png](evaluation-screenshots/03-balance-sheet.png) |
| 3 | **Cash Flow Summary** | ❌ **Missing** | No cash-flow report exists. Closest proxies: Day Book (Net ₹-35,150 — wrong, excludes other income) and Ledger's "Cash Balance" (₹-5,150 — wrong; true cash movement +₹19,850; the ₹25,000 cash donation is invisible to it). | **Missing + proxies wrong** | [05-daybook-cashflow-proxy.png](evaluation-screenshots/05-daybook-cashflow-proxy.png) |
| 4 | **Accounts Receivable Aging** | ⚠️ Page exists, ❌ wrong | "Fee Dues Report" has a proper aging layout (Not due / 1-30 / 31-60 / 61-90 / 90+). But it shows **₹0 dues and "Collection Rate 100%"** while Diya genuinely owes ₹500. It only counts manually-created pending payment records — it never compares fee structures vs collections. Also displays **"BHD"** instead of ₹. | **Wrong** | [04-ar-aging-fee-dues.png](evaluation-screenshots/04-ar-aging-fee-dues.png) |
| 5 | **Accounts Payable Aging** | ❌ **Missing** | No vendor/bill module exists; expenses can only be recorded as already-paid, so payables cannot even be represented. (Ironically the Balance Sheet *invents* an AP figure from paid expenses.) | **Missing** | [09-expenses.png](evaluation-screenshots/09-expenses.png) |
| 6 | **Invoice List (Paid / Unpaid / Draft)** | ❌ **Missing** | `/invoices` → **404 page**. No invoice or proforma model, API route, page or menu entry exists anywhere in the codebase. There is no concept of invoice status at all. | **Missing** | [07-invoices-404.png](evaluation-screenshots/07-invoices-404.png) |
| 7 | **Expense Summary by Category** | ✅ **Success** | Monthly Report's "Expense Breakdown" and the financial API both correctly show **Rent ₹30,000 · Utilities ₹8,500 = ₹38,500**, matching ground truth exactly. The only fully accurate financial report found. | **Correct** | [01-reports-financial.png](evaluation-screenshots/01-reports-financial.png) |
| 8 | **General Ledger / Trial Balance** | ⚠️ Page exists, ❌ wrong | Ledger page has a panel *labeled* "Trial Balance" but it is just Income vs Expense totals — no debit/credit columns, no per-account balancing. The account list **omits Donation and Hall Rental accounts entirely** (only Fee Income, Rent, Utilities, Payroll appear). Totals: Credit ₹3,350 / Debit ₹38,500 / Net ₹-35,150 — all wrong vs ground truth. | **Wrong** | [06-ledger-trial-balance.png](evaluation-screenshots/06-ledger-trial-balance.png) |

**Supplementary observations during report generation:**
- Annual Report (FY 2026-27) **contradicts itself on one screen**: its opening-balance widget computes income correctly (₹40,350 → closing ₹1,850 ✓) while the stat cards beside it show Total Income ₹3,350 / Net ₹-35,150 / margin −1049.25%. [02-annual-report.png](evaluation-screenshots/02-annual-report.png)
- **CSV export buttons did nothing observable**: clicking "CSV" on Day Book three times produced no file download, no toast, no error (Print/Excel not retested after this). At minimum there is zero user feedback.
- Income page totals (₹37,000 / 2 transactions) and Expense page totals (₹38,500) are **correct** — the underlying data is fine; only the cross-module reports are broken. [08-income-no-receipt.png](evaluation-screenshots/08-income-no-receipt.png)

---

## 4. Feature Assessment

### ✅ Features that work well

| Feature | Notes |
|---|---|
| Fee Quick Collect (3-step wizard) | Intuitive: student search → fee items → payment. Handles multi-item collection, per-item amounts, discount + reason. Generated correct receipts both times. |
| Fee receipt PDF | Correct branch branding, ₹ symbol, itemization. |
| Fee payment edit & cancel | Endpoints exist; cancelled payments excluded from listings. |
| Dynamic master data | Fee types, structures, income/expense categories (incl. inline "add new" in entry forms), classes, academic years — all user-definable. No hardcoded category lists. Meets the "everything dynamic" requirement at master-data level. |
| Income & expense entry | Fast forms, auto reference numbers, correct per-page stats, month/period tagging on expenses. |
| Expense breakdown reporting | The one accurate financial report (see Section 3, row 7). |
| Public pay-fees lookup | Admission no + DOB → student + unpaid fees + 30-min signed token. Privacy-conscious (constant-shape errors, no ID leakage). Verified live: returned the correct unpaid fee for the test student. |
| Multi-org / multi-branch isolation | All finance data correctly scoped to branch; permission checks enforced per module. |

### ❌ Missing features

| Feature | Why it is needed (business justification) | Impact | Priority |
|---|---|---|---|
| **Invoice & Proforma Invoice module** | Schools must raise invoices/proformas (sponsors paying for student groups, hall rentals, transport contracts) before money arrives; statutory + audit requirement. Currently `/invoices` is a 404. | **High** | **P1** |
| **Receipt printing for non-fee income (donations etc.)** | *Every* income must produce a printable receipt — donors require acknowledgment (incl. tax-exemption compliance). Income rows currently have **only a delete button**: no print, no view. The fee receipt PDF service already exists and can be reused. | **High** | **P1** |
| **Cash Flow report** | Management needs cash in/out by period and by account; currently nothing exists and proxies are wrong. | **High** | **P1** |
| **Accounts Payable (vendor bills: record → approve → pay)** | Rent, utilities, suppliers are paid on credit terms in reality; system can only record post-facto paid expenses, so liabilities are invisible. | **High** | **P2** |
| **True AR computation (expected vs collected)** | Dues report must derive receivables from fee structures minus payments (logic already exists in the public-payment code — reuse it). Without it, defaulters are invisible: report claimed "100% collected" with ₹500 outstanding. | **High** | **P1** |
| **Sequential, configurable receipt/voucher numbering** | Auditors require gapless per-branch per-FY series (e.g., ZGS/26-27/0001). Current numbers are raw timestamps (`INC1781227121621`). | **High** | **P1** |
| **Income entry editing** | API has no update endpoint; a typo in a ₹25,000 donation forces delete + re-enter, breaking the number trail. | **Medium** | **P1** |
| **Account (cash/bank) linkage on every transaction** | Accounts exist with opening balances, but income/expense forms have no account selector — account-wise balances and bank reconciliation are impossible. | **High** | **P2** |
| **Expense approval workflow (maker/checker)** | "Approved by" is auto-filled with the person entering the expense = self-approval. Basic financial control. | **Medium** | **P2** |
| **Attachments on income/expenses** | Bills, vouchers, donation letters must be attached for audit. | **Medium** | **P2** |
| **Refund flow for fee payments** | Withdrawals/overpayments need refunds with their own voucher trail (cancel exists, refund does not). | **Medium** | **P2** |
| **Custom date-range selection in Reports UI** | UI only allows single month/year; a simple 2-month P&L required direct API calls. | **Low** | **P3** |
| **Post-collection print prompt** | Counter staff must hand over a receipt immediately; today they must navigate to History and trigger a silent download. | **Medium** | **P2** |

### ⚠️ Bugs & errors found

| # | Bug | Steps to reproduce | Expected | Actual | Severity | Evidence |
|---|---|---|---|---|---|---|
| B1 | **All fee-income totals are ₹0 in Reports** | Login as branch admin → `/reports` → observe Monthly Report; or `GET /api/reports/financial?startDate=2026-05-01&endDate=2026-06-30` | Income ₹3,350 (fees) | Income **₹0.000** while reporting "2 transactions". Root cause: aggregations sum a field (`amount`) that no longer exists on FeePayment (schema uses `totalAmount`/`feeItems[].amount`). | **Critical** | [01](evaluation-screenshots/01-reports-financial.png) |
| B2 | **Day Book / Ledger exclude Other Income** | `/accounting/daybook` (June range) after recording a donation | Income ₹40,350, Net +₹1,850 | Income ₹3,350, Net **−₹35,150**; donation & hall rental absent from transaction list; Ledger account list omits those categories | **Critical** | [05](evaluation-screenshots/05-daybook-cashflow-proxy.png), [06](evaluation-screenshots/06-ledger-trial-balance.png) |
| B3 | **Balance Sheet wrong & always "Balanced"** | `/accounting/balance-sheet`, As-of 12/06/2026 | Cash+Bank ₹61,850; AP ₹0; equation balances honestly | Cash **−₹35,150**; AP **₹38,500** (paid expenses counted as liability); opening balances ignored; "✓ Balanced" banner regardless | **Critical** | [03](evaluation-screenshots/03-balance-sheet.png) |
| B4 | **Annual Report self-contradiction** | `/accounting/annual-report`, FY 2026-2027 | One income figure | Widget: income ₹40,350 / closing ₹1,850 (correct); stat cards beside it: income ₹3,350, net −₹35,150, margin −1049% | **Major** | [02](evaluation-screenshots/02-annual-report.png) |
| B5 | **Fee Dues shows 0 dues / 100% collection with money outstanding** | `/reports/fee-dues` with student owing an unpaid fee structure | ₹500 receivable, aging in "Not due/1-30" | All zeros, "Collection Rate 100%" | **Major** | [04](evaluation-screenshots/04-ar-aging-fee-dues.png) |
| B6 | **receipt-configs API dead (router never mounted)** | Open Fees page with DevTools → console; or `GET /api/receipt-configs/current` | 200 with config | **404**; recurring console errors on Fees pages | **Major** | code: `api/src/server.ts` (no mount) |
| B7 | **App-wide crash from menu permission filter** | Observed during expense testing: AppLayout `filterMenuItems` hit a menu item without a `permission` key | Menu renders | White-screen ErrorBoundary: "Cannot read properties of undefined (reading 'permission')"; stale crash dialog persisted after remount | **Major** | `front/src/components/layout/AppLayout.tsx` ~L1216 |
| B8 | **Currency displayed as "BHD" on some pages, "₹" on others — all with 3 decimals** | Compare `/payroll` and `/reports/fee-dues` ("BHD 0.000") with `/fees`, `/income` ("₹ 25000.000") | One configured currency, correct decimals (INR = 2) | Mixed BHD/₹; 3-decimal Bahraini formatting everywhere; "BHD" also hardcoded into backend activity-log text | **Major** | [04](evaluation-screenshots/04-ar-aging-fee-dues.png) vs [08](evaluation-screenshots/08-income-no-receipt.png) |
| B9 | **CSV export produces nothing** | `/accounting/daybook` → click "CSV" (repeated ×3) | File downloads, success feedback | No download, no toast, no error | **Major** | tested live |
| B10 | **Academic Year `isCurrent` ignored on create** | `POST /api/academic-years` with `isCurrent: true` → stored as `false` (a later PUT sets it correctly) | Flag persisted | Flag dropped; until fixed via edit, the public pay-fees lookup returned **no payable fees** for the org | **Major** | API test (Heavens org) |
| B11 | **Public pay-fees blocked by org binding mismatch** | Public site `/pay-fees` → enter valid admission + DOB | Fee lookup | "Online payments are not enabled for this institution" — site resolves org from `WEB_DEFAULT_ORG_CODE` (=ZGS) while the gateway was enabled on another org. Config/documentation trap rather than code bug; will recur in deployments. | **Minor** (config) | tested live |
| B12 | **"Trial Balance" mislabel** | `/accounting/ledger` | Trial balance = per-account debit/credit listing that balances | Simple income-vs-expense summary labeled "Trial Balance" — will mislead accountants | **Minor** | [06](evaluation-screenshots/06-ledger-trial-balance.png) |

### 🔧 UX / usability issues

1. **No receipt prompt after collecting a fee** — wizard closes silently; clerk must find the payment in History and click Receipt, which downloads a PDF with **no preview/print dialog**. Counter workflow needs print-immediately.
2. **Income rows offer only a delete icon** — no view, no edit, no print; dangerous (a single tap on the only available action is destructive).
3. **Export buttons give zero feedback** (B9) — user cannot tell whether export worked.
4. **Reports period selector is month-only** — no custom from/to range despite the API supporting it.
5. **Misleading trust signals** — "✓ Balance Sheet is Balanced" and "Collection Rate 100%" render in positive/green styling while underlying figures are wrong; worse than showing nothing.
6. **Inconsistent payment-method lists** — Fees: Cash/Bank/Online; Income: Cash/Bank/Cheque/Online; Expenses: Cash/Bank only. Should be one configurable list.
7. **"Approved by" field auto-set to the current user** — implies a control that doesn't exist.
8. **Stale error dialog** after an ErrorBoundary recovery stays on screen on top of the recovered app.
9. **Income permission bundled under "accounting"** — cannot grant income-entry rights without granting accounting reports.

---

## 5. Prioritized Fix List for the Development Team

*(Exact code locations verified during this evaluation.)*

| Priority | Action | Location |
|---|---|---|
| **P0** | Fix FeePayment aggregations: `$sum: '$amount'` → `$totalAmount` (or unwind `feeItems`); fee-type breakdown groups non-existent `$feeType` | `api/src/routes/reports.ts` lines 192–235, 319–331, ~698, ~910 |
| **P0** | Include the `Income` collection in Day Book, Ledger, Balance Sheet, financial report | `api/src/routes/accounting.ts` (`/daybook` ~L48–170, `/ledger`), `routes/reports.ts` |
| **P0** | Rebuild Balance Sheet: paid expenses ≠ Accounts Payable; include account opening balances; honest balance check | `api/src/routes/accounting.ts` |
| **P0** | Income receipts: add print/download (reuse fee `receiptService` PDF) + receipt button on Income rows | `api/src/routes/income.ts`, `front/src/pages/Income.tsx` |
| **P0** | Mount the receiptConfigs router | `api/src/server.ts` (import + `app.use('/api/receipt-configs', …)`; router already complete in `routes/receiptConfigs.ts`) |
| **P1** | Fee Dues = expected-from-structures − collected (reuse unpaid-structure logic from `routes/publicPayments.ts` resolve-student) | `api/src/routes/reports.ts` `/fee-dues` |
| **P1** | Add `PUT /api/income/:id` | `api/src/routes/income.ts` (currently GET/POST/DELETE only) |
| **P1** | Sequential configurable numbering per branch/FY for REC / INC / VCH (replace `Date.now()` at income.ts:115, expenses.ts:272) | income/expenses/fees routes + ReceiptConfig |
| **P1** | One shared currency formatter from branch config; remove literals: backend "BHD" log strings (income.ts:172, expenses.ts:294/368/417, payroll.ts:230) and frontend fallbacks (Payroll.tsx:70-71/235/330, FeeDues page); decimals per currency | shared util |
| **P1** | Null-guard `filterMenuItems`; reset stale error dialog state | `front/src/components/layout/AppLayout.tsx` ~L1216 |
| **P1** | Single income calculation for Annual Report (widget vs stat cards) | annual-report endpoint + page |
| **P1** | Fix CSV/Excel export (no output observed) + add success/failure toast | `front/src/utils/exportUtils.ts` + report pages |
| **P1** | Persist `isCurrent` on AcademicYear create | `api/src/routes/academicYears.ts` |
| **P2** | Invoice + Proforma module (model, sequential numbering, status Draft/Sent/Paid, PDF, list page with filters) | new |
| **P2** | Vendor bills / Accounts Payable (record bill → approve → pay) + AP aging report | new |
| **P2** | Cash Flow report (by account, by method, period comparison) | new |
| **P2** | Account selector on income/expense entries; post balances to Accounts | forms + models |
| **P2** | Expense approval workflow + attachments on income/expense | expenses module |
| **P2** | Refund flow with voucher trail; post-collection print prompt with PDF preview | fees module |
| **P3** | Custom date-range picker on Reports; rename Ledger "Trial Balance" panel; unify payment-method lists; dedicated `income` permission module; move Day Book filtering into the DB query (currently fetch-all-then-filter in memory) | various |

---

## 6. Recommendations / Next Steps

1. **Stop-ship on the reporting layer.** Do not present the accounting reports to any school until the P0 items are fixed — wrong financial statements are worse than absent ones.
2. **Fix P0 first (small, surgical):** four of the five P0 items are one-file fixes (a field rename in aggregations, adding a collection to queries, mounting a router). Estimated as the smallest possible release with the biggest credibility gain.
3. **Re-run this exact test as regression.** Section 2 is a ready-made test script: seed the same 6 transactions, assert Income ₹40,350 / Expenses ₹38,500 / Net +₹1,850 / Funds ₹61,850 / AR ₹500 / AP ₹0 across *all* reports. Automate it (the seeding was done entirely via public APIs).
4. **Then build the missing pillars (P2):** Invoicing, Payables, Cash Flow — in that order. Until invoicing exists, position the product as "fee collection + expense tracking", not "school finance/ERP".
5. **Centralize currency handling immediately** — the BHD/₹ mix suggests copy-paste from a previous deployment; it will erode customer trust in every demo.
6. **Complete the online-payment E2E** with real Razorpay *test-mode* keys, and document the org-binding rule (`WEB_DEFAULT_ORG_CODE` / domain mapping) in the deployment checklist (B11).
7. **Add a "report ground-truth" CI check:** every financial report endpoint should be covered by a test comparing against a known seeded dataset, so a schema refactor (the root cause of B1) can never silently zero out income again.

---

*Companion document: [FINANCE_MODULE_EVALUATION.md](FINANCE_MODULE_EVALUATION.md) (initial findings memo). Screenshots: [evaluation-screenshots/](evaluation-screenshots/) 01–09.*
