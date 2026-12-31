// A box plan's monthly class limit counts every class booked this month, whether or not the
// coach has taken attendance yet (issue #86). Marking a booking "attended" used to drop it out of
// the count, so an athlete on an 8-class plan could book a 9th once the first ones were checked.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase, startServer, as, signIn } from './helpers.mjs';
import { startFakeCore } from './fake-core.mjs';

const BOX_ID = 'box-limit-test';
const PLAN_ID = 'plan-two-a-month';
// Local dates, like the server's own isoOf(). Classes to book are all in next month: "tomorrow"
// would be another month on the last day of this one, and the count is per month.
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = new Date();
const thisMonth = iso(new Date(today.getFullYear(), today.getMonth(), 1));
const nextMonth = iso(new Date(today.getFullYear(), today.getMonth() + 1, 2));

const session = (id, date, startTime) => ({ id, boxId: BOX_ID, name: 'WOD', date, startTime, durationMin: 60, capacity: 10 });
// This month: two classes that count, one cancelled and one waitlisted that never do.
const PAST = ['past-1', 'past-2', 'past-cancelled', 'past-waitlist'].map((id, i) => session(id, thisMonth, `00:0${i}`));
const NEXT = ['next-1', 'next-2', 'next-3'].map((id, i) => session(id, nextMonth, `1${i}:00`));

let db, core, server, coach, athlete;
before(async () => {
  db = await createDatabase();
  core = await startFakeCore();
  coach = core.addUser({ name: 'Coach', coach: true });
  athlete = core.addUser({ name: 'Athlete' });

  const insert = async (collection, rows) => {
    const table = 'kv_' + collection.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
    await db.query(`CREATE TABLE IF NOT EXISTS ${table} (row_id SERIAL PRIMARY KEY, data JSONB NOT NULL)`);
    for (const row of rows) await db.query(`INSERT INTO ${table} (data) VALUES ($1)`, [JSON.stringify(row)]);
  };
  await insert('boxes', [{ id: BOX_ID, coachId: coach.user.id, title: 'Limit Box', created: new Date().toISOString() }]);
  await insert('boxPlans', [{ id: PLAN_ID, boxId: BOX_ID, name: '2 a month', monthlyLimit: 2 }]);
  await insert('boxMemberships', [{ id: 'm1', boxId: BOX_ID, userId: athlete.user.id, joined: '2025-01-01T00:00:00.000Z', planId: PLAN_ID, planAssignedAt: new Date().toISOString() }]);
  await insert('classSessions', [...PAST, ...NEXT]);
  const booking = (id, sessionId, status) => ({ id, sessionId, athleteId: athlete.user.id, status, bookedAt: new Date().toISOString() });
  await insert('classBookings', [
    booking('b1', 'past-1', 'booked'),
    booking('b2', 'past-2', 'booked'),
    booking('b3', 'past-cancelled', 'cancelled'),
    booking('b4', 'past-waitlist', 'waitlist'),
  ]);

  server = await startServer({ databaseUrl: db.url, coreUrl: core.url });
  await signIn(server.url, coach, athlete);
});
after(async () => { await server?.stop(); await core?.close(); await db?.drop(); });

const planOf = async () => (await as(server.url, coach).get(`/api/coach/athlete/profile?boxId=${BOX_ID}&athleteId=${encodeURIComponent(athlete.user.id)}`)).body.plan;
const markAs = (bookingId, status) => as(server.url, coach).post('/api/coach/box/classes/attendance', { bookingId, status });
const book = sessionId => as(server.url, athlete).post('/api/box/classes/book', { sessionId });
const nextMonthBlocked = async () => (await as(server.url, athlete).get(`/api/box/classes?boxId=${BOX_ID}&from=${nextMonth}&to=${nextMonth}`)).body.sessions.map(s => s.limitReached);

test('booked classes count; cancelled and waitlisted ones do not', async () => {
  const plan = await planOf();
  assert.equal(plan.usedThisMonth, 2);
  assert.equal(plan.remaining, 0);
});

test('a class counts the same after attendance, attended or not', async () => {
  assert.equal((await markAs('b1', 'attended')).status, 200);
  assert.equal((await markAs('b2', 'no-show')).status, 200);
  const plan = await planOf();
  assert.equal(plan.usedThisMonth, 2);
  assert.equal(plan.remaining, 0);
});

test('a full month does not block the next one, which has its own count', async () => {
  assert.deepEqual(await nextMonthBlocked(), [false, false, false]);
  for (const id of ['next-1', 'next-2']) {
    const r = await book(id);
    assert.equal(r.status, 200);
    assert.equal(r.body.booking.status, 'booked');
    assert.equal((await markAs(r.body.booking.id, 'attended')).status, 200);
  }
  assert.equal((await planOf()).usedThisMonth, 2);
});

test('at the limit, another class that month cannot be booked', async () => {
  assert.deepEqual(await nextMonthBlocked(), [true, true, true]);
  const r = await book('next-3');
  assert.equal(r.status, 400);
  assert.match(r.body.error, /monthly class limit/);
});

test('with a slot left again, the same class books fine', async () => {
  // Raising the limit is the coach's way out; the count itself stays honest.
  const raise = await as(server.url, coach).post('/api/coach/box/plans/update', { boxId: BOX_ID, id: PLAN_ID, name: '3 a month', monthlyLimit: 3 });
  assert.equal(raise.status, 200);
  assert.equal((await book('next-3')).status, 200);
  assert.deepEqual(await nextMonthBlocked(), [true, true, true]);
});
