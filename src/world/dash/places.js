// What each road of the Sky Run looks like: its light, its song if it has one of its own, the place it goes through, what its steps sound like if not like stone, how its hurdles are drawn, and who gives chase if it is not the dragon.
import { buildBridge } from './build.js';
import { buildVault, VAULT_SHAPES } from './vault.js';
import { buildStorm, STORM_SHAPES, STORM_PAINTS } from './storm.js';
import { buildNest, NEST_SHAPES, NEST_PAINTS, WardenChaser } from './nest.js';
import { buildMeadow, MEADOW_SHAPES } from './meadow.js';
import { buildPass, PASS_SHAPES } from './pass.js';

export const PLACES = {
  sunset: { preset: 'title', music: 'bridge', build: buildBridge },
  meadow: { preset: 'skystair', step: 'grass', music: 'meadow', build: buildMeadow, shapes: MEADOW_SHAPES },
  vault: { preset: 'vault', music: 'vault', build: buildVault, shapes: VAULT_SHAPES },
  storm: { preset: 'nightstorm', music: 'battle', build: buildStorm, shapes: STORM_SHAPES, paints: STORM_PAINTS },
  nest: {
    preset: 'firesea',
    music: 'boss',
    build: buildNest,
    shapes: NEST_SHAPES,
    paints: NEST_PAINTS,
    chaser: WardenChaser,
  },
  pass: { preset: 'highpass', step: 'grass', music: 'village', build: buildPass, shapes: PASS_SHAPES },
};
