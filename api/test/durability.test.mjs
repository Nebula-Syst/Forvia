// What the api does when forvia-core or Postgres fails under it, and when it is told to stop.
// Money first: a paid purchase is credited exactly once, whatever breaks on the way.
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import { WebSocket } from 'ws';
import { createDatabase, startServer, client, as, signIn, internalHeaders, waitFor } from './helpers.mjs';
import { startFakeCore } from './fake-core.mjs';

const WEBHOOK_SECRET = 'whsec_test_' + 'x'.repeat(24);
const stripe = new Stripe('sk_test_unused');
const env = { STRIPE_SECRET_KEY: 'sk_test_unused', STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, CORE_WRITE_TIMEOUT_MS: '300' };
let db, core, server;
before(async () => {
  db = await createDatabase();
  core = await startFakeCore();
  server = await startServer({ databaseUrl: db.url, coreUrl: core.url, env });
});
afterEach(() => { core.onWrite = 'ok'; core.writeDelay = 0; });
after(async () => { await server?.stop(); await core?.close(); await db?.drop(); });

function deliver(uid, sessionId, credits = 50) {
  const payload = JSON.stringify({
    id: 'evt_' + sessionId, object: 'event', type: 'checkout.session.completed',
    data: { object: { id: sessionId, object: 'checkout.session', amount_total: 499, currency: 'eur', metadata: { uid, credits: String(credits), packId: 'pack-50' } } },
  });
  return client(server.url).request('POST', '/api/ai-credits/webhook', payload,
    { 'Stripe-Signature': stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET }) });
}
const purchases = async sessionId => (await db.query(`SELECT data FROM kv_ai_credit_purchases WHERE data->>'stripeSessionId' = $1`, [sessionId])).rows;

for (const failure of ['error', 'hang', 'lost-reply']) {
  test(`a purchase forvia-core did not confirm (${failure}) is retried and credited once`, async () => {
    const acct = core.addUser({ aiScanCredits: 5 });
    await signIn(server.url, acct);
    const id = 'cs_' + failure;
    core.onWrite = failure;
    assert.equal((await deliver(acct.user.id, id)).status, 500, 'Stripe must be told to retry');
    assert.equal((await purchases(id)).length, 0);
    core.onWrite = 'ok';
    assert.equal((await deliver(acct.user.id, id)).status, 200);
    assert.equal((await deliver(acct.user.id, id)).status, 200);
    assert.equal(core.users.get(acct.user.id).aiScanCredits, 55);
    assert.equal((await purchases(id)).length, 1);
  });
}

test('a purchase whose row could not be stored is retried without crediting again', async () => {
  const acct = core.addUser({ aiScanCredits: 5 });
  await signIn(server.url, acct);
  await db.query(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'disk full'; END $$`);
  await db.query('CREATE TRIGGER broken BEFORE INSERT ON kv_ai_credit_purchases FOR EACH ROW EXECUTE FUNCTION fail()');
  try { assert.equal((await deliver(acct.user.id, 'cs_row')).status, 500); }
  finally { await db.query('DROP TRIGGER broken ON kv_ai_credit_purchases'); }
  assert.equal((await deliver(acct.user.id, 'cs_row')).status, 200);
  assert.equal(core.users.get(acct.user.id).aiScanCredits, 55);
  assert.equal((await purchases('cs_row')).length, 1);
});

test('the same purchase delivered twice at once is credited once', async () => {
  const acct = core.addUser({ aiScanCredits: 0 });
  await signIn(server.url, acct);
  core.writeDelay = 100;
  const both = await Promise.all([deliver(acct.user.id, 'cs_twin'), deliver(acct.user.id, 'cs_twin')]);
  assert.deepEqual(both.map(r => r.status), [200, 200]);
  assert.equal(core.users.get(acct.user.id).aiScanCredits, 50);
});

test('a purchase for an account that no longer exists is kept for a refund, not retried forever', async () => {
  assert.equal((await deliver('gone', 'cs_gone')).status, 200);
  assert.equal((await purchases('cs_gone'))[0].data.uncredited, true);
});

test('a redeem that could not be charged is an error and leaves the balance alone', async () => {
  const acct = core.addUser({ coins: 60 });
  await signIn(server.url, acct);
  const c = as(server.url, acct);
  core.onWrite = 'error';
  assert.equal((await c.post('/api/ads/redeem', { item: 'minigame-time' })).status, 500);
  core.onWrite = 'ok';
  const me = await c.get('/api/me/nebula');
  assert.equal(me.body.user.coins, 60);
  // A fire-and-forget patch that fails must not take the server down either.
  core.onWrite = 'error';
  assert.equal((await c.post('/api/social/public', { public: true })).status, 200);
  await waitFor(() => /patchUser failed/.test(server.output()), { what: 'logged failure' });
  assert.equal((await c.get('/api/health')).status, 200);
});

test('saving a streak charges once a day, keeps the rest of the state and tells the device', async () => {
  const acct = core.addUser({ coins: 100 });
  // Only core has this state: the api booted before it existed, so its mirror is empty.
  core.states.set(acct.user.id, { routines: [{ id: 'r1' }], workouts: [], streakSaves: ['2026-01-01'] });
  await signIn(server.url, acct);
  const c = as(server.url, acct);
  core.writeDelay = 50;
  const taps = await Promise.all([1, 2].map(() => c.post('/api/ads/redeem', { item: 'streak-save' })));
  assert.deepEqual(taps.map(r => r.status).sort(), [200, 409]);
  const ok = taps.find(r => r.status === 200);
  assert.equal(ok.body.user.coins, 70);
  assert.equal(ok.body.streakSaves.length, 2);
  const again = await c.post('/api/ads/redeem', { item: 'streak-save' });
  assert.deepEqual([again.status, again.body.error], [400, 'streak already saved today']);
  assert.equal(core.users.get(acct.user.id).coins, 70);
  const state = core.states.get(acct.user.id);
  assert.deepEqual(state.routines, [{ id: 'r1' }]);
  assert.deepEqual(state.streakSaves, ok.body.streakSaves);
});

test('balances are worked out by forvia-core, not from the copy here', async () => {
  const acct = core.addUser({ coins: 60, aiScanCredits: 1 });
  await signIn(server.url, acct);
  const c = as(server.url, acct), u = core.users.get(acct.user.id);
  u.coins = 500;   // changed behind the mirror's back
  assert.equal((await c.post('/api/ads/redeem', { item: 'minigame-time' })).body.user.coins, 490);
  u.coins = 5;
  const r = await c.post('/api/ads/redeem', { item: 'minigame-time' });
  assert.deepEqual([r.status, r.body.error, u.coins], [400, 'not enough Forvia Coin', 5]);
  assert.ok(!core.callsTo('POST', '/internal/user').some(x => 'coins' in x.body.patch || 'aiScanCredits' in x.body.patch));
});

test('a redeem whose answer got lost is charged once and succeeds', async () => {
  const acct = core.addUser({ coins: 60 });
  await signIn(server.url, acct);
  core.onWrite = 'lost-once';
  const r = await as(server.url, acct).post('/api/ads/redeem', { item: 'pro' });
  assert.deepEqual([r.status, r.body.user?.coins, r.body.user?.pro], [200, 10, true]);
  assert.equal(core.users.get(acct.user.id).coins, 10);
});

test('an ad reward that could not be credited can be granted on a retry', async () => {
  const acct = core.addUser();
  await signIn(server.url, acct);
  const grant = () => client(server.url).post('/internal/ad-grant', { uid: acct.user.id, sourceRewardId: 'rw-retry', rewardAmount: 10 }, internalHeaders);
  core.onWrite = 'error';
  assert.equal((await grant()).status, 500);
  core.onWrite = 'ok';
  assert.equal((await grant()).body.granted, true);
  assert.equal(core.users.get(acct.user.id).coins, 10);
});

test('SIGTERM waits for Postgres and forvia-core, even with an app connected', async () => {
  const own = await createDatabase();
  const s = await startServer({ databaseUrl: own.url, coreUrl: core.url });
  try {
    const a = core.addUser({ public: true }), b = core.addUser({ public: true });
    await signIn(s.url, a, b);
    const ws = new WebSocket(s.url.replace('http', 'ws') + '/ws', { headers: { Cookie: a.cookie } });
    await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
    const closed = new Promise(resolve => ws.once('close', resolve));
    core.writeDelay = 600;
    await own.query(`CREATE FUNCTION slow() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_sleep(0.6); RETURN NEW; END $$`);
    await own.query('CREATE TRIGGER slow BEFORE INSERT ON kv_follows FOR EACH ROW EXECUTE FUNCTION slow()');
    const c = as(s.url, a);
    assert.equal((await c.post('/api/social/follow', { userId: b.user.id })).status, 200);
    assert.equal((await c.post('/api/social/bio', { bio: 'last words' })).status, 200);
    const t0 = Date.now();
    await s.stop();
    assert.ok(Date.now() - t0 < 5000);
    await closed;
    assert.equal(core.users.get(a.user.id).bio, 'last words');
    assert.equal((await own.query(`SELECT 1 FROM kv_follows WHERE data->>'followerId' = $1`, [a.user.id])).rowCount, 1);
  } finally { await s.stop(); await own.drop(); }
});
