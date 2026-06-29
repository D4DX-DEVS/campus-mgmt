# Campus Connect Architecture v2 (Master Implementation Specification)

> **Status:** Draft v2.0\
> **Target Stack** - Admin Panel: React + Vite (Netlify) - Website Host:
> Next.js (Netlify) - API: Node.js + Express (DigitalOcean) - Database:
> MongoDB Atlas - DNS / SSL: Netlify DNS

------------------------------------------------------------------------

# Purpose

This document is the implementation specification for migrating Campus
Connect into a true multi-tenant SaaS platform.

## Core Goal

Separate the **Admin Panel** from the **Public Website Host**.

Current issue:

    Custom Domain
          │
          ▼
    Admin Panel (Wrong)

Required:

    Custom Domain
          │
          ▼
    Next.js Website Host
          │
          ▼
    Express API
          │
          ▼
    MongoDB

------------------------------------------------------------------------

# High Level Architecture

``` text
                Internet
                    │
        ┌───────────┴────────────┐
        │                        │
admin.campus.d4dx.co     school.com / abc.campus.d4dx.co
        │                        │
        ▼                        ▼
 React Admin              Next.js Website Host
   Netlify                   Netlify
        │                        │
        └───────────┬────────────┘
                    ▼
          Express API (DigitalOcean)
                    │
               MongoDB Atlas
```

------------------------------------------------------------------------

# Responsibilities

## Admin Panel

-   Authentication
-   Website Builder
-   Theme Builder
-   Menu Builder
-   Event Management
-   Admissions
-   Domain Management
-   SEO Management

Never serves public websites.

------------------------------------------------------------------------

## Website Host (Next.js)

Responsibilities

-   Read Host Header
-   Resolve Tenant
-   Fetch Public Website Data
-   Render SSR
-   Generate Metadata
-   Generate Sitemap
-   Generate Robots
-   Cache Pages
-   Revalidate on Publish

Never performs CRUD operations.

------------------------------------------------------------------------

## Express API

Responsibilities

-   Authentication
-   Website CRUD
-   Theme CRUD
-   Domain CRUD
-   Public Website APIs
-   Domain Verification
-   Netlify Alias Automation

------------------------------------------------------------------------

# Required Changes

## 1. Deploy Next.js separately

Create a second Netlify site.

    Admin

    campus-admin.netlify.app

    Website

    campus-web.netlify.app

------------------------------------------------------------------------

## 2. Environment Variables

``` env
ADMIN_NETLIFY_SITE_ID=
ADMIN_SITE_DOMAIN=

WEB_NETLIFY_SITE_ID=
WEB_SITE_DOMAIN=

NETLIFY_TOKEN=
NETLIFY_DNS_ZONE_ID=

DOMAIN_BASE=campus.d4dx.co
```

Remove reliance on a single NETLIFY_SITE_ID.

------------------------------------------------------------------------

## 3. Domain Automation

Current

    Add Alias
    ↓

    Admin Site

Replace with

    Add Alias
    ↓

    Website Site

All custom domains and subdomains must point to WEB_SITE_DOMAIN.

------------------------------------------------------------------------

## 4. Public Rendering Flow

``` text
Browser
    │
Host Header
    │
Next.js
    │
GET /api/public/site?host=abc.campus.d4dx.co
    │
Express API
    │
MongoDB
    │
Website JSON
    │
Next.js SSR
    │
HTML
```

------------------------------------------------------------------------

# Public APIs

GET /api/public/site?host= GET /api/public/page?slug= GET
/api/public/menu GET /api/public/events GET /api/public/seo

These endpoints must be read-only.

------------------------------------------------------------------------

# Publishing Flow

Admin ↓

Save Website

↓

MongoDB

↓

Trigger Revalidate

↓

Next.js Cache Cleared

↓

Website Updated

------------------------------------------------------------------------

# Netlify Configuration

Two independent sites

Site A

Admin

Aliases: - admin.campus.d4dx.co

Site B

Website

Aliases: - \*.campus.d4dx.co - school.com - www.school.com

All customer domains belong here.

------------------------------------------------------------------------

# Folder Structure

    apps/
        admin/
        website/

    api/
    shared/

------------------------------------------------------------------------

# Migration Checklist

-   [ ] Deploy Next.js Website to Netlify
-   [ ] Create WEB_NETLIFY_SITE_ID
-   [ ] Keep Admin Site unchanged
-   [ ] Update domain automation
-   [ ] Update verify endpoint
-   [ ] Create public APIs
-   [ ] Remove direct Mongo access from Website (recommended)
-   [ ] Add cache revalidation
-   [ ] Add host-based tenant resolution
-   [ ] Test custom domains
-   [ ] Test wildcard subdomains
-   [ ] Test SSL issuance
-   [ ] Load test with multiple campuses

------------------------------------------------------------------------

# Future Sections

Expand this document with: 1. Complete database schema 2. API contracts
3. Mermaid sequence diagrams 4. Security model 5. Permissions 6.
Deployment runbook 7. Monitoring 8. Backup strategy 9. Disaster recovery
10. Scaling to thousands of campuses

This file is intended to be the master architecture specification for
Campus Connect v2.
