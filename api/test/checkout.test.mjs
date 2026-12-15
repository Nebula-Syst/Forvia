// Starting a purchase: what the api asks Stripe for, above all where Stripe sends the buyer back.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabase, startServer, as, signIn } from './helpers.mjs';
import { startFakeCore } from './fake-core.mjs';

let db, core, server, stripeApi;
const asked = [];
before(async () => {
  db = await createDatabase();
  core = await startFakeCore();
  stripeApi = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      asked.push({ path: req.url, params: new URLSearchParams(Buffer.concat(chunks).toString()) });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'cs_test_1', object: 'checkout.session', url: 'https://checkout.stripe.com/c/pay/cs_test_1' }));
    });
  });
  await new Promise(r => stripeApi.listen(0, '127.0.0.1', r));
  server = await startServer({ databaseUrl: db.url, coreUrl: core.url, env: {
    ORIGIN: 'https://app.example.com', STRIPE_SECRET_KEY: 'sk_test_unused', STRIPE_WEBHOOK_SECRET: 'whsec_unused',
    STRIPE_STUB_PORT: String(stripeApi.address().port), NODE_OPTIONS: '--import=' + new URL('./stripe-stub.mjs', import.meta.url),
  } });
});
after(async () => { await server?.stop(); await core?.close(); stripeApi?.closeAllConnections(); stripeApi?.close(); await db?.drop(); });

test('Stripe returns the buyer to the credits screen, paid or cancelled', async () => {
  const acct = core.addUser();
  await signIn(server.url, acct);
  const c = as(server.url, acct);
  const { packs } = (await c.get('/api/ai-credits/packs')).body;
  const r = await c.post('/api/ai-credits/checkout', { packId: packs[0].id });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.url, 'https://checkout.stripe.com/c/pay/cs_test_1');
  assert.equal(asked[0].path, '/v1/checkout/sessions');
  for (const outcome of ['success', 'cancel']) {
    const back = new URL(asked[0].params.get(outcome + '_url'));
    assert.equal(back.origin + back.pathname, 'https://app.example.com/');
    // What the frontend's HashRouter sees as the route, and SettingsAiCredits reads the outcome from.
    assert.equal(back.hash, '#/settings/ai-credits?checkout=' + outcome);
  }
});
