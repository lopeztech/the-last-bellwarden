// What each road of the Sky Run looks like: its light, the place it goes through, and how its hurdles are drawn.
import { buildBridge } from './build.js';
import { buildVault, VAULT_SHAPES } from './vault.js';
import { buildStorm, STORM_SHAPES, STORM_PAINTS } from './storm.js';
import { buildMeadow, MEADOW_SHAPES } from './meadow.js';

export const PLACES = {
  sunset: { preset: 'title', build: buildBridge },
  meadow: { preset: 'skystair', build: buildMeadow, shapes: MEADOW_SHAPES },
  vault: { preset: 'vault', build: buildVault, shapes: VAULT_SHAPES },
  storm: { preset: 'nightstorm', build: buildStorm, shapes: STORM_SHAPES, paints: STORM_PAINTS },
};
