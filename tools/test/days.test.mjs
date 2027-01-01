import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map();
globalThis.localStorage = /** @type {any} */ ({ getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) });
const { daysPlayed, playedToday } = await import('../../src/core/days.js');

test('a day counts once, however often the game is opened', () => {
  playedToday(new Date(2027, 0, 2, 8));
  playedToday(new Date(2027, 0, 2, 23));
  playedToday(new Date(2027, 0, 5, 1));
  assert.deepEqual(daysPlayed(), { days: 2, first: '2027-01-02', last: '2027-01-05' });
});
test('a record that cannot be read starts again', () => {
  for (const bad of ['{', 'null', '{"days":-1}', '{"days":"9"}']) {
    kept.set('bellfall.days.v1', bad);
    assert.equal(daysPlayed().days, 0);
  }
  playedToday(new Date(2027, 0, 6));
  assert.equal(daysPlayed().days, 1);
});
