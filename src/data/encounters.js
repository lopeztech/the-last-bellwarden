// OWNER: battle team. Enemy stat blocks, move lists and the encounter table. Pure data (no imports) so the balance simulator can read it.
// Stats are for level 1 and scale with the encounter's level in battle/core.js. poise = stagger needed to break.
// move.kind: melee (run-up) | leap | charge | shot (projectile) | spell (cast on target) | wave (hits all) | rally | summon | windup | toll
export const ENEMIES = {
  murkling: { name: 'Murkling', actor: 'murkling', scale: .95, hp: 30, str: 9, mag: 7, def: 5, spr: 5, spd: 8.5, poise: 20, weak: ['fire'], resist: ['murk'], xp: 10, ap: 3, glints: 6, death: 'pop', desc: 'A drop of the Murk that learned to bounce.',
    moves: [{ id: 'bounce', name: 'Bounce', kind: 'leap', power: 1, w: 4 }, { id: 'splat', name: 'Murk Spit', kind: 'shot', fx: 'shadow_bolt', magic: 9, element: 'murk', w: 1.4 }] },
  gloomwisp: { name: 'Gloomwisp', actor: 'gloomwisp', scale: .95, hp: 26, str: 7, mag: 11, def: 4, spr: 9, spd: 10.5, poise: 22, fly: true, weak: ['bolt'], resist: ['murk', 'earth'], xp: 12, ap: 4, glints: 8, desc: 'A lantern that went looking for its owner.',
    moves: [{ id: 'wisplight', name: 'Cold Light', kind: 'shot', fx: 'shadow_bolt', magic: 12, element: 'murk', w: 3 }, { id: 'dim', name: 'Dimming Hum', kind: 'spell', fx: 'frost', magic: 8, element: 'ice', status: { chill: .55 }, w: 1.5 }] },
  thornback: { name: 'Thornback', actor: 'thornback', scale: 1, hp: 54, str: 11, mag: 4, def: 12, spr: 4, spd: 7, poise: 36, weak: ['ice', 'fire'], resist: ['earth'], xp: 18, ap: 5, glints: 12, desc: 'All bramble, no manners.',
    moves: [{ id: 'ram', name: 'Bramble Ram', kind: 'charge', power: 1.15, w: 3 }, { id: 'thorns', name: 'Thorn Toss', kind: 'shot', fx: 'quake', magic: 8, phys: true, power: .8, element: 'earth', w: 1.2 }] },
  skel_minion: { name: 'Rattlebones', actor: 'skel_minion', scale: 1, weapon: 'ws_Skeleton_Blade', hp: 34, str: 10, mag: 5, def: 6, spr: 5, spd: 9, poise: 24, weak: ['fire', 'light'], resist: ['murk'], xp: 13, ap: 4, glints: 8, death: 'bones', desc: 'Buried without a bell, so it never got the message.',
    moves: [{ id: 'slash', name: 'Rusty Swing', kind: 'melee', anim: '1H_Melee_Attack_Slice_Diagonal', power: 1, w: 4 }, { id: 'chop', name: 'Overhead Chop', kind: 'melee', anim: '1H_Melee_Attack_Jump_Chop', power: 1.35, w: 1.5 }] },
  skel_rogue: { name: 'Bone Cutpurse', actor: 'skel_rogue', scale: 1, weapon: 'ws_Skeleton_Blade', hp: 40, str: 11, mag: 6, def: 6, spr: 6, spd: 12, poise: 28, weak: ['ice'], resist: ['murk'], xp: 18, ap: 5, glints: 16, death: 'bones', desc: 'Still stealing. Nobody has told it about pockets.',
    moves: [{ id: 'double', name: 'Double Cut', kind: 'melee', anim: '1H_Melee_Attack_Slice_Horizontal', power: .62, hits: 2, w: 3 }, { id: 'stab', name: 'Gutter Stab', kind: 'melee', anim: '1H_Melee_Attack_Stab', power: 1.25, w: 2 }] },
  skel_mage: { name: 'Hex Deacon', actor: 'skel_mage', scale: 1.02, weapon: 'ws_Skeleton_Staff', hp: 36, str: 6, mag: 13, def: 5, spr: 11, spd: 9.5, poise: 28, weak: ['bolt', 'fire'], resist: ['murk', 'ice'], xp: 20, ap: 6, glints: 16, death: 'bones', desc: 'Reads the last rites backwards, for spite.',
    moves: [{ id: 'hex', name: 'Hexbolt', kind: 'shot', fx: 'shadow_bolt', magic: 14, element: 'murk', w: 3 }, { id: 'rime', name: 'Rime Verse', kind: 'spell', fx: 'frost', magic: 13, element: 'ice', status: { chill: .35 }, w: 1.6 }, { id: 'knit', name: 'Bone Knitting', kind: 'mend', fx: 'mend', heal: .3, w: 2.2, when: 'allyHurt' }] },
  skel_warrior: { name: 'Tomb Guard', actor: 'skel_warrior', scale: 1.08, weapon: 'ws_Skeleton_Axe', shield: 'ws_Skeleton_Shield_Large_A', hp: 62, str: 13, mag: 5, def: 11, spr: 6, spd: 7.5, poise: 42, weak: ['earth', 'bolt'], resist: ['blade'], xp: 26, ap: 6, glints: 18, death: 'bones', desc: 'Sworn to guard a door. The door rotted. The oath did not.',
    moves: [{ id: 'hew', name: 'Heavy Hew', kind: 'melee', anim: '1H_Melee_Attack_Chop', power: 1.2, w: 3 }, { id: 'bash', name: 'Shield Bash', kind: 'melee', anim: 'Block_Attack', power: .8, status: { stun: .25 }, w: 1.5 }] },
  marshal: { name: 'Grave Marshal', actor: 'skel_warrior', scale: 1.75, ornate: 'marshal', weapon: 'ws_Skeleton_Axe', shield: 'ws_Skeleton_Shield_Large_B', boss: true, hp: 390, str: 15, mag: 11, def: 10, spr: 7, spd: 8.5, poise: 85, weak: ['fire', 'light'], resist: ['murk'], xp: 120, ap: 16, glints: 150, drops: [['hi_potion', 1, 1], ['tonic', 1, 1]], death: 'bones', desc: 'He led the dead down. Then the bell stopped, and he led them back up.',
    moves: [{ id: 'cleave', name: 'Grave Cleave', kind: 'melee', anim: '1H_Melee_Attack_Slice_Diagonal', power: 1.1, w: 3 }, { id: 'sweep', name: 'Parade Sweep', kind: 'wave', style: 'sweep', anim: '2H_Melee_Attack_Spin', fx: 'slash_heavy', phys: true, power: .72, w: 1.6 },
      { id: 'muster', name: 'Muster', kind: 'summon', summon: 'skel_minion', max: 2, w: 5, when: 'alone', limit: 2 }, { id: 'windup', name: 'Raises his axe', kind: 'windup', then: 'verdict', w: 1.8, when: 'hurt' }],
    hidden: [{ id: 'verdict', name: 'Final Verdict', kind: 'leap', anim: '1H_Melee_Attack_Jump_Chop', power: 2.3, heavy: true, stagger: true }] },
  warden: { name: 'The Hollow Warden', actor: 'hollow_warden', scale: 1, boss: true, final: true, hp: 1000, str: 27, mag: 25, def: 11, spr: 9, spd: 11, poise: 120, weak: ['bolt', 'light'], resist: ['murk'], xp: 400, ap: 30, glints: 500, drops: [['hi_potion', 2, 1]], death: 'warden', desc: 'It kept the bell. Then it kept everything.',
    phases: [{ at: 1, weak: ['bolt', 'light'] }, { at: .68, weak: ['ice', 'light'], preset: 'boss', toll: true }, { at: .34, weak: ['fire', 'bolt', 'light'], toll: true, spd: 1.12 }],
    moves: [{ id: 'gauntlet', name: 'Iron Gauntlet', kind: 'smash', power: 1.15, w: 3 }, { id: 'chains', name: 'Gaoler\'s Chains', kind: 'chains', phys: true, power: .72, w: 1.6, status: { chill: .3 } }, { id: 'breath', name: 'Murkfire Breath', kind: 'breath', fx: 'shadow_bolt', magic: 9, element: 'murk', w: 1.6 },
      { id: 'halo', name: 'Falling Clappers', kind: 'halo', phys: true, power: .62, hits: 4, w: 2, phase: 1 }, { id: 'embrace', name: 'Hollow Embrace', kind: 'embrace', magic: 15, element: 'murk', drain: 1.2, w: 1.7, phase: 2 }],
    hidden: [{ id: 'toll', name: 'The Last Toll', kind: 'toll', magic: 50, element: 'murk', w: 0 }] },
};

// Strays that share a body with one above. look: {hue: turns round the colour wheel, sat, light} and deck: what it wears (actors/creature_looks.js).
const kin = (base, o) => ({ ...ENEMIES[base], ...o, moves: ENEMIES[base].moves.map((m, i) => ({ ...m, ...o.moves?.[i] })) });
Object.assign(ENEMIES, {
  cinderkin: kin('murkling', { name: 'Cinderkin', look: { hue: .28, sat: 1.15, light: 1.1, deck: 'flame' }, weak: ['ice'], resist: ['fire'], mag: 9, desc: 'Fell in a hearth and took to it.', moves: [{ name: 'Hot Bounce' }, { name: 'Ember Spit', fx: 'ember', element: 'fire' }] }),
  rimeling: kin('murkling', { name: 'Rimeling', look: { hue: -.2, sat: .75, light: 1.3, deck: 'icicles' }, weak: ['fire'], resist: ['ice'], def: 7, desc: 'Winter left early and forgot this.', moves: [{ name: 'Slip and Slide' }, { name: 'Ice Spit', fx: 'frost', element: 'ice' }] }),
  gildling: kin('murkling', { name: 'Gildling', look: { hue: .4, sat: 1.2, light: 1.35, deck: 'crown' }, scale: .8, weak: ['murk'], resist: ['light'], spd: 13, glints: 40, xp: 24, desc: 'Every village swears it saw one first.', moves: [{ name: 'Royal Bounce' }, { name: 'Glint Spit', fx: 'volt', element: 'light' }] }),
  frostwick: kin('gloomwisp', { name: 'Frostwick', look: { hue: 0, sat: .6, light: 1.5, deck: 'icicles' }, weak: ['fire'], resist: ['ice'], desc: 'A lantern that burns cold.', moves: [{ name: 'Pale Flame', fx: 'frost', element: 'ice' }, { name: 'Numbing Hum' }] }),
  stormwick: kin('gloomwisp', { name: 'Stormwick', look: { hue: -.38, sat: 1.3, light: 1.15, deck: 'horns' }, weak: ['earth'], resist: ['bolt'], spd: 12, desc: 'It caught lightning, or the other way about.', moves: [{ name: 'Snap', fx: 'volt', element: 'bolt' }, { name: 'Static Hum', fx: 'volt', element: 'bolt', status: { stun: .15 } }] }),
  dawnwick: kin('gloomwisp', { name: 'Dawnwick', look: { hue: .5, sat: 1.1, light: 1.4, deck: 'halo' }, weak: ['murk'], resist: ['light'], hp: 36, xp: 24, glints: 30, desc: 'The last lamp of a street that is gone.', moves: [{ name: 'Morning Glare', fx: 'volt', element: 'light' }, { name: 'Low Sun', fx: 'ember', element: 'light', status: {} }] }),
  emberback: kin('thornback', { name: 'Emberback', look: { hue: -.1, sat: 1.3, light: .85, deck: 'flame' }, weak: ['ice'], resist: ['fire'], desc: 'Bramble, alight, unbothered.', moves: [{ name: 'Burning Ram' }, { name: 'Coal Toss', fx: 'ember', element: 'fire' }] }),
  mossback: kin('thornback', { name: 'Mossback', look: { hue: .13, sat: 1.15, light: 1.1, deck: 'flowers' }, weak: ['fire'], resist: ['earth'], hp: 66, spd: 5.5, desc: 'Sat down for a rest one spring.', moves: [{ name: 'Slow Ram' }, { name: 'Acorn Toss' }] }),
  thunderquill: kin('thornback', { name: 'Thunderquill', look: { hue: .5, sat: 1.2, light: 1.1, deck: 'horns' }, weak: ['earth'], resist: ['bolt'], hp: 60, xp: 28, glints: 30, desc: 'Every quill a lightning rod.', moves: [{ name: 'Charged Ram', element: 'bolt' }, { name: 'Quill Bolt', fx: 'volt', element: 'bolt' }] }),
});

/** arena is only a default: flow.battle passes the zone's own. xpScale keeps early fights brisk. */
export const ENCOUNTERS = {
  tutorial: { foes: ['murkling', 'murkling'], level: 1, tutorial: true, noFlee: true, arena: 'meadow', drops: [['potion', 1, 1]] },
  field_murk: { foes: ['murkling', 'murkling', 'murkling'], level: 2, arena: 'meadow', drops: [['potion', 1, .4]] },
  field_bones: { foes: ['skel_minion', 'skel_minion'], level: 2, arena: 'meadow', drops: [['potion', 1, .4], ['bomb', 1, .2]] },
  field_wisps: { foes: ['gloomwisp', 'murkling', 'gloomwisp'], level: 2, arena: 'meadow', drops: [['ether', 1, .35]] },
  field_mixed: { foes: ['thornback', 'gloomwisp', 'murkling'], level: 3, arena: 'meadow', drops: [['potion', 1, .4], ['bomb', 1, .25]] },
  wild_cinder: { foes: ['cinderkin', 'murkling'], level: 2, arena: 'meadow', drops: [['bomb', 1, .4]] },
  wild_rime: { foes: ['rimeling', 'rimeling'], level: 2, arena: 'meadow', drops: [['ether', 1, .3]] },
  wild_gild: { foes: ['gildling'], level: 4, arena: 'meadow', drops: [['hi_potion', 1, .5]] },
  wild_frostwick: { foes: ['frostwick', 'gloomwisp'], level: 3, arena: 'meadow', drops: [['ether', 1, .4]] },
  wild_stormwick: { foes: ['stormwick', 'stormwick'], level: 4, arena: 'meadow', drops: [['ether', 1, .4]] },
  wild_dawn: { foes: ['dawnwick'], level: 5, arena: 'meadow', drops: [['hi_potion', 1, .5]] },
  wild_ember: { foes: ['cinderkin', 'emberback'], level: 4, arena: 'meadow', drops: [['bomb', 1, .5]] },
  wild_moss: { foes: ['mossback', 'rimeling'], level: 4, arena: 'meadow', drops: [['potion', 2, .5]] },
  wild_thunder: { foes: ['thunderquill'], level: 5, arena: 'meadow', drops: [['hi_potion', 1, .5]] },
  sable_rescue: { foes: ['skel_minion', 'skel_rogue', 'skel_minion'], level: 2, noFlee: true, arena: 'meadow', drops: [['potion', 2, 1]] },
  marshal: { foes: ['skel_minion', 'marshal', 'skel_minion'], level: 4, noFlee: true, boss: true, arena: 'sky' },
  crypt_guard: { foes: ['skel_warrior', 'skel_minion', 'skel_warrior'], level: 5, arena: 'undercroft', drops: [['hi_potion', 1, .3], ['bomb', 1, .3]] },
  crypt_mages: { foes: ['skel_mage', 'skel_minion', 'skel_mage'], level: 5, arena: 'undercroft', drops: [['ether', 1, .5]] },
  crypt_mixed: { foes: ['skel_rogue', 'skel_warrior', 'skel_mage'], level: 5, arena: 'undercroft', drops: [['potion', 1, .5], ['ether', 1, .25]] },
  crypt_elite: { foes: ['skel_minion', 'skel_warrior', 'skel_mage', 'skel_rogue'], level: 6, noFlee: true, arena: 'undercroft', drops: [['hi_potion', 1, 1], ['ether', 1, 1]] },
  warden: { foes: ['warden'], level: 7, noFlee: true, boss: true, final: true, arena: 'boss' },
  // the night watch (data/watches.js). xp is a fixed sum, so that each hour readies the party for the next.
  // Their levels are far above the party's because these foes were drawn for the first hours of the game; tools/test/battle.test.mjs holds them fair.
  watch_1: { foes: ['skel_rogue', 'skel_warrior', 'skel_minion', 'skel_rogue'], level: 19, xp: 600, arena: 'meadow', drops: [['hi_potion', 1, 1]] },
  watch_2: { foes: ['stormwick', 'dawnwick', 'frostwick', 'gloomwisp'], level: 29, xp: 1500, arena: 'meadow', drops: [['ether', 1, 1]] },
  watch_3: { foes: ['skel_rogue', 'marshal', 'skel_rogue'], level: 22, xp: 2600, noFlee: true, boss: true, arena: 'sky' },
  watch_4: { foes: ['thunderquill', 'emberback', 'mossback'], level: 33, xp: 4600, arena: 'meadow', drops: [['hi_potion', 2, 1]] },
  watch_5: { foes: ['skel_mage', 'skel_warrior', 'skel_warrior', 'skel_mage'], level: 33, xp: 8000, arena: 'meadow', drops: [['ether', 2, 1]] },
  watch_6: { foes: ['warden'], level: 23, xp: 25000, noFlee: true, boss: true, final: true, arena: 'boss' },
};
