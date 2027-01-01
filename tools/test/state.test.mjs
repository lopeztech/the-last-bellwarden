import { store } from './page.mjs';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
const { G } = await import('../../src/core/ctx.js');
const S = await import('../../src/data/state.js');
const KEY = 'bellfall.save.v1';
beforeEach(() => {
  store.clear();
  store.full = false;
  G.state = S.newState();
});

test('a game that is saved loads the same', () => {
  G.state.glints = 77;
  G.state.flags.shard_sky = true;
  assert.equal(S.save(true), true);
  assert.deepEqual(S.load(), G.state);
});
test('fields an old save lacks are filled in, at every depth', () => {
  store.set(
    KEY,
    JSON.stringify({ v: 1, glints: 5, stats: { battles: 3 }, settings: { music: 0 }, items: { bomb: 1 } }),
  );
  const s = S.load();
  assert.equal(s.stats.battles, 3);
  assert.equal(s.stats.secrets, 0);
  assert.equal(s.settings.music, 0);
  assert.equal(s.settings.sfx, 0.8);
  assert.deepEqual(s.items, { bomb: 1 }, 'used-up items must not come back');
});
test('a damaged save falls back to the one before and is kept', () => {
  G.state.glints = 1;
  S.save(true);
  G.state.glints = 2;
  S.save(true);
  store.set(KEY, '{"v":1,"glin');
  assert.equal(S.load().glints, 1);
  assert.equal(store.get(KEY + '.damaged'), '{"v":1,"glin');
  S.save(true);
  assert.equal(S.load().glints, 2);
});
test('a save from a newer version is kept, not overwritten for good', () => {
  store.set(KEY, '{"v":2}');
  assert.equal(S.load(), null);
  S.save(true);
  assert.equal(store.get(KEY + '.damaged'), '{"v":2}');
});
test('a new game sets the old one aside, and they can swap', () => {
  G.state.glints = 500;
  S.save(true);
  S.keepEarlier();
  G.state = S.newState();
  S.save(true);
  S.save(true);
  assert.equal(S.earlier().glints, 500);
  assert.equal(S.bringBackEarlier().glints, 500);
  assert.equal(S.load().glints, 500);
  assert.equal(S.earlier().glints, 0);
});
test('a save that did not fit says so', () => {
  store.full = true;
  assert.equal(S.save(true), false);
});

test('a save that went missing comes back from the one before', () => {
  G.state.glints = 1;
  S.save(true);
  G.state.glints = 2;
  S.save(true);
  store.delete(KEY);
  assert.equal(S.load().glints, 1);
});
test('numbers that cannot be right are mended, and a party that cannot be read is refused', () => {
  const text = o => JSON.stringify({ v: 1, ...o });
  const s = S.parse(
    text({ glints: null, items: { potion: -2 }, party: [{ id: 'bram', level: 3, hp: null, mp: 4, xp: 9 }] }),
  );
  assert.equal(s.glints, 0);
  assert.equal(s.items.potion, 0);
  assert.deepEqual(s.party, [{ id: 'bram', level: 3, hp: 0, mp: 4, xp: 9 }]);
  assert.equal(S.parse(text({ party: [null] })), null);
  assert.equal(S.parse(text({ strays: [{ id: 'murkling' }] })), null);
});
