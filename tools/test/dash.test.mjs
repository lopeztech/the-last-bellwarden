import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../src/world/dash/course.js';
import { Dash, UPGRADES } from '../../src/world/dash/rules.js';
import * as S from '../../src/world/dash/growth.js';
import { STRAYS } from '../../src/data/strays.js';
import { helm } from './dashbot.mjs';

const play = (n, { ranks, steer = helm, learned = { side: true, jump: true, roll: true } } = {}) => {
  const run = new Dash(C.layOut(n), ranks, learned),
    saw = [];
  run.go();
  for (let i = 0; i < 60 * 150 && run.state === 'running'; i++) {
    steer(run);
    saw.push(...run.step(1 / 60));
  }
  return { run, saw };
};
test('a steady runner gets through every layout without a knock, in about a minute', () => {
  for (let n = 0; n < 60; n++) {
    const { run } = play(n);
    assert.equal(run.state, 'done', `run ${n} ended ${run.state} at ${run.d.toFixed(0)}`);
    assert.equal(run.knocks, 0, `run ${n} had ${run.knocks} knocks`);
    assert.ok(run.time > 50 && run.time < 75, `run ${n} took ${run.time.toFixed(0)} s`);
    assert.equal(run.caught.length, 3, `run ${n}: ${run.caught.length} strays could be caught`);
    assert.ok(run.glints > run.left.length * 0.6, `run ${n}: ${run.glints} of ${run.left.length} glints`);
  }
});
test('doing nothing is caught, and soon', () => {
  for (let n = 0; n < 20; n++) {
    const { run } = play(n, { steer: () => {} });
    assert.equal(run.state, 'caught');
    assert.ok(run.d < 250, `run ${n} got ${run.d.toFixed(0)} without a finger lifted`);
  }
});
test('nothing stands on or next to a gap, and every row leaves a way past', () => {
  for (let n = 0; n < 60; n++)
    for (const r of C.layOut(n).rows) {
      assert.ok(C.solid(r.d - 6) && C.solid(r.d + 6), `run ${n}: a row at ${r.d.toFixed(0)} crowds a gap`);
      assert.notEqual(r.kinds[r.lane], 'wall');
    }
});
test('the first run waits for each lesson, and not again once it is learned', () => {
  const learned = {},
    // somebody who has never played: acts only when told to
    steer = run => {
      if (Object.keys(learned).length > 2) helm(run);
      else if (run.lesson) run.act(run.lesson === 'side' ? 'right' : run.lesson);
    },
    { run, saw } = play(0, { learned, steer });
  assert.deepEqual(
    saw.filter(n => n.what === 'lesson').map(n => n.act),
    ['side', 'jump', 'roll'],
  );
  assert.deepEqual(learned, { side: true, jump: true, roll: true });
  assert.equal(run.knocks, 0);
  assert.ok(!play(0).saw.some(n => n.what === 'lesson'));
});
test('one knock brings the dragon close, a second ends it, and waiting shakes it off', () => {
  const run = new Dash(C.layOut(3), {}, {});
  run.go();
  while (!run.knocks) run.step(1 / 60);
  assert.ok(run.near > 8 && run.state === 'running');
  const sure = new Dash(C.layOut(3), { heart: 1, ear: 3 }, {});
  sure.go();
  while (sure.hearts) sure.step(1 / 60);
  assert.equal(sure.knocks, 0, 'a stout heart should take the first knock');
  while (!sure.knocks) sure.step(1 / 60);
  assert.ok(sure.near <= 3.1, 'strong wings should shorten the wait');
});
test('every stray has a gift, and all twelve turn up within a dozen runs', () => {
  const met = new Set();
  for (let n = 0; n < 12; n++) for (const s of C.layOut(n).strays) met.add(s.id);
  assert.deepEqual([...met].sort(), Object.keys(STRAYS).sort());
  for (const id of met) assert.ok(C.GIFTS[C.giftOf(id)]);
});
test('a finished run always earns a choice, choices run out, and a broken record starts afresh', () => {
  const s = S.parse(null);
  for (let n = 0; n < 12; n++) {
    S.settle(s, play(n).run);
    const o = S.offers(s);
    assert.ok(o.length, `no choice after run ${n}`);
    assert.ok(S.choose(s, o[0]));
  }
  assert.ok(Object.keys(UPGRADES).every(k => s.ranks[k] === 3));
  s.growth = 5;
  assert.deepEqual(S.offers(s), []);
  assert.deepEqual(S.parse(JSON.stringify(s)), s);
  assert.equal(S.parse('{"v":1,"runs":"x","strays":[]}').runs, 0);
  assert.equal(S.parse('{').runs, 0);
});

test("Toast's hot breath burns a hurdle before Bram reaches it, and only in his lane", () => {
  const run = new Dash(C.layOut(3));
  run.go();
  run.ram = 6;
  const row = run.rows.find(r => r.kinds[1]),
    others = row.kinds.map((k, i) => i !== 1 && k);
  run.d = row.d - 4.9;
  run.step(1 / 60);
  assert.ok(row.broken[1], 'the hurdle ahead should have burned');
  assert.ok(!others.some((k, i) => k && row.broken[i]), 'the lanes beside him should be left standing');
  assert.equal(run.knocks, 0);
});
