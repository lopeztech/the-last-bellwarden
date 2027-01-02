import test from 'node:test';
import assert from 'node:assert/strict';
import { forgets } from '../../src/core/door.js';

const IPHONE =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  IPHONE_CHROME = IPHONE.replace('Version/26.0', 'CriOS/140.0.0.0'),
  ANDROID =
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';

test('only Safari, and every browser on an iPhone, forgets what a framed game keeps', () => {
  for (const a of [IPHONE, IPHONE_CHROME]) assert.equal(forgets(a, true), true, a);
  for (const a of [ANDROID, FIREFOX]) assert.equal(forgets(a, true), false, a);
  assert.equal(forgets(IPHONE, false), false, 'on its own page there is nothing to leave');
});
