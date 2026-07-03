# Commit Message Generation Instructions

## Purpose

Generate commit messages that can also be used as a daily office task sheet.

The summary should explain what was accomplished in simple, professional language that can be understood by project managers, QA engineers, clients, or non-technical team members.

Avoid developer-centric wording whenever possible.

---

## General Rules

- Analyze all staged changes before generating the summary.
- Generate one point for each meaningful task completed.
- Determine the number of points based on the actual work performed.
- Do not generate one point per file.
- Do not stop at a fixed number such as 20.
- If one file contains multiple independent improvements, create separate points.
- If many files belong to one feature, summarize them as one logical task.
- Ignore formatting changes, import updates, comments, or file renames unless they affect functionality.

---

## Write From a Business Perspective

Describe **what was achieved**, not **which code was changed**.

### Prefer

- Added student availability management.
- Improved student registration process.
- Prevented duplicate student entries.
- Enhanced payment verification process.
- Updated dashboard information display.
- Improved login experience.
- Added better error messages for users.
- Improved data accuracy during registration.
- Optimized report generation.
- Updated organization settings management.

### Avoid

- Updated StudentController.js
- Modified student.routes.js
- Refactored useStudentAvailability.ts
- Changed API endpoint
- Updated schema
- Modified middleware
- Added validation in controller

---

## Language Style

Write as if explaining today's work to a manager.

Use simple English.

Prefer words like

- Added
- Improved
- Updated
- Fixed
- Completed
- Enhanced
- Organized
- Simplified
- Optimized
- Enabled
- Prevented

Avoid excessive technical jargon unless it is necessary.

Instead of

❌ Refactored API middleware for role-based authorization.

Write

✅ Improved user permission handling.

Instead of

❌ Implemented Sequelize eager loading optimization.

Write

✅ Improved data loading speed.

Instead of

❌ Added React Hook for availability state management.

Write

✅ Improved student availability management.

---

## Output Length

Choose the number of points automatically.

Examples

- Small bug fix → 1–3 points
- Small feature → 3–6 points
- Medium feature → 6–12 points
- Large module → 12–20 points
- Multiple large modules → 20–40 points

Never add unnecessary points just to reach a number.

---

## Group Similar Work

When multiple files contribute to the same feature, combine them into one task.

Example

Instead of

- Updated controller
- Updated routes
- Updated service
- Updated frontend API
- Updated validation

Write

- Completed student availability management.
- Improved duplicate student validation.
- Updated the student management workflow.
- Enhanced the user experience while managing students.

---

## Tone

Professional.
Clear.
Business-oriented.
Suitable for office task sheets.
Suitable for Git history.
Easy for non-technical people to understand.


## Golden Rule

Every point should answer this question:

"What useful work was completed today?"

If a project manager can understand the summary without knowing programming, then the commit message is written correctly.