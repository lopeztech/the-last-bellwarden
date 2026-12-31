import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { passes, talkView } from '../../src/actors/field/talkshot.js';

const at = (x, z, y = 1.6) => ({ x, y, z }),
  a = at(0, 0),
  b = at(2, 0),
  post = (x, z, r = 0.4, h = 2.2) => ({ pos: at(x, z, 0), r, h });

test('a line is stopped by what stands on it, and not by what stands beside, behind or below it', () => {
  assert.ok(passes(at(0, 5), at(0, 0), post(0, 2)));
  assert.ok(!passes(at(0, 5), at(0, 0), post(1, 2)));
  assert.ok(!passes(at(0, 5), at(0, 0), post(0, -2)));
  assert.ok(!passes(at(0, 5), at(0, 0), post(0, 2, 0.4, 1)));
});
test('in the open, both faces are in full view from the side', () => {
  const v = talkView({ a, b });
  assert.equal(v.seen, 1);
  assert.ok(Math.abs(v.pos.z) > 3 && v.pos.y > 1.6);
});
test('it keeps to the side the camera is on already', () => {
  for (const s of [1, -1]) assert.equal(Math.sign(talkView({ a, b, last: at(1, 6 * s) }).pos.z), s);
});
test('it goes to the other side of a wall, and round a post', () => {
  const wall = (from, to) => Math.max(from.z, to.z) < 1.5;
  assert.ok(talkView({ a, b, clear: wall, last: at(1, 6) }).pos.z < 0);
  const v = talkView({ a, b, things: [post(2, 2), post(2, -2)] });
  assert.equal(v.seen, 1);
});
test('boxed in on every side, it says that there is no place', () =>
  assert.equal(talkView({ a, b, clear: () => false }), null));
