import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { normalizeHost } from "@/lib/org";

const CAMPUS_API_URL = process.env.CAMPUS_API_URL || "http://localhost:5001";

/**
 * Proxy helper for the public payment endpoints on the campus API.
 * Injects the resolved host (domain) + dev fallback org code so the API can
 * scope the request to the right organization.
 */
export async function proxyPay(path: string, body: Record<string, unknown>) {
  const headerList = await headers();
  // Same rule the pages use, so www.school.com pays the school it shows
  const host = normalizeHost(headerList.get("host")) || "";

  const response = await fetch(`${CAMPUS_API_URL}/api/public/pay/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...body,
      domain: host,
      orgCode: process.env.WEB_DEFAULT_ORG_CODE || undefined,
    }),
    cache: "no-store",
  });

  const data = await response.json().catch(() => ({ success: false, message: "Unexpected response" }));
  return NextResponse.json(data, { status: response.status });
}
