import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { G } from '../../src/core/ctx.js';
import { ENEMIES, ENCOUNTERS } from '../../src/data/encounters.js';
import { newState, parse } from '../../src/data/state.js';
import * as S from '../../src/data/strays.js';
import { Combat } from '../../src/battle/core.js';

const fresh = () => {
  G.state = newState();
};
const wild = Object.values(ENCOUNTERS).flatMap(e => e.foes.map(id => ({ id, e })));

test('every stray has a body, a gift, a home, and a fight it can be met in', () => {
  for (const id of S.STRAY_IDS) {
    assert.ok(ENEMIES[id], id);
    assert.ok(S.giftText(id) && S.STRAYS[id].home && S.STRAYS[id].note);
    assert.ok(
      wild.some(w => w.id === id && !w.e.tutorial && !w.e.boss),
      `${id} is never met`,
    );
  }
});
test('names are all different', () => assert.equal(new Set(S.STRAY_IDS.map(S.strayName)).size, S.STRAY_IDS.length));
test('a weary creature has a shorter song, a broken one shorter still, and there is always at least one beat', () => {
  const f = (hp, broken = 0) => S.beats({ hp, hpMax: 100, broken });
  assert.deepEqual([f(100), f(50), f(25), f(25, 1), f(1, 1)], [4, 3, 2, 1, 1]);
});
test('bosses, skeletons and the first fight cannot be befriended', () => {
  const foe = (id, o) => ({ side: 'foe', alive: true, id, boss: ENEMIES[id].boss, ...o });
  assert.equal(S.canBefriend(foe('warden'), {}), false);
  assert.equal(S.canBefriend(foe('skel_mage'), {}), false);
  assert.equal(S.canBefriend(foe('murkling'), { tutorial: true }), false);
  assert.equal(S.canBefriend(foe('murkling'), {}), true);
  assert.equal(S.canBefriend(foe('murkling', { alive: false }), {}), false);
});
test('the first stray walks with you, a second of its kind teaches it, and each has its own number', () => {
  fresh();
  const a = S.keepStray('murkling', 2);
  assert.ok(a.fresh);
  assert.equal(S.companion(), a.stray);
  const b = S.keepStray('murkling', 3);
  assert.equal(b.fresh, false);
  assert.equal(G.state.strays.length, 1);
  assert.ok(b.stray.xp > 0);
  const c = S.keepStray('mossback', 4);
  assert.notEqual(c.stray.uid, a.stray.uid);
  assert.equal(S.companion(), a.stray);
  S.walkWith(c.stray.uid);
  assert.equal(S.companion(), c.stray);
});
test('strays level up, grow up and grow old once, and stop at the top', () => {
  fresh();
  const { stray } = S.keepStray('rimeling', 2);
  const grew = [];
  for (let i = 0; i < 400; i++) grew.push(S.strayXp(stray, 250)?.grew);
  assert.deepEqual(grew.filter(Boolean), ['grown', 'elder']);
  assert.equal(stray.level, 20);
});
test('kept strays survive a save, and an older save starts with none', () => {
  fresh();
  S.keepStray('cinderkin', 2);
  const s = parse(JSON.stringify(G.state));
  assert.equal(s.strays[0].id, 'cinderkin');
  assert.equal(s.companion, s.strays[0].uid);
  const old = parse('{"v":1}');
  assert.deepEqual([old.strays, old.companion, old.bestiary], [[], null, {}]);
});
test('a called stray hurts but does not outshine the party', () => {
  fresh();
  for (const id of S.STRAY_IDS) {
    const g = S.STRAYS[id].gift;
    if (g.kind !== 'strike') continue;
    const c = new Combat({ party: [], encounter: 'field_murk', rand: () => 0.5 }),
      t = c.foes[0];
    t.hp = t.hpMax = 1e4;
    t.weak = [];
    t.resist = [];
    const { dmg } = c.strike(S.strayFighter({ uid: 1, id, level: 3 }), t, g);
    assert.ok(dmg >= 5 && dmg <= 45, `${id} does ${dmg}`);
  }
});

test('strays that rest learn half of what the one at your side does', () => {
  fresh();
  const a = S.keepStray('murkling', 2).stray,
    b = S.keepStray('mossback', 2).stray,
    from = b.xp;
  S.shareXp(10);
  assert.equal(a.xp - from, 10);
  assert.equal(b.xp - from, 5);
});
