import { store } from './page.mjs';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
const E = await import('../../src/core/edition.js');
const shop = o => (globalThis.bramShop = { owned: async () => false, ...o });
beforeEach(async () => {
  store.clear();
  shop();
  await E.checkOwned();
});

test('nothing is locked where there is no shop', () => {
  delete globalThis.bramShop;
  assert.equal(E.locked('undercroft'), false);
});
test('the offer names every road that is paid for', async () => {
  const { WORDS } = await import('../../src/ui/offer.js'),
    { ROADS } = await import('../../src/world/dash/course.js'),
    paid = ROADS.filter(r => E.locked(`dash:${r.id}`));
  assert.ok(paid.length >= 4);
  for (const r of paid)
    assert.ok(WORDS.roads[1].toLowerCase().includes(r.name.replace('The ', '').toLowerCase()), `${r.name} is missing`);
});
test('only the paid part is locked until the store says yes', async () => {
  assert.equal(E.locked('undercroft'), true);
  assert.equal(E.locked('overworld'), false);
  assert.deepEqual(['dash', 'dash:sunset', 'dash:meadow', 'dash:vault', 'dash:storm', 'dash:nest'].map(E.locked), [
    false,
    false,
    false,
    true,
    true,
    true,
  ]);
  shop({ owned: async () => true });
  await E.checkOwned();
  assert.equal(E.locked('undercroft'), false);
});
test('a store that never answers does not hold the game up, and someone who paid stays in', async () => {
  shop({ owned: async () => true });
  await E.checkOwned();
  shop({ owned: () => new Promise(() => {}) });
  await E.checkOwned(5);
  assert.equal(E.locked('undercroft'), false);
});
test('a late yes still opens the door, and a late no does not shut it', async () => {
  const late = yes => () => new Promise(r => setTimeout(r, 15, yes));
  shop({ owned: late(true) });
  await E.checkOwned(5);
  assert.equal(E.locked('undercroft'), true);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(E.locked('undercroft'), false);
  shop({ owned: late(false) });
  await E.checkOwned(5);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(E.locked('undercroft'), false);
});
