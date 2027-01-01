/* Forvia (Nebula service) — PostgreSQL persistence.
   Same shape/reasoning as forvia-core's own db.js (this is the other half of that same split):
   one JSONB row per item, everything mirrored into memory at request time. This service owns a
   strict SUBSET of the original collections — everything gamification/social/coach-box. `users`
   and `subs`, and the user_state table, live in the SAME Postgres instance but are owned and
   migrated by forvia-core, not this service — this file never touches either.

   The one thing this service's audit log has to get right that forvia-core's doesn't: both
   services log to the SAME Postgres instance, so this can't reuse the table name `audit_log` —
   two independent auditSeq counters both starting from their own in-memory count would collide
   on the same `id BIGINT PRIMARY KEY` (and, worse, silently merge each service's events into the
   other's admin audit view). `nebula_audit_log` keeps the two logs as separate as the services
   that write them. */
import crypto from 'node:crypto';
import pg from 'pg';

const DATABASE_URL = process.env.DATABASE_URL || 'postgres://forvia:forvia@db:5432/forvia';
export const pool = new pg.Pool({ connectionString: DATABASE_URL });

const COLLECTIONS = [
  'follows', 'reactions', 'comments', 'tasks', 'taskCompletions', 'cheatPenalties',
  'importLevelCaps', 'streakTiers', 'coachRequests', 'boxes', 'boxMemberships', 'boxInvites',
  'routineAssignments', 'wods', 'wodResults', 'boxRequests', 'boxStaff', 'classTypes',
  'dayTemplates', 'weekTemplates', 'wodTemplates', 'classSessions', 'classBookings',
  'classPenalties', 'liveClasses', 'publicFoods', 'boxPlans', 'coachClients',
  // One row per granted ad-watch reward (ads plan, phase 1) — see POST /internal/ad-grant.
  'adRewards',
  // AI food scan (pay-per-use, OpenAI vision) — one row per scan attempt, success or failure
  // (AI_SCANS_PER_DAY counts both, since both cost real OpenAI spend), and one row per credited
  // Stripe Checkout purchase (dedupes a retried webhook delivery by session id).
  'aiScans', 'aiCreditPurchases',
  // One row per Stripe subscription to Pro — see subscriptions.js.
  'subscriptions',
];
const tableFor = name => 'kv_' + name.replace(/[A-Z]/g, c => '_' + c.toLowerCase());

export async function ensureSchema() {
  const client = await pool.connect();
  try {
    for (const name of COLLECTIONS) {
      await client.query(`CREATE TABLE IF NOT EXISTS ${tableFor(name)} (row_id SERIAL PRIMARY KEY, data JSONB NOT NULL)`);
    }
    await client.query('CREATE TABLE IF NOT EXISTS nebula_audit_log (id BIGINT PRIMARY KEY, data JSONB NOT NULL)');
  } finally { client.release(); }
}

// What each table holds as far as this process knows: per collection, its rows in order, as
// { rowId, item, hash }. `item` is the live object from the in-memory mirror, so an edit made in
// place is still recognised as the same row. null = not known; the next save rewrites everything.
let saved = null;
const hashOf = text => crypto.createHash('sha1').update(text).digest('base64');

export async function loadAll() {
  const out = {}, rowsOf = {};
  for (const name of COLLECTIONS) {
    const { rows } = await pool.query(`SELECT row_id, data FROM ${tableFor(name)} ORDER BY row_id`);
    out[name] = rows.map(r => r.data);
    rowsOf[name] = rows.map(r => ({ rowId: r.row_id, item: r.data, hash: hashOf(JSON.stringify(r.data)) }));
  }
  saved = rowsOf;
  return out;
}

// What has to be written for a table holding `before` to hold `items`, in order.
function diff(before, items) {
  const left = new Set(before);
  const byItem = new Map(before.map(r => [r.item, r]));
  const byId = new Map(before.filter(r => r.item?.id !== undefined).map(r => [r.item.id, r]));
  const rows = [], update = [], insert = [];
  let last = 0, inOrder = true;
  for (const item of items) {
    const text = JSON.stringify(item), hash = hashOf(text);
    // The same object, or a new one standing in for it (`list.map(x => ({ ...x }))`).
    let old = byItem.get(item);
    if (!left.has(old)) old = byId.get(item?.id);
    if (!left.has(old)) old = null;
    left.delete(old);
    const row = { rowId: old?.rowId ?? null, item, hash };
    rows.push(row);
    if (!old) insert.push({ row, text });
    else if (old.hash !== hash) update.push({ row, text });
    // Tables are read back by row_id, so the ids have to go up along the list, new rows last.
    if (old && (insert.length || old.rowId < last)) inOrder = false;
    if (old) last = old.rowId;
  }
  if (!inOrder) return rewrite(items);
  return { rows, update, insert, remove: [...left].map(r => r.rowId) };
}
function rewrite(items) {
  const rows = items.map(item => ({ rowId: null, item, hash: null }));
  const insert = rows.map(row => { const text = JSON.stringify(row.item); row.hash = hashOf(text); return { row, text }; });
  return { rows, update: [], insert, remove: 'all' };
}

// Rows travel as one array parameter per batch: a parameter each would hit the protocol's limit
// of 65535 and, with it, stop every later save.
const BATCH = 5000;
const batches = list => Array.from({ length: Math.ceil(list.length / BATCH) }, (_, i) => list.slice(i * BATCH, (i + 1) * BATCH));

// Writes only what changed since the last save, all of it or nothing. Must not run concurrently
// with itself: see saveChain in server.js.
export async function saveAll(db) {
  // Compared before the first await, so one save is one moment of the mirror.
  const plan = COLLECTIONS.map(name => {
    const items = db[name] || [];
    return [name, saved ? diff(saved[name], items) : rewrite(items)];
  });
  const next = Object.fromEntries(plan.map(([name, d]) => [name, d.rows]));
  const changed = plan.filter(([, d]) => d.remove === 'all' || d.remove.length || d.update.length || d.insert.length);
  if (!changed.length) { saved = next; return; }
  // Until the commit is confirmed the tables may hold either version, so neither is assumed.
  saved = null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const [name, { remove, update, insert }] of changed) {
      const table = tableFor(name);
      if (remove === 'all') await client.query(`DELETE FROM ${table}`);
      else if (remove.length) await client.query(`DELETE FROM ${table} WHERE row_id = ANY($1::int[])`, [remove]);
      for (const part of batches(update)) {
        await client.query(`UPDATE ${table} t SET data = u.data::jsonb FROM unnest($1::int[], $2::text[]) AS u(row_id, data) WHERE t.row_id = u.row_id`,
          [part.map(p => p.row.rowId), part.map(p => p.text)]);
      }
      for (const part of batches(insert)) {
        const { rows } = await client.query(`INSERT INTO ${table} (data) SELECT u.data::jsonb FROM unnest($1::text[]) WITH ORDINALITY AS u(data, n) ORDER BY u.n RETURNING row_id`,
          [part.map(p => p.text)]);
        part.forEach((p, i) => { p.row.rowId = rows[i].row_id; });
      }
    }
    await client.query('COMMIT');
    saved = next;
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
  finally { client.release(); }
}

export async function appendAudit(rec) {
  await pool.query('INSERT INTO nebula_audit_log (id, data) VALUES ($1, $2)', [rec.id, JSON.stringify(rec)]);
}
export async function auditAll() {
  const { rows } = await pool.query('SELECT data FROM nebula_audit_log ORDER BY id');
  return rows.map(r => r.data);
}
export async function auditDeleteIds(ids) {
  if (!ids.length) return;
  await pool.query('DELETE FROM nebula_audit_log WHERE id = ANY($1::bigint[])', [ids]);
}
export async function auditClearAll() {
  await pool.query('DELETE FROM nebula_audit_log');
}
