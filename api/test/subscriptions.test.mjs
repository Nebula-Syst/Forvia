// The Pro subscription: what the buyer is charged, and that Pro follows what Stripe says and nothing
// else — renewals, cancellations, failed payments, repeated and out-of-order events.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import { createDatabase, startServer, client, as, signIn, internalHeaders, waitFor } from './helpers.mjs';
import { startFakeCore } from './fake-core.mjs';
import { startFakeStripe, subscription } from './fake-stripe.mjs';

const WEBHOOK_SECRET = 'whsec_test_' + 'x'.repeat(24);
const DAY = 86400000;
const { webhooks } = new Stripe('sk_test_unused');
let db, core, fake, server;
before(async () => {
  db = await createDatabase();
  core = await startFakeCore();
  fake = await startFakeStripe();
  server = await startServer({ databaseUrl: db.url, coreUrl: core.url, env: { ORIGIN: 'https://app.example.com', STRIPE_SECRET_KEY: 'sk_test_unused', STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, ...fake.env } });
});
after(async () => { await server?.stop(); await core?.close(); await fake?.close(); await db?.drop(); });

const member = async (fields = {}) => { const a = core.addUser(fields); await signIn(server.url, a); return a; };
const status = async a => (await as(server.url, a).get('/api/subscription')).body;
const isPro = async a => (await as(server.url, a).get('/api/me/nebula')).body.user.pro;
const buy = (a, plan = 'monthly') => as(server.url, a).post('/api/subscription/checkout', { plan });
const deliver = (type, object) => {
  const payload = JSON.stringify({ id: 'evt_' + Math.random(), object: 'event', type, data: { object } });
  return client(server.url).request('POST', '/api/ai-credits/webhook', payload, { 'Stripe-Signature': webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET }) });
};
let n = 0;
// Stripe now says this about the subscription, and tells the api that something changed.
const change = async (sub, type = 'customer.subscription.updated') => {
  fake.subs.set(sub.id, sub);
  const r = await deliver(type, { id: sub.id, object: 'subscription' });
  assert.equal(r.status, 200, r.text);
};
const subscribed = async (fields, opts) => {
  const a = await member(fields), sub = subscription('sub_' + ++n, a.user.id, opts);
  await change(sub, 'customer.subscription.created');
  return { a, sub };
};

test('the buyer pays the price on the screen and comes back to it', async () => {
  const a = await member();
  assert.deepEqual(await status(a), {
    enabled: true, discount: 0, current: null, granted: null,
    plans: [{ id: 'monthly', fullCents: 1000, amountCents: 1000 }, { id: 'annual', fullCents: 9999, amountCents: 9999 }],
  });
  const r = await buy(a, 'annual');
  assert.equal(r.status, 200, r.text);
  const p = fake.last('/v1/checkout/sessions').params;
  assert.equal(p.get('mode'), 'subscription');
  assert.equal(p.get('line_items[0][price_data][unit_amount]'), '9999');
  assert.equal(p.get('line_items[0][price_data][recurring][interval]'), 'year');
  assert.equal(p.get('subscription_data[metadata][uid]'), a.user.id);
  assert.equal(new URL(p.get('success_url')).hash, '#/settings/subscription?checkout=success');
  assert.equal(await isPro(a), false, 'asking for the page is not paying');
  assert.equal((await buy(a, 'lifetime')).status, 400);
  assert.equal((await buy(a, 'constructor')).status, 400);
});

test('the server works out the prestige discount', async () => {
  for (const [prestige, monthly, annual] of [[4, 1000, 9999], [5, 750, 7499], [10, 500, 4999]]) {
    const a = await member({ prestigeConfirmed: prestige });
    assert.deepEqual((await status(a)).plans.map(p => p.amountCents), [monthly, annual], `prestige ${prestige}`);
    await as(server.url, a).post('/api/subscription/checkout', { plan: 'monthly', discount: 99, amountCents: 1 });
    assert.equal(fake.last('/v1/checkout/sessions').params.get('line_items[0][price_data][unit_amount]'), String(monthly));
  }
});

test('paying gives Pro, and the same event again changes nothing', async () => {
  const a = await member(), sub = subscription('sub_' + ++n, a.user.id);
  fake.subs.set(sub.id, sub);
  for (let i = 0; i < 3; i++) assert.equal((await deliver('checkout.session.completed', { id: 'cs_x', object: 'checkout.session', mode: 'subscription', subscription: sub.id, metadata: { uid: a.user.id } })).status, 200);
  assert.equal(await isPro(a), true);
  const { current } = await status(a);
  assert.equal(current.plan, 'monthly');
  assert.equal(current.periodEnd, sub.items.data[0].current_period_end * 1000);
  assert.equal((await db.query(`SELECT 1 FROM kv_subscriptions WHERE data->>'id' = $1`, [sub.id])).rowCount, 1);
  assert.equal(core.users.get(a.user.id).proUntil, undefined, 'the account’s own Pro is left alone');
  assert.equal((await buy(a)).status, 409, 'a second subscription would charge twice');
});

test('renewing moves the date; cancelling keeps Pro until the end of what was paid', async () => {
  const { a, sub } = await subscribed({}, { days: 1 });
  await change(subscription(sub.id, a.user.id, { days: 31 }));
  assert.ok((await status(a)).current.periodEnd > Date.now() + 30 * DAY);
  await change(subscription(sub.id, a.user.id, { days: 31, cancel_at_period_end: true }));
  const { current } = await status(a);
  assert.equal(current.cancelAt, current.periodEnd);
  assert.equal(await isPro(a), true);
  await change(subscription(sub.id, a.user.id, { days: 0, status: 'canceled' }), 'customer.subscription.deleted');
  assert.equal(await isPro(a), false);
  assert.equal((await status(a)).current, null);
  assert.equal((await buy(a)).status, 200, 'and can subscribe again');
  assert.equal(fake.last('/v1/checkout/sessions').params.get('customer'), sub.customer);
});

test('an old event arriving late does not bring a cancelled subscription back', async () => {
  const { a, sub } = await subscribed();
  await change({ ...sub, status: 'canceled' }, 'customer.subscription.deleted');
  await deliver('customer.subscription.updated', sub);   // still says "active" inside
  assert.equal(await isPro(a), false);
});

test('a failed payment warns once and keeps Pro while it is retried, not after', async () => {
  const { a, sub } = await subscribed();
  for (let i = 0; i < 2; i++) await change({ ...sub, status: 'past_due' });
  const pushes = () => core.callsTo('POST', '/internal/push').filter(c => c.body.uid === a.user.id);
  await waitFor(() => pushes().length, { what: 'push' });
  assert.equal(pushes().length, 1);
  assert.equal(await isPro(a), true);
  assert.equal((await status(a)).current.status, 'past_due');
  await change({ ...sub, status: 'unpaid' });
  assert.equal(await isPro(a), false);
});

test('a first payment that never went through gives nothing', async () => {
  const { a } = await subscribed({}, { status: 'incomplete' });
  assert.equal(await isPro(a), false);
});

test('Pro from an admin or from coins survives the subscription', async () => {
  const until = Date.now() + 10 * DAY;
  const a = await member({ pro: true, proUntil: until });
  await buy(a);
  assert.equal(fake.last('/v1/checkout/sessions').params.get('subscription_data[trial_end]'), String(Math.floor(until / 1000)), 'not charged for days they already had');
  const sub = subscription('sub_' + ++n, a.user.id);
  await change(sub);
  await change({ ...sub, status: 'canceled' });
  assert.equal(await isPro(a), true);
  assert.equal(core.users.get(a.user.id).proUntil, until);
  const forGood = await member({ pro: true });
  assert.equal((await buy(forGood)).status, 400);
});

test('coins are not taken for a day of Pro that would be wasted', async () => {
  const { a } = await subscribed({ coins: 100 });
  const forGood = await member({ coins: 100, pro: true });
  for (const acct of [a, forGood]) {
    assert.equal((await as(server.url, acct).post('/api/ads/redeem', { item: 'pro' })).status, 400);
    assert.equal(core.users.get(acct.user.id).coins, 100);
  }
  assert.equal(core.users.get(forGood.user.id).proUntil, undefined);
});

test('only one payment page is open at a time', async () => {
  const a = await member();
  const id = async () => (await buy(a)).body.url.split('/').pop();
  const first = await id(), second = await id();
  assert.equal(fake.sessions.get(first).status, 'expired');
  fake.sessions.get(second).status = 'complete';   // paid, its event still on the way
  assert.equal((await buy(a)).status, 409);
});

test('the portal is for whoever has a subscription', async () => {
  const { a, sub } = await subscribed();
  const r = await as(server.url, a).post('/api/subscription/portal', {});
  assert.equal(r.body.url, 'https://billing.stripe.com/p/session/1');
  assert.equal(fake.last('/v1/billing_portal/sessions').params.get('customer'), sub.customer);
  assert.equal((await as(server.url, await member()).post('/api/subscription/portal', {})).status, 404);
});

test('deleting the account stops the charges', async () => {
  const { a, sub } = await subscribed();
  await client(server.url).request('POST', '/internal/event', { event: 'account-deleted', uid: a.user.id }, internalHeaders);
  await waitFor(() => fake.subs.get(sub.id).status === 'canceled', { what: 'cancellation at Stripe' });
});

test('subscriptions of something else on the same Stripe account are ignored', async () => {
  await change({ ...subscription('sub_other', 'x'), metadata: {} });
  assert.equal((await db.query(`SELECT 1 FROM kv_subscriptions WHERE data->>'id' = 'sub_other'`)).rowCount, 0);
});
