/**
 * Runs the real routes, models and validation against an in-memory stand-in for the MongoDB driver,
 * so tests need no database and can never touch the shared one. Aggregations with $group return [].
 */
import mongoose from 'mongoose';
import express from 'express';
import 'express-async-errors';
import jwt from 'jsonwebtoken';
mongoose.set('autoIndex', false);
mongoose.set('autoCreate', false);
mongoose.set('bufferCommands', false);
export const oid = () => new mongoose.Types.ObjectId();
const store: Record<string, any[]> = {};
export const rows = (n: string) => (store[n] ||= []);
const norm = (v: any): any => v instanceof mongoose.Types.ObjectId ? String(v) : v instanceof Date ? v.getTime() : v;
const get = (d: any, p: string): any[] => { let cur = [d]; for (const k of p.split('.'))
  cur = cur.flatMap(c => Array.isArray(c) ? c.map(x => x?.[k]) : [c?.[k]]); return cur; };
const isOp = (c: any) => c && typeof c === 'object' && !(c instanceof Date) && !(c instanceof RegExp) && c.constructor === Object && Object.keys(c).some(k => k[0] === '$');
const eq = (a: any, b: any) => {
  a = norm(a);
  b = norm(b); // strict on type, like MongoDB
  return (a ?? null) === (b ?? null);
};
function cond(vals: any[], c: any): boolean {
  const flat = vals.flatMap(v => Array.isArray(v) ? [v, ...v] : [v]);
  if (c instanceof RegExp)
    return flat.some(v => typeof v === 'string' && c.test(v));
  if (!isOp(c)) {
    if (c instanceof mongoose.Types.ObjectId)
      return flat.some(v => v instanceof mongoose.Types.ObjectId && eq(v, c));
    return flat.some(v => !(typeof c === 'string' && v instanceof mongoose.Types.ObjectId) && eq(v, c));
  }
  return Object.entries(c).every(([op, x]: any) => {
    switch (op) {
      case '$in': return x.some((y: any) => cond(vals, y));
      case '$nin': return !x.some((y: any) => cond(vals, y));
      case '$ne': return !cond(vals, x);
      case '$eq': return cond(vals, x);
      case '$gte': return flat.some(v => v != null && norm(v) >= norm(x));
      case '$gt': return flat.some(v => v != null && norm(v) > norm(x));
      case '$lte': return flat.some(v => v != null && norm(v) <= norm(x));
      case '$lt': return flat.some(v => v != null && norm(v) < norm(x));
      case '$exists': return flat.some(v => v !== undefined) === x;
      case '$regex': return flat.some(v => typeof v === 'string' && new RegExp(x, c.$options).test(v));
      case '$options': return true;
      default: throw new Error('op ' + op);
    }
  });
}
export const match = (d: any, f: any): boolean => Object.entries(f || {}).every(([k, c]: any) => k === '$or' ? c.some((x: any) => match(d, x)) : k === '$and' ? c.every((x: any) => match(d, x)) : k === '$nor' ? !c.some((x: any) => match(d, x)) : cond(get(d, k), c));
const setp = (d: any, p: string, v: any) => { const ks = p.split('.'); const l = ks.pop()!; let o = d; for (const k of ks)
  o = o[k] ??= {}; if (v === undefined)
  delete o[l];
else
  o[l] = v; };
function apply(d: any, u: any, ins = false) {
  for (const [op, o] of Object.entries<any>(u))
    for (const [p, v] of Object.entries<any>(o)) {
      const c = get(d, p)[0];
      if (op === '$set')
        setp(d, p, v);
      else if (op === '$setOnInsert') {
        if (ins)
          setp(d, p, v);
      }
      else if (op === '$inc')
        setp(d, p, (c || 0) + v);
      else if (op === '$unset')
        setp(d, p, undefined);
      else if (op === '$push')
        setp(d, p, [...(c || []), ...(v?.$each || [v])]);
      else if (op === '$pull')
        setp(d, p, (c || []).filter((x: any) => !match(x, v)));
      else
        throw new Error('update ' + op);
    }
}
const copy = (d: any): any => d && Object.fromEntries(Object.entries(d).map(([k, v]: any) => [k, Array.isArray(v) ? v.map(x => x?.constructor === Object ? copy(x) : x) : v?.constructor === Object ? copy(v) : v]));
const plain = (d: any) => copy(d?.toObject ? d.toObject({ depopulate: true }) : d);
function fake(name: string) {
  const all = () => rows(name);
  const sorted = (f: any, o: any = {}) => {
    let r = all().filter(d => match(d, f));
    const s = Object.entries(o.sort || {}) as any[];
    if (s.length)
      r = [...r].sort((a, b) => { for (const [k, dir] of s) {
        const x = norm(get(a, k)[0]) ?? '', y = norm(get(b, k)[0]) ?? '';
        if (x < y)
          return -dir;
        if (x > y)
          return +dir;
      } return 0; });
    if (o.skip)
      r = r.slice(o.skip);
    if (o.limit)
      r = r.slice(0, o.limit);
    return r.map(copy);
  };
  const cur = (r: any[]) => ({ toArray: async () => r, close: async () => { } });
  const upsert = (f: any, u: any) => { const d: any = { _id: oid() }; const base = (q: any) => Object.entries(q).forEach(([k, v]: any) => { if (k[0] !== '$' && !isOp(v))
    setp(d, k, v); }); base(f); apply(d, u, true); all().push(d); return d; };
  const upd = (many: boolean) => async (f: any, u: any, o: any = {}) => { const h = all().filter(d => match(d, f)).slice(0, many ? undefined : 1); h.forEach(d => apply(d, u)); if (!h.length && o.upsert)
    upsert(f, u); return { matchedCount: h.length, modifiedCount: h.length, acknowledged: true }; };
  return {
    find: (f: any, o: any) => cur(sorted(f, o)), findOne: async (f: any, o: any) => sorted(f, { ...o, skip: 0, limit: 1 })[0] || null,
    insertOne: async (d: any) => { all().push(plain(d)); return { insertedId: d._id, acknowledged: true }; },
    countDocuments: async (f: any) => sorted(f).length, distinct: async (k: string, f: any) => [...new Map(sorted(f).flatMap(d => get(d, k)).map(v => [String(v), v])).values()],
    updateOne: upd(false), updateMany: upd(true),
    deleteOne: async (f: any) => { const i = all().findIndex(d => match(d, f)); if (i >= 0)
      all().splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
    deleteMany: async (f: any) => { const n = all().length; store[name] = all().filter(d => !match(d, f)); return { deletedCount: n - store[name].length }; },
    findOneAndUpdate: async (f: any, u: any, o: any = {}) => { let d = all().find(x => match(x, f)); const before = copy(d); if (d)
      apply(d, u);
    else if (o.upsert)
      d = upsert(f, u); const v = d ? (o.returnDocument === 'after' || o.returnOriginal === false ? copy(d) : before) : null; return o.includeResultMetadata ? { value: v ?? null, ok: 1, lastErrorObject: {} } : v; },
    findOneAndDelete: async (f: any, o: any = {}) => { const i = all().findIndex(x => match(x, f)); const v = i >= 0 ? all().splice(i, 1)[0] : null; return o.includeResultMetadata ? { value: v } : v; },
    aggregate: (p: any[]) => { const m = p.filter(s => s.$match).reduce((r, s) => r.filter((d: any) => match(d, s.$match)), all()); return cur(p.some(s => s.$group) ? [] : m.map(copy)); },
  };
}
(globalThis as any).BASE = "";
let done = new Set<string>();
export function patch() { for (const n of mongoose.modelNames()) {
  if (done.has(n))
    continue;
  done.add(n);
  const m: any = mongoose.model(n);
  Object.assign(m.collection, fake(n));
  Object.assign(m.$__collection || {}, {});
} }
export const seed = (n: string, ...docs: any[]) => { patch(); return docs.map(d => { const o = mongoose.model(n).hydrate({ _id: oid(), ...d }); const p = { _id: o._id, ...d, _id2: undefined }; delete (p as any)._id2; rows(n).push(p); return p; }); };
let base = '';
let server: any;
export const stop = () => new Promise((resolve) => server.close(resolve));
export async function serve(routes: Record<string, any>) {
  patch();
  const app = express();
  app.use(express.json());
  for (const [p, r] of Object.entries(routes))
    app.use(p, r);
  app.use((e: any, _q: any, res: any, _n: any) => res.status(500).json({ message: 'CRASH ' + e.message }));
  const s = server = app.listen(0, '127.0.0.1');
  await new Promise(r => s.once('listening', r));
  base = (globalThis as any).BASE = `http://127.0.0.1:${(s.address() as any).port}`;
  return s;
}
export async function call(user: any, method: string, path: string, body?: any) {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(user && { authorization: 'Bearer ' + jwt.sign({ userId: String(user._id) }, 'test-only') }) }, body: body && JSON.stringify(body) });
  return { s: r.status, b: (await r.json().catch(() => ({}))) as any };
}
/** Fails the test with the name of the rule that was broken and what came back instead. */
export const check = (rule: string, passed: any, got?: any) => { if (!passed)
  throw new Error(`${rule}\nGot: ${JSON.stringify(got)?.slice(0, 600)}`); };
