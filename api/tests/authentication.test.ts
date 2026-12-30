import { seed, serve, call, check, stop, oid, rows } from './helpers/fakeDb';
import mongoose from 'mongoose';
afterAll(stop);
test("a database problem is not a sign-out", async () => {
  await serve({ '/calendar': require(`../src/routes/calendar`).default, '/users': require(`../src/routes/users`).default });
  const [u] = seed('User', { role: 'platform_admin', name: 'p', status: 'active', mobile: '9', email: 'a@b.co', pin: 'xxxx', permissions: [] });
  let x = await call(u, 'GET', '/users');
  check('normal', x.s === 200, x);
  const c: any = mongoose.model('User').collection, f = c.findOne;
  c.findOne = async () => { throw new Error('db down'); };
  x = await call(u, 'GET', '/users');
  check('db problem is not a sign-out', x.s === 503, x);
  c.findOne = f;
  const r = await fetch((globalThis as any).BASE + '/users', { headers: { authorization: 'Bearer bad' } });
  check('bad token is 401', r.status === 401);
});
