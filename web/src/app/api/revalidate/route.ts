import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { WEBSITE_CONTENT_TAG } from "@/lib/data";
import { ORG_RESOLVE_TAG } from "@/lib/org";

export const dynamic = "force-dynamic";

/**
 * On-demand cache purge for the public website.
 *
 * The admin UI lives in the separate Campus `front/` app (writing through the
 * Express API), so the public site's `unstable_cache` entries are otherwise
 * only refreshed on their TTL. After an admin edits content or branding, that
 * flow can POST here to purge immediately.
 *
 * Auth: a shared secret in `REVALIDATE_SECRET` (header `x-revalidate-secret`).
 * When the env var is unset the endpoint is disabled (404) so it never becomes
 * an unauthenticated cache-buster.
 *
 * Body (optional): { "tag": "website-content" | "org-resolve" } to purge a
 * single tag; omit to purge both.
 */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (req.headers.get("x-revalidate-secret") !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let tag: string | undefined;
  try {
    const body = await req.json();
    if (body && typeof body.tag === "string") tag = body.tag;
  } catch {
    /* no body → purge all known tags */
  }

  const allowed = [WEBSITE_CONTENT_TAG, ORG_RESOLVE_TAG];
  const targets = tag ? allowed.filter((t) => t === tag) : allowed;
  if (targets.length === 0) {
    return NextResponse.json(
      { error: `Unknown tag. Allowed: ${allowed.join(", ")}` },
      { status: 400 },
    );
  }

  for (const t of targets) revalidateTag(t);
  return NextResponse.json({ revalidated: targets });
}
