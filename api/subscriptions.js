// The Pro subscription, paid with Stripe on the web (issues #78 and #79).
//
// db.subscriptions holds one row per Stripe subscription: a copy of what Stripe says about it, never
// worked out here. Every event makes the api ask Stripe for the subscription and store the answer,
// so repeated, late or out-of-order events all end in the same row, and none can add time twice.
//
// It never touches `pro`/`proUntil` on the account. Those belong to Pro granted by an admin or
// redeemed with Forvia Coin, which a subscription must neither extend nor take away: an account is
// Pro if either one says so (isProActive in server.js).
import { ORIGIN, stripe } from './stripe.js';

const DAY = 24 * 60 * 60 * 1000;
// VAT included. Real amounts live only here; the app always reads them from the api.
const PLANS = { monthly: { interval: 'month', amountCents: 1000 }, annual: { interval: 'year', amountCents: 9999 } };
// Rounded down, so nobody is charged a cent more than the discount they were promised.
export const priceCents = (plan, discountPct) => Math.floor(PLANS[plan].amountCents * (100 - discountPct) / 100);

// Renewing takes Stripe about an hour, and its notice can be late: a paid period is not cut short
// at the second it ends.
const RENEWAL_SLACK = 3 * DAY;
// How long a failed payment keeps Pro while Stripe retries the card.
const PAST_DUE_GRACE = 14 * DAY;
// Stripe's own limit for a trial is two years.
const MAX_TRIAL = 729 * DAY;
// Still exists at Stripe, so a second one would charge twice.
const LIVE = ['trialing', 'active', 'past_due', 'unpaid', 'paused'];
const isLive = row => LIVE.includes(row.status);

function covers(row, now = Date.now()) {
  if (row.status === 'active' || row.status === 'trialing') return now < row.periodEnd + RENEWAL_SLACK;
  return row.status === 'past_due' && now < row.pastDueSince + PAST_DUE_GRACE;
}
export const subscriptionCovers = (rows, uid) => rows.some(r => r.userId === uid && covers(r));
// What the account's owner (and an admin) sees of it.
export function subscriptionOf(rows, uid) {
  const r = rows.find(r => r.userId === uid && isLive(r));
  return r ? { plan: r.plan, status: r.status, amountCents: r.amountCents, periodEnd: r.periodEnd, cancelAt: r.cancelAt } : null;
}

function rowFrom(sub) {
  const item = sub.items?.data?.[0] || {};
  const periodEnd = (item.current_period_end || 0) * 1000;
  return {
    plan: item.price?.recurring?.interval === 'year' ? 'annual' : 'monthly',
    amountCents: item.price?.unit_amount ?? null,
    customerId: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id || null,
    status: sub.status, periodEnd,
    // The customer portal sets one or the other, depending on how the subscription bills.
    cancelAt: sub.cancel_at ? sub.cancel_at * 1000 : sub.cancel_at_period_end ? periodEnd : null,
  };
}

export function createSubscriptions(ctx) {
  const { json, readBody, readSession, perksFor, saveDb, audit, wsSend, notifyCorePush, isGone } = ctx;
  const rowsOf = uid => ctx.db.subscriptions.filter(r => r.userId === uid);

  // One at a time, so the answer stored last is the one asked for last.
  let chain = Promise.resolve();
  const inTurn = fn => { const run = chain.then(fn); chain = run.catch(() => {}); return run; };

  // Throws if the row isn't safely stored, which makes Stripe send the event again.
  const store = async (id, uid, sub) => {
    const rows = ctx.db.subscriptions;
    const old = rows.find(r => r.id === id);
    const before = old && { ...old };
    const now = Date.now();
    const next = { ...rowFrom(sub), pastDueSince: sub.status === 'past_due' ? before?.pastDueSince || now : null };
    const row = old ? Object.assign(old, next) : { id, userId: uid, created: new Date(now).toISOString(), ...next };
    if (!old) rows.push(row);
    try { await saveDb(); }
    catch (e) {
      if (old) Object.assign(old, before); else ctx.db.subscriptions = ctx.db.subscriptions.filter(r => r !== row);
      throw e;
    }
    return { row, before };
  };

  // Brings our copy of a subscription up to date.
  const sync = (req, id) => inTurn(async () => {
    const sub = await stripe.subscriptions.retrieve(id);
    const uid = sub.metadata?.uid;
    if (!uid) return;   // not one of ours: the same Stripe account can sell other things
    const { row, before } = await store(id, uid, sub);
    openCheckouts.delete(uid);
    if (!before && isLive(row) && rowsOf(uid).some(r => r !== row && isLive(r))) {
      console.error('account with two live subscriptions, one needs a refund:', uid, id);
    }
    if (before?.status === row.status && before.periodEnd === row.periodEnd && before.cancelAt === row.cancelAt) return;
    audit(req, 'subscription.' + row.status, { uid, name: '', msg: row.plan + (row.cancelAt ? ' (cancelled)' : '') });
    if (row.status === 'past_due' && before?.status !== 'past_due') {
      notifyCorePush(uid, { title: 'Your Pro payment failed', body: 'Update your card in Settings → Subscription to keep Pro' });
    }
    wsSend(uid, { type: 'rank:changed' });
  });

  // An account that no longer exists must not go on paying. Called when forvia-core says one was
  // deleted, and every hour for all of them: that message is sent once, and Stripe can be down.
  const cancelAll = uid => inTurn(async () => {
    for (const row of rowsOf(uid).filter(isLive)) {
      try {
        await store(row.id, uid, await stripe.subscriptions.cancel(row.id).catch(() => stripe.subscriptions.retrieve(row.id)));
        if (isLive(row)) throw new Error('still ' + row.status);
        audit({}, 'subscription.canceled', { uid, name: '', msg: 'account deleted' });
      } catch (e) { console.error('could not cancel the subscription of a deleted account:', row.id, e.message); }
    }
  });
  // Gone twice in a row, an hour apart: one wrong answer from forvia-core must not cancel anybody.
  let missing = new Set();
  const cancelOfDeleted = async () => {
    if (!stripe) return;
    const before = missing;
    missing = new Set();
    for (const uid of new Set(ctx.db.subscriptions.filter(isLive).map(r => r.userId))) {
      if (!await isGone(uid)) continue;
      if (before.has(uid)) await cancelAll(uid); else missing.add(uid);
    }
  };

  // The payment page each account has open. Starting another one closes it, so two tabs can't both
  // be paid.
  const openCheckouts = new Map();
  const starting = new Set();

  const routes = {
    'GET /api/subscription': async (req, res) => {
      const user = readSession(req);
      if (!user) return json(res, 401, { error: 'not signed in' });
      const discount = perksFor(user.id).subscriptionDiscount;
      json(res, 200, {
        enabled: !!stripe, discount,
        plans: Object.keys(PLANS).map(id => ({ id, fullCents: PLANS[id].amountCents, amountCents: priceCents(id, discount) })),
        current: subscriptionOf(ctx.db.subscriptions, user.id),
        // Pro that isn't from a subscription: null, or until when (null = for good).
        granted: user.pro && (!user.proUntil || user.proUntil > Date.now()) ? { until: user.proUntil || null } : null,
      });
    },

    'POST /api/subscription/checkout': async (req, res) => {
      const user = readSession(req);
      if (!user) return json(res, 401, { error: 'not signed in' });
      if (!stripe) return json(res, 503, { error: 'subscriptions are not configured on this instance' });
      const { plan } = await readBody(req);
      if (!Object.hasOwn(PLANS, String(plan))) return json(res, 400, { error: 'unknown plan' });
      if (rowsOf(user.id).some(isLive)) return json(res, 409, { error: 'you already have a subscription' });
      if (user.pro && !user.proUntil) return json(res, 400, { error: 'you already have Pro for good' });
      if (starting.has(user.id)) return json(res, 409, { error: 'a payment is already being prepared' });
      starting.add(user.id);
      try {
        const open = openCheckouts.get(user.id);
        if (open) {
          const closed = await stripe.checkout.sessions.expire(open).catch(() => stripe.checkout.sessions.retrieve(open));
          if (closed.status === 'complete') return json(res, 409, { error: 'your payment is being processed' });
          openCheckouts.delete(user.id);
        }
        const metadata = { uid: user.id, plan };
        // Days of Pro already earned or paid for aren't lost: the first charge waits until they end.
        // Stripe wants that at least 48 h away.
        const trialEnd = user.pro && user.proUntil > Date.now() + 2 * DAY + 60 * 60 * 1000 ? Math.min(user.proUntil, Date.now() + MAX_TRIAL) : null;
        const customer = rowsOf(user.id).findLast(r => r.customerId)?.customerId;
        const session = await stripe.checkout.sessions.create({
          mode: 'subscription',
          line_items: [{
            quantity: 1,
            price_data: {
              currency: 'eur', unit_amount: priceCents(plan, perksFor(user.id).subscriptionDiscount), tax_behavior: 'inclusive',
              recurring: { interval: PLANS[plan].interval }, product_data: { name: 'Forvia Pro' },
            },
          }],
          ...(customer ? { customer } : {}),
          metadata,
          subscription_data: { metadata, ...(trialEnd ? { trial_end: Math.floor(trialEnd / 1000) } : {}) },
          success_url: `${ORIGIN}/#/settings/subscription?checkout=success`,
          cancel_url: `${ORIGIN}/#/settings/subscription?checkout=cancel`,
        });
        openCheckouts.set(user.id, session.id);
        json(res, 200, { url: session.url });
      } finally { starting.delete(user.id); }
    },

    // Cancelling, changing the card and the invoices are all on Stripe's own customer portal.
    'POST /api/subscription/portal': async (req, res) => {
      const user = readSession(req);
      if (!user) return json(res, 401, { error: 'not signed in' });
      if (!stripe) return json(res, 503, { error: 'subscriptions are not configured on this instance' });
      const customer = rowsOf(user.id).findLast(r => r.customerId)?.customerId;
      if (!customer) return json(res, 404, { error: 'you have no subscription' });
      const session = await stripe.billingPortal.sessions.create({ customer, return_url: `${ORIGIN}/#/settings/subscription` });
      json(res, 200, { url: session.url });
    },
  };

  // The subscription a webhook event is about, or null.
  const subscriptionIn = event => event.type.startsWith('customer.subscription.') ? event.data.object.id
    : event.type === 'checkout.session.completed' && event.data.object.mode === 'subscription' ? event.data.object.subscription
    : null;
  const onEvent = async (req, event) => {
    const id = subscriptionIn(event);
    if (id) await sync(req, typeof id === 'string' ? id : id.id);
  };

  return { routes, onEvent, cancelAll: uid => (stripe ? cancelAll(uid) : undefined), cancelOfDeleted };
}
