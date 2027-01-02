import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { notesFor, RUN_SFX, SFX_ALIAS } from '../../src/audio/index.js';
import { songKeys } from '../../src/audio/player.js';
import { compile } from '../../src/audio/theory.js';
import { SFX, SPOTS } from '../../src/audio/sfxdefs.js';
import { SONGS } from '../../src/audio/songs.js';

const names = id => songKeys(id).map(([i, k]) => `note:${i}:${k}`);
const all = new Set(Object.keys(SONGS).flatMap(names));

test('what is playing and the next fight are always held', () => {
  for (const id of Object.keys(SONGS)) {
    const held = notesFor(id, ['field', 'village']);
    for (const n of [...names(id), ...names('battle'), ...names('victory')])
      assert.ok(held.has(n), `${id} lets go of ${n}`);
  }
});
test('the boss score is ready before anyone reaches the boss', () => {
  const held = notesFor('dungeon', ['dungeon', 'field']);
  for (const n of names('boss')) assert.ok(held.has(n), n);
});
test('scores left behind are let go', () => {
  assert.ok(notesFor('field', ['field', 'village']).size < all.size * 0.75);
});
test('the running level makes ready only sounds that exist', () => {
  assert.deepEqual(
    RUN_SFX.filter(id => !(id in SFX || id in SPOTS)),
    [],
  );
});
test('every sound the game asks for by name exists', () => {
  const src = new URL('../../src/', import.meta.url),
    // the field has names of its own for some
    own = new Set(
      readFileSync(new URL('actors/field/common.js', src), 'utf8')
        .match(/= \{\n[\s\S]*?\n\};/)[0]
        .match(/^ {2}\w+(?=:)/gm)
        .map(s => s.trim()),
    ),
    lost = [];
  for (const f of readdirSync(src, { recursive: true })) {
    if (!f.endsWith('.js')) continue;
    for (const [, id] of readFileSync(new URL(f, src), 'utf8').matchAll(/\b(?:snd|audio\.play)\('(\w+)'[,)]/g))
      if (!(id in SFX || id in SPOTS || id in SFX_ALIAS || own.has(id))) lost.push(`${f}: ${id}`);
  }
  assert.deepEqual(lost, []);
});
test('no part of the music in the running level is shrill', () => {
  for (const id of ['title', 'battle', 'boss', 'village', 'ending', 'skystair', 'field', 'dungeon']) {
    const { events, chans } = compile(SONGS[id]),
      parts = {};
    for (const { ch, m, d } of events) if (m > 0) (parts[ch] ??= []).push([m, d]);
    for (const [ch, notes] of Object.entries(parts)) {
      const mean = notes.reduce((a, [m, d]) => a + m * d, 0) / notes.reduce((a, [, d]) => a + d, 0);
      assert.ok(mean <= 78.5, `${id}: the ${chans[ch].i} lies around note ${mean.toFixed(0)}`);
      assert.ok(Math.max(...notes.map(([m]) => m)) <= 88, `${id}: the ${chans[ch].i} goes too high`);
    }
  }
});
test('the first three roads are scored as low as the night storm, which the players liked', () => {
  for (const id of ['bridge', 'meadow', 'vault']) {
    const { events, chans, warnings, loop } = compile(SONGS[id]);
    assert.deepEqual(warnings, []);
    assert.ok(loop[1] - loop[0] > 50, `${id} comes round after ${(loop[1] - loop[0]).toFixed(0)} s`);
    for (const { i } of Object.values(chans))
      assert.ok(!['whistle', 'flute', 'bell', 'celesta', 'harp', 'triangle'].includes(i), `${id}: a ${i}`);
    for (const { ch, m } of events) assert.ok(m <= 74, `${id}: the ${chans[ch].i} goes up to note ${m}`);
  }
});
