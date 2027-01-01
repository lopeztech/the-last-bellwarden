import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES } from '../../src/data/encounters.js';
import { WAYS, wayOf, ringYaw } from '../../src/actors/field/ways.js';
const BRAM = { walk: 5, roll: 0.36 }; // slower than he really runs, so the limits are kind

test('foes of different kinds come at Bram in different ways', () => {
  const ways = new Set(['murkling', 'thornback', 'gloomwisp', 'skel_minion'].map(a => wayOf(ENEMIES[a].actor)));
  assert.equal(ways.size, 4);
});
for (const [name, w] of Object.entries(WAYS))
  test(`${name}: reaches someone who stands still, and warns long enough to get away`, () => {
    assert.ok(w.rush * w.rushT >= w.reach - 1, 'it should reach');
    assert.ok(w.wind >= 0.35 && w.rest >= 0.8);
    // from the end of the warning a straight dash takes this long to arrive
    const time = w.wind + Math.max(0, w.reach - 1) / w.rush;
    assert.ok(BRAM.walk * time > 1.2 || w.wind >= BRAM.roll, 'a step aside or a roll should be enough');
  });
test('circling settles at the ring from near and from far', () => {
  for (const from of [2, 9]) {
    let x = 0,
      z = from;
    for (let i = 0; i < 600; i++) {
      const d = Math.hypot(x, z),
        y = ringYaw(Math.atan2(-x, -z), d, 5, 1);
      x += (Math.sin(y) * 4.6) / 60;
      z += (Math.cos(y) * 4.6) / 60;
    }
    assert.ok(Math.abs(Math.hypot(x, z) - 5) < 0.6, `from ${from} it ended ${Math.hypot(x, z)} away`);
  }
});
