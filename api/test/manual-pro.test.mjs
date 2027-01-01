// Pro paid for by hand (issue #97): an admin turns it on by months, for good, or off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase, startServer, as, signIn } from './helpers.mjs';
import { startFakeCore } from './fake-core.mjs';

const DAY = 24 * 60 * 60 * 1000;
let db, core, server, admin;
before(async () => {
  db = await createDatabase();
  core = await startFakeCore();
  admin = core.addUser({ name: 'Admin', employeeTypes: ['admin'] });
  server = await startServer({ databaseUrl: db.url, coreUrl: core.url, env: { ADMIN_UIDS: admin.user.id } });
  await signIn(server.url, admin);
});
after(async () => { await server?.stop(); await core?.close(); await db?.drop(); });

const customer = async patch => { const c = core.addUser(patch); await signIn(server.url, c); return c; };
const pro = (c, body) => as(server.url, admin).post('/api/admin/user/pro', { id: c.user.id, ...body });
const seenBy = async c => (await as(server.url, c).get('/api/me/nebula')).body.user;

test('twelve months are a year, and the customer sees until when', async () => {
  const c = await customer();
  const year = new Date(); year.setUTCFullYear(year.getUTCFullYear() + 1);
  const r = await pro(c, { months: 12 });
  assert.equal(r.status, 200, r.text);
  assert.ok(Math.abs(r.body.proUntil - year.getTime()) < DAY + 60000, new Date(r.body.proUntil).toISOString());
  assert.ok(r.body.proUntil - Date.now() > 364 * DAY);
  const me = await seenBy(c);
  assert.equal(me.pro, true);
  assert.equal(me.proUntil, r.body.proUntil);
});

test('a second payment adds to the time left, and a short month does not spill into the next', async () => {
  const end = Date.UTC(2099, 0, 31, 12);
  const c = await customer({ pro: true, proUntil: end });
  assert.equal((await pro(c, { months: 1 })).body.proUntil, Date.UTC(2099, 1, 28, 12));
});

test('Pro that ran out starts again from today', async () => {
  const c = await customer({ pro: true, proUntil: Date.now() - 90 * DAY });
  const r = await pro(c, { months: 1 });
  assert.ok(r.body.proUntil > Date.now() + 27 * DAY && r.body.proUntil < Date.now() + 32 * DAY);
});

test('nothing gives Pro for good an end, short of revoking it', async () => {
  const c = await customer({ coins: 1000000 });
  assert.equal((await pro(c, { permanent: true })).status, 200);
  assert.equal((await pro(c, { months: 1 })).status, 400);
  assert.equal((await as(server.url, c).post('/api/ads/redeem', { item: 'pro' })).status, 400);
  assert.equal(core.users.get(c.user.id).coins, 1000000);
  const me = await seenBy(c);
  assert.deepEqual([me.pro, me.proUntil], [true, null]);
  assert.equal((await pro(c, { revoke: true })).status, 200);
  assert.equal((await seenBy(c)).pro, false);
  assert.equal((await pro(c, { months: 1 })).status, 200);
});

test('only whole months within reason, and only from an admin', async () => {
  const c = await customer();
  for (const months of [0, -1, 'x', 1e9]) assert.equal((await pro(c, { months })).status, 400, String(months));
  assert.equal((await as(server.url, c).post('/api/admin/user/pro', { id: c.user.id, months: 1 })).status, 403);
  assert.equal((await seenBy(c)).pro, false);
});
