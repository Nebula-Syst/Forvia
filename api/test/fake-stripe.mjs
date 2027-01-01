// Stripe's API as subscriptions.js uses it: checkout sessions, subscriptions and the customer portal.
// Reached through stripe-stub.mjs. Tests change `subs` the way Stripe would and then deliver an event.
import http from 'node:http';

export async function startFakeStripe() {
  const asked = [], subs = new Map(), sessions = new Map();
  const ctl = { failCancel: false };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const params = new URLSearchParams(Buffer.concat(chunks).toString());
      const path = req.url.split('?')[0];
      asked.push({ method: req.method, path, params });
      const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
      const missing = () => send(404, { error: { type: 'invalid_request_error', code: 'resource_missing', message: 'No such object' } });
      if (path === '/v1/checkout/sessions') {
        const s = { id: 'cs_' + (sessions.size + 1), object: 'checkout.session', status: 'open' };
        sessions.set(s.id, s);
        return send(200, { ...s, url: 'https://checkout.stripe.com/c/pay/' + s.id });
      }
      if (path === '/v1/billing_portal/sessions') return send(200, { id: 'bps_1', object: 'billing_portal.session', url: 'https://billing.stripe.com/p/session/1' });
      const [, kind, id, action] = path.match(/^\/v1\/(checkout\/sessions|subscriptions)\/([^/]+)(?:\/(\w+))?$/) || [];
      const object = (kind === 'subscriptions' ? subs : sessions).get(id);
      if (!object) return missing();
      if (action === 'expire') {
        if (object.status !== 'open') return send(400, { error: { type: 'invalid_request_error', message: 'not open' } });
        object.status = 'expired';
      }
      if (req.method === 'DELETE') {
        if (ctl.failCancel) return send(400, { error: { type: 'invalid_request_error', message: 'nope' } });
        object.status = 'canceled';
      }
      send(200, object);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  return {
    asked, subs, sessions, ctl, port,
    last: path => asked.findLast(a => a.path === path),
    env: { STRIPE_STUB_PORT: String(port), NODE_OPTIONS: '--import=' + new URL('./stripe-stub.mjs', import.meta.url) },
    close: () => new Promise(r => { server.closeAllConnections(); server.close(r); }),
  };
}

// A subscription the way the API version of the installed library describes it.
export const subscription = (id, uid, { status = 'active', days = 30, interval = 'month', amount = 1000, ...rest } = {}) => ({
  id, object: 'subscription', status, customer: 'cus_' + uid, metadata: { uid }, cancel_at: null, cancel_at_period_end: false,
  items: { object: 'list', data: [{ id: 'si_' + id, current_period_end: Math.floor(Date.now() / 1000) + days * 86400, price: { unit_amount: amount, recurring: { interval } } }] },
  ...rest,
});
