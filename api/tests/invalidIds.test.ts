import express from 'express';
import 'express-async-errors';
import { AddressInfo } from 'net';
import { rejectInvalidIds } from '../src/utils/rejectInvalidIds';

test('a bad ID in the URL gets 400; good IDs and other names pass', async () => {
  const router = express.Router();
  router.get('/list', (_req, res) => { res.json({}); });
  router.get('/code/:code', (_req, res) => { res.json({}); });
  router.get('/:id/items/:itemId', (_req, res) => { res.json({}); });
  const app = express();
  app.use('/things', router);
  rejectInvalidIds(app);
  const server = app.listen(0);
  const get = async (path: string) => (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/things${path}`)).status;
  const good = '6b349fcec84c6ffff06bde60';
  try {
    expect(await get('/list')).toBe(200);
    expect(await get('/code/ABC')).toBe(200);
    expect(await get(`/${good}/items/${good}`)).toBe(200);
    expect(await get(`/bad/items/${good}`)).toBe(400);
    expect(await get(`/${good}/items/bad`)).toBe(400);
  } finally {
    server.close();
  }
});
