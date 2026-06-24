/**
 * Migration: Zenithia (Postgres) website content  ->  Campus (MongoDB) ZGS org.
 *
 * Copies the public marketing-site content from the standalone Zenithia app's
 * Postgres database into the org-scoped Campus website collections, and
 * re-hosts every referenced image onto Campus's DigitalOcean Spaces CDN so the
 * migrated content is fully self-contained (Zenithia + its Railway volume can
 * be decommissioned afterwards).
 *
 *   Postgres model   ->  Mongo collection (org-scoped)
 *   ──────────────────────────────────────────────────
 *   SiteSetting      ->  WebsiteContent      (singleton per org)
 *   Facility         ->  WebsiteFacility
 *   Feature          ->  WebsiteFeature
 *   Program          ->  WebsiteProgram
 *   GalleryImage     ->  WebsiteGallery
 *   ContactMessage   ->  ContactMessage
 *
 * Idempotent: sections upsert by (organizationId, title); content upserts by
 * organizationId; messages insert only when an identical lead is absent. Images
 * are de-duplicated by source URL within a run. Safe to re-run.
 *
 * Env (read from api/.env — gitignored):
 *   MONGODB_URI          (existing)   target Campus Atlas
 *   DO_SPACES_*          (existing)   target CDN
 *   ZENITHIA_PG_URL      REQUIRED     source Postgres connection string (Railway)
 *                                     (falls back to DATABASE_URL if unset)
 *   ZENITHIA_MEDIA_BASE  optional     base URL to download /media + missing static
 *                                     images (default https://zenithiaglobalschool.com)
 *   ZENITHIA_PUBLIC_DIR  optional     local folder checked first for static images
 *   ZGS_ORG_CODE         optional     target org code (default ZGS)
 *
 * Usage:
 *   npx ts-node src/migrations/migrate-zenithia-website.ts --dry-run
 *   npx ts-node src/migrations/migrate-zenithia-website.ts
 *   npx ts-node src/migrations/migrate-zenithia-website.ts --replace   # wipe org sections first
 */

import * as mongoose from 'mongoose';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { Client as PgClient } from 'pg';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { Organization } from '../models/Organization';
import { WebsiteContent } from '../models/WebsiteContent';
import {
  WebsiteFacility,
  WebsiteFeature,
  WebsiteProgram,
  WebsiteGallery,
} from '../models/WebsiteSections';
import { ContactMessage } from '../models/ContactMessage';
import { doSpacesService } from '../services/doSpacesService';

// ── Flags & config ──────────────────────────────────────────────────────────
const DRY_RUN = process.argv.includes('--dry-run');
const REPLACE = process.argv.includes('--replace');

const MEDIA_BASE = (process.env.ZENITHIA_MEDIA_BASE || 'https://zenithiaglobalschool.com').replace(/\/+$/, '');
const PUBLIC_DIR =
  process.env.ZENITHIA_PUBLIC_DIR ||
  '/Users/d4-ceo/Desktop/zenithia global school/public';
const ORG_CODE = process.env.ZGS_ORG_CODE || 'ZGS';

// ── Image re-hosting ──────────────────────────────────────────────────────────
const cdnCache = new Map<string, string>(); // source url/path -> Campus cdnUrl
const imgStats = { uploaded: 0, reused: 0, skipped: 0, failed: 0 };

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
};

function mimeOf(name: string): string {
  return MIME_BY_EXT[path.extname(name).toLowerCase()] || 'application/octet-stream';
}

async function fetchBytes(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`      ⚠️  download ${res.status} for ${url}`);
      return null;
    }
    return Buffer.from(await res.arrayBuffer());
  } catch (e) {
    console.warn(`      ⚠️  download failed for ${url}: ${e instanceof Error ? e.message : e}`);
    return null;
  }
}

/** Resolve a Zenithia image reference to raw bytes + a filename. */
async function loadImage(
  src: string
): Promise<{ buffer: Buffer; filename: string; mime: string } | null> {
  // Absolute URL — download directly.
  if (/^https?:\/\//i.test(src)) {
    const buffer = await fetchBytes(src);
    if (!buffer) return null;
    const filename = path.basename(new URL(src).pathname) || 'image';
    return { buffer, filename, mime: mimeOf(filename) };
  }

  const rel = src.startsWith('/') ? src : `/${src}`;
  const filename = path.basename(rel) || 'image';

  // Static assets committed to the Zenithia repo (e.g. /facilities, /programs).
  const localPath = path.join(PUBLIC_DIR, rel);
  if (fs.existsSync(localPath) && fs.statSync(localPath).isFile()) {
    return { buffer: fs.readFileSync(localPath), filename, mime: mimeOf(filename) };
  }

  // Otherwise (e.g. /media/uploads from the Railway volume) fetch from the live site.
  const buffer = await fetchBytes(`${MEDIA_BASE}${rel}`);
  if (!buffer) return null;
  return { buffer, filename, mime: mimeOf(filename) };
}

/** Re-host a single image onto Campus CDN, returning the new cdnUrl. */
async function rehost(src?: string | null): Promise<string | undefined> {
  const s = (src || '').trim();
  if (!s) return undefined;
  if (s.startsWith('data:')) return s; // inline image, leave as-is
  if (cdnCache.has(s)) {
    imgStats.reused++;
    return cdnCache.get(s);
  }

  const loaded = await loadImage(s);
  if (!loaded) {
    imgStats.failed++;
    console.warn(`      ⚠️  could not load image, leaving URL empty: ${s}`);
    return undefined;
  }

  if (DRY_RUN) {
    imgStats.uploaded++;
    const fake = `https://cdn.example/zenithia/${loaded.filename}`;
    cdnCache.set(s, fake);
    console.log(`      ↑ (dry-run) would upload ${loaded.filename} (${loaded.buffer.length} bytes)`);
    return fake;
  }

  const res = await doSpacesService.uploadFile(loaded.buffer, loaded.filename, loaded.mime);
  if (!res.success || !res.cdnUrl) {
    imgStats.failed++;
    throw new Error(`CDN upload failed for ${s}: ${res.message}`);
  }
  imgStats.uploaded++;
  cdnCache.set(s, res.cdnUrl);
  console.log(`      ↑ uploaded ${loaded.filename} -> ${res.cdnUrl}`);
  return res.cdnUrl;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function dateToString(d: unknown): string | undefined {
  if (!d) return undefined;
  const dt = d instanceof Date ? d : new Date(String(d));
  if (Number.isNaN(dt.getTime())) return undefined;
  return dt.toISOString().slice(0, 10); // YYYY-MM-DD
}

async function pgRows(client: PgClient, table: string, orderBy?: string): Promise<any[]> {
  try {
    const sql = `SELECT * FROM "${table}"${orderBy ? ` ORDER BY ${orderBy}` : ''}`;
    const r = await client.query(sql);
    return r.rows;
  } catch (e) {
    console.warn(`   ⚠️  could not read "${table}": ${e instanceof Error ? e.message : e}`);
    return [];
  }
}

// ── Main ───────────────────────────────────────────────────────────────────────
async function migrate() {
  console.log('═'.repeat(70));
  console.log(`Zenithia -> Campus website migration${DRY_RUN ? '  (DRY-RUN)' : ''}${REPLACE ? '  (REPLACE)' : ''}`);
  console.log('═'.repeat(70));

  const pgUrl = process.env.ZENITHIA_PG_URL || process.env.DATABASE_URL;
  if (!pgUrl) {
    console.error('\n❌  No source Postgres URL. Set ZENITHIA_PG_URL (or DATABASE_URL) in api/.env (gitignored) and retry.');
    process.exit(1);
  }

  const mongoURI = process.env.MONGODB_URI;
  if (!mongoURI) {
    console.error('\n❌  MONGODB_URI is not set.');
    process.exit(1);
  }

  // ── Connect Mongo ──────────────────────────────────────────────────────────
  console.log('\n→ Connecting to MongoDB (Campus)...');
  await mongoose.connect(mongoURI);
  console.log('  connected.');

  const org = await Organization.findOne({ code: ORG_CODE });
  if (!org) {
    console.error(`\n❌  Organization with code "${ORG_CODE}" not found in Campus. Seed it first.`);
    await mongoose.disconnect();
    process.exit(1);
  }
  const orgId = org._id as mongoose.Types.ObjectId;
  console.log(`  target org: ${org.name} (${ORG_CODE}) — ${orgId.toString()}`);

  // ── Connect Postgres ─────────────────────────────────────────────────────────
  console.log('\n→ Connecting to Postgres (Zenithia)...');
  const pg = new PgClient({
    connectionString: pgUrl,
    ssl: /localhost|127\.0\.0\.1/.test(pgUrl) ? undefined : { rejectUnauthorized: false },
  });
  await pg.connect();
  console.log('  connected.');

  const summary: Record<string, number> = {};

  try {
    // ── SiteSetting -> WebsiteContent ────────────────────────────────────────
    console.log('\n→ SiteSetting -> WebsiteContent');
    const settings = await pgRows(pg, 'SiteSetting', '"id" ASC');
    if (settings.length) {
      const s = settings[0];
      const heroImageUrl = await rehost(s.heroImageUrl);
      const doc = {
        organizationId: orgId,
        schoolName: s.schoolName ?? '',
        tagline: s.tagline ?? '',
        heroTitle: s.heroTitle ?? '',
        heroSubtitle: s.heroSubtitle ?? '',
        heroImageUrl,
        aboutTitle: s.aboutTitle ?? 'About Us',
        aboutBody: s.aboutBody ?? '',
        visionBody: s.visionBody ?? '',
        missionBody: s.missionBody ?? '',
        address: s.address ?? '',
        phone: s.phone ?? '',
        email: s.email ?? '',
        whatsapp: s.whatsapp ?? '',
        mapEmbed: s.mapEmbed ?? '',
        facebook: s.facebook ?? '',
        instagram: s.instagram ?? '',
        youtube: s.youtube ?? '',
        twitter: s.twitter ?? '',
        statStudents: s.statStudents ?? '',
        statTeachers: s.statTeachers ?? '',
        statYears: s.statYears ?? '',
        statAwards: s.statAwards ?? '',
      };
      if (!DRY_RUN) {
        await WebsiteContent.updateOne({ organizationId: orgId }, { $set: doc }, { upsert: true });
      }
      summary.content = 1;
      console.log(`  ✓ content for "${doc.schoolName}"`);
    } else {
      console.log('  (no SiteSetting row)');
      summary.content = 0;
    }

    // ── Section wipe (optional) ───────────────────────────────────────────────
    if (REPLACE && !DRY_RUN) {
      console.log('\n→ REPLACE: clearing existing ZGS website sections');
      await Promise.all([
        WebsiteFacility.deleteMany({ organizationId: orgId }),
        WebsiteFeature.deleteMany({ organizationId: orgId }),
        WebsiteProgram.deleteMany({ organizationId: orgId }),
        WebsiteGallery.deleteMany({ organizationId: orgId }),
      ]);
    }

    // ── Facility -> WebsiteFacility ──────────────────────────────────────────
    console.log('\n→ Facility -> WebsiteFacility');
    const facilities = await pgRows(pg, 'Facility', '"order" ASC, "createdAt" ASC');
    for (const f of facilities) {
      const imageUrl = await rehost(f.imageUrl);
      const doc = {
        organizationId: orgId,
        title: f.title,
        description: f.description ?? '',
        imageUrl,
        icon: f.icon ?? undefined,
        order: f.order ?? 0,
        published: f.published ?? true,
      };
      if (!DRY_RUN) {
        await WebsiteFacility.updateOne(
          { organizationId: orgId, title: f.title },
          { $set: doc },
          { upsert: true }
        );
      }
      console.log(`  ✓ ${f.title}`);
    }
    summary.facilities = facilities.length;

    // ── Feature -> WebsiteFeature ────────────────────────────────────────────
    console.log('\n→ Feature -> WebsiteFeature');
    const features = await pgRows(pg, 'Feature', '"order" ASC, "createdAt" ASC');
    for (const f of features) {
      const doc = {
        organizationId: orgId,
        title: f.title,
        description: f.description ?? '',
        icon: f.icon ?? undefined,
        order: f.order ?? 0,
        published: f.published ?? true,
      };
      if (!DRY_RUN) {
        await WebsiteFeature.updateOne(
          { organizationId: orgId, title: f.title },
          { $set: doc },
          { upsert: true }
        );
      }
      console.log(`  ✓ ${f.title}`);
    }
    summary.features = features.length;

    // ── Program -> WebsiteProgram ────────────────────────────────────────────
    console.log('\n→ Program -> WebsiteProgram');
    const programs = await pgRows(pg, 'Program', '"date" ASC, "createdAt" ASC');
    for (const p of programs) {
      const imageUrl = await rehost(p.imageUrl);
      const doc = {
        organizationId: orgId,
        title: p.title,
        description: p.description ?? '',
        date: dateToString(p.date),
        location: p.location ?? '',
        imageUrl,
        published: p.published ?? true,
      };
      if (!DRY_RUN) {
        await WebsiteProgram.updateOne(
          { organizationId: orgId, title: p.title },
          { $set: doc },
          { upsert: true }
        );
      }
      console.log(`  ✓ ${p.title}`);
    }
    summary.programs = programs.length;

    // ── GalleryImage -> WebsiteGallery ───────────────────────────────────────
    console.log('\n→ GalleryImage -> WebsiteGallery');
    const gallery = await pgRows(pg, 'GalleryImage', '"order" ASC, "createdAt" ASC');
    for (const g of gallery) {
      const imageUrl = await rehost(g.imageUrl);
      if (!imageUrl) {
        console.warn(`  ⚠️  skipped gallery item (no image): ${g.title || g.id}`);
        continue;
      }
      const doc = {
        organizationId: orgId,
        title: g.title ?? '',
        category: g.category ?? 'Campus',
        imageUrl,
        order: g.order ?? 0,
        published: g.published ?? true,
      };
      if (!DRY_RUN) {
        await WebsiteGallery.updateOne(
          { organizationId: orgId, imageUrl },
          { $set: doc },
          { upsert: true }
        );
      }
      console.log(`  ✓ ${g.title || '(untitled)'}`);
    }
    summary.gallery = gallery.length;

    // ── ContactMessage -> ContactMessage ─────────────────────────────────────
    console.log('\n→ ContactMessage -> ContactMessage');
    const messages = await pgRows(pg, 'ContactMessage', '"createdAt" ASC');
    let msgInserted = 0;
    for (const m of messages) {
      const filter = {
        organizationId: orgId,
        name: m.name,
        email: (m.email ?? '').toLowerCase(),
        message: m.message,
      };
      if (!DRY_RUN) {
        const exists = await ContactMessage.findOne(filter).lean();
        if (!exists) {
          await ContactMessage.create({
            ...filter,
            phone: m.phone ?? '',
            subject: m.subject ?? '',
            read: m.read ?? false,
            createdAt: m.createdAt,
          });
          msgInserted++;
        }
      } else {
        msgInserted++;
      }
    }
    summary.messages = msgInserted;
    console.log(`  ✓ ${msgInserted} message(s)`);
  } finally {
    await pg.end();
    await mongoose.disconnect();
  }

  // ── Report ─────────────────────────────────────────────────────────────────
  console.log('\n' + '═'.repeat(70));
  console.log(`Done${DRY_RUN ? ' (dry-run — nothing written)' : ''}.`);
  console.log('  content   :', summary.content ?? 0);
  console.log('  facilities:', summary.facilities ?? 0);
  console.log('  features  :', summary.features ?? 0);
  console.log('  programs  :', summary.programs ?? 0);
  console.log('  gallery   :', summary.gallery ?? 0);
  console.log('  messages  :', summary.messages ?? 0);
  console.log('  images    :', `${imgStats.uploaded} uploaded, ${imgStats.reused} reused, ${imgStats.failed} failed`);
  console.log('═'.repeat(70));
}

migrate().catch((err) => {
  console.error('\n❌  Migration failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
