/**
 * DNS provider selector.
 *
 * Picks the right DNS automation backend based on where the base domain is
 * ACTUALLY hosted:
 *   - Cloudflare (cloudflareDnsService) when CLOUDFLARE_API_TOKEN + ZONE_ID set.
 *   - Netlify DNS (netlifyDnsService) otherwise.
 *
 * Writing records to the wrong provider silently does nothing useful — records
 * land in a non-authoritative zone — so prefer Cloudflare whenever it's
 * configured, since d4dx.co's nameservers point at Cloudflare.
 *
 * Both services expose the same surface, so the rest of the app is
 * provider-agnostic.
 */
import { netlifyDnsService } from './netlifyDnsService';
import { cloudflareDnsService } from './cloudflareDnsService';

export const dnsService = cloudflareDnsService.isConfigured()
  ? cloudflareDnsService
  : netlifyDnsService;

export const dnsProvider = cloudflareDnsService.isConfigured() ? 'cloudflare' : 'netlify';
