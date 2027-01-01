// OWNER: UI/story team. The main line, its objectives and where the compass should point.
import { G } from '../core/ctx.js';
import { WATCHES, watchesStood } from './watches.js';
import { STRAY_IDS } from './strays.js';
const f = k => !!G.state.flags[k];
/** order matters: the log lists them top to bottom */
export const QUEST_ORDER = ['wake', 'gate', 'skystair', 'undercroft', 'warden', 'ring', 'done'];
export const QUESTS = {
  wake: {
    title: 'Sinking',
    summary:
      'A dragon’s egg fell out of the sky and hatched in Leo’s arms. Its mother thinks Leo stole it, and without her the island is sinking.',
    goals: [
      {
        text: 'Find Elder Maren, up by the nest tower',
        who: 'Elder Maren',
        at: { overworld: ['maren', 'bell_tower'] },
      },
    ],
  },
  gate: {
    title: 'Two Embers',
    summary:
      'The Ashmother will only land when her nest is lit. Its two embers were stolen with the egg. The first is at the top of the Skystair.',
    goals: [
      {
        text: 'Go out through the village gate',
        who: 'Village gate',
        at: { overworld: ['gate_ambush', 'village_gate'] },
      },
    ],
  },
  skystair: {
    title: 'The High Ember',
    summary: 'The first ember is at the top of the Skystair. An old soldier has decided it is his.',
    goals: [
      {
        text: 'Cross the meadow to the Skystair',
        who: 'The Skystair',
        done: () => f('sable_joined'),
        at: { overworld: ['sable_rescue', 'skystair_base'] },
      },
      {
        text: 'Climb to the top of the Skystair',
        who: 'The top',
        done: () => f('marshal_defeated'),
        at: { overworld: ['skystair_top'] },
      },
      {
        text: 'Take the Sky Ember',
        who: 'Sky Ember',
        done: () => f('shard_sky'),
        at: { overworld: ['shard_sky', 'skystair_top'] },
      },
    ],
  },
  undercroft: {
    title: 'What the Meadow Keeps',
    summary:
      'Toast ate the first ember, and grew. The second fell through the meadow ruins, into the crypt beneath the island.',
    goals: [
      {
        text: 'Enter the Undercroft in the meadow ruins',
        who: 'The Undercroft',
        at: { overworld: ['undercroft_door'] },
      },
    ],
  },
  warden: {
    title: 'The First Watch',
    summary: 'The second ember is down here, and somebody is guarding it. He has been on duty for three hundred years.',
    goals: [
      {
        text: 'Find a way across the deep halls',
        done: () => f('windbell') || G.state.abilities.glide,
        at: { overworld: ['undercroft_door'], undercroft: ['windbell', 'chest_windbell', 'windbell_chest', 'hall'] },
      },
      {
        text: 'Find the key to the Warden\u2019s door',
        done: () =>
          (G.state.items.boss_key ?? 0) > 0 || f('boss_door_open') || f('warden_spoke') || !!G.state.opened.boss_door,
        at: { overworld: ['undercroft_door'], undercroft: ['boss_key', 'chest_boss_key', 'boss_key_chest'] },
      },
      {
        text: 'Face the Hollow Warden',
        done: () => f('warden_defeated'),
        at: { overworld: ['undercroft_door'], undercroft: ['warden_intro', 'boss_door'] },
      },
      {
        text: 'Take the Deep Ember',
        done: () => f('shard_deep'),
        at: { overworld: ['undercroft_door'], undercroft: ['shard_deep', 'boss_door'] },
      },
    ],
  },
  ring: {
    title: 'Home to Mama',
    summary:
      'Toast carries both halves of the fire. Light the nest, and his mother will come home, and the island will rise.',
    goals: [
      {
        text: 'Go back to the tower and light the nest',
        who: 'The nest',
        at: { overworld: ['ring_bell', 'bell_tower'], undercroft: ['exit_portal', 'portal', 'exit', 'boss_door'] },
      },
    ],
  },
  done: {
    title: 'Everyone Is Home',
    summary: 'The islands are up. The dragon is asleep. Toast visits whenever he likes, which is all the time.',
    goals: [
      {
        text: 'Stand the night watch with Gruff at the village gate',
        done: () => watchesStood() === WATCHES.length,
        at: { overworld: ['gruff'] },
      },
      { text: 'Look for echo feathers and strays, or do nothing at all', at: {} },
    ],
  },
};
/** The step the player is on right now: {id, title, text, index, total}. who: the few words that stand over the place itself */
export function objective() {
  const id = G.state.quest,
    q = QUESTS[id];
  if (!q) return null;
  let i = q.goals.findIndex(g => g.done && !g.done());
  if (i < 0) i = q.goals.length - 1;
  return { id, title: q.title, text: q.goals[i].text, index: i, total: q.goals.length, goal: q.goals[i] };
}
/** World position of the current goal, or null */
export function goalPos() {
  const o = objective(),
    z = G.zone;
  if (!o || !z) return null;
  for (const k of o.goal.at[z.id] ?? []) {
    const e = z.entities.get(k) ?? z.goals?.[k];
    if (e?.pos) return e.pos;
    if (e?.isVector3) return e;
    if (z.spawns[k]) return z.spawns[k].pos;
  }
  return null;
}
/** Small favours, shown under the main line in the log. step() returns null while undiscovered */
export const FAVOURS = [
  {
    id: 'snail',
    title: 'General Lettuce',
    from: 'Pell',
    step: () =>
      f('snail_done')
        ? { done: 1, text: 'The General is home, and has been told off.' }
        : f('snail_found')
          ? { text: 'Take the General back to Pell.' }
          : f('snail_asked')
            ? { text: 'Pell\u2019s snail was last seen making for the village gate. Ask Gruff.' }
            : null,
  },
  {
    id: 'soup',
    title: 'Soup for the Hermit',
    from: 'Isolde',
    step: () =>
      f('soup_done')
        ? { done: 1, text: 'The bowl came back empty. Isolde nearly smiled.' }
        : f('soup_eaten')
          ? { text: 'Return the empty bowl to Isolde.' }
          : f('soup_asked')
            ? { text: 'Carry Isolde\u2019s soup to Wick, out in the meadow.' }
            : null,
  },
  {
    id: 'tab',
    title: 'An Old Tab',
    from: 'Ambrose',
    step: () =>
      f('tab_done')
        ? { done: 1, text: 'Paid in full. Ambrose is lighter for it, if that is possible.' }
        : f('tab_paid')
          ? { text: 'Tell Ambrose, in the Undercroft, that he is square.' }
          : f('tab_asked')
            ? { text: 'Pay Ambrose\u2019s nine-glint tab at Isolde\u2019s inn.' }
            : null,
  },
  {
    id: 'feathers',
    title: 'Echo Feathers',
    from: 'Wick',
    step: () => {
      if (!f('feathers_asked') && !featherCount()) return null;
      const n = featherCount();
      return n >= 12 && f('feathers_12')
        ? { done: 1, text: 'All twelve. Wick has stopped speaking entirely.' }
        : { text: `${n} of 12 found. Wick trades for them at 3, 6 and 12.` };
    },
  },
  {
    id: 'strays',
    title: 'Pell\u2019s Book',
    from: 'Pell',
    step: () => {
      const n = G.state.strays.length,
        all = STRAY_IDS.length;
      return !n
        ? null
        : f('strays_' + all)
          ? { done: 1, text: 'Every stray is in the book. Some of the drawings are recognisable.' }
          : { text: `${n} of ${all} strays befriended. Pell has something for you at 4, 8 and ${all}.` };
    },
  },
  {
    id: 'watch',
    title: 'The Night Watch',
    from: 'Gruff',
    step: () => {
      const n = watchesStood(),
        all = WATCHES.length;
      return !f('t_watch_hello')
        ? null
        : n === all
          ? { done: 1, text: 'Six hours, six names on the rota. All of them are yours.' }
          : {
              text: `${n} of ${all} hours stood. Next is ${WATCHES[n].name}. Gruff keeps the rota at the village gate.`,
            };
    },
  },
];
/** Feathers above ground are named ow_feather_*, those below uc_f_* */
export const isFeather = id => /^(ow_feather|uc_f|feather)_/.test(id);
export function featherCount() {
  const s = G.state;
  const n = Object.entries(s.opened).filter(([k, v]) => v && isFeather(k)).length;
  return Math.min(12, Math.max(n, s.items.feather ?? 0, s.items.echo_feather ?? 0, s.stats.feathers ?? 0));
}
