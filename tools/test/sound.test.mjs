import './page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { notesFor } from '../../src/audio/index.js';
import { songKeys } from '../../src/audio/player.js';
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
