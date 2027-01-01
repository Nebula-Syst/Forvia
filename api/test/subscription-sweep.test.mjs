// The hourly check for subscriptions whose account is gone, on the module itself: an hour is too long
// to wait for with the real server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startFakeStripe, subscription } from './fake-stripe.mjs';

let fake, createSubscriptions;
before(async () => {
  fake = await startFakeStripe();
  process.env.STRIPE_STUB_PORT = fake.env.STRIPE_STUB_PORT;
  process.env.STRIPE_SECRET_KEY = 'sk_test_unused';
  await import('./stripe-stub.mjs');
  ({ createSubscriptions } = await import('../subscriptions.js'));
});
after(() => fake?.close());

const setup = gone => {
  fake.subs.clear();
  const db = { subscriptions: ['a', 'b'].map(uid => ({ id: 'sub_' + uid, userId: uid, status: 'active' })) };
  for (const r of db.subscriptions) fake.subs.set(r.id, subscription(r.id, r.userId));
  const subs = createSubscriptions({ db, saveDb: async () => {}, audit() {}, isGone: async uid => gone.has(uid) });
  return { subs, state: () => ['a', 'b'].map(u => fake.subs.get('sub_' + u).status) };
};

test('cancels what a missing account was paying, the second time it is missing', async () => {
  const { subs, state } = setup(new Set(['a']));
  await subs.cancelOfDeleted();
  assert.deepEqual(state(), ['active', 'active']);
  await subs.cancelOfDeleted();
  assert.deepEqual(state(), ['canceled', 'active']);
});

test('one wrong answer cancels nobody', async () => {
  const gone = new Set(['a', 'b']);
  const { subs, state } = setup(gone);
  await subs.cancelOfDeleted();
  gone.clear();
  await subs.cancelOfDeleted();
  gone.add('a');
  await subs.cancelOfDeleted();
  assert.deepEqual(state(), ['active', 'active']);
});

test('tries again when Stripe refuses', async () => {
  const { subs, state } = setup(new Set(['a']));
  fake.ctl.failCancel = true;
  await subs.cancelOfDeleted();
  await subs.cancelOfDeleted();
  assert.deepEqual(state(), ['active', 'active']);
  fake.ctl.failCancel = false;
  await subs.cancelOfDeleted();
  await subs.cancelOfDeleted();
  assert.deepEqual(state(), ['canceled', 'active']);
});
