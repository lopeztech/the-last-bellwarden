// What time of day it is. While the story runs the day goes with it, from the morning nobody rang in to the last light. Afterwards the days pass by themselves.
import { G } from '../core/ctx.js';
import { PRESETS } from '../gfx/presets.js';

const STORY = { wake: 'morning', gate: 'morning', skystair: 'noon', undercroft: 'gold', warden: 'gold', ring: 'dusk' };
/** [hour, minutes of play] */
/** @type {[string, number][]} */
export const DAY = [
  ['morning', 4],
  ['noon', 6],
  ['gold', 4],
  ['dusk', 2],
  ['night', 4],
];
const LENGTH = DAY.reduce((a, d) => a + d[1], 0);

export function hour(state = G.state) {
  if (!state.flags.finished && STORY[state.quest]) return STORY[state.quest];
  let t = (state.playtime / 60) % LENGTH;
  for (const [name, minutes] of DAY) if ((t -= minutes) < 0) return name;
  return 'noon';
}
/** The light for a place at this hour. Places without a sky have only one. */
export const atHour = (preset, at = hour()) => {
  const name = `${preset}_${at}`;
  return PRESETS[name] ? name : preset;
};
