import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOOKS } from '../../src/data/looks.js';
const wear = readFileSync(new URL('../../src/actors/wear.js', import.meta.url), 'utf8'); // it needs a browser to run

test('no two villagers share a body, hair and headwear, and nobody can be taken for a hero', () => {
  const heroes = ['knight', 'mage', 'rogue'].map(actor => JSON.stringify([actor, null, []]));
  const seen = new Set(heroes);
  for (const { actor, actorOpts: o = {} } of Object.values(LOOKS))
    seen.add(JSON.stringify([actor, o.hair ?? null, o.wear ?? []]));
  assert.equal(seen.size, heroes.length + Object.keys(LOOKS).length);
});
test('everything they wear exists', () => {
  for (const { actorOpts } of Object.values(LOOKS))
    for (const w of actorOpts?.wear ?? []) assert.match(wear, new RegExp(`^  ${w}: p =>`, 'm'));
});
