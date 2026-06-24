/**
 * Converts any error / message into a calm, plain-language message that a
 * non-technical school user can understand. It strips out developer jargon
 * (axios/network/stack strings, status codes, JSON blobs, raw JS errors) and
 * falls back to a friendly sentence.
 *
 * Used centrally by the toast/error-modal layer so every error shown anywhere
 * in the app stays human-friendly — without having to touch each call site.
 */

/** Patterns that indicate a developer/technical message we must NOT show. */
const TECHNICAL_PATTERNS: RegExp[] = [
  /network error/i,
  /request failed with status code/i,
  /timeout of \d+\s*ms exceeded/i,
  /\bexceeded\b.*\btimeout\b/i,
  /\baxios\b/i,
  /\bECONNREFUSED\b|\bECONNRESET\b|\bETIMEDOUT\b|\bENOTFOUND\b|\bEAI_AGAIN\b/i,
  /cannot read propert|is not a function|is not defined|undefined is not/i,
  /\bMongo|Mongoose|ObjectId|E11000\b/i,
  /\bstack\b.*\bat\b|\n\s+at\s/i, // looks like a stack trace
  /^\s*[[{]/, // looks like raw JSON
  /xmlhttprequest|cors|preflight/i,
  /status code \d{3}/i,
];

/** A message that is empty, generic-tech, or matches a technical pattern. */
function isTechnical(message: string): boolean {
  const m = message.trim();
  if (!m) return true;
  if (m.length > 220) return true; // unusually long → almost certainly a dump
  if (/^(error|failed|failure|bad request|internal server error|unknown error)\.?$/i.test(m))
    return true;
  return TECHNICAL_PATTERNS.some((re) => re.test(m));
}

/** Friendly message when we can't reach the server at all (no response). */
export const OFFLINE_MESSAGE =
  "We couldn't connect right now. Please check your internet and try again.";

/** Generic friendly fallback when the real reason isn't safe to show. */
export const GENERIC_MESSAGE = "Something didn't work. Please try again.";

/**
 * Pick the best human-friendly message from a raw error string.
 * Returns `undefined` when nothing user-safe is available, so callers can let a
 * higher-level friendly message (e.g. based on the HTTP status) take over.
 */
export function toFriendlyMessage(
  raw: unknown,
  hasResponse = true,
): string | undefined {
  const text = typeof raw === "string" ? raw : raw == null ? "" : String(raw);
  if (!text.trim()) {
    return hasResponse ? undefined : OFFLINE_MESSAGE;
  }
  if (isTechnical(text)) {
    return hasResponse ? undefined : OFFLINE_MESSAGE;
  }
  return text.trim();
}
