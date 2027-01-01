// Payments: AI scan credits, bought with Stripe Checkout or handed out by an admin. The routes are
// merged into server.js's own; what they need from it comes in `ctx`.
import crypto from 'node:crypto';
import Stripe from 'stripe';

// Prepaid credit packs only — never a card charged per scan (rejected: SCA/3-D Secure failures
// mid-flow in the EU). Priced cost-plus, not as flat numbers picked out of the air:
// AI_SCAN_COST_CENTS is the operator's own estimate of what one scan actually costs on OpenAI's
// side (check real usage against the costCentsEst recorded on each aiScans row and tune this),
// times AI_SCAN_MARGIN_MULTIPLIER to land on the sale price — "2" means charging double what it
// costs, same ratio language the user asked for ("si cuesta 1, que sea a 2"). Self-hosted
// project, so packs are priced with inline Stripe price_data at Checkout-creation time, not a
// pre-created Dashboard Product/Price — nothing to set up in Stripe beyond the one secret key.
const AI_SCAN_COST_CENTS = +(process.env.AI_SCAN_COST_CENTS || 10);
const AI_SCAN_MARGIN_MULTIPLIER = +(process.env.AI_SCAN_MARGIN_MULTIPLIER || 2);
const AI_CREDIT_PRICE_CENTS = AI_SCAN_COST_CENTS * AI_SCAN_MARGIN_MULTIPLIER;
const AI_CREDIT_PACKS = [10, 30, 100].map(credits => ({
  id: 'pack' + credits,
  credits,
  // Stripe refuses charges much below ~€0.50 — the floor wins over the formula for a pack that
  // would otherwise land below it.
  amountCents: Math.max(50, Math.round(credits * AI_CREDIT_PRICE_CENTS)),
  currency: 'eur',
}));
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
// Used only to build the Checkout success/cancel redirect targets — forvia-core already reads
// this exact same env var the exact same way, for its own absolute-URL needs (email links).
const ORIGIN = process.env.ORIGIN || 'http://localhost:8080';
const stripe = STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY) : null;

// Stripe's webhook signature is computed over the exact raw bytes — readBody() above always
// JSON.parses, which wouldn't reproduce them byte-for-byte. readBody() is only ever called from
// inside a handler (never centrally before dispatch — see main()'s http.createServer in
// server.js), so the webhook handler just reads the stream itself instead; nothing else changes.
function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', d => {
      size += d.length;
      if (size > maxBytes) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(d);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function paymentRoutes(ctx) {
  const { json, readBody, readSession, requireAdmin, findOrFetchUser, changeBalance, newKey, saveDb, audit, wsSend } = ctx;

  // Credits one paid Checkout session, exactly once however many times Stripe delivers it, and
  // throws unless both the credits and the purchase row are safely stored. The session id is the key
  // of the balance change, so a retry can't add the credits again. One purchase at a time, so two
  // deliveries of the same event can't both get past the check.
  let purchaseChain = Promise.resolve();
  function creditPurchase(req, session, uid, credits) {
    const run = purchaseChain.then(async () => {
      if (ctx.db.aiCreditPurchases.some(p => p.stripeSessionId === session.id)) return;
      const credited = await changeBalance(uid, 'aiScanCredits', credits, 'stripe:' + session.id);
      // Retrying can't help an account that no longer exists; the row is kept to refund from.
      if (!credited.found) console.error('paid purchase for a missing account, needs a refund:', session.id, uid);
      const row = {
        id: crypto.randomBytes(8).toString('base64url'), userId: uid, packId: session.metadata?.packId || '',
        credits, amountCents: session.amount_total || 0, currency: session.currency || 'eur',
        stripeSessionId: session.id, created: new Date().toISOString(), ...(credited.found ? {} : { uncredited: true }),
      };
      ctx.db.aiCreditPurchases.push(row);
      try { await saveDb(); }
      catch (e) { ctx.db.aiCreditPurchases = ctx.db.aiCreditPurchases.filter(p => p !== row); throw e; }
      audit(req, 'ai-credits.purchase', { uid, name: '', msg: session.metadata?.packId || '' });
      wsSend(uid, { type: 'rank:changed' });
    });
    purchaseChain = run.catch(() => {});
    return run;
  }

  return {
    // Cash handed over in person (or anything else outside Stripe) → credited manually here, at
    // the same AI_CREDIT_PRICE_CENTS the Stripe packs themselves use, so a manual top-up is worth
    // exactly what a real purchase of the same amount would be. Never needs stripe configured at
    // all — this is the one way to grant AI scan credits on an instance that never sets up Stripe.
    'POST /api/admin/user/ai-credits': async (req, res) => {
      const admin = requireAdmin(req, res); if (!admin) return;
      const body = await readBody(req);
      const u = await findOrFetchUser(body.id);
      if (!u) return json(res, 404, { error: 'no such user' });
      const amountCents = Math.round(Number(body.amountCents));
      if (!Number.isFinite(amountCents) || amountCents <= 0) return json(res, 400, { error: 'enter a positive amount' });
      const credits = Math.floor(amountCents / AI_CREDIT_PRICE_CENTS);
      if (credits < 1) return json(res, 400, { error: 'too little for even 1 credit at the current price' });
      const { found, balance: total } = await changeBalance(u.id, 'aiScanCredits', credits, newKey('manual'));
      if (!found) return json(res, 404, { error: 'no such user' });
      // Same shape a real Stripe purchase gets in db.aiCreditPurchases, just with no
      // stripeSessionId — one place to see "where did this balance come from" either way.
      ctx.db.aiCreditPurchases.push({
        id: crypto.randomBytes(8).toString('base64url'), userId: u.id, packId: 'manual', credits,
        amountCents, currency: 'eur', stripeSessionId: null, manualBy: admin.id, created: new Date().toISOString(),
      });
      saveDb();
      audit(req, 'admin.user.ai-credits', { user: admin, target: u, msg: `+${credits} credits for ${(amountCents / 100).toFixed(2)}€` });
      wsSend(u.id, { type: 'rank:changed' });
      json(res, 200, { credits, totalCredits: total });
    },

    // Real EUR amounts live ONLY here, never duplicated client-side (unlike Forvia Coin's costs,
    // which rarely change and aren't actual money) — the frontend always reads the current price.
    'GET /api/ai-credits/packs': async (req, res) => {
      const user = readSession(req);
      if (!user) return json(res, 401, { error: 'not signed in' });
      json(res, 200, { packs: AI_CREDIT_PACKS, enabled: !!stripe });
    },

    'POST /api/ai-credits/checkout': async (req, res) => {
      const user = readSession(req);
      if (!user) return json(res, 401, { error: 'not signed in' });
      if (!stripe) return json(res, 503, { error: 'credit purchases are not configured on this instance' });
      const body = await readBody(req);
      const pack = AI_CREDIT_PACKS.find(p => p.id === String(body.packId || ''));
      if (!pack) return json(res, 400, { error: 'unknown pack' });
      // /#/ — the frontend is a HashRouter; without it Stripe sends the buyer to a page that doesn't exist.
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        line_items: [{
          quantity: 1,
          price_data: {
            currency: pack.currency, unit_amount: pack.amountCents,
            product_data: { name: `Forvia — ${pack.credits} AI scan credits` },
          },
        }],
        metadata: { uid: user.id, packId: pack.id, credits: String(pack.credits) },
        success_url: `${ORIGIN}/#/settings/ai-credits?checkout=success`,
        cancel_url: `${ORIGIN}/#/settings/ai-credits?checkout=cancel`,
      });
      json(res, 200, { url: session.url });
    },

    // Stripe calls this directly from the public internet — never through forvia-core's
    // /internal/* (no session, no cookie to resolve). Must read the RAW body (see readRawBody's
    // own comment) — readBody() above would JSON.parse it first and break signature verification.
    'POST /api/ai-credits/webhook': async (req, res) => {
      if (!stripe) return json(res, 503, { error: 'not configured' });
      let event;
      try {
        const raw = await readRawBody(req, ctx.MAX_BODY);
        event = stripe.webhooks.constructEvent(raw, req.headers['stripe-signature'], STRIPE_WEBHOOK_SECRET);
      } catch (e) {
        return json(res, 400, { error: 'invalid signature' });
      }
      if (event.type === 'checkout.session.completed') {
        const session = event.data.object;
        const uid = session.metadata?.uid;
        const credits = +(session.metadata?.credits || 0);
        // A throw here is a 500, which is what makes Stripe deliver the event again later.
        if (uid && credits > 0) await creditPurchase(req, session, uid, credits);
      }
      json(res, 200, { received: true });
    },
  };
}
