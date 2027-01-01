import { makeParty, fight } from './bot.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { memberStats, HEROES } from '../../src/data/party.js';
import { VOWS, VOW_LEVELS, takeVow, waiting, taken } from '../../src/data/vows.js';

test('every hero has two vows at every level that gives one, each with its own gain', () => {
  const names = [];
  for (const id in HEROES)
    for (const l of VOW_LEVELS) {
      assert.equal(VOWS[id][l].length, 2);
      const [a, b] = VOWS[id][l];
      names.push(a.name, b.name);
      assert.notDeepEqual(Object.keys(a.stats), Object.keys(b.stats), `${id} ${l} offers the same twice`);
    }
  assert.equal(new Set(names).size, names.length);
});
test('a vow counts once its level is reached, can be changed, and is not taken twice', () => {
  const [bram] = makeParty(3, { who: ['bram'] }),
    before = memberStats(bram);
  assert.equal(waiting(bram), 1);
  assert.equal(takeVow(bram, 6, 0), false, 'level 6 is not reached');
  assert.equal(takeVow(bram, 3, 2), false, 'there is no third choice');
  takeVow(bram, 3, 0);
  assert.equal(memberStats(bram).def, before.def + 3);
  takeVow(bram, 3, 1);
  assert.equal(memberStats(bram).def, before.def);
  assert.equal(memberStats(bram).str, before.str + 3);
  assert.equal(taken(bram).length, 1);
  assert.equal(waiting(bram), 0);
});
test('the last boss is still a fight with every vow taken, whichever way', () => {
  for (const which of [0, 1]) {
    let left = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const party = makeParty(7);
      for (const m of party) for (const l of VOW_LEVELS) takeVow(m, l, which);
      left += fight(party, 'warden', { seed }).left / 30;
    }
    assert.ok(left < 0.9, `vows ${which} leave ${left} of the party's health`);
  }
});
