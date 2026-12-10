// Adding someone to a box by @username must not hand the coach their training history until
// that person says yes (issue #44). A box membership is what canViewAthlete treats as consent,
// so POST /api/coach/box/member/add only creates an invite addressed to that account; the
// athlete accepts it through POST /api/box/join or declines it. Memberships that already existed
// before this (no invite behind them) keep working.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase, startServer, as, signIn } from './helpers.mjs';
import { startFakeCore } from './fake-core.mjs';

const BOX_ID = 'box-consent-test';
const now = Date.now();
const workoutsState = name => ({ workouts: [{ id: 'w-' + name, d: new Date(now).toISOString().slice(0, 10), start: now - 3600000, end: now, name, vol: 100, entries: [] }] });

let db, core, server, coach, staff, target, legacy, outsider;
before(async () => {
  db = await createDatabase();
  core = await startFakeCore();
  coach = core.addUser({ name: 'Coach', username: 'coach', coach: true });
  staff = core.addUser({ name: 'Staff', username: 'staffer' });
  target = core.addUser({ name: 'Target', username: 'target' });
  legacy = core.addUser({ name: 'Legacy', username: 'legacy' });
  outsider = core.addUser({ name: 'Outsider', username: 'outsider' });
  core.states.set(target.user.id, workoutsState('target workout'));
  core.states.set(legacy.user.id, workoutsState('legacy workout'));

  // A box, its staff and a membership row as production already holds them — created before
  // this change, so with no invite and no status field.
  for (const t of ['kv_boxes', 'kv_box_memberships', 'kv_box_staff']) {
    await db.query(`CREATE TABLE IF NOT EXISTS ${t} (row_id SERIAL PRIMARY KEY, data JSONB NOT NULL)`);
  }
  await db.query('INSERT INTO kv_boxes (data) VALUES ($1)', [JSON.stringify({ id: BOX_ID, coachId: coach.user.id, title: 'Test Box', created: new Date().toISOString() })]);
  await db.query('INSERT INTO kv_box_staff (data) VALUES ($1)', [JSON.stringify({ id: 's1', boxId: BOX_ID, userId: staff.user.id, added: new Date().toISOString(), addedBy: coach.user.id })]);
  await db.query('INSERT INTO kv_box_memberships (data) VALUES ($1)', [JSON.stringify({ id: 'm1', boxId: BOX_ID, userId: legacy.user.id, joined: '2025-01-01T00:00:00.000Z' })]);

  server = await startServer({ databaseUrl: db.url, coreUrl: core.url });
  await signIn(server.url, coach, staff, target, legacy, outsider);
});
after(async () => { await server?.stop(); await core?.close(); await db?.drop(); });

const workoutsOf = (account, athlete) => as(server.url, account).get('/api/coach/athlete/workouts?athleteId=' + encodeURIComponent(athlete.user.id));
const rosterIds = async () => (await as(server.url, coach).get('/api/coach/box/roster?boxId=' + BOX_ID)).body.roster.map(m => m.id);
const invitesOf = async account => (await as(server.url, account).get('/api/athlete/box-invites')).body.invites;

test('a membership from before this change still lets the coach and staff see workouts', async () => {
  const r = await workoutsOf(coach, legacy);
  assert.equal(r.status, 200);
  assert.equal(r.body.workouts[0].name, 'legacy workout');
  assert.equal((await workoutsOf(staff, legacy)).status, 200);
});

test('adding by username only invites: no membership, no access to workouts', async () => {
  const add = await as(server.url, coach).post('/api/coach/box/member/add', { boxId: BOX_ID, userId: target.user.id });
  assert.equal(add.status, 200);
  assert.equal(add.body.pending, true);

  assert.equal((await workoutsOf(coach, target)).status, 404);
  assert.equal((await workoutsOf(staff, target)).status, 404);
  assert.equal((await as(server.url, coach).get(`/api/coach/athlete/profile?boxId=${BOX_ID}&athleteId=${target.user.id}`)).status, 404);
  assert.ok(!(await rosterIds()).includes(target.user.id));
  assert.ok(!(await as(server.url, target).get('/api/athlete/boxes')).body.boxes.some(b => b.id === BOX_ID));

  // The athlete is told about it, and a second add doesn't stack another invite.
  assert.ok(core.callsTo('POST', '/internal/push').some(c => c.body.uid === target.user.id));
  assert.equal((await as(server.url, coach).post('/api/coach/box/member/add', { boxId: BOX_ID, userId: target.user.id })).status, 400);
});

test('the invite is only visible to and redeemable by the invited account', async () => {
  const [inv] = await invitesOf(target);
  assert.equal(inv.boxId, BOX_ID);
  assert.deepEqual(await invitesOf(outsider), []);
  assert.equal((await as(server.url, outsider).post('/api/box/join', { code: inv.code })).status, 404);
  assert.equal((await as(server.url, outsider).post('/api/box/invite/decline', { code: inv.code })).status, 404);
  assert.equal((await workoutsOf(coach, outsider)).status, 404);
  assert.equal((await workoutsOf(coach, target)).status, 404);
});

test('once the athlete accepts, the coach can see their workouts', async () => {
  const [inv] = await invitesOf(target);
  assert.equal((await as(server.url, target).post('/api/box/join', { code: inv.code })).status, 200);
  const r = await workoutsOf(coach, target);
  assert.equal(r.status, 200);
  assert.equal(r.body.workouts[0].name, 'target workout');
  assert.equal((await workoutsOf(staff, target)).status, 200);
  assert.ok((await rosterIds()).includes(target.user.id));
  assert.deepEqual(await invitesOf(target), []);
  // Single-use: the same code can't be redeemed again after the athlete leaves.
  assert.equal((await as(server.url, coach).post('/api/coach/box/member/remove', { boxId: BOX_ID, athleteId: target.user.id })).status, 200);
  assert.equal((await as(server.url, target).post('/api/box/join', { code: inv.code })).status, 404);
  assert.equal((await workoutsOf(coach, target)).status, 404);
});

test('a declined invite grants nothing and can be sent again', async () => {
  assert.equal((await as(server.url, coach).post('/api/coach/box/member/add', { boxId: BOX_ID, userId: outsider.user.id })).status, 200);
  const [inv] = await invitesOf(outsider);
  assert.equal((await as(server.url, outsider).post('/api/box/invite/decline', { code: inv.code })).status, 200);
  assert.deepEqual(await invitesOf(outsider), []);
  assert.equal((await as(server.url, outsider).post('/api/box/join', { code: inv.code })).status, 404);
  assert.equal((await workoutsOf(coach, outsider)).status, 404);
  assert.equal((await as(server.url, coach).post('/api/coach/box/member/add', { boxId: BOX_ID, userId: outsider.user.id })).status, 200);
});
