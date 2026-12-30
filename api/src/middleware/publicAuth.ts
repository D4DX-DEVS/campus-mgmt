import { Request, Response, NextFunction } from 'express';
import { Organization } from '../models/Organization';
import { DomainMapping } from '../models/DomainMapping';

/**
 * Request augmented by publicAuth with the resolved public organization context.
 * Used by the read-only `/api/public/*` namespace consumed by external /
 * non-SSR clients. (The `web/` SSR site reads Mongo directly and does not need
 * this — see ZENITHIA_INTEGRATION_PLAN.md §3.)
 */
export interface PublicRequest extends Request {
  publicOrgId?: string;
}

/**
 * Resolve a public organization context from an API key.
 *
 * The key may arrive as:
 *   - `x-api-key: <publicApiKey>` header (preferred, server-to-server), or
 *   - `?apiKey=<publicApiKey>` query param (fallback).
 *
 * On success, `req.publicOrgId` is set and downstream handlers MUST scope every
 * query to that org. Only organizations with `websiteEnabled` + a matching
 * `publicApiKey` are accepted.
 */
export const publicAuth = async (
  req: PublicRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const apiKey =
    (req.header('x-api-key') || (req.query.apiKey as string) || '').trim();

  if (!apiKey) {
    res.status(401).json({ success: false, message: 'A public API key is required.' });
    return;
  }

  const org = await Organization.findOne({
    publicApiKey: apiKey,
    websiteEnabled: true,
    status: 'active',
  }).select('_id');

  if (!org) {
    res.status(401).json({ success: false, message: 'Invalid or disabled API key.' });
    return;
  }

  req.publicOrgId = String(org._id);
  next();
};

/**
 * Resolve a hostname/domain → organizationId via DomainMapping.
 * Returns null when the domain is not mapped to an active org.
 * Shared helper used by the public `site/resolve` endpoint (no key needed) and
 * can be reused by the `web/` SSR layer.
 */
export async function resolveDomainToOrgId(domain: string): Promise<string | null> {
  const clean = (domain || '').toLowerCase().trim().replace(/^www\./, '');
  if (!clean) return null;

  // Same rule as the website: a domain works whether it was saved with "www." or not.
  const mapping =
    (await DomainMapping.findOne({ domain: clean, status: 'active' }).select('organizationId')) ||
    (await DomainMapping.findOne({ domain: `www.${clean}`, status: 'active' }).select('organizationId'));
  if (!mapping) return null;
  return String(mapping.organizationId);
}
