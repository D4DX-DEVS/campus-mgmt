# Zenithia → Campus — Phase 6 Cutover & Decommission Checklist

> Manual runbook for switching `zenithiaglobalschool.com` from the standalone
> Zenithia app (Railway + Postgres) to the unified Campus Management monorepo,
> and decommissioning the old stack. **Nothing here runs automatically.** Run
> each step yourself, in order, and verify before moving on.

---

## 0. Decisions locked for Phase 6 (2026-06-08)

- **Student / staff / signatory data:** NOT migrated — local Postgres held only
  throwaway data (1 student, 0 staff, 13 programs). ZGS students/staff/signatories
  will be created fresh inside Campus Management (normal admission flow + the
  Signatories page). No bulk import.
- **Decommission:** manual, via this checklist, **only after** end-to-end verification.

---

## 1. Current state (already done — safe, no live impact)

- ✅ **ZGS organization created in live Atlas** (`bahraincampus`) via `seed:zgs`.
  - `code = ZGS`, `_id = 6a26933b53e5327d023434b3`, `websiteEnabled = true`,
    `themePreset = 1`, maroon/gold branding, `publicApiKey` generated.
- ✅ **DomainMapping for `zenithiaglobalschool.com` created as DORMANT**
  (`status: 'pending_verification'`). Domain resolution (`publicAuth.ts`,
  `routes/domains.ts`) only matches `status: 'active'`, so this row is inert.
- ✅ All Phase 1–5 code lives only on the **`shameer`** branch (NOT deployed).

### Why the live apps are NOT affected right now
| Concern | Why it's safe |
|---|---|
| Live Zenithia site (`zenithiaglobalschool.com`) | Served by **Railway + Railway Postgres**. It does not read Campus Atlas. Untouched. |
| Live Campus (`main`/`production`) | All integration work is on `shameer`, never pushed/deployed. |
| New ZGS org in Atlas | Additive only; idempotent by `code`. Existing orgs untouched. |
| New DomainMapping row | `pending_verification` → never resolved. Creating the row makes **no** Netlify/DNS call (provisioning only fires from `/api/domains` route handlers, not the model or any cron). DNS at the registrar still points to Railway. |

---

## 2. Pre-cutover verification (do BEFORE flipping anything live)

> Run the unified stack locally / on a staging deploy. Do not touch production DNS yet.

- [ ] **Create a ZGS `org_admin` user** in Campus (via platform admin → User Access,
      scoped to org `ZGS`). Use it to log into `front/`.
- [ ] **Signatories:** open `/signatories`, add the principal + a class teacher
      (with signature upload). Confirm they save (→ `signatories` collection,
      `organizationId = ZGS`).
- [ ] **Maker tools:** open each of `/makers/certificate`, `/makers/id-card`,
      `/makers/letter`, `/makers/poster`, `/makers/progress-report`,
      `/makers/notice-board`, `/makers/photo-frame`. For each:
  - [ ] StudentPicker shows the empty-state link (no students yet) — expected.
  - [ ] SignatoryPicker lists the signatories you added.
  - [ ] Generate + **download a PNG**; confirm fonts (Cinzel/Great Vibes/Playfair)
        and the ZGS logo are embedded (self-hosted `@fontsource`, same-origin logo).
  - [ ] Notice Board / Photo Frame "Add to gallery" uploads to Campus storage and
        appears under Website → Gallery.
- [ ] **Branding:** confirm makers render ZGS maroon + logo (MakerThemeSync pulls
      `getCurrentOrganization` + `/organizations/by-code/ZGS/branding`).
- [ ] **Website CMS:** under `/website`, confirm content/facilities/features/
      programs/gallery/messages CRUD works for ZGS.
- [ ] **`web/` SSR (staging):** point a staging host (or `/org/ZGS`) at the org and
      confirm marketing pages render with ZGS branding from Mongo.
- [ ] **Image CORS:** confirm `html-to-image` exports don't drop the logo (DO Spaces
      CDN must allow cross-origin image reads, or proxy via same origin).

---

## 3. Cutover (switch the live domain to the unified app)

> Only after §2 passes. This is the moment traffic moves off Railway.

- [ ] Deploy `web/` (Next SSR) with a read-capable `MONGODB_URI` (least-privilege).
- [ ] Merge `shameer` → review → deploy `api/` + `front/` (NOT auto-merge to
      `main`/`production`).
- [ ] In Campus admin, **activate** the domain: flip the ZGS DomainMapping
      `status` → `active` (or re-add via `/api/domains` so Netlify provisions SSL).
- [ ] Update DNS at the registrar: point `zenithiaglobalschool.com` (and `www`) to
      the `web/` deployment. Lower TTL beforehand for a fast rollback window.
- [ ] Verify live: branding, marketing content, contact form (→ `ContactMessage`),
      SSL/HTTPS, SEO meta/OG, sitemap/robots.

### Rollback (if cutover misbehaves)
- [ ] Repoint DNS back to Railway (TTL was lowered).
- [ ] Set the ZGS DomainMapping `status` back to `pending_verification`.
- [ ] Railway Zenithia service is still running (don't decommission until §4).

---

## 4. Decommission the old Zenithia stack (LAST — irreversible)

> Do this only after the cutover has been stable for a sensible window and you've
> taken final backups.

- [ ] **Final backup** of the Railway Postgres (`pg_dump`) — keep it archived offsite.
- [ ] Confirm no traffic is hitting the old Railway service (logs quiet, DNS fully
      propagated to `web/`).
- [ ] **Stop / delete the Zenithia Railway web service.**
- [ ] **Delete the Zenithia Railway PostgreSQL database** (single DB = MongoDB now).
- [ ] **Archive the standalone Zenithia repo** (mark read-only / archive on the host;
      keep it for history, do not delete).
- [ ] Remove any Zenithia-specific env/secrets (DATABASE_URL, etc.) from Railway.
- [ ] Update READMEs + tick Phase 6 boxes in `ZENITHIA_INTEGRATION_PLAN.md`.

---

## 5. Notes / leftovers
- No students were imported; `StudentPicker` empty-states until ZGS students are
  added through Campus's admission flow.
- `web/.env` still has `DATABASE_URL` (Postgres fallback in `data.ts`). After
  cutover + verification, remove it so `web/` is Mongo-only.
- Maker `TAGLINE`/`DOMAIN` strings in Notice Board / Progress Report are still the
  ZGS literals (cosmetic; make org-dynamic later if other orgs adopt the makers).
