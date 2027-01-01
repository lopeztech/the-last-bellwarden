// The rules of battle and the balance of the game, played by a bot (bot.mjs) in place of a person.
import { fight, odds, makeParty, dice } from './bot.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Combat, BREAK_DMG, STATUS } from '../../src/battle/core.js';
import { ENCOUNTERS } from '../../src/data/encounters.js';
import { GEAR, ITEMS, CHIMES, gainXp } from '../../src/data/party.js';
import { WATCHES } from '../../src/data/watches.js';

const still = () => 0.5; // no luck either way
const ready = (encounter = 'field_murk', level = 3) => new Combat({ party: makeParty(level), encounter, rand: still });
const blow = (c, t, o = {}, move = { power: 1 }) => c.strike(c.heroes[0], t, move, o).dmg;

test('good timing hits harder and softens a blow', () => {
  const c = ready(),
    t = c.foes[0],
    h = c.heroes[0];
  t.hp = t.hpMax = 1e5;
  t.poiseMax = 1e5;
  const [none, good, perfect] = ['none', 'good', 'perfect'].map(grade => blow(c, t, { grade }));
  assert.ok(none < good && good < perfect);
  h.hp = h.hpMax = 1e5;
  const [hurt, less, least] = ['none', 'good', 'perfect'].map(grade => c.strike(t, h, { power: 1 }, { grade }).dmg);
  assert.ok(hurt > less && less > least);
});
test('a weakness hurts more, a resistance less, and guarding halves a blow', () => {
  const c = ready(),
    t = c.foes[0],
    h = c.heroes[0],
    magic = 20;
  t.hp = t.hpMax = h.hp = h.hpMax = 1e5;
  t.poiseMax = 1e5;
  const by = element => blow(c, t, {}, { magic, element });
  assert.ok(by('fire') > by('bolt') && by('bolt') > by('murk'));
  const open = c.strike(t, h, { power: 3 }).dmg;
  h.guard = true;
  assert.ok(Math.abs(c.strike(t, h, { power: 3 }).dmg - open / 2) <= 1);
});
test('a foe whose footing goes is broken, loses its turn, takes more, and gets up again', () => {
  const c = ready(),
    t = c.foes[0];
  t.hp = t.hpMax = 1e5;
  const before = blow(c, t);
  t.poise = t.poiseMax - 0.1;
  t.gauge = 0.9;
  assert.ok(c.strike(c.heroes[0], t, { power: 1 }).broke);
  assert.equal(t.gauge, 0);
  assert.ok(Math.abs(blow(c, t) - before * BREAK_DMG) <= 2);
  for (let i = 0; i < 100; i++) c.tick(0.1, undefined, () => false);
  assert.equal(t.broken, 0);
});
test('a burn that ends a foe carrying two ailments does not end the game', () => {
  const c = ready(),
    t = c.foes[0],
    seen = [];
  t.hp = 1;
  c.addStatus(t, 'burn');
  c.addStatus(t, 'chill');
  for (let i = 0; i < 60; i++)
    c.tick(
      0.1,
      e => seen.push(e),
      () => false,
    );
  assert.ok(!t.alive && seen.some(e => e.type === 'burn' && e.ko));
});
test('a burn never fells a hero or a boss', () => {
  const c = ready('marshal', 5),
    all = [c.heroes[0], c.foes.find(f => f.boss)];
  for (const f of all) {
    f.hp = 2;
    c.addStatus(f, 'burn', 60);
  }
  for (let i = 0; i < 300; i++) c.tick(0.1, undefined, () => false);
  assert.ok(all.every(f => f.alive && f.hp >= 1));
});
test('every ailment wears off', () => {
  const c = ready(),
    t = c.foes[0];
  t.hp = t.hpMax = 1e5;
  for (const k in STATUS) c.addStatus(t, k);
  for (let i = 0; i < 200; i++) c.tick(0.1, undefined, () => false);
  assert.deepEqual(t.status, {});
});
test('the Warden cannot be struck down past a change of phase', () => {
  const c = ready('warden', 7),
    w = c.foes[0];
  const r = c.strike(c.heroes[0], w, { power: 500 });
  assert.equal(r.phase, 1);
  assert.ok(w.alive);
});
test('the same dice give the same fight', () => {
  const run = () => {
    const { result, turns, seconds, left } = fight(makeParty(5), 'crypt_mixed', { seed: 7 });
    return [result, turns, seconds, left];
  };
  assert.deepEqual(run(), run());
  assert.notEqual(dice(1)(), dice(2)());
});

test('nobody who is new, late with every press and in the clothes they came in loses an ordinary fight', () => {
  for (const [id, e] of Object.entries(ENCOUNTERS)) {
    if (e.final || id.startsWith('watch_')) continue;
    const r = odds(e.level, id, {
      n: 25,
      kit: 'start',
      skill: 0,
      chimes: false,
      who: e.tutorial ? ['bram', 'odile'] : undefined,
    });
    assert.equal(r.wins, 1, `${id} is lost ${Math.round((1 - r.wins) * 100)}% of the time`);
  }
});
test('no ordinary fight is over before the party has all had a turn, and the crypt costs an average player something', () => {
  for (const [id, e] of Object.entries(ENCOUNTERS)) {
    if (e.boss || e.tutorial || id.startsWith('watch_')) continue;
    const r = odds(e.level, id, { n: 40, kit: e.level <= 3 ? 'start' : 'shop' });
    assert.ok(r.turns >= 4 && r.turns <= 16, `${id} takes ${r.turns} turns`);
    if (id.startsWith('crypt_'))
      assert.ok(r.left < 0.94 && r.left > 0.7, `${id} leaves ${r.left} of the party's health`);
  }
});
test('the Hollow Warden can be lost, but not often by someone who has been shopping', () => {
  const bare = odds(7, 'warden', { kit: 'start', skill: 0, chimes: false }),
    geared = odds(7, 'warden');
  assert.ok(bare.wins > 0.4 && bare.wins < 0.95, `with nothing: ${bare.wins}`);
  assert.ok(geared.wins >= 0.9, `with gear: ${geared.wins}`);
  assert.ok(geared.turns > 25 && geared.turns < 70, `${geared.turns} turns`);
});
for (const w of WATCHES)
  test(`the night watch, ${w.name}: hard, fair, and better with good timing`, () => {
    const at = o => odds(w.level, w.id, { kit: 'best', ...o }),
      late = at({ skill: 0 }),
      fair = at({}),
      sharp = at({ skill: 0.85 });
    assert.ok(fair.wins >= 0.7, `an average player wins ${fair.wins}`);
    assert.ok(
      sharp.wins >= 0.9 && sharp.wins >= late.wins,
      `a sharp player wins ${sharp.wins}, a late one ${late.wins}`,
    );
    assert.ok(sharp.left < 0.9, `a sharp player keeps ${sharp.left} of their health, which is too easy`);
    assert.ok(fair.turns >= 15 && fair.turns <= 65, `it takes ${fair.turns} turns`);
  });
test('each hour of the night watch readies the party for the next, with no fight repeated for experience', () => {
  const [m] = makeParty(WATCHES[0].level);
  for (const w of WATCHES) {
    assert.ok(m.level >= w.level, `level ${m.level} at ${w.name}, which wants ${w.level}`);
    gainXp(m, ENCOUNTERS[w.id].xp);
  }
});
test('every prize for the night watch is a real thing', () => {
  for (const { prize } of WATCHES)
    for (const [k, all] of [
      ['gear', GEAR],
      ['item', ITEMS],
      ['chime', CHIMES],
    ])
      if (prize[k]) assert.ok(all[prize[k]], prize[k]);
});
