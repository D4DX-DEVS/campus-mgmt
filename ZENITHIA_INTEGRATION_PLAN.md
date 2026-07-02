# Zenithia ⇄ Campus Management — Integration Master Plan

> **Goal:** Turn the **Zenithia Global School** website (Next.js, live on
> `zenithiaglobalschool.com`) into a **reusable, multi-tenant website template** that is
> driven **dynamically** by the **Campus Management** platform (the source of truth for
> organizations, branches, classes, divisions, subjects, staff and students).
> **No codebase merge** — the two apps stay separate and talk over a clean **API
> integration**. Each organization gets the *same* website, themed by *its own* logo,
> favicon and colors.

> **Branch policy (hard rule):**
> - All Campus Management work happens on the **`shameer`** branch. **Never** push to
>   `main` / `production` — they are **live**.
> - The Zenithia website is **also live**. Website changes go through a feature branch and
>   are only deployed after review.

---

## 0. TL;DR — The Decisions (LOCKED ✅ — confirmed by Shameer 2026-06-08)

| # | Question | **Decision** | Why |
|---|---|---|---|
| — | School ID **or** domain mapping? | **Domain mapping** (already built: `DomainMapping` + `/api/domains/resolve`) | Zero new infra, already powers SSL + branding resolve. School ID is the internal key it resolves *to*. |
| — | Where does academic data live? | **Campus Management = single source of truth** | Class / Division / Subject / Staff / Student already exist there, org+branch scoped. |
| — | How does the website read it? | **New public, read-only, org-scoped API** (`/api/public/*`) + per-org **public API key** | Website is unauthenticated; we must never expose the admin JWT API publicly. |
| **1** | Where does website marketing content (hero, gallery, programs) live? | ✅ **Move into Campus Management** (Option A) — org-scoped `WebsiteContent` module | One admin panel, true multi-tenant. |
| **2** | Where do the maker tools (certificate / ID card / letter / poster / progress report) live? | ✅ **Move into Campus Management** frontend (consume internal data directly) | Single admin surface; org branding + students/staff already there. |
| **3** | Public **student directory** in the public API? | ✅ **NO** — never expose student lists publicly | Privacy. Maker tools live *inside* Campus Management (authenticated), so they read students via the **admin** API, not the public one. |
| **4** | Zenithia Postgres / local data layer? | ✅ **Fully retire.** Single database = **MongoDB**. Complete map into Campus Management | One DB, no duplication. Website becomes a pure dynamic template. |
| **5** | How many theme presets? | ✅ **4 presets** | Selectable from the Features section per org. |
| **6** | Keep website as a separate app, or move it *into* Campus Management? | ✅ **Move in** — website becomes the `web/` Next.js app in the Campus Management **monorepo**, reads the **same MongoDB** (SSR). Zenithia standalone app/repo/DB is **deleted**. | True one-application; one DB; SEO preserved via Next SSR. See §1C. |
| **7** | Hosting topology — one domain or subdomains? | ✅ **Subdomains** (Option 1): `admin.<platform>.com` = admin SPA, `api.<platform>.com` = API, each school's own brand domain = `web/` public site. | Central admin login + per-school SEO domains; independent deploy/scale. See §14. |
| — | How does theming work? | Extend `Organization` branding → website applies **CSS variables** + **theme preset (1–4)** | Branding fields already exist (`logo`, `favicon`, `primaryColor`, `tagline`…). |

> **Net effect of the locked decisions:** There is **one project** (the Campus Management
> monorepo) and **one database** (MongoDB). The public website is the `web/` Next.js app
> inside it, server-rendering each org by `Host`. **All** admin/management — marketing CMS
> **and** the maker tools — lives in Campus Management. The public REST API exposes **only**
> public site content + branding (NO student/staff PII); SSR reads Mongo directly so the
> website needs no public API key.

---

## 1. Current State — What Each Project Already Has

### 1A. Campus Management (`/Campus management/campusManagement`)
**Stack:** Express + TypeScript + MongoDB (Mongoose) API · React + Vite + Tailwind +
shadcn/ui frontend · Netlify (SPA + auto domain/SSL).

**Multi-tenancy is already real:**
- `Organization` model with **full branding**: `logo`, `favicon`, `sidebarLogo`,
  `receiptLogo`, `pageTitle`, `tagline`, `primaryColor`, plus business settings
  (`currency`, `taxId`, `country`…), `enabledFeatures[]`.
- `Branch` (an org has many branches).
- `DomainMapping` model + **public** `GET /api/domains/resolve?domain=` → returns org
  branding for a hostname (no auth). Auto-provisions DNS/SSL via Netlify.
- `OrgBrandingContext` (frontend) already resolves branding by `window.location.hostname`
  or `/org/:slug` and applies favicon/title.
- `GET /api/organizations/by-code/:slug/branding` for slug-based resolve.

**Academic / people models (org + branch scoped):**
`AcademicYear, Class, Division, Subject, Department, Designation, Staff, StaffCategory,
Student, TeacherAllocation, Exam, MarkSheet, Attendance, Timetable, Homework,
Announcement` … and finance/LMS modules.

**Org-level templates:** `/api/org-templates/*` manages **org-level** (branchId = null)
Classes, Subjects, Divisions, Departments, etc. — exactly the "shared defaults" concept.

**Auth:** JWT (`Authorization: Bearer`), roles incl. `platform_admin`, `org_admin`; the
`authenticate` middleware enforces **org-level and branch-level isolation** automatically.

**Routes already mounted (`server.ts`):** `auth, organizations, org-templates, users,
branches, students, staff, classes, divisions, departments, designations,
staff-categories, subjects, exams, marks, attendance, domains, features, …`.

### 1B. Zenithia Global School (`/zenithia global school`)
**Stack:** Next.js 14 App Router + TypeScript + Prisma + **PostgreSQL** · Tailwind
(hardcoded brand: maroon `#6E1E3C`, gold `#C6A875`) · Railway (`zenithiaglobalschool.com`).

**Public site** (`src/app/(site)`): home, about, programs, facilities, gallery, contact.
**Admin panel** (`src/app/admin/(panel)`): Site Content, Facilities, Features, Programs,
Gallery, Messages, **Students**, **Signatories**, and **design/maker tools** (Poster,
Photo Frame, Notice Board, Progress Report, Certificate, ID Card, Letters & TC).

**Prisma models:** `AdminUser, SiteSetting(singleton), Facility, Feature, GalleryImage,
Program, ContactMessage, ReportSettings`, and **(added this week)** `Student`, `Staff`
(+ a now-unused `ReportStaff`).

**Key fact:** Zenithia's `Student`/`Staff`/class concepts are a **local, single-school
duplicate** of what Campus Management already models per-org. **This is the #1 duplication
to remove.**

---

## 1C. Decision #6 ✅ (2026-06-08) — ONE application: website moves *into* Campus Management

Instead of keeping the Zenithia website as a **separate Next.js app/repo/DB**, the website
becomes a **third app inside the Campus Management monorepo**, rendering from the **same
MongoDB**, per organization. **Zenithia Global School ceases to exist as a standalone
project.**

> **Why not just fold it into the existing Vite SPA?** The Vite admin frontend is
> **client-rendered → no SEO**. A public school website **must** be server-rendered for SEO
> (meta/OG tags, sitemap, fast first paint, crawlability). So we keep **Next.js (SSR)** for
> the public site — but move it *into* the Campus Management repo and point it at the same
> Mongo. That is the real "one application" without losing SEO.

### Monorepo layout (one repo, one DB, one pipeline — all on `shameer`)
```
campusManagement/                ← single repo / single project
├── api/        Express + Mongoose         (data layer — admin JWT API)
├── front/      Vite SPA  → admin.*         (management + maker tools)
├── web/        Next.js   → zenithiaglobalschool.com & every org domain
│               (public website · SSR · reads MongoDB via shared models)
└── shared/     Mongoose models + types     (imported by api/ AND web/)
```

- **`web/` resolves the org by `Host`** (or `/org/:slug`) → renders that org's theme +
  content, **reading MongoDB directly server-side** through the shared models.
- Because SSR reads Mongo directly, the **public REST API key flow becomes OPTIONAL** for the
  website itself (still useful later for native/mobile/external clients). `/api/public/*` is
  kept only for non-SSR or third-party consumers.
- **Net result:** one repo, one MongoDB, one deploy flow. The separate Zenithia app, its
  Prisma layer, and its PostgreSQL DB are **all removed** (satisfies Decision #4).

### Honest trade-off
There are still **3 runtimes** (Express API + Vite static admin + Next SSR site) because you
cannot collapse Next and Express into a single process **and** keep SEO + the existing admin
SPA. But they live in **one repo with one workflow and one database** — that is the practical
meaning of "one application" here. (A future, larger refactor could migrate the Express API
into Next.js Route Handlers to reach 2 runtimes; out of scope for now.)

---

## 2. Target Architecture

```
        ┌───────────────── CAMPUS MANAGEMENT MONOREPO (one repo) ─────────────────┐
        │                                                                          │
        │   shared/  Mongoose models + types  ──────────────┐                      │
        │                                                   │                      │
        │   ┌──────────────────────────────┐   ┌────────────┴───────────────┐      │
        │   │ api/  Express + Mongoose      │   │ web/  Next.js (SSR)         │      │
        │   │ admin JWT API + /api/public/* │   │ public website · reads      │      │
        │   │                               │   │ MongoDB DIRECTLY via shared │      │
        │   └──────────────┬───────────────┘   │ models · org by Host        │      │
        │                  │                    │ zenithiaglobalschool.com    │      │
        │   ┌──────────────┴───────────────┐    │ otherschool.com … N tenants │      │
        │   │ front/  Vite SPA (admin)      │    └────────────┬───────────────┘      │
        │   │ manage EVERYTHING:            │                 │                      │
        │   │ • academics/people            │                 │                      │
        │   │ • website CMS                 │        ┌────────┴─────────┐            │
        │   │ • maker tools                 │        │   MongoDB (ONE)  │◀───────────┤
        │   │ • branding/themes             │────────▶│  per-org data    │            │
        │   └──────────────────────────────┘        └──────────────────┘            │
        └──────────────────────────────────────────────────────────────────────────┘
            front/ + api/ talk over JWT API.   web/ reads Mongo directly (SSR) +
            optionally /api/public/* for non-SSR/3rd-party clients.
```

**Request flow for the website (`web/`, SSR):**
1. Browser hits `zenithiaglobalschool.com`.
2. Next.js server reads the `Host` header → resolves it to an Organization (DomainMapping)
   **directly in MongoDB** via the shared models (cached).
3. Server loads that org's branding/theme + `WebsiteContent` (hero, facilities, features,
   programs, gallery) **directly from Mongo** — no HTTP round-trip needed.
4. Renders SSR with the org's theme preset + logo/favicon/colors. SEO-ready.
5. **Maker tools live in `front/` (admin), not on the public site** — they read
   students/staff/branding from the admin API. The public site never exposes PII.

---

## 3. The Public API Layer (optional — for non-SSR / third-party clients)

Because the `web/` site is SSR **inside the monorepo** and reads MongoDB directly (Decision
#6), it does **not** need this API for normal page rendering. The public API is kept for
**external/native/mobile clients** or any non-SSR consumer. The admin API requires a user
JWT; this public namespace is **separate, read-only, org-scoped**.

### 3.1 Auth model for the website
- Each `Organization` gets a **`publicApiKey`** (random, rotatable) + **`websiteEnabled`**
  flag.
- Website sends `x-api-key: <publicApiKey>` (server-to-server from Next.js server
  components — key stays on the server, never shipped to the browser).
- A `publicAuth` middleware resolves the key → injects `req.organizationId`, then **all
  queries are forced to that org**. Rate-limited.

### 3.2 Endpoints (all read-only, **public site content only**)
| Endpoint | Returns |
|---|---|
| `GET /api/public/site/resolve?domain=` | org id + branding + theme preset + enabledFeatures (no key needed — like `domains/resolve`) |
| `GET /api/public/site/content` | website CMS: hero, about, features, facilities, programs, gallery (see §9) |
| `POST /api/public/contact` | accept contact-form submissions → store as `ContactMessage`/lead |

> **Privacy guard (Decision #3 = NO public student directory):** the public API exposes
> **only** marketing site content + branding. **No** `/public/students`, **no**
> `/public/staff`, **no** class/subject lists. Student & staff PII never crosses the public
> boundary. The maker tools that need students/staff run **inside Campus Management**
> (authenticated admin), so they read that data through the normal **admin** API — never the
> public one.

---

## 4. Multi-Tenant Theming (logo · favicon · colors · theme presets)

### 4.1 Extend `Organization` branding (additive, non-breaking)
Add fields:
- `secondaryColor`, `accentColor` (e.g. Zenithia gold), `bgColor`, `textColor`.
- `themePreset: 1 | 2 | 3 | 4` (layout/skin selector shown in the **Features** section).
- `fontFamily` (optional).
- `socialLinks`, `mapEmbed`, SEO `metaDescription` / `ogImage`.

### 4.2 Website applies them
- Server resolves branding → injects **CSS custom properties** on `<html>`:
  `--brand`, `--brand-700`, `--gold`, `--ink`, `--bg`… Tailwind config switches its brand
  palette to read from these variables (replaces the hardcoded hex).
- `themePreset` selects one of **4 prebuilt skins** (hero layout, card style, header style).
  Same content, different look — switchable from Campus Management admin.
- `logo`, `favicon`, `pageTitle`, `tagline` flow straight in (already exist).

### 4.3 Theme presets (the "Features → theme 1/2/3/4")
Define 4 presets as a config map in the website
(`themes/preset-1.ts … preset-4.ts`): each preset = `{ colors, radii, heroVariant,
sectionOrder }`. Admin just stores the number; website resolves the preset and overlays the
org's colors/logo on top.

---

## 5. Maker Tools — MOVED into Campus Management (Decision #2 ✅)

The 5 maker tools (certificate · ID card · letter / TC · poster · progress report) **move out
of the Zenithia website** and become a module **inside Campus Management's admin frontend**.

- **Why:** Campus Management already holds the org's students, staff, classes and branding
  in one authenticated place. Running the tools there means they read data **directly**
  (admin API, MongoDB) — no public exposure of students/staff, no duplicate data layer.
- **Port the React components** (`CertificateMaker`, `IdCardMaker`, `LetterGenerator`,
  `PosterGenerator`, `ProgressReportMaker`, `StudentPicker`, `SignatoryPicker`) from the
  Next.js website into the Vite/React Campus Management frontend. They are framework-portable
  (plain React + Tailwind + `html-to-image`); main changes:
  - Data fetch: Next server actions → Campus admin API hooks (`/api/students`, `/api/staff`,
    `/api/classes`) already org+branch scoped.
  - Image upload: Next `/api/upload` → Campus `/api/upload` route.
  - Fonts: ensure self-hosted fonts embed in exported PNG (same `next/font` → local @font-face).
- **Branding:** logo, colors, signatures come from the resolved **Organization** →
  certificates/IDs render in *that* org's identity automatically. Any org gets working maker
  tools with **zero per-org code**.
- After the port + verification, the Zenithia website's maker tools + their `Student`/`Staff`
  Prisma tables are **removed** (see §8).

---

## 6. Domain Mapping — Wiring Zenithia In (the concrete first link)

1. In Campus Management (admin), ensure a **"Zenithia Global School" Organization** exists
   (create if missing) with code e.g. `ZGS`, currency `INR`, brand colors maroon/gold,
   logo + favicon uploaded.
2. Add a **`DomainMapping`**: `zenithiaglobalschool.com → ZGS org`, `domainType: custom`,
   `isPrimary: true`. (`/api/domains` already does this, incl. Netlify alias — but Zenithia
   is on **Railway**, so for the *website* we only need the **resolve** record, not Netlify
   SSL. Add a `servedBy: 'railway' | 'netlify'` note so Netlify alias creation is skipped
   for Railway-served domains.)
3. Generate the org's **`publicApiKey`**; put it in the website's Railway env as
   `CAMPUS_API_URL` + `CAMPUS_API_KEY`.
4. Website resolves `zenithiaglobalschool.com` → `ZGS` and renders dynamically.

> Result: the *same* Next.js deployment can serve `zenithiaglobalschool.com` **and**
> `otherschool.com` — each resolves to its own org + theme.

---

## 7. Data Migration — Zenithia → Campus Management

The real Zenithia data (5 classes, students, staff, signatories, programs, gallery) becomes
**org `ZGS`** data inside Campus Management.

- **Students/Staff:** export current Zenithia rows (or the planned bulk lists) → import via
  Campus Management's existing student/staff import (`students` route supports bulk; there's
  a `BranchImport` page). Map class "1".."5" → Campus `Class` docs (org-level or under a
  "Main" branch).
- **Classes/Divisions/Subjects:** create as **org-level templates** (`/api/org-templates`).
- **Signatories:** Zenithia's global `Staff` (teacher/principal/admin/manager) → Campus
  `Staff` with `category`/`designation` + signature upload.
- **Website content** (hero, facilities, features, programs, gallery): → `WebsiteContent`
  module (§9).

---

## 8. Duplications to Eliminate (Decision #4 ✅ — single DB = MongoDB, retire Postgres)

| Duplicate | Keep | Remove |
|---|---|---|
| Student records | Campus Management `Student` (MongoDB) | Zenithia Prisma `Student` + actions + Students admin page |
| Staff / signatories | Campus Management `Staff` (MongoDB) | Zenithia Prisma `Staff` + unused `ReportStaff` + actions + Signatories admin page |
| Class / division / subject lists | Campus Management | Any hardcoded class arrays in Zenithia maker tools |
| Branding / theme | Campus Management `Organization` | Zenithia hardcoded Tailwind hex + `SiteSetting` brand fields |
| Marketing CMS (facilities/features/programs/gallery/hero) | Campus Management `WebsiteContent` (MongoDB) | Zenithia Prisma `Facility/Feature/Program/GalleryImage/SiteSetting` |
| Maker tools | Campus Management frontend | Zenithia website maker-tool pages |
| **The entire Zenithia PostgreSQL database** | — | **Decommission** once everything is migrated to MongoDB |

> **End state:** the standalone Zenithia project no longer exists. Its UI lives as `web/`
> **inside the Campus Management monorepo**, with **NO Prisma, NO Postgres, NO separate
> `/api/upload`, NO separate admin** — it reads MongoDB via shared models (SSR). All
> persistence is **MongoDB** inside Campus Management.

> **Caution:** retire Zenithia tables/DB **only after** the migrated content renders
> correctly from MongoDB, since the site is live.

---

## 9. Website Marketing Content — MOVED into Campus Management (Decision #1 ✅, Option A)

The marketing content (hero, about, facilities, features, programs, gallery) currently in
Zenithia's Postgres is **migrated into Campus Management (MongoDB)** as org-scoped models:

- `WebsiteContent` (singleton per org: hero, about, sections order, SEO, social links, map).
- `WebsiteFacility`, `WebsiteFeature`, `WebsiteProgram`, `WebsiteGallery` (org-scoped lists).
- Managed from a new **"Website"** section in the Campus Management admin frontend.
- The `web/` Next.js app reads everything **directly from MongoDB (SSR)** via shared models;
  `GET /api/public/site/content` is also exposed for non-SSR/third-party clients.

> This makes the website **truly multi-tenant**: every org edits its own site content from
> the *same* Campus Management admin, and the *same* `web/` deployment renders it by `Host`.

---

## 10. Phased Task Breakdown (one-by-one, all on `shameer` / website feature branch)

### Phase 0 — Setup & analysis ✅
- [x] Create `shameer` branch in Campus Management.
- [x] Analyze both codebases, confirm `DomainMapping` + branding exist.
- [x] Confirm decisions with stakeholder (Shameer) — see §12 (all locked).

### Phase 1 — Monorepo + shared models + data foundation (Campus Management, `shameer`)
- [ ] Bring the Zenithia Next.js app into the monorepo as **`web/`** (copy source, drop
      Prisma/Postgres). Set up workspace tooling so `web/` + `api/` build in one repo.
- [ ] Create **`shared/`** package: extract Mongoose models + types usable by `api/` AND
      `web/` (server-side). Wire path aliases / package references.
- [ ] Add `publicApiKey`, `websiteEnabled`, theme fields (`secondaryColor`, `accentColor`,
      `bgColor`, `textColor`, `themePreset`, `fontFamily`, social/SEO) to `Organization`
      (additive, non-breaking).
- [ ] `WebsiteContent` + `WebsiteFacility/Feature/Program/Gallery` models (org-scoped).
- [ ] `publicAuth` middleware + `routes/public.ts`: `site/resolve`, `site/content`,
      `contact` **only** (for non-SSR/3rd-party clients; NO students/staff/classes).
- [ ] Confirm no PII leaks through any public endpoint.

### Phase 2 — Org + domain wiring
- [ ] Create/verify **ZGS** organization with branding (logo, favicon, maroon/gold,
      themePreset).
- [ ] Add `DomainMapping` for `zenithiaglobalschool.com` (add `servedBy` note; pick hosting
      for `web/` — Railway/Render/Vercel — and point the domain there).
- [ ] Generate `publicApiKey` for ZGS (optional, for external clients).

### Phase 3 — `web/` SSR: org resolve from Mongo + theming
- [ ] `web/` env: `MONGODB_URI` (read access) for direct SSR queries via shared models.
- [ ] Server util `getOrgContext()` — resolve `Host` → Organization **directly in Mongo**
      (cached). `/org/:slug` fallback.
- [ ] Replace hardcoded Tailwind brand with **CSS variables** fed by org branding.
- [ ] Implement **4 theme presets**; wire `themePreset` selector (Features section).
- [ ] Apply logo / favicon / title / tagline dynamically (per resolved org).

### Phase 4 — Website CMS content (Campus Management admin + `web/` render)
- [ ] "Website" admin section in Campus Management frontend (manage hero/facilities/
      features/programs/gallery per org).
- [ ] `web/` renders all marketing sections by reading `WebsiteContent` **directly from
      Mongo (SSR)**.
- [ ] Contact form → store as `ContactMessage` (via API or direct model write).
- [ ] Migrate Zenithia marketing content into ZGS `WebsiteContent`.

### Phase 5 — Port maker tools INTO Campus Management (Decision #2)
- [ ] Port `CertificateMaker / IdCardMaker / LetterGenerator / PosterGenerator /
      ProgressReportMaker / StudentPicker / SignatoryPicker` into Campus Management `front/`.
- [ ] Rewire data: pickers → admin API (`/api/students`, `/api/staff`, `/api/classes`);
      uploads → Campus `/api/upload`.
- [ ] Branding from resolved Organization; verify exported PNG embeds fonts + logo.

### Phase 6 — Migrate data & decommission the old Zenithia project (Decision #4 + #6)
- [x] ~~Import Zenithia students/staff/signatories into ZGS~~ — **SKIPPED** (local Postgres
      held only throwaway data: 1 student / 0 staff / 13 programs). ZGS students/staff/
      signatories created fresh in Campus (admission flow + Signatories page). No bulk import.
- [x] ZGS organization seeded in **live Atlas** (`code=ZGS`, `_id 6a26933b53e5327d023434b3`),
      domain mapping created **DORMANT** (`pending_verification`) so the live site is untouched.
- [ ] Verify `web/` site + maker tools end-to-end against ZGS (manual — see
      `ZENITHIA_PHASE6_CUTOVER.md` §2).
- [ ] Cutover + **decommission** Zenithia PostgreSQL + archive standalone repo/Railway
      service — **manual runbook**: `ZENITHIA_PHASE6_CUTOVER.md` §3–§4.

### Phase 7 — QA, deploy, document
- [ ] Test a **second** org on the same `web/` deployment (proves multi-tenant). *(Manual — procedure in `ZENITHIA_PHASE6_CUTOVER.md`; resolve a 2nd org via `WEB_DEFAULT_ORG_CODE` in dev, or a 2nd active `DomainMapping`.)*
- [x] Performance/caching pass (ISR / edge cache for org resolve + content). *(`web/src/lib/org.ts` + `data.ts`: Mongo reads wrapped in `unstable_cache`, host/org-keyed, 300s TTL, tags `org-resolve` + `website-content`. On-demand purge via `POST /api/revalidate` (secret-guarded by `REVALIDATE_SECRET`). `(site)` stays dynamic for Host-based multi-tenancy; only DB round-trips are cached.)*
- [ ] Deploy `web/` (review first). PR `shameer` → review (NOT auto-merge to main/production). *(Manual — never push; see runbook §3.)*
- [x] Update READMEs + this plan's checkboxes. *(web/README.md caching + multi-tenant notes; this section.)*

---

## 11. Risks & Safeguards
- **Both apps are live.** Never push Campus Management `main`/`production`; never auto-deploy
  the website from an unreviewed branch. Use staging/preview.
- **PII exposure** via public API → public endpoints expose **only** site content +
  branding; **no** student/staff endpoints exist publicly (Decision #3).
- **API key leakage** → key used only server-side in Next.js; rotatable; rate-limited.
- **Caching staleness** → short TTL + on-demand revalidation when admin edits.
- **Migration data loss** → import into ZGS (MongoDB) first, verify, then decommission
  Postgres last.
- **Single DB (MongoDB)** → no Postgres after migration.
- **`web/` direct Mongo access** → SSR reads need a read-capable `MONGODB_URI`; keep it
  server-only, least-privilege; never expose Mongo to the browser.

---

## 12. Decisions — RESOLVED ✅ (Shameer, 2026-06-08)
1. **Marketing CMS:** ✅ **Option A** — move into Campus Management (`WebsiteContent` module).
2. **Maker tools location:** ✅ **Move into Campus Management** frontend (`front/`).
3. **Student directory in public API:** ✅ **No** — public API never exposes students/staff.
4. **Zenithia Postgres:** ✅ **Fully retire.** Complete map to Campus Management; **single DB =
   MongoDB.**
5. **Theme presets:** ✅ **4 presets.**
6. **One application:** ✅ **Move the website into the Campus Management monorepo** as `web/`
   (Next.js SSR, reads the same MongoDB via shared models). The standalone Zenithia
   app/repo/DB is **deleted**. SEO preserved via Next SSR. (See §1C.)

---

## 13. What Happens Next
All decisions locked — work proceeds **Phase 1 → 7**, committing only to the **`shameer`**
branch in the Campus Management monorepo, with reviews before anything reaches a live
`main`/`production`.

**Immediate next step (Phase 1):** on `shameer`, set up the monorepo (`api/`, `front/`,
`web/`, `shared/`), bring the Zenithia Next.js UI in as `web/` (drop Prisma/Postgres),
extract shared Mongoose models, extend the `Organization` model (branding/theme +
`publicApiKey`/`websiteEnabled`), and add the `WebsiteContent` models.

---

## 14. Hosting Topology — Decision #7 ✅ (Option 1: subdomains)

One repo, but **three independently deployed services**, separated by **subdomain**. The
admin lives in **one central place**; each school's public site lives on **its own brand
domain** — all served by the *same* `web/` deployment (resolved by `Host`).

| URL | Service | Type | Suggested host |
|---|---|---|---|
| `admin.<platform>.com` | `front/` (Vite admin SPA + maker tools) | **Static** (build → HTML/JS/CSS) | Netlify / Vercel / any static/CDN |
| `api.<platform>.com` | `api/` (Express + Mongoose) | **Node server** (always-on) | Railway / Render |
| `zenithiaglobalschool.com` **+ every org domain** | `web/` (Next.js public site) | **Node server** (SSR, always-on) | Railway / Render / Vercel |

> `<platform>` = the central management domain (e.g. `campuswise.com`). Pick one and keep
> `admin.` + `api.` under it; org public sites keep their own brand domains.

### How the pieces talk
- **Browser → `front/` (admin):** loads the static SPA from `admin.<platform>.com`; calls
  `api.<platform>.com` with the JWT. CORS on `api/` allows the admin origin.
- **Browser → `web/` (public site):** hits `zenithiaglobalschool.com`; Next **server** reads
  the `Host`, resolves the org, and **reads MongoDB directly (SSR)**. No browser→API call
  needed for page render.
- **Org branding on the admin login:** all schools log in at the *same* `admin.<platform>.com`;
  branding applies after resolve (already handled by `OrgBrandingContext`).

### Servers — how many?
- **Running Node processes: 2** (`api/` + `web/`). `front/` is static → **no server**.
- They can run on **one machine** (e.g. one Railway project with two services, or one VPS
  with a reverse proxy) or scale to separate machines later. "One domain feel" is achieved by
  subdomains on the same DNS zone — no shared process required.

### Per-school custom domain flow (multi-tenant)
1. School points its domain (e.g. `otherschool.com`) at the `web/` host (CNAME/A record) and
   adds it as a `DomainMapping` → org.
2. SSL auto-provisions on the `web/` host (existing Netlify-style flow, or the host's
   automatic certs).
3. The *same* `web/` deployment now serves that school, themed by its org branding.

### Why Option 1 (not path-based on one domain)
- Each school's public site needs **its own brand domain** for marketing/SEO — path-based
  (`oneschool.com/admin`) would scatter admin across every org domain and break the single
  central login.
- Independent **deploy + scale + blast-radius**: a crash or deploy of one service doesn't take
  the others down.
- Minimal **CORS/SSL** complexity: subdomains are the standard, well-supported pattern.
