// A stand-in for forvia-core's internal API (/internal/*), just enough of its contract for the
// api to run against: sessions, the users mirror, synced state and push. The real side of this
// contract is tested in the forvia-core repo (test/internal.test.mjs) — keep the two in step.
//
// Every call is recorded in `calls`, so a test can assert what the api asked core to do (a user
// patch after a Stripe purchase, a push after a follow).
import crypto from 'node:crypto';
import http from 'node:http';
import { INTERNAL_SECRET } from './helpers.mjs';

export async function startFakeCore() {
  const users = new Map();
  const sessions = new Map();     // Cookie header -> uid
  const states = new Map();
  const calls = [];
  const balanceKeys = new Set();

  // `down`: core still starting — every request is dropped without an answer, the same `fetch
  // failed` the api sees when core-api's container exists but isn't listening yet.
  // `onWrite`: how writes (user patches, state) go — 'ok', 'error' (500, nothing saved), 'hang' (no
  // answer, nothing saved) or 'lost-reply' (saved, but the connection drops before the answer)
  // or 'lost-once' (that, for the next write only).
  const ctl = { down: false, onWrite: 'ok', writeDelay: 0 };
  const server = http.createServer((req, res) => {
    if (ctl.down) { req.socket.destroy(); return; }
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', async () => {
      const url = new URL(req.url, 'http://x');
      let body = {};
      try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch {}
      calls.push({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body });
      const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
      if (req.headers['x-internal-secret'] !== INTERNAL_SECRET) return send(403, { error: 'forbidden' });
      const uid = url.searchParams.get('uid');
      const write = async (apply, reply = () => [200, { ok: true }]) => {
        if (ctl.writeDelay) await new Promise(r => setTimeout(r, ctl.writeDelay));
        if (ctl.onWrite === 'error') return send(500, { error: 'server error' });
        if (ctl.onWrite === 'hang') return;
        apply();
        if (ctl.onWrite === 'lost-once') { ctl.onWrite = 'ok'; return req.socket.destroy(); }
        if (ctl.onWrite === 'lost-reply') return req.socket.destroy();
        send(...reply());
      };
      switch (req.method + ' ' + url.pathname) {
        case 'POST /internal/session': {
          const id = sessions.get(String(body.cookie || ''));
          return send(200, { user: id && users.has(id) ? users.get(id) : null });
        }
        case 'GET /internal/user':
          return users.has(uid) ? send(200, { user: users.get(uid) }) : send(404, { error: 'not found' });
        case 'GET /internal/users':
          return send(200, { users: [...users.values()] });
        case 'GET /internal/users/search': {
          const q = (url.searchParams.get('q') || '').replace(/^@/, '').toLowerCase();
          return send(200, { users: q.length < 2 ? [] : [...users.values()].filter(u => (u.username || '').toLowerCase().includes(q)) });
        }
        case 'POST /internal/user':
          if (!users.has(body.uid)) return send(404, { error: 'not found' });
          return write(() => Object.assign(users.get(body.uid), body.patch || {}));
        case 'POST /internal/balance': {
          const u = users.get(body.uid), key = body.uid + ' ' + body.key;
          if (!u) return send(404, { error: 'no such user' });
          // The sum waits for the answer too, like core's queue: simultaneous changes all count.
          let reply = [200, { applied: false }];
          return write(() => {
            const balance = u[body.field] || 0;
            if (balanceKeys.has(key)) reply = [200, { applied: false, balance }];
            else if (balance + body.delta < 0 && body.delta < 0) reply = [409, { error: 'insufficient balance', balance }];
            else {
              balanceKeys.add(key);
              Object.assign(u, body.patch, { [body.field]: balance + body.delta });
              reply = [200, { applied: true, balance: balance + body.delta }];
            }
          }, () => reply);
        }
        case 'GET /internal/state':
          return send(200, { state: states.get(uid) || null });
        case 'PUT /internal/state':
          return write(() => states.set(body.uid, body.state));
        case 'GET /internal/states':
          return send(200, { states: Object.fromEntries(states) });
        case 'POST /internal/push':
          return send(200, { ok: true });
        default:
          return send(404, { error: 'not found' });
      }
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    users, states, calls,
    get down() { return ctl.down; },
    set down(v) { ctl.down = v; },
    set onWrite(v) { ctl.onWrite = v; },
    set writeDelay(v) { ctl.writeDelay = v; },
    // An account as forvia-core would hold it (no credentials — those never leave core), plus a
    // session cookie that resolves to it.
    addUser(fields = {}) {
      const id = crypto.randomBytes(12).toString('base64url');
      const user = { id, name: 'User ' + id.slice(0, 4), created: new Date().toISOString(), ...fields };
      users.set(id, user);
      const cookie = 'gymsid=' + crypto.randomBytes(24).toString('base64url');
      sessions.set(cookie, id);
      return { user, cookie };
    },
    callsTo: (method, path) => calls.filter(c => c.method === method && c.path === path),
    close: () => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }),
  };
}
