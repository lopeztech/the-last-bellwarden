import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../../src/data/state.js';
import { G } from '../../src/core/ctx.js';
import { HOURS, PRESETS } from '../../src/gfx/presets.js';
import { DAY, atHour, hour } from '../../src/world/hours.js';
const at = o => hour({ ...newState(), ...o });

test('the day follows the story and never runs backwards', () => {
  const order = DAY.map(d => d[0]),
    day = ['wake', 'gate', 'skystair', 'undercroft', 'warden', 'ring'].map(q => order.indexOf(at({ quest: q })));
  assert.ok(!day.includes(-1));
  assert.deepEqual(
    day,
    [...day].sort((a, b) => a - b),
  );
});
test('after the story every hour comes round', () => {
  const seen = new Set();
  for (let m = 0; m < 40; m++) seen.add(at({ quest: 'done', flags: { finished: true }, playtime: m * 60 }));
  assert.equal(seen.size, DAY.length);
});
test('every hour only changes things that light has', () => {
  for (const [name, h] of Object.entries(HOURS))
    for (const k in h) assert.ok(k in PRESETS.meadow, `${name} sets ${k}, which no light has`);
});
test('a cave has no hours', () => {
  G.state = newState();
  assert.equal(atHour('dungeon'), 'dungeon');
  assert.equal(atHour('village'), 'village_morning');
});
