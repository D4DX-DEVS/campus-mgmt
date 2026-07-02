import express, { Request, Response } from 'express';

const router = express.Router();

/**
 * Storage hosts we're willing to fetch on a client's behalf. Restricting to
 * our own bucket (rather than proxying arbitrary URLs) keeps this from being
 * an open SSRF relay.
 */
function allowedHosts(): Set<string> {
  const hosts = new Set<string>();
  for (const envVar of [process.env.DO_SPACES_CDN_ENDPOINT, process.env.DO_SPACES_ENDPOINT]) {
    if (!envVar) continue;
    try {
      hosts.add(new URL(envVar).host);
    } catch {
      // ignore malformed env values
    }
  }
  if (process.env.DO_SPACES_BUCKET && process.env.DO_SPACES_ENDPOINT) {
    try {
      hosts.add(`${process.env.DO_SPACES_BUCKET}.${new URL(process.env.DO_SPACES_ENDPOINT).host}`);
    } catch {
      // ignore malformed env values
    }
  }
  return hosts;
}

const ALLOWED_HOSTS = allowedHosts();

/**
 * Streams a public storage object through our own origin. Maker exports
 * (html-to-image) need to `fetch()` every image to inline it into the
 * rendered canvas, which requires CORS headers on the object's response —
 * the storage bucket doesn't send those, only a public-read ACL. Routing
 * through our own CORS-enabled API sidesteps that without touching the
 * shared bucket's config.
 */
router.get('/proxy', async (req: Request, res: Response) => {
  const url = req.query.url;
  if (typeof url !== 'string' || !url) {
    res.status(400).json({ success: false, message: 'Missing url parameter' });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    res.status(400).json({ success: false, message: 'Invalid url' });
    return;
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.host)) {
    res.status(403).json({ success: false, message: 'Host not allowed' });
    return;
  }

  try {
    const upstream = await fetch(parsed.toString());
    if (!upstream.ok || !upstream.body) {
      res.status(upstream.status || 502).json({ success: false, message: 'Failed to fetch image' });
      return;
    }
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    // helmet defaults CORP to same-origin, which blocks the cross-origin
    // fetch() this route exists for even when CORS allows it.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch (err) {
    console.error('Media proxy error:', err);
    res.status(502).json({ success: false, message: 'Failed to fetch image' });
  }
});

export default router;
