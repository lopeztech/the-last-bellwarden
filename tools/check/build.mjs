// Plays both packed games with the network cut off. They must start, make their sounds and keep what the player did, asking nobody else for anything.
//   dist/       the release: the running level alone, on a phone held upright
//   dist-page/  the web page: the adventure as well
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from '../page.mjs';
import { serve } from './serve.mjs';
import { UPRIGHT, PHONE, UPRIGHT_NOTCH, fingers } from './phone.mjs';
import { VERSION } from '../../src/version.js';

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
let failed = false;

/** Opens the game packed in `folder`, lets `play` use it, and says what went wrong */
async function packed(folder, device, files, play) {
  const dist = join(ROOT, folder);
  if (!existsSync(join(dist, 'index.html'))) throw new Error(`${folder} is missing. Run "npm run check:build".`);
  const server = await serve(dist),
    context = await browser.newContext(device),
    page = await context.newPage(),
    wrong = [];
  let asked = 0,
    shared = 0; // models outside the version's folder, which an old copy in a browser could stand in for
  const is = (ok, what) => {
    if (!ok) wrong.push(what);
  };
  page.on('request', r => {
    const u = r.url();
    if (/^(blob|data):/.test(u)) return;
    asked++;
    if (/\/assets\/(?!fonts\/)/.test(u)) shared++;
    if (!u.startsWith(server.url)) wrong.push(`asked for ${u}`);
  });
  page.on('response', r => {
    if (r.status() >= 400) wrong.push(`${r.status()} for ${r.url()}`);
  });
  page.on('pageerror', e => wrong.push(`page error: ${e.message}`));
  page.on('console', m => {
    if (m.type() === 'error' || /^no (prop|clip)\b/.test(m.text())) wrong.push(`console: ${m.text()}`);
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
    console.error(`The game in ${folder} took longer than 200 s.`, wrong.join('\n'));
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
    await play({
      page,
      is,
      until,
      /** query: a developer's link, which the packed game must ignore */
      async start(query) {
        await page.goto(`${server.url}?q=low&${query}`);
        await page.waitForFunction(() => window.G?.ready || window.G?.failed, null, { timeout: 90_000 });
        is(await page.evaluate(() => !G.failed), 'the game did not start');
        is(!shared, `${shared} models come from outside the version's own folder`);
        is(asked <= files, `the game asked for ${asked} files before the title; the limit is ${files}`);
        is(
          await page.evaluate(v => document.querySelector('script[type=module]').src.includes(`/app/${v}/`), VERSION),
          'the script is not in a folder named for its version, so browsers could keep an old one',
        );
        is(
          await page.evaluate(async () => {
            await document.fonts.load('700 20px "Alegreya Sans"');
            await document.fonts.load('700 20px "Grenze Gotisch"');
            return [...document.fonts].filter(f => f.status === 'loaded').length >= 2;
          }),
          'the typefaces did not load',
        );
        await until(`document.querySelector('.titem')`);
      },
    });
  } catch (e) {
    wrong.push(e.message);
  }
  clearTimeout(timer);
  await context.close();
  server.close();
  if (wrong.length) {
    failed = true;
    console.error(`The game packed in ${folder} is broken:\n  ` + [...new Set(wrong)].slice(0, 15).join('\n  '));
  } else console.log(`The game packed in ${folder} plays offline: ${asked} requests, all its own.`);
}
/** The release inside another site's page and in a folder of it, as itch.io shows browser games */
async function framed() {
  const server = await serve(ROOT),
    context = await browser.newContext(UPRIGHT),
    page = await context.newPage(),
    wrong = [],
    outer = createServer((_, res) =>
      res
        .writeHead(200, { 'content-type': 'text/html' })
        .end(
          `<!DOCTYPE html><meta name="viewport" content="width=device-width"><body style="margin:0"><iframe allow="autoplay; fullscreen" style="border:0;width:100vw;height:100vh;display:block" src="${server.url}dist/index.html?q=low"></iframe>`,
        ),
    );
  await new Promise(r => outer.listen(0, '127.0.0.1', r));
  page.on('pageerror', e => wrong.push(`page error: ${e.message}`));
  page.on('response', r => {
    if (r.status() >= 400) wrong.push(`${r.status()} for ${r.url()}`);
  });
  await page.addInitScript(() => {
    let g;
    Object.defineProperty(window, 'G', {
      get: () => g,
      set(v) {
        g = v;
        g.manual = true;
      },
    });
  });
  try {
    await page.goto(`http://localhost:${outer.address().port}/`); // another site, as far as a browser can tell
    const game = page.frames().find(f => f.url().includes('/dist/')),
      until = async (what, limit = 60) => {
        for (let t = 0; t < limit; t++) {
          if (await game.evaluate(w => new Function(`return ${w}`)(), what)) return;
          await game.evaluate(() => G.sim(0.5));
        }
        throw new Error(`waited for ${what}`);
      };
    await game.waitForFunction(() => window.G?.ready || window.G?.failed, null, { timeout: 90_000 });
    await until(`document.querySelector('.titem')`);
    await game.evaluate(() => G.sim(2));
    const [own] = await Promise.all([
      context.waitForEvent('page', { timeout: 15_000 }),
      game.locator('.titem', { hasText: 'Open on its own page' }).tap(),
    ]);
    if (own.url() !== game.url() && (await own.waitForURL(game.url(), { waitUntil: 'commit' })))
      wrong.push(`its own page is ${own.url()}`);
    await own.close();
    await game.locator('.trun').tap();
    await until(`G.zone?.id === 'dash' && G.mode === 'field' && !G.flow.busy`);
    const F = await fingers(page, UPRIGHT_NOTCH),
      step = s => game.evaluate(s => G.sim(s), s);
    await F.press(9, 200, 600);
    await step(0.1);
    await F.lift(9);
    await step(0.3);
    if (await game.evaluate(() => G.zone.run.state !== 'running')) wrong.push('a tap did not start the run');
    await F.press(9, 200, 600);
    for (const x of [218, 242, 260]) await F.move(9, x, 604);
    await F.lift(9);
    await step(0.05);
    if (await game.evaluate(() => G.zone.run.lane !== 2)) wrong.push('a swipe did not change lane');
    await game.evaluate(() => G.draw());
  } catch (e) {
    wrong.push(e.message);
  }
  await context.close();
  server.close();
  outer.close();
  if (wrong.length) {
    failed = true;
    console.error("The release does not play inside another site's page:\n  " + [...new Set(wrong)].join('\n  '));
  } else console.log("The release plays inside another site's page, and opens on its own.");
}
const chimes = page =>
  page.evaluate(() => {
    G.audio.play('glint');
    return true;
  });

await packed('dist', UPRIGHT, 30, async ({ page, is, until, start }) => {
  const F = await fingers(page, UPRIGHT_NOTCH);
  await start('dev=1&zone=overworld');
  const words = await page.evaluate(() => document.querySelector('.title').textContent);
  is(!/New game|Continue|Controls/.test(words), `the title offers the adventure, which is not here: "${words}"`);
  await F.tap('.titem', 'Settings');
  const rows = await page.evaluate(() => document.querySelector('.stc').textContent);
  is(/Music/.test(rows) && !/Battle speed|Guiding light/.test(rows), 'Settings should hold only what the run uses');
  await F.tap('.stc .btn', 'Done');
  await until(`!document.querySelector('.stc')`);
  is(!/its own page/.test(words), 'the game offers its own page when it is on it');
  is(!/Kay Lousberg/.test(words), 'the art credit belongs in About, not on the title');
  await F.tap('.titem', 'About');
  is(
    await page.evaluate(() => /Kay Lousberg/.test(document.querySelector('.about').textContent)),
    'About names no artist',
  );
  await F.tap('.about .btn', 'Done');
  await until(`!document.querySelector('.about')`);
  await F.tap('.titem', 'Play');
  await until(`G.zone?.id === 'dash' && G.mode === 'field' && !G.flow.busy`);
  await F.tapAt(200, 600);
  is(await page.evaluate(() => G.zone.run.state === 'running'), 'a tap did not start the run');
  await F.swipe(200, 600, 60, 8);
  is(await page.evaluate(() => G.zone.run.lane === 2), 'a swipe did not change lane');
  await page.evaluate(() => G.draw());
  is(await chimes(page), 'sound failed');
  // with nobody steering, and no lesson left to wait for, she soon catches up
  await page.evaluate(() => Object.assign(G.zone.run.learned, { side: true, jump: true, roll: true }));
  await until(`document.querySelector('.dcard .btn, .dpick')`);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('bellfall.dash.v1')));
  is(kept?.runs === 1, `the run was kept as ${JSON.stringify(kept)}`);
  is(await page.evaluate(() => !localStorage.getItem('bellfall.save.v1')), 'the run wrote an adventure save');
  // the shortcut to every road is for the web page, never for what is sold
  await page.evaluate(() => document.querySelector('.dpick')?.click());
  await page.evaluate(() => [...document.querySelectorAll('.dcard .btn')].find(b => b.textContent === 'Roads').click());
  await until(`document.querySelector('.droad')`);
  is(
    await page.evaluate(() => !/for testing/.test(document.querySelector('.layer:last-child').textContent)),
    'the release offers to open every road',
  );
  await page.evaluate(() =>
    [...document.querySelectorAll('.layer:last-child .btn')].find(b => b.textContent === 'Back').click(),
  );
  // every road finds its art in the package
  for (const road of ['meadow', 'vault', 'storm', 'nest']) {
    await page.evaluate(road => {
      const ends = { sunset: 3, meadow: 3, vault: 3, storm: 3 };
      localStorage.setItem('bellfall.dash.v1', JSON.stringify({ v: 1, runs: 9, road, ends }));
      document.querySelector('.dpick')?.click();
      G.flow.goto('dash').catch(e => console.error(e));
    }, road);
    await until(`G.zone?.way?.id === '${road}' && !G.flow.busy`);
    await page.evaluate(() => G.draw());
  }
});

await packed('dist-page', { ...PHONE, hasTouch: false, isMobile: false }, 45, async ({ page, is, until, start }) => {
  await start('dev=1&zone=undercroft');
  await until(`document.querySelector('.intro')`, 'confirm');
  await until(`G.zone && !document.querySelector('.intro:not(.leaving)')`, 'cancel');
  await until(`G.state.flags.opened_eyes && G.mode === 'field' && !G.flow.busy`, 'confirm');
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
  is(await chimes(page), 'sound failed');
  await until(`G.mode === 'field' && !G.flow.busy`);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  is(await page.evaluate(() => !!localStorage.getItem('bellfall.save.v1')), 'the save was not kept');
});
await framed();
await browser.close();
if (failed) process.exit(1);
