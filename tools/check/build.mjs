// Plays the packed game in dist/ with the network cut off: it must start, reach the island, fight, make its sounds and keep its save, asking nobody else for anything.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from '../page.mjs';
import { serve } from './serve.mjs';
import { VERSION } from '../../src/version.js';

const dist = join(ROOT, 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('Run "npm run build" first.');
  process.exit(1);
}
const server = await serve(dist),
  browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
const page = await browser.newPage({ viewport: { width: 874, height: 402 } }),
  wrong = [];
let asked = 0;
const is = (ok, what) => {
  if (!ok) wrong.push(what);
};
page.on('request', r => {
  const u = r.url();
  if (/^(blob|data):/.test(u)) return;
  asked++;
  if (!u.startsWith(server.url)) wrong.push(`asked for ${u}`);
});
page.on('response', r => {
  if (r.status() >= 400) wrong.push(`${r.status()} for ${r.url()}`);
});
page.on('pageerror', e => wrong.push(`page error: ${e.message}`));
page.on('console', m => {
  if (m.type() === 'error') wrong.push(`console: ${m.text()}`);
});
await page.addInitScript(() => {
  let g;
  Object.defineProperty(window, 'G', {
    get: () => g,
    set: v => {
      g = v;
      g.manual = true;
    },
  });
});
const timer = setTimeout(() => {
  console.error('The packed game took longer than 200 s.', wrong.join('\n'));
  process.exit(1);
}, 200_000);

const until = (what, press, limit = 240) =>
  page.evaluate(
    async ({ what, press, limit }) => {
      const done = new Function(`return ${what}`);
      for (let t = 0; t < limit; t += 0.5) {
        if (done()) return;
        if (press) {
          G.input.press(press, 'check');
          G.input.release(press, 'check');
        }
        await G.sim(0.5);
      }
      throw new Error(`waited ${limit} game seconds for ${what}; the game is in "${G.mode}" mode`);
    },
    { what, press, limit },
  );
try {
  await page.goto(`${server.url}?q=low&dev=1&zone=undercroft`); // a developer's link, which the packed game must ignore
  await page.waitForFunction(() => window.G?.ready || window.G?.failed, null, { timeout: 90_000 });
  is(await page.evaluate(() => !G.failed), 'the game did not start');
  const before = asked;
  is(
    await page.evaluate(v => document.querySelector('script[type=module]').src.includes(`/app/${v}/`), VERSION),
    'the script is not in a folder named for its version, so browsers could keep an old one',
  );
  await until(`document.querySelector('.titem')`);
  await until(`document.querySelector('.intro')`, 'confirm');
  await until(`G.zone && !document.querySelector('.intro:not(.leaving)')`, 'cancel');
  await until(`G.state.flags.opened_eyes && G.mode === 'field' && !G.flow.busy`, 'confirm');
  is(
    await page.evaluate(async () => {
      await document.fonts.load('700 20px "Alegreya Sans"');
      await document.fonts.load('700 20px "Grenze Gotisch"');
      return [...document.fonts].filter(f => f.status === 'loaded').length >= 2;
    }),
    'the typefaces did not load',
  );
  is(
    await page.evaluate(() => getComputedStyle(document.querySelector('.turnme')).position === 'static'),
    'the phone stylesheet is missing',
  );
  await page.evaluate(() => {
    window.fight = null;
    G.flow.battle('field_murk', {}).then(r => {
      window.fight = r;
    });
  });
  await until(`G.battle.active && G.battle.ui.top`);
  is(
    await page.evaluate(() => getComputedStyle(document.querySelector('.bt-cmd')).position === 'absolute'),
    'the battle stylesheet is missing',
  );
  await page.evaluate(() => {
    G.draw();
    for (const f of G.battle.combat.foes) f.hp = 1;
    for (const h of G.battle.combat.heroes) h.hp = h.hpMax = 9999;
  });
  await until('window.fight', 'confirm');
  is(await page.evaluate(() => window.fight.result === 'win'), 'the battle was not won');
  is(
    await page.evaluate(() => {
      G.audio.play('chimes');
      return true;
    }),
    'sound failed',
  );
  is(before < 45, `the game asked for ${before} files before the title; the limit is 45`);
  await until(`G.mode === 'field' && !G.flow.busy`);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  is(await page.evaluate(() => !!localStorage.getItem('bellfall.save.v1')), 'the save was not kept');
} catch (e) {
  wrong.push(e.message);
}
clearTimeout(timer);
await browser.close();
server.close();
if (wrong.length) {
  console.error('The packed game is broken:\n  ' + [...new Set(wrong)].slice(0, 15).join('\n  '));
  process.exit(1);
}
console.log(`The packed game plays offline: ${asked} requests, all its own.`);
