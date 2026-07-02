import { Request, Response, NextFunction } from 'express';

/**
 * NoSQL-injection sanitizer.
 *
 * Recursively strips object keys that start with `$` or contain `.`
 * from req.body / req.query / req.params so user input can never smuggle
 * Mongo operators (e.g. `{ "pin": { "$gt": "" } }`) into queries.
 */
const sanitizeValue = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object' && value.constructor === Object) {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.')) continue;
      clean[key] = sanitizeValue(val);
    }
    return clean;
  }
  return value;
};

export const sanitizeRequest = (req: Request, _res: Response, next: NextFunction): void => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  // req.query/params are getters in Express 4 — mutate keys in place
  for (const target of [req.query, req.params] as Record<string, unknown>[]) {
    if (!target || typeof target !== 'object') continue;
    for (const key of Object.keys(target)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete target[key];
      } else {
        target[key] = sanitizeValue(target[key]);
      }
    }
  }
  next();
};
