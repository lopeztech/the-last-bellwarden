import test from 'node:test';
import assert from 'node:assert/strict';
import { DOORS, answer } from '../../src/data/doors.js';

const ORDER = ['wake', 'gate', 'skystair', 'undercroft', 'warden', 'ring', 'done'];
test('every door answers at every step of the story', () => {
  for (const id in DOORS)
    for (const step of ORDER) {
      const lines = answer(id, step, ORDER);
      assert.ok(lines?.length, `${id} is silent at ${step}`);
      for (const l of lines) assert.match(l, /^(bram|neighbour): ./);
    }
});
test('on the first morning, most doors send the player to Maren', () => {
  const sends = Object.keys(DOORS).filter(id => answer(id, 'wake', ORDER).some(l => l.includes('Maren')));
  assert.ok(sends.length >= 6, `only ${sends}`);
});
