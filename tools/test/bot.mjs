// A player made of rules: fights a battle with no pictures, so that the numbers of the game can be checked in moments.
import './page.mjs';
import { G } from '../../src/core/ctx.js';
import { newState } from '../../src/data/state.js';
import { Combat } from '../../src/battle/core.js';
import { joinParty, healAll, giveChime, xpFor, chimeSlots } from '../../src/data/party.js';

/** A repeatable stream of random numbers */
export function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What a player who explored a little is likely to wear at each stage */
export const KIT = {
  start: {},
  shop: {
    bram: ['oathkeeper', 'brass_mail'],
    odile: ['stormglass_staff', 'velvet_mantle'],
    sable: ['moonpicks', 'brass_mail'],
  },
  best: {
    bram: ['tollblade', 'bellplate'],
    odile: ['choir_staff', 'velvet_mantle'],
    sable: ['widowthorns', 'brass_mail'],
  },
};
const CHIMES = { bram: ['quake'], odile: ['volt'], sable: ['frost'] };

export function makeParty(
  level,
  { who = ['bram', 'odile', 'sable'], kit = 'shop', chimes = level >= 3, ap = level * 12 } = {},
) {
  G.state = newState();
  for (const id of who) joinParty(id);
  for (const m of G.state.party) {
    m.level = level;
    m.xp = xpFor(level);
    const [weapon, armor] = KIT[kit][m.id] ?? [m.gear.weapon, m.gear.armor];
    Object.assign(m.gear, { weapon, armor });
    if (chimes)
      for (const id of CHIMES[m.id])
        m.chimes[m.chimes.slice(0, chimeSlots(m)).indexOf(null)] = giveChime(id, { silent: true }).uid;
  }
  for (const c of G.state.chimes) c.ap = ap;
  healAll();
  return G.state.party;
}

/** Fights once. skill is how often a timed press lands. Returns {result, turns, seconds, left} where left is the health kept, 0 to 1. */
export function fight(party, encounter, { seed = 1, skill = 0.5, potions = 3, limit = 900 } = {}) {
  const rand = dice(seed),
    c = new Combat({ party, encounter, rand });
  const grade = () => (rand() < skill ? (rand() < 0.35 ? 'perfect' : 'good') : 'none');
  const hit = (src, targets, move, mult = 1) => {
    for (const t of targets)
      for (let i = 0; i < (move.hits ?? 1) && t.alive; i++) {
        const r = c.strike(src, t, move, { grade: grade(), mult });
        if (r?.drained) c.restore(src, r.drained);
        if (r?.phase) c.setPhase(t, r.phase);
      }
  };
  const worst = () => c.alive('hero').sort((a, b) => a.hp / a.hpMax - b.hp / b.hpMax)[0];
  const heroTurn = h => {
    const foes = c.alive('foe'),
      low = worst(),
      spells = c.spells(h).filter(s => s.ok);
    const heal = spells
      .filter(s => s.kind === 'heal')
      .sort((a, b) => (b.targeting === 'allies') - (a.targeting === 'allies'))[0];
    if (low.hp / low.hpMax < 0.4) {
      if (heal) {
        h.mp -= heal.mp;
        for (const t of heal.targeting === 'allies' ? c.alive('hero') : [low]) c.heal(h, t, heal.heal, heal.mult);
        return;
      }
      if (potions > 0) {
        potions--;
        c.restore(low, low.level >= 8 ? 160 : 60);
        return;
      }
    }
    const focus =
      foes.find(f => f.boss) && foes.length > 2
        ? foes.find(f => !f.boss)
        : foes.reduce((a, b) => (b.hp < a.hp ? b : a));
    if (h.res >= 100) {
      const s = c.signature(h);
      h.res = 0;
      return hit(h, s.targeting === 'foes' ? foes : [focus], s.elements ? { ...s, element: s.elements[0] } : s);
    }
    const good = spells.filter(
      s =>
        s.kind === 'attack' && (s.targeting === 'foes' ? foes.length > 1 : foes.some(f => f.weak.includes(s.element))),
    );
    if (good.length && h.mp > h.mpMax * 0.15) {
      const s = good[Math.floor(rand() * good.length)];
      h.mp -= s.mp;
      return hit(
        h,
        s.targeting === 'foes' ? foes : [foes.find(f => f.weak.includes(s.element)) ?? focus],
        { ...s.move, hits: s.hits ?? 1 },
        s.mult,
      );
    }
    hit(h, [focus], c.attackMove(h));
  };
  const foeTurn = f => {
    const { move, targets } = c.think(f);
    if (['tollcount', 'tollstart', 'windup'].includes(move.kind)) return;
    if (move.kind === 'summon') {
      for (let i = c.alive('foe').length; i < 1 + move.max; i++) c.addFoe(move.summon).summoned = true;
      return;
    }
    if (move.kind === 'mend') {
      c.restore(targets[0], targets[0].hpMax * move.heal);
      return;
    }
    hit(f, targets, move.kind === 'halo' ? { ...move, hits: 1 } : move);
  };
  while (!c.over && c.clock < limit) {
    const f = c.tick(1 / 20);
    if (!f) continue;
    c.beginTurn(f);
    if (f.side === 'hero') heroTurn(f);
    else foeTurn(f);
    c.endTurn(f);
  }
  return {
    result: c.over ?? 'slow',
    turns: c.turns,
    seconds: c.clock,
    left: c.heroes.reduce((n, h) => n + h.hp / h.hpMax, 0) / c.heroes.length,
    combat: c,
  };
}

/** Many fights: {wins: 0 to 1, turns, left} */
export function odds(level, encounter, { n = 60, ...o } = {}) {
  let wins = 0,
    turns = 0,
    left = 0;
  for (let seed = 1; seed <= n; seed++) {
    const r = fight(makeParty(level, o), encounter, { ...o, seed });
    wins += r.result === 'win';
    turns += r.turns;
    left += r.left;
  }
  return { wins: wins / n, turns: turns / n, left: left / n };
}
