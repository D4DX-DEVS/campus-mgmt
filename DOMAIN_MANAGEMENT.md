# Domain Management — Production Guide

How custom domains and subdomains are connected to organizations in the
Campus Management platform, what to configure in production, and exactly which
URL a CNAME must point to.

---

## 1. The big picture

The platform is **multi-tenant**: many organizations (schools) are served from
the same deployment. Two Netlify sites are involved:

| Site | What it serves | Env key for its domain |
|------|----------------|------------------------|
| **Public website** (`web/`, Next.js SSR) | The org's public landing site (branding + content from MongoDB) | `WEB_SITE_DOMAIN` |
| **Admin panel** (`front/`, the app) | Login + management dashboard | `NETLIFY_SITE_DOMAIN` |

A request flows like this:

```
Browser → https://school.d4dx.co
        → Netlify (site alias serves the app)
        → Next.js reads the Host header  ("school.d4dx.co")
        → DomainMapping.findOne({ domain, status: 'active' })   (MongoDB)
        → Organization.findById(mapping.organizationId)
        → branding + theme + website content rendered (SSR)
```

The mapping lives in the **`domainmappings`** MongoDB collection and is the
single source of truth for "which host belongs to which org". It is read by:

- `web/src/lib/org.ts` → `getOrgContext()` (host → org resolution for SSR)
- `api/src/routes/domains.ts` (CRUD + verification + DNS automation)

---

## 2. Two kinds of domains

### a) Subdomain — *fully automated* (recommended for most orgs)

A subdomain under **your** controlled base domain (`DOMAIN_BASE`, e.g. `d4dx.co`):

```
acme.d4dx.co
stmary.d4dx.co
```

Because you own the parent DNS zone (hosted on **Netlify DNS**), the API wires
everything automatically when an admin adds the domain — **no manual DNS by the
customer**. SSL is issued in a few minutes.

### b) Custom domain — *customer points their own domain at us*

The org brings their own domain (e.g. `www.stxavier.edu`). They must create a
**CNAME** record at their DNS provider. The admin then clicks **Verify**.

---

## 3. The CNAME target — *the one URL that matters*

When a customer connects their own domain, they point a **CNAME** at the public
website's Netlify host. The exact value is computed server-side by
`netlifyDnsService.getCnameTarget()`:

> **CNAME target = `WEB_SITE_DOMAIN`** (falls back to `NETLIFY_SITE_DOMAIN` if
> `WEB_SITE_DOMAIN` is unset).

Example: if `WEB_SITE_DOMAIN=campuswise-web.netlify.app`, then the customer
creates:

```
Type    Host / Name         Value (points to)
CNAME   www                 campuswise-web.netlify.app
```

> ⚠️ **Point custom domains at `WEB_SITE_DOMAIN` (the public site), not the
> admin panel.** The fallback to `NETLIFY_SITE_DOMAIN` exists only for legacy
> setups; if you point at the admin host the visitor lands on the login page
> instead of the school's landing page.

The admin UI never hard-codes this value — it reads it live from:

```
GET /api/domains/config
→ { cnameTarget, baseDomain, dnsAutoConfigured }
```

so the setup instructions shown to each org are always correct for the current
environment.

### Apex / root domains (`stxavier.edu` with no `www`)

DNS does not allow a CNAME on the zone apex. The org must either:

- Use an **ALIAS / ANAME** record (if their DNS provider supports it) → value =
  the CNAME target above, **or**
- Use an **A record** to Netlify's load balancer IP `75.2.60.5`.

The `verify` endpoint accepts an A-record as a fallback, but **CNAME is
preferred** for everything except the apex.

---

## 4. Environment variables (production)

Set these on the **API** service (`api/.env` / hosting env):

| Variable | Example | Purpose |
|----------|---------|---------|
| `NETLIFY_TOKEN` | `nfp_xxx` | Netlify personal access token (admin scope) |
| `NETLIFY_SITE_ID` | `a1b2c3d4-…` | The Netlify site that serves the app (for alias + SSL) |
| `NETLIFY_DNS_ZONE_ID` | `66f0…` | DNS Zone ID of your base domain on Netlify DNS |
| `DOMAIN_BASE` | `d4dx.co` | Your controlled base domain for automated subdomains |
| `WEB_SITE_DOMAIN` | `campuswise-web.netlify.app` | **Public site host → the CNAME target** |
| `NETLIFY_SITE_DOMAIN` | `campuswise-app.netlify.app` | Admin panel host (legacy CNAME fallback) |

Set these on the **Web** service (`web/.env`):

| Variable | Purpose |
|----------|---------|
| `MONGODB_URI` | Read-capable, least-privilege connection (server-only) for host→org resolution |
| `WEB_DEFAULT_ORG_CODE` | *(dev only)* org code to render on `localhost` where no Host maps |

Feature gating:

- **Subdomain automation** is active only when
  `NETLIFY_TOKEN` + `NETLIFY_DNS_ZONE_ID` + `DOMAIN_BASE` + (`WEB_SITE_DOMAIN`
  or `NETLIFY_SITE_DOMAIN`) are all set (`netlifyDnsService.isConfigured()`).
- **Alias + SSL automation** needs `NETLIFY_TOKEN` + `NETLIFY_SITE_ID`
  (`netlifyService.isConfigured()`).

If any are missing the platform still works — it just falls back to manual DNS
instructions instead of automating.

---

## 5. One-time platform setup (do this once)

1. **Host your base domain on Netlify DNS.**
   Netlify → *Domains* → *Add domain* → enter `d4dx.co`.
2. **Update nameservers at your registrar** to the Netlify nameservers shown
   (e.g. `dns1.p01.nsone.net`, …). Wait for propagation (~24–48 h).
3. **Copy the Zone ID** (Netlify → *Domains* → `d4dx.co` → DNS settings) →
   set `NETLIFY_DNS_ZONE_ID`.
4. **Add a wildcard for SSL on subdomains:** add domain `*.d4dx.co` to the
   Netlify site so one wildcard cert covers every `*.d4dx.co` org.
5. Set the env vars from section 4 on both services and redeploy.

---

## 6. Lifecycle of a domain

### Adding a **subdomain** (automated) — `POST /api/domains`

1. Admin enters `acme.d4dx.co`, type `subdomain`, picks the org.
2. API registers the host as a **Netlify site alias** (`addDomainAlias`).
   Because the zone is on Netlify DNS, Netlify auto-creates a managed
   `NETLIFY`-type DNS record for the host.
3. API confirms the managed record exists; removes any stray manual `CNAME`
   (a leftover `CNAME` + a `NETLIFY` record fight each other and leave the host
   stuck in *"propagating…"*). If the managed record hasn't appeared yet, a
   `CNAME` is created as a safety net and cleaned up on the next verify.
4. When alias + DNS are both in place → `status: active`, `sslStatus: pending`.
   SSL goes `active` within a few minutes.

> The customer does **nothing**. It just works.

### Adding a **custom domain** (manual DNS) — `POST /api/domains` then verify

1. Admin enters `www.stxavier.edu`, type `custom`, picks the org.
2. UI shows the CNAME instruction from `GET /api/domains/config`.
3. The org creates the CNAME at their DNS provider (section 3).
4. Admin clicks **Verify** → `POST /api/domains/:id/verify`:
   - Resolves the live CNAME and checks it matches `cnameTarget`
     (A-record fallback for apex).
   - On match, registers the host as a Netlify site alias and triggers SSL.
   - On success → `status: active`; on failure → `pending_verification` with a
     human-readable reason (e.g. *"CNAME points to X but should point to Y"*).

### Checking status — `GET /api/domains/:id/status`

Returns live DNS + Netlify-registration + SSL state and **auto-promotes** the
record to `active` once everything is wired. Use this to poll while SSL
provisions.

### Removing a domain — `DELETE /api/domains/:id`

Deletes the mapping, removes the Netlify site alias, and (for automated
subdomains) cleans up the DNS records. Managed `NETLIFY` records are removed by
Netlify automatically when the alias is removed.

---

## 7. State model

`DomainMapping` (`domainmappings` collection):

| Field | Values | Meaning |
|-------|--------|---------|
| `domain` | `acme.d4dx.co` | The host, unique, lowercased |
| `domainType` | `subdomain` \| `custom` | Drives automation vs manual DNS |
| `organizationId` | ObjectId | Owning org |
| `isPrimary` | bool | The org's canonical host (only one per org) |
| `status` | `active` \| `inactive` \| `pending_verification` | Only `active` resolves on the public site |
| `sslStatus` | `pending` \| `active` \| `error` | Netlify Let's Encrypt cert state |

**Important:** the public site only serves a host whose mapping is
`status: 'active'`. A domain in `pending_verification` will fall through to the
default branding.

---

## 8. How the public site resolves a request (`web/src/lib/org.ts`)

1. Read the `Host` header, normalize it (strip port, strip leading `www.`).
2. `DomainMapping.findOne({ domain, status: 'active' })` → `Organization`.
3. Build branding + theme CSS variables; render SSR.
4. **Caching:** per-request via React `cache()` (layout + metadata share one DB
   lookup) and cross-request via `unstable_cache` (300 s TTL, tag
   `org-resolve`). Purge immediately after a branding/domain change via the
   `/api/revalidate` route (purges the `org-resolve` tag).
5. **Fallbacks:** no `MONGODB_URI`, unmapped host, or a DB hiccup → default
   "Zenithia Global School" branding, so the site always renders.

---

## 9. API reference (all under `/api/domains`)

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `GET` | `/config` | public | CNAME target + base domain + whether automation is on |
| `GET` | `/resolve?domain=` | public | Host → org branding (used by the login page) |
| `GET` | `/` | platform/org admin | List an org's domains |
| `POST` | `/` | platform/org admin | Create a mapping (+ automate subdomain wiring) |
| `PUT` | `/:id` | platform/org admin | Set primary / activate / deactivate |
| `DELETE` | `/:id` | platform/org admin | Remove mapping + Netlify alias + DNS |
| `POST` | `/:id/verify` | platform/org admin | Verify DNS, register alias, kick off SSL |
| `GET` | `/:id/status` | platform/org admin | Live DNS/alias/SSL status; auto-activate |

`org_admin` is scoped to their own organization; `platform_admin` can manage
any org's domains.

---

## 10. Quick playbooks

**Give a school a ready-to-use subdomain (zero customer effort):**
1. Admin → Domains → Add → `acme.d4dx.co`, type *subdomain*, select org.
2. Wait ~2–5 min for SSL → done. Visit `https://acme.d4dx.co`.

**Connect a school's own domain `www.school.com`:**
1. Admin → Domains → Add → `www.school.com`, type *custom*, select org.
2. Tell the school to create at their DNS provider:
   `CNAME  www → <value of WEB_SITE_DOMAIN>` (shown in the UI).
3. After DNS propagates, Admin → **Verify**. SSL activates within minutes.

**Connect an apex `school.com` (no www):**
- Use ALIAS/ANAME → CNAME target, or `A → 75.2.60.5`. Then **Verify**.

---

## 11. Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Stuck in *"Netlify DNS propagating…"* | A manual `CNAME` and a managed `NETLIFY` record both exist for the host | Re-run **Verify** / **Status** — the API removes the stray CNAME automatically |
| Visitor lands on the **admin login** instead of the school site | CNAME points at `NETLIFY_SITE_DOMAIN` | Repoint CNAME at `WEB_SITE_DOMAIN` |
| Verify says *"CNAME points to X but should point to Y"* | Wrong target at the registrar | Set CNAME value to the `cnameTarget` from `/api/domains/config` |
| `sslStatus` stays `pending` | Cert not yet issued / wildcard missing | Wait a few minutes; ensure `*.d4dx.co` is added for subdomains |
| Public site shows default "Zenithia" branding on a real host | Mapping not `active`, or `MONGODB_URI` unset on `web/` | Verify the domain; confirm web env; purge `org-resolve` cache |
| Subdomain not auto-wiring | `netlifyDnsService.isConfigured()` false | Set `NETLIFY_TOKEN`, `NETLIFY_DNS_ZONE_ID`, `DOMAIN_BASE`, `WEB_SITE_DOMAIN` |
