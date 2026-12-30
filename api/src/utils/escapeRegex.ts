/** Makes typed text safe inside $regex, so "(" or "+91" is searched for as written instead of failing. */
export const escapeRegex = (value: unknown): string => String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
