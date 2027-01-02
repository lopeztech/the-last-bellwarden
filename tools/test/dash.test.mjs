import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../src/world/dash/course.js';
import * as W from '../../src/world/dash/wardrobe.js';
import { Dash, UPGRADES } from '../../src/world/dash/rules.js';
import * as S from '../../src/world/dash/growth.js';
import { STRAYS } from '../../src/data/strays.js';
import { wayOf, FLICK } from '../../src/ui/swipes.js';
import { tale, longTale } from '../../src/world/dash/tales.js';
import * as X from '../../src/world/dash/extras.js';
import { FACES } from '../../src/ui/faces.js';
import { COMPANY, ask, comes } from '../../src/world/dash/company.js';
import { ERRANDS, asked, errandsDone, isDone } from '../../src/world/dash/errands.js';
import { helm } from './dashbot.mjs';

const KNOWS = {
  side: true,
  jump: true,
  roll: true,
  log: true,
  blade: true,
  strike: true,
  wave: true,
  reach: true,
  ball: true,
  swoop: true,
  flame: true,
};
const play = (n, { road, ranks, steer = helm, learned = { ...KNOWS } } = {}) => {
  const run = new Dash(C.layOut(n, road), ranks, learned),
    saw = [];
  run.go();
  for (let i = 0; i < 60 * 150 && run.state === 'running'; i++) {
    steer(run);
    saw.push(...run.step(1 / 60));
  }
  return { run, saw };
};
test('a steady runner gets through every layout without a knock, in about a minute', () => {
  for (let m = 0; m < 60 * C.ROADS.length; m++) {
    const n = m % 60,
      { run } = play(n, { road: C.ROADS[Math.floor(m / 60)] });
    assert.equal(run.state, 'done', `run ${n} ended ${run.state} at ${run.d.toFixed(0)}`);
    assert.equal(run.knocks, 0, `run ${n} had ${run.knocks} knocks`);
    assert.ok(run.time > 44 && run.time < 75, `run ${n} took ${run.time.toFixed(0)} s`);
    assert.equal(run.caught.length, 3, `run ${n}: ${run.caught.length} strays could be caught`);
    const usual = run.left.filter(g => !g.bonus);
    assert.ok(
      usual.filter(g => g.taken).length > usual.length * 0.6,
      `run ${n}: ${usual.filter(g => g.taken).length} of ${usual.length} glints`,
    );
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
  for (let m = 0; m < 60 * C.ROADS.length; m++) {
    const n = m % 60,
      road = C.ROADS[Math.floor(m / 60)];
    const { rows, gaps } = C.layOut(n, road);
    for (const r of rows) {
      assert.ok(!gaps.some(g => g.b > r.d - 6 && g.a < r.d + 6), `run ${n}: a row at ${r.d.toFixed(0)} crowds a gap`);
      assert.ok(!['wall', 'log', 'blade'].includes(r.kinds[r.lane]));
    }
  }
});
test('each lesson waits for the right move, comes back until it is understood, and then never again', () => {
  const learned = {},
    wrong = {
      side: ['jump', 'roll'],
      jump: ['roll', 'left', 'right'],
      roll: ['jump', 'left', 'right'],
      swoop: ['jump', 'left', 'right'],
      flame: ['roll'],
    };
  let stood = 0;
  // somebody who has never played: waits a while, tries everything else first, then does as told
  const steer = run => {
      if (!run.lesson) return Object.keys(learned).length > 2 ? helm(run) : null;
      if (run.speed > 0.01) return null;
      for (const a of wrong[run.lesson]) assert.equal(run.act(a), false, `${a} should not count as ${run.lesson}`);
      return stood++ % 120 < 119
        ? null
        : run.act({ side: 'right', swoop: 'roll', flame: 'jump' }[run.lesson] ?? run.lesson);
    },
    { run, saw } = play(0, { learned, steer });
  assert.deepEqual(
    saw.filter(n => n.what === 'lesson').map(n => n.act),
    ['side', 'jump', 'roll', 'swoop'], // he steps out of her fire by himself
  );
  assert.ok(stood >= 480, 'the run should stand still for as long as it takes');
  assert.deepEqual(learned, { side: true, jump: true, roll: true, swoop: true, flame: true });
  assert.equal(run.knocks, 0);
  assert.ok(!play(0).saw.some(n => n.what === 'lesson'));
  // swiping at nothing teaches nothing, and a lesson missed in the first run is given in a later one
  const idle = new Dash(C.layOut(5), {}, {});
  idle.go();
  for (const a of ['left', 'jump', 'roll', 'right']) idle.act(a);
  assert.deepEqual(idle.learned, {});
  for (let i = 0; i < 900 && !idle.lesson; i++) idle.step(1 / 60);
  assert.ok(idle.lesson);
});
test('every layout can be learned from, whatever road and run it is', () => {
  for (const road of C.ROADS)
    for (let n = 0; n < 12; n++) {
      const { run } = play(n, { road, learned: {} });
      assert.deepEqual([run.state, run.knocks], ['done', 0], `${road.id} ${n} ended at ${run.d.toFixed(0)}`);
    }
});
test('runs get harder for as long as they are played, and the first knock of all is forgiven', () => {
  const rows = n => [0, 1, 2, 3].reduce((a, i) => a + C.layOut(n + i).rows.length, 0) / 4;
  assert.ok(C.pace(300, 15) > C.pace(300, 1) + 1.5 && C.pace(300, 1) > C.pace(300, 0));
  assert.ok(rows(20) > rows(1), `${rows(1)} rows early on and ${rows(20)} later`);
  const run = new Dash(C.layOut(0), {}, { ...KNOWS }, 1);
  run.go();
  for (let i = 0; i < 900 && run.hearts; i++) run.step(1 / 60);
  assert.deepEqual([run.hearts, run.knocks, run.near], [0, 0, 0]);
});
test('one knock brings the dragon close, a second ends it, and waiting shakes it off', () => {
  const run = new Dash(C.layOut(3), {}, { ...KNOWS });
  run.go();
  while (!run.knocks) run.step(1 / 60);
  assert.ok(run.near > 8 && run.state === 'running');
  const sure = new Dash(C.layOut(3), { heart: 1, ear: 3 }, { ...KNOWS });
  sure.go();
  while (sure.hearts) sure.step(1 / 60);
  assert.equal(sure.knocks, 0, 'a stout heart should take the first knock');
  while (!sure.knocks) sure.step(1 / 60);
  assert.ok(sure.near <= 5.2, 'strong wings should shorten the wait');
});
test('every stray has a gift and a road it is met on by the third run, and every road brings someone new', () => {
  const met = new Set();
  for (const road of C.ROADS) {
    const before = met.size;
    for (let n = 0; n < 3; n++)
      for (const s of C.layOut(n, road).strays) {
        met.add(s.id);
        assert.ok(C.homesOf(s.id).includes(road), `the album does not say that ${s.id} is on ${road.id}`);
      }
    assert.ok(met.size > before, `nobody new on ${road.id}`);
  }
  assert.deepEqual([...met].sort(), [...C.STRAY_KINDS].sort());
  assert.ok(
    Object.keys(STRAYS).every(id => met.has(id)),
    'all who live in the adventure are here as well',
  );
  for (const id of met) {
    assert.ok(C.GIFTS[C.giftOf(id)]);
    for (const r of C.homesOf(id))
      assert.ok(
        [0, 1, 2].some(n => C.layOut(n, r).strays.some(s => s.id === id)),
        `${id} is never on ${r.id}`,
      );
  }
});
test('a finished run always earns a choice, choices run out, and a broken record starts afresh', () => {
  const s = S.parse(null);
  const all = Object.values(UPGRADES).reduce((n, u) => n + u.most, 0),
    sizes = [W.sizeOf(s.ranks)];
  let n = 0;
  for (; W.steps(s.ranks) < all; n++) {
    assert.ok(n < 40, `still growing after ${n} runs`);
    S.settle(s, play(n % 12, { ranks: s.ranks }).run);
    const o = S.offers(s);
    assert.ok(o.length || n >= 6, `no choice after run ${n}`);
    if (!o.length) continue;
    assert.ok(S.choose(s, o[0]));
    sizes.push(W.sizeOf(s.ranks));
  }
  assert.ok(n > 20, `he was done growing after only ${n} runs`);
  assert.ok(
    sizes.every((v, i) => !i || v >= sizes[i - 1]),
    'he should never shrink',
  );
  assert.equal(W.stageOf(s.ranks), W.STAGES.at(-1));
  assert.ok(Object.entries(UPGRADES).every(([k, u]) => s.ranks[k] === u.most));
  s.growth = 5;
  assert.deepEqual(S.offers(s), []);
  assert.deepEqual(S.parse(JSON.stringify(s)), s);
  assert.equal(S.parse('{"v":1,"runs":"x","strays":[]}').runs, 0);
  assert.equal(S.parse('{').runs, 0);
});

test("Toast's hot breath burns a hurdle before Leo reaches it, and only in his lane", () => {
  const run = new Dash(C.layOut(3), {}, { ...KNOWS });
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

test('a log hits whoever stands where it arrives, and is jumped or dodged', () => {
  const at = (lane, jump) => {
    const run = new Dash(C.layOut(0, C.ROADS[1]), {}, { log: true });
    run.go();
    run.d = 40;
    if (lane !== 1) run.act(lane ? 'right' : 'left');
    while (run.d < 47.5) {
      if (jump && run.d > 43.4 && run.d < 43.8) run.act('jump');
      run.step(1 / 60);
    }
    return run.knocks;
  };
  assert.equal(at(1), 1, 'standing still should be a knock');
  assert.equal(at(1, true), 0, 'a jump should clear it');
  assert.equal(at(0) + at(2), 0, 'the other lanes should be safe');
});
test('a blade is over its own lane when the runner arrives, and nowhere near the others', () => {
  for (const way of [-1, 1])
    for (const hit of [0, 1, 2]) {
      const kinds = [null, null, null];
      kinds[hit] = 'blade';
      for (const lane of [0, 1, 2]) {
        const run = new Dash({ ...C.layOut(3, C.ROADS[2]), rows: [{ d: 20, kinds, way, lane: 0 }] }, {}, { ...KNOWS });
        run.go();
        if (lane !== 1) run.act(lane ? 'right' : 'left');
        while (run.d < 22) run.step(1 / 60);
        assert.equal(run.knocks, lane === hit ? 1 : 0, `a blade for lane ${hit}, standing in ${lane}`);
      }
    }
});
test('lightning marks the lane the runner is in, gives time to leave it, and leaves one beside it free', () => {
  for (const mark of ['one', 'two'])
    for (const lane of [0, 1, 2])
      for (const way of [-1, 1])
        for (const moves of [false, true]) {
          const rows = [{ d: 50, kinds: [null, null, null], way, mark, lane: 1 }],
            run = new Dash({ ...C.layOut(3, C.ROADS[3]), rows }, {}, { ...KNOWS }),
            saw = [];
          run.go();
          run.lane = lane;
          let warned = 0;
          while (run.d < 52) {
            saw.push(...run.step(1 / 60).map(n => n.what));
            if (run.rows[0].aimed && run.d < 50) warned += 1 / 60;
            if (warned > 0.5 && moves && run.lane === lane) run.act(run.rows[0].lane < lane ? 'left' : 'right');
          }
          assert.ok(warned > 1, `only ${warned.toFixed(2)} s of warning`);
          assert.equal(run.rows[0].kinds.filter(Boolean).length, mark === 'two' ? 2 : 1);
          assert.equal(run.knocks, moves ? 0 : 1, `lane ${lane}, ${mark}, ${moves ? 'moving' : 'standing still'}`);
          assert.ok(saw.indexOf('mark') < saw.indexOf('strike') && saw.includes('mark'));
        }
});
test('a wave of fire fills the road, is jumped and cannot be stepped round', () => {
  for (const lane of [0, 1, 2])
    for (const jumps of [false, true]) {
      const rows = [{ d: 30, kinds: ['wave', 'wave', 'wave'], lane: 1 }],
        run = new Dash({ ...C.layOut(3, C.ROADS[4]), rows }, {}, { ...KNOWS });
      run.go();
      run.lane = lane;
      while (run.d < 32) {
        if (jumps && rows[0].d - run.d < run.speed * 0.28 && run.grounded && run.d < 30) run.act('jump');
        run.step(1 / 60);
      }
      assert.equal(run.knocks, jumps ? 0 : 1, `lane ${lane}, ${jumps ? 'jumping' : 'running on'}`);
    }
});
test('a shell takes one knock at a time and mends after a while, sooner when it is tougher', () => {
  const waits = [1, 2, 3].map(heart => {
    const run = new Dash({ ...C.layOut(3), rows: [] }, { heart }, { ...KNOWS });
    run.go();
    assert.equal(run.hearts, 1);
    run.hearts = 0;
    while (!run.hearts && run.state === 'running') {
      helm(run); // over the gaps
      run.step(1 / 60);
    }
    return run.time;
  });
  assert.ok(waits[0] > waits[1] && waits[1] > waits[2] && waits[2] > 15, `it mended after ${waits}`);
  // and even with everything chosen, standing still is soon the end
  const all = Object.fromEntries(Object.entries(UPGRADES).map(([k, u]) => [k, u.most]));
  for (let n = 0; n < 10; n++) {
    const { run } = play(n + 15, { steer: () => {}, ranks: all });
    assert.equal(run.state, 'caught');
    assert.ok(run.d < 420, `run ${n} got ${run.d.toFixed(0)} without a finger lifted`);
  }
});
test('each road starts harder than the one before, and a friend has a stronger trick', () => {
  const at = C.ROADS.map(r => C.pace(300, 2, r));
  assert.ok(
    at.every((v, i) => !i || v > at[i - 1] + 0.5),
    `the speeds are ${at}`,
  );
  const catches = (id, bond) => {
    const run = new Dash(C.layOut(3), {}, { ...KNOWS }, 0, { [id]: bond });
    run.go();
    run.strays = [{ id, d: run.d + 0.5, lane: 1, off: 0, state: 'running', hop: 0, turn: 2, turns: [] }];
    run.step(1 / 60);
    return run;
  };
  assert.ok(catches('murkling', 3).magnet > catches('murkling', 1).magnet + 2);
  assert.deepEqual([catches('gloomwisp', 1).ward, catches('gloomwisp', 3).ward], [1, 2]);
});
test('no value in a record, however odd, can stop the game', () => {
  const odd = [null, -4, 1e99, '7', 'x', {}, [], [3], true, { length: 9 }];
  for (const k of Object.keys(S.parse(null)))
    for (const v of odd)
      for (const text of [
        JSON.stringify({ v: 1, runs: 5, [k]: v }),
        JSON.stringify({ v: 1, [k]: { ear: v, sunset: v, murkling: v, hat: v, toString: v } }),
      ]) {
        const s = S.parse(text);
        for (const n of [W.sizeOf(s.ranks), W.purse(s), S.cost(s), s.growth, s.runs, S.friendship(s, 'murkling')])
          assert.ok(Number.isFinite(n) && n >= 0, `${text} gave ${n}`);
        assert.ok(W.sizeOf(s.ranks) <= 1);
        for (const r of C.ROADS) C.layOut(s.tries[r.id] ?? 0, r);
        assert.ok(W.SHELVES.hat[W.worn(s, 'hat')]);
        S.offers(s);
        assert.deepEqual(S.parse(JSON.stringify(s)), s);
      }
});
test('a creature caught often becomes a friend, once for each step, and its glints can be spent', () => {
  const s = S.parse(null),
    got = [];
  for (let n = 0; n < 15; n++) {
    const before = s.glints,
      { closer, errands } = S.settle(s, {
        caught: ['murkling'],
        d: 400,
        state: 'caught',
        worth: 20,
        growth: 0,
        did: {},
        course: C.layOut(0),
      });
    got.push(closer.murkling?.at ?? 0);
    assert.equal(s.glints - before, 20 + (closer.murkling?.glints ?? 0) + 60 * errands.length);
  }
  assert.deepEqual(
    got.filter(Boolean),
    S.FRIENDS.map(f => f.at),
  );
  assert.equal(S.friendship(s, 'murkling'), 3);
});
test('the wardrobe takes the price once, refuses who has too little, and forgets nothing', () => {
  const s = S.parse('{"v":1,"glints":450}');
  assert.equal(W.wear(s, 'hat', 'crown'), null);
  assert.equal(W.worn(s, 'hat'), '');
  assert.equal(W.wear(s, 'hat', 'flowers'), 'bought');
  assert.equal(W.purse(s), 150);
  assert.equal(W.wear(s, 'hat', ''), 'worn');
  assert.equal(W.wear(s, 'hat', 'flowers'), 'worn');
  assert.equal(W.purse(s), 150);
  assert.ok(!W.canBuy(s));
  const again = S.parse(JSON.stringify(s));
  assert.equal(W.worn(again, 'hat'), 'flowers');
  again.worn = { hat: 'toString', cape: 'dawn' };
  assert.deepEqual([W.worn(again, 'hat'), W.worn(again, 'cape')], ['', '']);
});
test('a record with every road open keeps its place, and one without does not', () => {
  assert.equal(S.parse('{"v":1,"road":"nest","ends":{},"all":1}').road, 'nest');
  assert.equal(S.parse('{"v":1,"road":"nest","ends":{}}').road, 'sunset');
});
test('a swipe is told by its longer side, and winning and losing have lines of their own', () => {
  assert.deepEqual(
    [wayOf(30, 9), wayOf(-30, 9), wayOf(5, -40), wayOf(5, 40), wayOf(9, 9)],
    ['right', 'left', 'jump', 'roll', null],
  );
  assert.deepEqual([wayOf(4, -12, FLICK), wayOf(14, 3, FLICK), wayOf(3, 3, FLICK)], ['jump', 'right', null]);
  for (const r of C.ROADS) for (let n = 1; n < 9; n++) assert.notDeepEqual(tale(r.id, n, true), tale(r.id, n, false));
});
test('a record is backed up, a newer one is left alone, and a failed write is told', () => {
  const box = {},
    was = globalThis.localStorage,
    put = v => Object.defineProperty(globalThis, 'localStorage', { value: v, configurable: true, writable: true });
  put({ getItem: k => box[k] ?? null, setItem: (k, v) => (box[k] = v) });
  const s = S.load();
  s.runs = 4;
  assert.ok(S.keep(s));
  s.runs = 5;
  assert.ok(S.keep(s));
  box['bellfall.dash.v1'] = '{"v":1,"ru';
  assert.equal(S.load().runs, 4, 'the one before should be used');
  assert.equal(box['bellfall.dash.v1.damaged'], '{"v":1,"ru');
  box['bellfall.dash.v1'] = '{"v":2}';
  assert.ok(!S.keep(s));
  assert.equal(box['bellfall.dash.v1'], '{"v":2}');
  put({
    getItem: () => null,
    setItem() {
      throw new Error('full');
    },
  });
  assert.ok(!S.keep(s));
  put(was);
});
test('going back a version keeps what only the newer one knows', () => {
  const box = {},
    was = globalThis.localStorage,
    put = v => Object.defineProperty(globalThis, 'localStorage', { value: v, configurable: true, writable: true }),
    now = () => JSON.parse(box['bellfall.dash.v1']);
  put({ getItem: k => box[k] ?? null, setItem: (k, v) => (box[k] = v) });
  box['bellfall.dash.v1'] = JSON.stringify({
    v: 1,
    runs: 3,
    paid: true,
    ends: { sunset: 2, moon: 4 },
    ranks: { wheels: 2 },
    strays: { murkling: 1, moonling: 6 },
    pets: { cat: 1 },
  });
  const s = S.load();
  assert.ok(!('moon' in s.ends) && !('pets' in s), 'the game itself should not meet what it does not know');
  s.ends.sunset = 3;
  for (let i = 0; i < 2; i++) assert.ok(S.keep(s));
  assert.deepEqual([now().ends, now().ranks], [{ sunset: 3, moon: 4 }, { wheels: 2 }]);
  assert.deepEqual([now().strays, now().pets], [{ murkling: 1, moonling: 6 }, { cat: 1 }]);
  assert.ok(!('paid' in now()), 'whether it was paid for is never kept here');
  box['bellfall.dash.v1'] = '{"v":1,"ru';
  assert.ok(S.keep(S.load()));
  assert.equal(now().ends.moon, 4, 'also when the record before had to be used');
  put(was);
});
test('the next road opens after one finish, and old records keep what they earned', () => {
  const s = S.parse(null),
    [one, two] = C.ROADS;
  assert.ok(S.isOpen(s, one.id) && !S.isOpen(s, two.id));
  assert.deepEqual(
    [0, 1, 2].map(n => S.settle(s, play(n).run).opened?.id ?? null),
    [two.id, null, null],
  );
  s.road = two.id;
  assert.equal(S.parse(JSON.stringify(s)).road, two.id);
  const old = S.parse('{"v":1,"runs":9,"finished":4,"ranks":{"ear":2}}');
  assert.ok(S.isOpen(old, two.id));
  assert.deepEqual([old.tries.sunset, old.ranks.ear, old.road], [9, 2, 'sunset']);
  assert.equal(S.parse('{"v":1,"road":"meadow","ends":{}}').road, 'sunset', 'a shut road cannot be stood on');
});

test('everybody who speaks after a run has a face, and every line a speaker', () => {
  const said = [...C.ROADS.map(r => r.id), ''].flatMap(r =>
    Array.from({ length: 12 }, (_, n) => [tale(r, n + 1, true), tale(r, n + 1, false)]).flat(),
  );
  for (let n = 0; n < 10; n++) said.push(longTale(n));
  for (const line of said) {
    assert.equal(line.length % 2, 0);
    for (let i = 0; i < line.length; i += 2)
      assert.match(FACES[line[i]] ?? '', /^data:image/, `${line[i]} has no face`);
  }
});
const free = () => false,
  open = ids => id => !ids.includes(id);
test('the Long Run goes from road to road, faster each time, and keeps what was earned', () => {
  const s = S.parse(null);
  assert.ok(!X.extrasOpen(s));
  s.all = 1;
  assert.ok(X.extrasOpen(s));
  for (let turn = 0; turn < 8; turn++) {
    let last = null,
      before = 0;
    for (let n = 0; n < 16; n++) {
      const road = X.stretchRoad(s, free, turn, n);
      assert.notEqual(road.id, 'nest');
      assert.notEqual(road, last?.course.road, 'the same road twice running');
      const run = new Dash(X.stretch(road, turn, n), { heart: 1 }, { ...KNOWS });
      if (last) run.follow(last);
      else run.go();
      const at = run.speed,
        glints = run.glints;
      assert.ok(at >= before - 0.3, `stretch ${n} starts at ${at.toFixed(1)} after ${before.toFixed(1)}`);
      for (let i = 0; i < 60 * 90 && !run.passed && run.state === 'running'; i++) {
        helm(run);
        before = run.speed || before;
        run.step(1 / 60);
      }
      assert.ok(run.passed, `turn ${turn}, stretch ${n} on ${road.id} ended at ${run.d.toFixed(0)}`);
      assert.equal(run.knocks, 0, `turn ${turn}, stretch ${n} on ${road.id}`);
      assert.ok(run.glints > glints);
      assert.ok(Math.abs(run.total - (n + 1) * (C.FINISH - C.START)) < 1);
      last = run;
    }
    assert.ok(last.caught.length >= 45, `${last.caught.length} of 48 could be caught`);
  }
});
test('the Long Run ends when they are caught, and only its furthest is kept', () => {
  const s = S.parse(null);
  s.ends.sunset = 3;
  const run = new Dash(X.stretch(X.stretchRoad(s, free, 0, 0), 0, 0), {}, { ...KNOWS });
  run.go();
  while (run.state === 'running') run.step(1 / 60);
  assert.equal(run.state, 'caught');
  const far = Math.floor(run.total);
  assert.ok(S.settle(s, run).further && far > 0);
  assert.ok(!S.settle(s, run).further);
  assert.deepEqual(s.long, { tries: 2, best: far });
  assert.deepEqual([s.ends, s.tries], [{ sunset: 3 }, {}], 'the roads of the story stay as they were');
  assert.deepEqual(S.parse(JSON.stringify(s)).long, s.long);
});
test("Today's Road is the same all day, only ever one the player has, and brings its present once", () => {
  const s = S.parse(null);
  s.all = 1;
  assert.equal(X.dayOf(new Date(2027, 0, 31)), 20270131);
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const date = X.dayOf(new Date(2027, 0, 1 + i)),
      day = X.today(s, free, date);
    assert.deepEqual(X.today(s, free, date), day);
    seen.add(day.road.id).add(day.twist);
    assert.ok(['sunset', 'meadow'].includes(X.today(s, open(['sunset', 'meadow']), date).road.id));
    const run = new Dash(X.dayCourse(day), {}, { ...KNOWS });
    run.go();
    for (let t = 0; t < 60 * 90 && run.state === 'running'; t++) {
      helm(run);
      run.step(1 / 60);
    }
    assert.equal(`${run.state} ${run.knocks}`, 'done 0', `${date} on ${day.road.id}`);
    if (day.twist === 'feast') assert.equal(run.worth, run.glints * 2);
    const full = s.stamps % 7 === 6,
      got = S.settle(s, run, X.PRESENT);
    assert.deepEqual([got.given, got.page], full ? [400, true] : [100, false]);
    assert.equal(S.settle(s, run, X.PRESENT).given, 0);
    assert.deepEqual(s.day, { date, tries: 2, done: 1 });
  }
  assert.equal(s.stamps, 60);
  assert.equal(seen.size, C.ROADS.length + Object.keys(X.TWISTS).length);
  assert.deepEqual(s.ends, {});
});

test('the gaps and the open stretches are somewhere else from run to run, and never in one another', () => {
  for (const road of C.ROADS) {
    const ways = new Set(),
      starts = new Set(),
      used = new Set();
    for (let n = 0; n < 40; n++) {
      const { gaps, strays, rows } = C.layOut(n, road);
      assert.ok(gaps.length >= 4 && gaps.length <= 9, `${road.id}, run ${n}: ${gaps.length} gaps`);
      ways.add(gaps.map(g => g.a).join());
      starts.add(strays.map(s => s.d).join());
      for (const g of gaps) used.add(g);
      for (const s of strays) {
        assert.ok(!gaps.some(g => g.b > s.d - 9 && g.a < s.d + 62), `${road.id}, run ${n}: a gap where a creature is`);
        const near = rows.filter(r => r.d > s.d && r.d < s.d + 60);
        assert.equal(near.length, n ? 2 : 0, `${road.id}, run ${n}: a creature should have company`);
        assert.ok(
          near.every(r => r.kinds.every(k => !k || k === 'low') && r.kinds.includes(null)),
          `${road.id}, run ${n}: only low hurdles where a creature is, and a lane without one`,
        );
      }
    }
    assert.ok(ways.size > 15, `${road.id} has only ${ways.size} sets of gaps in 40 runs`);
    assert.ok(starts.size > 35);
    assert.equal(used.size, road.gaps.length, 'every gap should be open in some run');
  }
});

test('the stronger Toast is, the faster the road, and it can still be run without a knock', () => {
  const ranks = Object.fromEntries(Object.entries(UPGRADES).map(([k, u]) => [k, u.most])),
    push = W.zeal(ranks);
  assert.ok(push > 2);
  for (const road of C.ROADS)
    for (let n = 1; n < 40; n++) {
      const run = new Dash(C.layOut(n, road, { push }), ranks, { ...KNOWS });
      run.go();
      while (run.state === 'running') {
        helm(run);
        run.step(1 / 60);
      }
      assert.deepEqual([run.state, run.knocks + run.saves], ['done', 0], `${road.id} ${n} at ${run.d.toFixed(0)}`);
      assert.equal(run.caught.length, 3);
    }
});
test('every road has a big moment of its own in its last third, from the second run on', () => {
  const said = new Set();
  for (const road of C.ROADS) {
    assert.equal(C.layOut(0, road).big, null);
    for (let n = 1; n < 40; n++) {
      const { big, rows } = C.layOut(n, road);
      assert.ok(big.d > 400 && big.d < 660, `${road.id} ${n}: ${big.d}`);
      said.add(big.say);
      const then = rows.filter(r => r.d >= big.d && !r.soft).slice(0, 6);
      assert.ok(then.length >= 4);
      if (road.extra)
        assert.ok(then.filter(r => r.mark || r.kinds.includes(road.extra)).length >= 3, `${road.id} ${n}`);
    }
  }
  assert.equal(said.size, C.ROADS.length);
});
test('a payment opens every road at once, and a stored record cannot claim one', () => {
  assert.ok(C.ROADS.every(r => S.isOpen(S.parse(null, true), r.id)));
  assert.equal(S.parse('{"v":1,"road":"nest"}', true).road, 'nest');
  assert.ok(!S.isOpen(S.parse('{"v":1,"paid":true}'), 'vault'));
});
test('each road has three medals, each won and paid for once', () => {
  const s = S.parse(null),
    { run } = play(2);
  for (const g of run.left) g.taken = true;
  run.glints = run.left.length;
  const before = s.glints,
    got = S.settle(s, run);
  assert.deepEqual([got.medals.length, got.given], [3, 150]);
  assert.ok(s.glints >= before + run.worth + 150);
  assert.deepEqual(S.settle(s, run).medals, []);
  assert.equal(S.medalsOf(S.parse(JSON.stringify(s)), 'sunset').length, 3);
  assert.deepEqual(
    S.starsOf(run).map(t => t.won),
    [true, true, true],
  );
  assert.ok(got.full && W.hasAll(s, 'sunset') && S.bestStars(s, 'sunset') === 3, 'everything on the road is collected');
  assert.ok(!S.settle(s, run).full, 'the hat is won once');
  assert.ok(W.owns(s, 'hat', W.hatOf('sunset')) && !W.owns(s, 'hat', W.hatOf('meadow')));
  assert.ok(
    C.ROADS.every(r => W.hatOf(r.id)),
    'each road has a hat to win',
  );
  const hurt = S.parse(null);
  run.saves = 1;
  assert.ok(!S.settle(hurt, run).medals.some(m => m.bit === 1), 'a knock that a shell took is still a knock');
  assert.deepEqual([S.bestStars(hurt, 'sunset'), W.hasAll(hurt, 'sunset')], [2, false]);
});
test("Today's Road stays what it was when another road opens", () => {
  for (let i = 1; i < 30; i++) {
    const s = S.parse(null),
      date = 20270100 + i;
    s.ends.sunset = 3;
    const day = X.today(s, free, date);
    X.pin(s, day);
    s.all = 1;
    assert.equal(X.today(s, free, date).road, day.road);
    assert.equal(X.today(S.parse(JSON.stringify(s)), free, date).road, day.road);
  }
});
test('no line of the story comes after what it leads up to, and the ending changes what is said and worn', () => {
  const s = S.parse(null);
  assert.notDeepEqual(tale('vault', 2, true), tale('vault', 2, true, { past: true }));
  assert.notDeepEqual(tale('sunset', 1, false), tale('sunset', 1, false, { home: true }));
  assert.ok(!W.owns(s, 'cape', 'dawn'));
  s.ends.nest = 1;
  assert.ok(W.owns(s, 'cape', 'dawn'));
});

test('her claws mark the lane he is in, can be stepped out from under all along it, and do not reach into fire', () => {
  const go = (lane, moves, ram = 0) => {
    const rows = [{ d: 50, len: C.STRUCK, kinds: [null, null, null], way: 1, mark: 'reach', lane: 1 }],
      run = new Dash({ ...C.layOut(3), rows, gaps: [], strays: [] }, {}, { ...KNOWS });
    run.go();
    run.lane = lane;
    run.off = (lane - 1) * C.LANE;
    let seen = 0;
    while (run.d < 66 && run.state === 'running') {
      if (ram) run.ram = ram;
      run.step(1 / 60);
      const r = run.rows[0];
      if (r.aimed && run.d < 50) seen += 1 / 60;
      if (moves && seen > 0.6 && run.lane === lane) run.act(r.lane < lane ? 'left' : 'right');
    }
    return { run, seen };
  };
  for (const lane of [0, 1, 2]) {
    const still = go(lane, false),
      moved = go(lane, true);
    assert.ok(still.seen > 1, `${still.seen.toFixed(2)} s of warning`);
    assert.deepEqual([still.run.knocks, still.run.did.reach], [1, 0]);
    assert.deepEqual([moved.run.knocks, moved.run.did.reach], [0, 1]);
    assert.equal(go(lane, false, 5).run.knocks, 0, 'not into hot breath');
  }
  for (const road of C.ROADS) {
    const n = i => C.layOut(i, road).rows.filter(r => r.mark === 'reach');
    if (road === C.ROADS[0]) assert.equal(n(0).length, 0, 'never in the very first run');
    const often = Array.from({ length: 26 }, (_, i) => n(i + 4).length);
    assert.ok(often.filter(Boolean).length >= 23, `${road.id}: the chase should ask for a move, not ${often}`);
    for (let i = 4; i < 30; i++) {
      const { rows, gaps } = C.layOut(i, road);
      for (const r of rows.filter(r => r.mark === 'reach')) {
        assert.ok(!rows.some(q => q !== r && q.d > r.d - 4 && q.d < r.d + C.REACH.len + 6), `${road.id} ${i}: crowded`);
        assert.ok(r.mark !== 'reach' || r.len === C.STRUCK, 'an empty lane would hurt him');
        assert.ok(!gaps.some(g => g.b > r.d - 6 && g.a < r.d + C.REACH.len + 6));
      }
    }
  }
});
test('she swoops over the whole road: whoever is down when she passes is safe, however early they went down', () => {
  const go = (road, when, { lane = 1, ram = 0, hop = false } = {}) => {
    const rows = [{ d: 60, len: C.SWOOP.len, kinds: [null, null, null], mark: 'swoop', lane: 1 }],
      run = new Dash({ ...C.layOut(3, road), rows, gaps: [], strays: [] }, {}, { ...KNOWS }),
      saw = [];
    run.go();
    run.lane = lane;
    run.off = (lane - 1) * C.LANE;
    let seen = 0,
      done = false;
    while (run.d < 68 && run.state === 'running') {
      if (ram) run.ram = ram;
      saw.push(...run.step(1 / 60).map(n => n.what));
      if (run.rows[0].aimed && run.d < 59.5) seen += 1 / 60;
      if (seen > when && !done) done = run.act(hop ? 'jump' : 'roll');
    }
    return { run, seen, saw };
  };
  for (const road of C.ROADS.filter(r => !r.home))
    for (const lane of [0, 1, 2]) {
      const still = go(road, 9, { lane });
      assert.ok(still.seen > 1.1, `${road.id}: ${still.seen.toFixed(2)} s of warning`);
      assert.equal(still.run.knocks, 1);
      for (const when of [0, 0.3, 0.6, 1]) {
        const { run, saw } = go(road, when, { lane });
        assert.equal(run.knocks, 0, `${road.id}: down after ${when} s in lane ${lane}`);
        assert.ok(saw.includes('under') && run.learned.swoop);
      }
      assert.equal(go(road, 1, { lane, hop: true }).run.knocks, 1, 'nobody jumps over her');
    }
  assert.ok(!go(C.ROADS[0], 9, { ram: 5 }).saw.includes('mark'), 'not into hot breath');
  for (const road of C.ROADS) {
    const all = Array.from({ length: 30 }, (_, i) => C.layOut(i, road));
    const often = all.map(({ rows }) => rows.filter(r => r.mark === 'swoop').length);
    if (road.home) assert.ok(!often.some(Boolean), 'the Warden is behind them there, and he cannot fly');
    else assert.ok(often[0] === 1 && often.filter(n => n === 1).length > 24, `${road.id}: ${often}`);
    for (const [i, { rows, gaps }] of all.entries())
      for (const r of rows.filter(r => r.mark === 'swoop')) {
        const near = rows.find(q => q !== r && q.d > r.d - 6 && q.d < r.d + r.len + 9);
        assert.ok(!near, `${road.id} ${i}: crowded`);
        const claws = rows.find(q => q.mark === 'reach' && Math.abs(q.d - r.d) < 2.2 * C.pace(r.d, i, road));
        assert.ok(!claws, `${road.id} ${i}: she cannot be in two places`);
        assert.ok(![...gaps, ...road.flights].some(g => g.b > r.d - 6 && g.a < r.d + r.len + 6));
      }
  }
});
test('she gets ahead of him and spits fire at the lane he is in, which is stepped out of or jumped', () => {
  const go = (road, how, lane) => {
    const rows = [60, 78, 96].map((d, i) => ({
        ...{ d, kinds: [null, null, null], way: i % 2 ? 1 : -1, mark: 'flame', lane: 1 },
        ...{ first: !i, last: i === 2 },
      })),
      run = new Dash({ ...C.layOut(3, road), rows, gaps: [], strays: [] }, { heart: 0 }, { ...KNOWS }),
      saw = [],
      when = {};
    run.go();
    run.lane = lane;
    run.off = (lane - 1) * C.LANE;
    while (run.d < 102 && run.state === 'running') {
      for (const n of run.step(1 / 60)) {
        saw.push(n.what);
        when[n.what] ??= run.time;
      }
      const r = run.rows.find(r => !r.met);
      if (!r?.aimed || !r.kinds[run.lane]) continue;
      if (how === 'step') run.act(r.lane < run.lane ? 'left' : 'right');
      if (how === 'jump' && r.d - run.d < run.speed * 0.25) run.act('jump');
    }
    return { run, saw, when };
  };
  for (const road of C.ROADS.filter(r => !r.home))
    for (const lane of [0, 1, 2]) {
      for (const how of ['step', 'jump']) {
        const { run, saw, when } = go(road, how, lane);
        assert.equal(run.knocks, 0, `${road.id}: ${how} from lane ${lane}`);
        assert.ok(saw.includes('dodged') && saw.filter(w => w === 'flame').length === 3);
        assert.ok(when.mark - when.volley > 1.2, 'time to get ahead of him and turn round');
      }
      const still = go(road, '', lane);
      assert.ok(still.run.knocks && !still.saw.includes('dodged'));
    }
  for (const road of C.ROADS) {
    const all = Array.from({ length: 30 }, (_, i) => C.layOut(i, road)),
      often = all.map(({ rows }) => rows.filter(r => r.first).length);
    if (road.home) assert.ok(!often.some(Boolean));
    else if (!road.flights.length) assert.ok(often[0] && often.filter(Boolean).length >= 24, `${road.id}: ${often}`);
    for (const [i, { rows, strays }] of all.entries())
      for (const a of rows.filter(r => r.first)) {
        const z = rows.find(r => r.last && r.d >= a.d),
          v = C.pace(a.d, i, road);
        assert.ok(!strays.some(s => s.d > a.d - 4 && s.d < z.d), `${road.id} ${i}: a creature in her fire`);
        const other = rows.find(r => ['swoop', 'reach'].includes(r.mark) && r.d > a.d - 2.2 * v && r.d < z.d + 2.2 * v);
        assert.ok(!other, `${road.id} ${i}: she cannot be in two places`);
      }
  }
});
test('she snatches him off the road, carries him over whatever is there, and lets go sooner or later', () => {
  for (const road of C.ROADS) {
    const all = Array.from({ length: 30 }, (_, i) => C.layOut(i, road)),
      often = all.map(c => +!!c.grab);
    if (road.home || road.flights.length) {
      assert.ok(!often.some(Boolean));
      continue;
    }
    assert.ok(often[0] && often.filter(Boolean).length >= 24, `${road.id}: ${often}`);
    for (const [i, { grab, rows, gaps, strays, glints }] of all.entries()) {
      if (!grab) continue;
      const v = C.pace(grab.b, i, road);
      assert.ok(
        !rows.some(r => r.d > grab.a && r.d < grab.b + v),
        `${road.id} ${i}: nothing stands where he comes down`,
      );
      assert.ok(!gaps.some(g => grab.b > g.a - v && grab.b < g.b + 0.5), `${road.id} ${i}: there is road under him`);
      assert.ok(!gaps.some(g => grab.a > g.a - 5 && grab.a < g.b + 2));
      assert.ok(!strays.some(s => s.d > grab.a - v && s.d < grab.b));
      const hers = rows.find(
        r => ['swoop', 'reach', 'flame'].includes(r.mark) && r.d > grab.a - 2 * v && r.d < grab.b + 2 * v,
      );
      assert.ok(!hers, `${road.id} ${i}: she cannot be in two places`);
      assert.deepEqual(
        [
          glints.filter(g => g.d > grab.a && g.d < grab.b).length,
          glints.filter(g => g.d > grab.a && g.d < grab.b && g.h > 1.6).length,
        ],
        [25, 25],
      );
    }
    for (const swings of [0, 3]) {
      const course = all.find(c => c.grab),
        run = new Dash({ ...course, rows: [], gaps: [], strays: [] }, {}, { ...KNOWS }),
        saw = [];
      let warned = 0,
        most = 0,
        todo = swings;
      run.go();
      while (run.d < course.grab.b + 5) {
        for (const n of run.step(1 / 60)) {
          saw.push(n);
          if (n.what === 'snatch') warned = run.time;
          if (n.what === 'grab') warned = run.time - warned;
        }
        most = Math.max(most, run.h);
        if (run.held && todo && run.d > course.grab.a + 30 - todo * 8) run.act(todo-- % 2 ? 'left' : 'right');
      }
      assert.ok(warned > 0.7 && most > 3, `${warned} s, ${most} up`);
      const end = saw.filter(n => n.what === 'dropped');
      assert.deepEqual([end.length, end[0].free, run.near > 0, run.knocks], [1, swings === 3, swings === 0, 0]);
    }
  }
});
test('any swipe shakes her, and the third gets him free sooner, with road under him and the glints still in reach', () => {
  for (const road of C.ROADS)
    for (let i = 0; i < 30; i++) {
      const course = C.layOut(i, road),
        { grab } = course;
      if (!grab) continue;
      const run = new Dash({ ...course, rows: [], strays: [] }, {}, { ...KNOWS });
      run.go();
      let n = 0,
        end = 0,
        last = 0;
      while (run.d < grab.b + 12) {
        for (const q of run.step(1 / 60)) if (q.what === 'dropped') [end, n] = [run.d, +q.free];
        if (run.held && run.wriggles < 3 && run.d > grab.a + 4)
          assert.ok(run.act(['jump', 'roll', 'jump'][run.wriggles]));
        if (run.held && last) assert.ok(Math.abs(run.h - last) < 0.45, `${road.id} ${i}: let down, not dropped`);
        last = run.held ? run.h : 0;
        const gap = course.gaps.find(g => g.a > run.d - 0.1);
        if (!run.held && gap && gap.a - run.d < 1.1) run.act('jump');
      }
      const under = course.gaps.some(g => g.b > grab.a && g.a < grab.b);
      assert.ok(n === 1 && (under ? end < grab.b + 1 : end < grab.b - 15), `${road.id} ${i}: free at ${end - grab.a}`);
      assert.equal(run.knocks + run.saves, 0, `${road.id} ${i}`);
      const missed = run.left.filter(g => !g.taken && g.off === run.off && g.d > grab.a + 1 && g.d < end);
      assert.ok(!run.left.some(g => !g.taken && g.d > end && g.d < grab.b && g.h > 2.2), `${road.id} ${i}: too high`);
      assert.ok(
        !missed.length,
        `${road.id} ${i}: out of reach ${missed.map(g => [g.d - grab.a, g.h])}, down at ${end - grab.a}`,
      );
    }
});
test('she never leaves him alone for long, on any road or run, and comes once more near the finish', () => {
  for (const road of C.ROADS)
    for (let i = 0; i < 40; i++) {
      const course = C.layOut(i, road),
        v = d => C.pace(d, i, road),
        moves = C.movesOf(course, v);
      let from = C.START;
      for (const m of [...moves, { a: C.FINISH, b: C.FINISH }]) {
        const quiet = (m.a - from) / v(from);
        assert.ok(quiet < 8.5, `${road.id} ${i}: ${quiet.toFixed(1)} s without her from ${from.toFixed(0)}`);
        from = Math.max(from, m.b);
      }
      assert.ok((C.FINISH - moves.at(-1).b) / v(700) < 5.5, `${road.id} ${i}: nothing near the finish`);
    }
  // when Toast is breathing fire she comes all the same, and is burnt
  const run = new Dash(
      {
        ...C.layOut(3),
        rows: [{ d: 50, len: C.STRUCK, kinds: [null, null, null], way: 1, mark: 'reach', lane: 1 }],
        ...{ gaps: [], strays: [], lunges: [] },
      },
      {},
      { ...KNOWS },
    ),
    saw = [];
  run.go();
  while (run.d < 60) {
    run.ram = 2;
    saw.push(...run.step(1 / 60));
  }
  assert.deepEqual(
    saw.filter(n => ['lunge', 'singed'].includes(n.what)).map(n => n.what),
    ['lunge', 'singed'],
  );
});
test('every friend who comes along helps in a way of its own, and every road can be run with each', () => {
  assert.deepEqual(Object.keys(COMPANY).sort(), [...C.STRAY_KINDS].sort());
  const s = S.parse(null);
  s.strays = { murkling: 4, rimeling: 5 };
  assert.equal(ask(s, 'murkling'), '', 'a stranger does not come');
  assert.equal(ask(s, 'rimeling'), 'rimeling');
  assert.equal(comes(S.parse(JSON.stringify(s))), 'rimeling');
  assert.equal(ask(s, 'rimeling'), '', 'asked again it stays at home');
  assert.equal(S.parse('{"v":1,"with":"toString"}').with, '');
  for (const id in COMPANY)
    for (const road of C.ROADS)
      for (let n = 0; n < 6; n++) {
        const run = new Dash(C.layOut(n, road, { push: COMPANY[id].push ?? 0 }), {}, { ...KNOWS }, 0, {}, id);
        run.go();
        while (run.state === 'running') {
          helm(run);
          run.step(1 / 60);
        }
        assert.equal(`${run.state} ${run.knocks + run.saves}`, 'done 0', `${id} on ${road.id} ${n}`);
      }
  const idle = id => {
      const run = new Dash(C.layOut(3), {}, { ...KNOWS }, 0, {}, id),
        saw = [];
      run.go();
      while (run.state === 'running') saw.push(...run.step(1 / 60));
      return { run, saw };
    },
    alone = idle('').run.d;
  assert.ok(idle('dawnwick').run.d > alone && idle('dawnwick').saw.filter(n => n.what === 'rescue').length === 1);
  assert.ok(idle('gloomwisp').run.saves === 1);
  const low = new Dash(
    { ...C.layOut(3), rows: [{ d: 20, kinds: ['low', 'low', 'low'], lane: 1 }] },
    {},
    {},
    0,
    {},
    'thornback',
  );
  low.learned = { ...KNOWS };
  low.go();
  while (low.d < 24) low.step(1 / 60);
  assert.deepEqual([low.knocks, low.did.smash], [0, 1]);
  const count = id => {
    const run = new Dash(C.layOut(3), {}, {}, 0, {}, id);
    run.glints = 100;
    run.caught = ['murkling', 'murkling'];
    return run.worth;
  };
  assert.deepEqual(['', 'gildling', 'stormwick', 'thunderquill'].map(count), [100, 125, 150, 130]);
});
test('errands are asked three at a time, can all be done, and bring glints and capes that are not for sale', () => {
  const s = S.parse(null);
  assert.equal(new Set(ERRANDS.map(e => e.id)).size, ERRANDS.length);
  assert.deepEqual(
    asked(s, () => false).filter(e => e.road),
    [],
  );
  for (const e of ERRANDS) assert.ok(FACES[e.who], `${e.who} has no face`);
  const road = id => id === 'sunset',
    before = { ...play(2).run.did };
  assert.ok(before.jump > 0 && before.gap > 0, 'a run counts what is done in it');
  s.glints = 1e6;
  assert.equal(W.wear(s, 'cape', 'rose'), null, 'not for sale');
  let n = 0;
  for (; errandsDone(s) < ERRANDS.length && n < 400; n++) {
    const now = asked(s, () => true);
    assert.ok(now.length <= 3);
    const kind = now.some(e => /Long Run/.test(e.text))
        ? 'long'
        : now.some(e => /Today/.test(e.text))
          ? 'day'
          : undefined,
      want = { rain: 'storm', axes: 'vault', visit: 'nest', windmill: 'meadow' },
      road = C.roadOf(want[now.find(e => want[e.id])?.id] ?? 'sunset');
    S.settle(
      s,
      {
        course: { road, kind, date: n },
        state: 'done',
        d: C.FINISH,
        total: 4000,
        caught: ['thornback', 'murkling', ['gloomwisp', 'dawnwick', 'gildling'][n % 3]],
        left: [],
        glints: 150,
        worth: 150,
        growth: 1,
        knocks: 0,
        saves: 0,
        did: { jump: 20, roll: 10, smash: 3, reach: 2, gap: 6 },
      },
      0,
      () => true,
    );
    assert.deepEqual(S.parse(JSON.stringify(s)).jobs, s.jobs);
  }
  assert.ok(
    ERRANDS.every(e => isDone(s, e)),
    `left: ${asked(s, () => true).map(e => e.id)}`,
  );
  assert.ok(n > 25, `all done after only ${n} good runs`);
  assert.equal(W.wear(s, 'cape', 'moon'), 'worn');
  // a road that is not theirs is never asked for
  const f = S.parse(null);
  for (const e of asked(f, road)) assert.ok(!e.road);
});

test('on the High Pass Toast carries Leo over what no jump could clear, nothing can hurt them there, and glints hang in the air', () => {
  const pass = C.ROADS.at(-1);
  assert.equal(pass.flights.length, 2);
  for (let n = 0; n < 12; n++) {
    const course = C.layOut(n, pass),
      run = new Dash(course, {}, { ...KNOWS });
    for (const f of pass.flights) {
      assert.ok(
        !course.rows.some(r => r.d + (r.len ?? 0) > f.a - 6 && r.d < f.b + 6),
        `${n}: something stands in the air`,
      );
      assert.ok(course.glints.filter(g => g.d > f.a && g.d < f.b && g.h > 1.5).length > 15);
    }
    run.go();
    let most = 0,
      flown = 0;
    while (run.state === 'running') {
      helm(run);
      flown += run.step(1 / 60).filter(n => n.what === 'fly').length;
      if (run.flying) most = Math.max(most, run.h);
    }
    assert.deepEqual([run.state, flown, run.knocks], ['done', 2, 0]);
    assert.ok(most > 3);
  }
  // also for somebody who does nothing, and lanes can be changed on the way
  const idle = new Dash({ ...C.layOut(3, pass), rows: [], strays: [], gaps: [] }, {}, { ...KNOWS });
  idle.go();
  while (idle.d < pass.flights[0].a + 10) idle.step(1 / 60);
  assert.ok(!idle.act('jump') && !idle.act('roll') && idle.act('left'));
  while (idle.state === 'running') idle.step(1 / 60);
  assert.deepEqual([idle.state, idle.knocks], ['done', 0]);
});
test('a snowball fills its lane, cannot be jumped, and leaves one lane free', () => {
  for (const [lane, jumps, hurt] of [
    [1, false, 1],
    [1, true, 1],
    [2, false, 0],
  ]) {
    const rows = [{ d: 40, kinds: [null, 'ball', null], lane: 2 }],
      run = new Dash({ ...C.layOut(3, C.ROADS[0]), rows, gaps: [], strays: [] }, {}, { ...KNOWS });
    run.go();
    run.lane = lane;
    while (run.d < 42) {
      if (jumps && rows[0].d - run.d < run.speed * 0.28 && run.grounded && run.d < 40) run.act('jump');
      run.step(1 / 60);
    }
    assert.equal(run.knocks, hurt);
  }
  for (let n = 0; n < 30; n++)
    for (const r of C.layOut(n, C.roadOf('pass')).rows)
      assert.ok(r.mark || r.kinds.some(k => k !== 'ball' && k !== 'wall'));
});
