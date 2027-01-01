// The release packs only the knight's moves listed in tools/art.mjs. Whatever shows the knight there must ask for nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { RUN_CLIPS } from '../art.mjs';

const at = p => new URL(`../../${p}`, import.meta.url),
  glb = Buffer.from(JSON.parse(readFileSync(at('assets/chars/anims_hero.json'), 'utf8')).glb, 'base64'),
  clips = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()).animations.map(a => a.name);

test('the release keeps every move the run asks for', () => {
  const run = [
    'src/world/dash.js',
    ...readdirSync(at('src/world/dash/')).map(f => `src/world/dash/${f}`),
    ...['dash', 'title', 'stage', 'diorama'].map(f => `src/ui/${f}.js`),
  ];
  const lost = [];
  for (const f of run)
    for (const [, word] of readFileSync(at(f), 'utf8').matchAll(/'(\w+)'/g))
      if (clips.includes(word) && !RUN_CLIPS.includes(word)) lost.push(`${f}: ${word}`);
  assert.deepEqual(lost, []);
});
test('every move the release keeps exists', () => {
  assert.deepEqual(
    RUN_CLIPS.filter(c => !clips.includes(c)),
    [],
  );
});
