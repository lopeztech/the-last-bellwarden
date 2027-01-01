// Vows: at levels 3, 6 and 9 each hero promises one of two things, and grows that way. They can be changed at any time outside a fight.
// Pure data and rules. A member keeps {vows: {3: 0, 6: 1}}: which of the two was taken at which level.
export const VOW_LEVELS = [3, 6, 9];
const vow = (name, desc, stats) => ({ name, desc, stats });
export const VOWS = {
  bram: {
    3: [
      vow('Stand in the way', 'Somebody should. It may as well be someone in armour.', { hp: 16, def: 3 }),
      vow('Swing like the bell', 'All the way back, then all the way through.', { str: 3, crit: 0.04 }),
    ],
    6: [
      vow('Never late again', 'He has bought a second alarm clock.', { spd: 3 }),
      vow('Ring true', 'The Resonance gauge fills faster.', { res: 0.25 }),
    ],
    9: [
      vow('Hold the tower', 'Nothing gets past. Not even the draught.', { hp: 30, spr: 5 }),
      vow('Break what broke it', 'He knows who cracked the bell. He hits harder for it.', { str: 7, crit: 0.04 }),
    ],
  },
  odile: {
    3: [
      vow('Read ahead', 'The next chapter is mostly fire.', { mag: 4 }),
      vow('Pack properly', 'Two more flasks and a sensible coat.', { mp: 10, def: 2 }),
    ],
    6: [
      vow('Interrupt people', 'She speaks first. She always has.', { spd: 3 }),
      vow('By royal order', 'The Resonance gauge fills faster.', { res: 0.25 }),
    ],
    9: [
      vow('Finish the thesis', 'Four hundred pages. Every one of them explodes.', { mag: 8 }),
      vow('Learn to duck', 'A skill no court ever taught.', { hp: 26, spr: 4 }),
    ],
  },
  sable: {
    3: [
      vow('Find the gap', 'There is always a gap.', { crit: 0.08 }),
      vow('Owe nobody', 'Stays on her feet, and off the books.', { hp: 14, spr: 3 }),
    ],
    6: [
      vow('Borrow a little magic', 'She will give it back. Probably.', { mag: 4, mp: 6 }),
      vow('Say sorry with knives', 'The apology is sincere. So are the knives.', { str: 4 }),
    ],
    9: [
      vow('Be somewhere else', 'The blow lands. She does not.', { spd: 3, def: 4 }),
      vow('Put it all back', 'The Resonance gauge fills faster, and she means it.', { res: 0.25, crit: 0.05 }),
    ],
  },
};
/** Levels at which this member may have a vow */
export const reached = m => VOW_LEVELS.filter(l => VOWS[m.id] && m.level >= l);
export const vowOf = (m, level) => VOWS[m.id]?.[level]?.[m.vows?.[level]] ?? null;
export const taken = m => reached(m).flatMap(l => vowOf(m, l) ?? []);
/** How many vows are waiting to be chosen */
export const waiting = m => reached(m).length - taken(m).length;
export function takeVow(m, level, which) {
  if (!reached(m).includes(level) || !VOWS[m.id][level][which]) return false;
  m.vows = { ...m.vows, [level]: which };
  return true;
}
