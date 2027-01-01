// The flair that ranks and prestiges unlock: granted at the right level, and seen by other people
// only through a public profile.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase, startServer, as, signIn } from './helpers.mjs';
import { startFakeCore } from './fake-core.mjs';

// XP needed to reach a level — same curve as XP_FOR_LEVEL in server.js.
const xpOf = level => { let xp = 0; for (let n = 1; n < level; n++) xp += 80 + Math.round(0.22 * n * n); return xp; };

let db, core, server;
const accounts = {};
const account = (name, level, prestige = 0, extra = {}) => {
  accounts[name] = core.addUser({ name, username: name, public: true, adminXpAdjust: xpOf(level), prestigeConfirmed: prestige, ...extra });
};
before(async () => {
  db = await createDatabase();
  core = await startFakeCore();
  for (const level of [20, 21, 30, 31, 40, 41, 70, 71, 90, 91]) account('level' + level, level);
  for (const prestige of [1, 2, 3, 4, 6, 7, 8, 9]) account('prestige' + prestige, 1, prestige);
  account('hidden', 91, 4, { public: false });
  server = await startServer({ databaseUrl: db.url, coreUrl: core.url });
  await signIn(server.url, ...Object.values(accounts));
});
after(async () => { await server?.stop(); await core?.close(); await db?.drop(); });

const perksOf = async name => {
  const r = await as(server.url, accounts[name]).get('/api/me/nebula');
  assert.equal(r.status, 200);
  return r.body.user.perks;
};

test('each rank unlocks its flair at its first level, not before', async () => {
  for (const [perk, last, first] of [['tierFrame', 20, 21], ['commentRank', 30, 31], ['animatedBadge', 40, 41], ['borderBeam', 70, 71], ['legendFrame', 90, 91]]) {
    assert.ok(!(await perksOf('level' + last))[perk], `${perk} at level ${last}`);
    assert.ok((await perksOf('level' + first))[perk], `${perk} at level ${first}`);
  }
});

test('the avatar ring follows the current rank', async () => {
  assert.equal((await perksOf('level21')).tierFrame, 'silver');
  assert.equal((await perksOf('level31')).tierFrame, 'gold');
  assert.equal((await perksOf('level91')).tierFrame, 'legend');
});

test('each prestige unlocks its flair and keeps it, even back at level 1', async () => {
  for (const [perk, without, first] of [['avatarFrame', 'level91', 1], ['crownBadge', 'prestige1', 2], ['commentHighlight', 'prestige3', 4], ['animatedName', 'prestige6', 7], ['veteranBadge', 'prestige8', 9]]) {
    assert.ok(!(await perksOf(without))[perk], `${perk} for ${without}`);
    assert.ok((await perksOf('prestige' + first))[perk], `${perk} at prestige ${first}`);
    assert.ok((await perksOf('prestige9'))[perk], `${perk} at prestige 9`);
  }
});

test('comments carry their author’s flair, unless the author’s profile is private', async () => {
  const on = { targetUid: accounts.level20.user.id, workoutId: 'w1' };
  for (const name of ['level30', 'level31', 'prestige4', 'hidden']) {
    const r = await as(server.url, accounts[name]).post('/api/social/comment', { ...on, text: name });
    assert.equal(r.status, 200, r.text);
  }
  const r = await as(server.url, accounts.level20).get(`/api/social/comments?targetUid=${encodeURIComponent(on.targetUid)}&workoutId=w1`);
  const by = Object.fromEntries(r.body.comments.map(c => [c.text, c]));
  assert.equal(by.level30.level, undefined);
  assert.equal(by.level31.level, 31);
  assert.equal(by.level31.highlight, false);
  assert.equal(by.prestige4.highlight, true);
  assert.equal(by.hidden.level, undefined);
  assert.equal(by.hidden.highlight, undefined);
});
