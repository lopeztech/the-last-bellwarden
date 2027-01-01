import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { around, momentFor } from '../../src/ui/coach.js';
const at = { x: 0, y: 0, z: 0 },
  thing = (kind, x, state, y = 0) => ({ kind, state, pos: { x, y, z: 0 } }),
  pick = (list, known = []) => momentFor(around(list, at), f => known.includes(f))?.flag ?? null;

test('each move is taught when there is a use for it, the most urgent first', () => {
  assert.equal(pick([]), null);
  assert.equal(pick([thing('enemy', 6, 'roam')]), 't_strike');
  assert.equal(pick([thing('enemy', 6, 'roam'), thing('enemy', 8, 'wind')]), 't_roll');
  assert.equal(pick([thing('breakable', 3)]), 't_pound');
  assert.equal(pick([thing('enemy', 6, 'chase')]), null);
});
test('nothing is taught twice, or about things on another level', () => {
  assert.equal(pick([thing('enemy', 6, 'roam')], ['t_strike']), null);
  assert.equal(pick([thing('enemy', 6, 'roam', 9)]), null);
});
