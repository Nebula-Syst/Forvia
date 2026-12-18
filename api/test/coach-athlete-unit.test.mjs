// GET /api/coach/athlete/workouts carries the athlete's weight unit (issue #87). Volume and set
// weights are stored in the unit the athlete trains in and never converted, so the coach's view
// has to label them with that unit — not the coach's own, and never with nothing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase, startServer, as, signIn } from './helpers.mjs';
import { startFakeCore } from './fake-core.mjs';

const BOX_ID = 'box-unit-test';
const now = Date.now();
const stateIn = unit => ({
  ...(unit ? { unit } : {}),
  workouts: [{ id: 'w-1', d: new Date(now).toISOString().slice(0, 10), start: now - 3600000, end: now, name: 'Push', vol: 4200, entries: [] }],
});

let db, core, server, coach, inKg, inLb, noUnit;
before(async () => {
  db = await createDatabase();
  core = await startFakeCore();
  coach = core.addUser({ name: 'Coach', coach: true });
  inKg = core.addUser({ name: 'Kg athlete' });
  inLb = core.addUser({ name: 'Lb athlete' });
  noUnit = core.addUser({ name: 'Default athlete' });
  // The coach trains in lb, so a kg athlete coming back as kg can't be the coach's unit leaking in.
  core.states.set(coach.user.id, { unit: 'lb', workouts: [] });
  core.states.set(inKg.user.id, stateIn('kg'));
  core.states.set(inLb.user.id, stateIn('lb'));
  core.states.set(noUnit.user.id, stateIn(null));

  for (const t of ['kv_boxes', 'kv_box_memberships']) {
    await db.query(`CREATE TABLE IF NOT EXISTS ${t} (row_id SERIAL PRIMARY KEY, data JSONB NOT NULL)`);
  }
  await db.query('INSERT INTO kv_boxes (data) VALUES ($1)', [JSON.stringify({ id: BOX_ID, coachId: coach.user.id, title: 'Unit Box', created: new Date().toISOString() })]);
  for (const [i, a] of [inKg, inLb, noUnit].entries()) {
    await db.query('INSERT INTO kv_box_memberships (data) VALUES ($1)', [JSON.stringify({ id: 'm' + i, boxId: BOX_ID, userId: a.user.id, joined: '2025-01-01T00:00:00.000Z' })]);
  }

  server = await startServer({ databaseUrl: db.url, coreUrl: core.url });
  await signIn(server.url, coach, inKg, inLb, noUnit);
});
after(async () => { await server?.stop(); await core?.close(); await db?.drop(); });

const workoutsOf = athlete => as(server.url, coach).get('/api/coach/athlete/workouts?athleteId=' + encodeURIComponent(athlete.user.id));

test("the athlete's unit comes with their workouts, whatever the coach uses", async () => {
  const kg = await workoutsOf(inKg);
  assert.equal(kg.status, 200);
  assert.equal(kg.body.unit, 'kg');
  assert.equal(kg.body.workouts[0].vol, 4200);

  const lb = await workoutsOf(inLb);
  assert.equal(lb.status, 200);
  assert.equal(lb.body.unit, 'lb');
  assert.equal(lb.body.workouts[0].vol, 4200);
});

test('an athlete who never picked a unit reads as kg, the app default', async () => {
  const r = await workoutsOf(noUnit);
  assert.equal(r.status, 200);
  assert.equal(r.body.unit, 'kg');
});
