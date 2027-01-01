import test from 'node:test';
import assert from 'node:assert/strict';
import { network, route, along, lengthOf } from '../../src/data/route.js';

const P = (x, z, y = 0) => ({ x, y, z });
// an L: along x, then along z; and a stair far away that touches nothing
const net = network([
  [
    [0, 0, 0],
    [10, 0, 0],
    [20, 0, 0],
  ],
  [
    [22, 1, 0],
    [22, 10, 0],
    [22, 20, 0],
  ],
  [
    [200, 200, 0],
    [210, 200, 0],
  ],
]);

test('the way follows the paths and turns where they meet', () => {
  const way = route(net, P(1, 2), P(23, 19));
  assert.ok(way.some(p => p.x === 20 && p.z === 0));
  assert.ok(way.some(p => p.x === 22 && p.z === 10));
  assert.deepEqual([way[0], way.at(-1)], [P(1, 2), P(23, 19)]);
});
test('the way never goes back to the start of the path first', () => {
  const way = route(net, P(7, 0), P(20, 0));
  assert.ok(Math.abs(lengthOf(way) - 13) < 0.01, `13 units away, but the way is ${lengthOf(way)}`);
});
test('a place no path reaches is pointed at directly', () => {
  assert.equal(route(net, P(0, 0), P(205, 200)).length, 2);
});
test('places along the way', () => {
  const way = [P(0, 0), P(10, 0), P(10, 10)];
  assert.deepEqual(along(way, 15), P(10, 5));
  assert.equal(along(way, 25), null);
});
