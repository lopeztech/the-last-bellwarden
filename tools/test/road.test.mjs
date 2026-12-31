import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../src/world/road/course.js';
import { Run, record, bellSpeed, clock } from '../../src/world/road/run.js';

test('distance along the road and back again agree', () => {
  for (let d = 5; d < C.LENGTH - 5; d += 7.3)
    for (const off of [-2, 0, 2]) {
      const p = C.at(d, off),
        q = C.locate(p.x, p.z);
      assert.ok(Math.abs(q.d - d) < 0.4 && Math.abs(q.off - off) < 0.2, `${d}/${off} became ${q.d}/${q.off}`);
    }
});
test('every gap can be crossed with room to spare', () => {
  const most = { jump: 4.6, leap: 7.2, mover: 8.2 }; // three quarters of Bram's furthest single and double jumps
  for (const g of C.GAPS)
    if (g.over !== 'crumble') assert.ok(g.b - g.a <= most[g.over], `the gap at ${g.a} is too wide`);
  const steps = [60, ...C.CRUMBLES, 71];
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] - steps[i - 1] <= 4.6);
});
test('nothing stands over empty air, and no checkpoint sits by a hazard', () => {
  for (const s of [...C.SPIKES, ...C.CRATES])
    assert.ok(C.solid(s.d - 0.8) && C.solid(s.d + 0.8), `${s.d} has no road under it`);
  for (const c of C.CHECKPOINTS) {
    assert.ok(C.solid(c - 1) && C.solid(c + 1));
    for (const s of C.SPIKES) assert.ok(Math.abs(s.d - c) > 4, `spikes at ${s.d} crowd the checkpoint at ${c}`);
  }
});
test('spikes that never drop always leave a lane', () => {
  for (const s of C.SPIKES) if (!s.period) assert.ok(s.off !== 0);
});
test('the clock runs from the line to the finish, and falls go back to the last checkpoint', () => {
  const r = new Run();
  assert.deepEqual(r.update(1, 5), []);
  assert.deepEqual(r.update(1, 13), ['start']);
  assert.deepEqual(r.update(1, 75), ['checkpoint']);
  assert.deepEqual(r.fall(), { at: 74, bell: null });
  r.update(1, 120);
  r.update(1, 151);
  assert.equal(r.awake, true);
  assert.deepEqual(r.fall(), { at: 156, bell: 141 });
  r.update(1, 223);
  assert.equal(r.fall().bell, 207);
  assert.ok(r.update(1, C.FINISH).includes('finish'));
  assert.equal(r.result().falls, 3);
  assert.equal(r.time, 6);
});
test('a record keeps the best of each run, and firsts are paid once', () => {
  const a = record(undefined, { time: 80, medal: 'bronze', crates: 4, of: 30 });
  assert.deepEqual(a.firsts, ['finish']);
  const b = record(a.best, { time: 50, medal: 'gold', crates: 30, of: 30 });
  assert.deepEqual(b.firsts, ['gold', 'crates']);
  assert.equal(b.best.runs, 2);
  const c = record(b.best, { time: 90, medal: 'finished', crates: 1, of: 30 });
  assert.deepEqual(c.firsts, []);
  assert.equal(c.best.time, 50);
  assert.equal(c.best.medal, 'gold');
});
test('the bell gains on a dasher, loses to a steady runner who is near, and never stops', () => {
  assert.ok(bellSpeed(15) > 9 && bellSpeed(5) < 7.5 && bellSpeed(0) > 5);
  assert.equal(clock(65.25), '1:05.2');
});
