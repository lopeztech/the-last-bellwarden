// Plays both packed games with the network cut off. They must start, make their sounds and keep what the player did, asking nobody else for anything.
//   dist/       the release: the running level alone, on a phone held upright
//   dist-app/   the same for a phone's store, with a make-believe shop and without one
//   dist-page/  the web page: the adventure as well
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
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

// What a player downloads before the title, packed as hosts send it. Raise a limit only for something players would miss.
for (const [folder, limit] of Object.entries({ dist: 1.5, 'dist-app': 1.5, 'dist-page': 4.5 })) {
  const size =
    readdirSync(join(ROOT, folder), { recursive: true })
      .map(f => join(ROOT, folder, f))
      .filter(f => statSync(f).isFile())
      .reduce((n, f) => n + gzipSync(readFileSync(f)).length, 0) / 1048576;
  console.log(`${folder} is a download of ${size.toFixed(2)} MB. The limit is ${limit} MB.`);
  if (size > limit) failed = true;
}
// People who only speak in the adventure. Its script has no business in the release.
for (const folder of ['dist', 'dist-app']) {
  const app = join(ROOT, folder, 'app', VERSION),
    text = readdirSync(app)
      .filter(f => f.endsWith('.js'))
      .map(f => readFileSync(join(app, f), 'utf8'))
      .join('\n'),
    found = ['Ambrose', 'Isolde', 'Through the door'].filter(w => text.includes(w));
  if (found.length) {
    failed = true;
    console.error(`${folder} holds the script of the adventure: ${found.join(', ')}`);
  }
}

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
    if (m.type() === 'error' || /^(no (prop|clip)|portrait|title scene|audio)\b/.test(m.text()))
      wrong.push(`console: ${m.text()}`);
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
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
/** The release inside another site's page and in a folder of it, as itch.io shows browser games */
async function framed(iphone) {
  const server = await serve(ROOT),
    context = await browser.newContext({ ...UPRIGHT, ...(iphone && { userAgent: IPHONE }) }),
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
    if ((await game.locator('.tlist > .titem').count()) !== 1) wrong.push('the title offers more than one way to play');
    if (iphone) {
      // an iPhone forgets what a framed game keeps, so there Play leaves the frame, and takes the settings along
      const home = game.url();
      await game.evaluate(() => localStorage.setItem('bellfall.settings.v1', '{"music":0.3}'));
      await game.locator('.trun').tap();
      await page.waitForURL(u => u.href.split('#')[0] === home, { timeout: 15_000 });
      await page.waitForFunction(() => window.G?.ready || window.G?.failed, null, { timeout: 90_000 });
      for (let t = 0; t < 60 && !(await page.evaluate(() => G.zone?.id === 'dash' && G.mode === 'field')); t++)
        await page.evaluate(() => G.sim(0.5));
      const now = await page.evaluate(() => ({
        zone: G.zone?.id,
        alone: window.top === window,
        address: location.href,
        settings: localStorage.getItem('bellfall.settings.v1'),
      }));
      if (now.zone !== 'dash' || !now.alone) wrong.push(`Play did not go on alone: ${JSON.stringify(now)}`);
      if (now.address !== home) wrong.push(`the address still holds what was brought: ${now.address}`);
      if (!/"music":0.3/.test(now.settings ?? '')) wrong.push(`the settings were lost on the way: ${now.settings}`);
      return;
    }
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
  } finally {
    await context.close();
    server.close();
    outer.close();
    const where = iphone ? "from another site's page on an iPhone" : "inside another site's page";
    if (wrong.length) {
      failed = true;
      console.error(`The release does not play ${where}:\n  ` + [...new Set(wrong)].join('\n  '));
    } else console.log(`The release plays ${where}.`);
  }
}
const chimes = page =>
  page.evaluate(() => {
    G.audio.play('glint');
    return !G.audio.dead;
  });

await packed('dist', UPRIGHT, 22, async ({ page, is, until, start }) => {
  const F = await fingers(page, UPRIGHT_NOTCH);
  await start('dev=1&zone=overworld');
  const words = await page.evaluate(() => document.querySelector('.title').textContent);
  is(!/New game|Continue|Controls/.test(words), `the title offers the adventure, which is not here: "${words}"`);
  await F.tap('.titem', 'Settings');
  const rows = await page.evaluate(() => document.querySelector('.stc').textContent);
  is(/Music/.test(rows) && !/Battle speed|Guiding light/.test(rows), 'Settings should hold only what the run uses');
  await F.tap('.stc .btn', 'Done');
  await until(`!document.querySelector('.stc')`);
  is(!/Kay Lousberg/.test(words), 'the art credit belongs in About, not on the title');
  await F.tap('.titem', 'About');
  is(
    await page.evaluate(() => /Kay Lousberg/.test(document.querySelector('.about').textContent)),
    'About names no artist',
  );
  is(
    await page.evaluate(() => /Toastwing Games/.test(document.querySelector('.about').textContent)),
    'About does not say who makes the game',
  );
  await F.tap('.about .btn', 'Copy my progress');
  const mine = await page.evaluate(() => document.querySelector('.atext').textContent);
  is(/Days played: 0/.test(mine) && /Furthest road: none yet/.test(mine), `progress before the first run: "${mine}"`);
  const where = await page.evaluate(() => document.querySelector('.about').textContent);
  is(/toastwing\.itch\.io/.test(where), 'About does not say where a report can go');
  await F.tap('.about .btn', 'Privacy');
  await page
    .waitForFunction(() => /collects nothing/.test(document.querySelector('.atext').textContent))
    .catch(() => is(false, 'About does not show the privacy policy'));
  await F.tap('.about .btn', 'Done');
  await until(`!document.querySelector('.about')`);
  await F.tap('.titem', 'Play');
  await until(`G.zone?.id === 'dash' && G.mode === 'field' && !G.flow.busy`);
  is(
    await page.evaluate(() => JSON.parse(localStorage.getItem('bellfall.days.v1'))?.days === 1),
    'the day was not counted',
  );
  await F.tapAt(200, 600);
  is(await page.evaluate(() => G.zone.run.state === 'running'), 'a tap did not start the run');
  await F.swipe(200, 600, 60, 8);
  is(await page.evaluate(() => G.zone.run.lane === 2), 'a swipe did not change lane');
  await page.evaluate(() => G.draw());
  is(await chimes(page), 'sound failed');
  await page
    .waitForFunction(() => G.audio.ctx?.state === 'running' && G.audio.play('jump').src, null, {
      timeout: 30_000,
      polling: 300,
    })
    .catch(() => is(false, 'after a tap the game still makes no sound'));
  // with nobody steering, and no lesson left to wait for, she soon catches up
  await page.evaluate(() => Object.assign(G.zone.run.learned, { side: true, jump: true, roll: true }));
  await until(`document.querySelector('.dcard .btn, .dpick')`);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('bellfall.dash.v1')));
  is(kept?.runs === 1, `the run was kept as ${JSON.stringify(kept)}`);
  is(await page.evaluate(() => !localStorage.getItem('bellfall.save.v1')), 'the run wrote an adventure save');
  // the shortcut to every road is for the web page, never for what is sold
  await page.evaluate(() => document.querySelector('.dpick')?.click());
  await page.evaluate(() => [...document.querySelectorAll('.dcard .btn')].find(b => b.textContent === 'Map').click());
  await until(`document.querySelector('.droad')`);
  is(
    await page.evaluate(() => !/for testing/.test(document.querySelector('.layer:last-child').textContent)),
    'the release offers to open every road',
  );
  await page.evaluate(() =>
    [...document.querySelectorAll('.layer:last-child .btn')].find(b => b.textContent === 'Back').click(),
  );
  // every road finds its art in the package
  for (const road of ['meadow', 'vault', 'storm', 'nest', 'pass']) {
    await page.evaluate(road => {
      const ends = { sunset: 3, meadow: 3, vault: 3, storm: 3, nest: 3 };
      localStorage.setItem('bellfall.dash.v1', JSON.stringify({ v: 1, runs: 9, road, ends }));
      document.querySelector('.dpick')?.click();
      G.flow.goto('dash').catch(e => console.error(e));
    }, road);
    await until(`G.zone?.way?.id === '${road}' && !G.flow.busy`);
    await page.evaluate(() => G.draw());
  }
  // the soft shadows are fetched only for computers that draw them
  const soft = () =>
    page.evaluate(() => performance.getEntriesByType('resource').some(r => /\/n8ao-[^/]*\.js$/.test(r.name)));
  is(!(await soft()), 'a phone fetched the soft shadows, which it never draws');
  await page.evaluate(async () => {
    G.gfx.setQuality('high');
    await G.gfx.whole();
    G.draw();
  });
  is((await soft()) && (await page.evaluate(() => !!G.gfx.post.ao)), 'a fast computer gets no soft shadows');
  await page.evaluate(() => G.gfx.setQuality('low'));
  // every creature and hat has its picture
  for (const [name, least] of Object.entries({ Creatures: 15, Wardrobe: 4 })) {
    await page.evaluate(
      name =>
        [...document.querySelectorAll('.dash button, .dhud button, #ui button')]
          .find(b => b.textContent.includes(name) || b.ariaLabel === name)
          .click(),
      name,
    );
    await until(`document.querySelector('.dcell')`);
    const blank = await page.evaluate(
      () =>
        [...document.querySelectorAll('.layer:last-child .dcell canvas')].map(c => c.width).filter(w => w < 50).length,
    );
    const all = await page.evaluate(() => document.querySelectorAll('.dcell canvas').length);
    is(all >= least && !blank, `${name}: ${blank} of ${all} pictures are blank`);
    await page.evaluate(() =>
      [...document.querySelectorAll('.layer:last-child .btn')].find(b => b.textContent === 'Back').click(),
    );
    await until(`!document.querySelector('.dcell')`);
  }
});

/** The store package. `till`: whether the app's wrapper managed to put its shop there */
const store =
  till =>
  async ({ page, is, until, start }) => {
    await page.addInitScript(till => {
      if (!localStorage.getItem('bellfall.dash.v1'))
        localStorage.setItem(
          'bellfall.dash.v1',
          JSON.stringify({ v: 1, runs: 9, road: 'meadow', ends: { sunset: 3, meadow: 3 } }),
        );
      if (!till) return;
      const T = (window.till = { has: false, next: 'cancelled' });
      window.bramShop = {
        price: async () => 'US$4.99',
        owned: async () => T.has,
        restore: async () => T.has,
        async buy() {
          if (T.next === 'bought') T.has = true;
          return T.next;
        },
      };
    }, till);
    await start('dev=1');
    await page.evaluate(() => document.querySelector('.titem.trun').click());
    await until(`G.zone?.way?.id === 'meadow' && G.mode === 'field' && !G.flow.busy`);
    const words = () => page.evaluate(() => document.querySelector('.confirm:not(.leaving) .offer')?.textContent ?? '');
    const ask = async () => {
      await page.evaluate(async () => {
        document.querySelector('.dmap').click();
        await G.sim(0.3);
        document.querySelector('.confirm:not(.leaving) .droad.vault').click();
      });
      await until(`document.querySelector('.confirm:not(.leaving) .offer')`, null, 10);
      await page.evaluate(() => G.sim(0.5));
    };
    const press = t =>
      page.evaluate(async t => {
        [...document.querySelectorAll('.confirm:not(.leaving) .offer .btn')]
          .find(b => b.textContent.includes(t))
          .click();
        await G.sim(0.5);
      }, t);
    const there = `G.zone.way.id === 'vault' && G.mode === 'field' && !G.flow.busy`;
    await ask();
    if (!till) {
      is(/could not be reached/.test(await words()), `with no shop the player should hear so: "${await words()}"`);
      await press('paid before');
      is(/could not be reached/.test(await words()), 'restoring without a shop should say so');
      await press('Not now');
      is(await page.evaluate(() => G.zone.way.id === 'meadow'), 'with no shop the paid roads opened');
      // somebody who paid on this phone before is not shut out by a broken shop
      await page.evaluate(() => localStorage.setItem('bellfall.owned.v1', '1'));
      await page.reload();
      await page.waitForFunction(() => window.G?.ready || window.G?.failed, null, { timeout: 90_000 });
      await until(`document.querySelector('.titem.trun')`);
      await page.evaluate(() => document.querySelector('.titem.trun').click());
      await until(`G.zone?.way?.id === 'meadow' && G.mode === 'field' && !G.flow.busy`);
      await page.evaluate(async () => {
        document.querySelector('.dmap').click();
        await G.sim(0.3);
        document.querySelector('.confirm:not(.leaving) .droad.vault').click();
      });
      await until(there);
      return;
    }
    is(/US\$4\.99/.test(await words()), `the offer shows no price: "${await words()}"`);
    await press('US$4.99');
    is(/Nothing was paid/.test(await words()), 'a cancelled payment should say so');
    await press('paid before');
    is(/No earlier payment/.test(await words()), 'an account without a payment should say so');
    await press('Not now');
    is(await page.evaluate(() => G.zone.way.id === 'meadow'), 'saying no should leave the player on their road');
    await ask();
    await page.evaluate(() => (window.till.has = true));
    await press('paid before');
    await until(there);
    is(await page.evaluate(() => localStorage.getItem('bellfall.owned.v1') === '1'), 'the payment was not kept');
  };
await packed('dist-app', UPRIGHT, 22, store(true));
await packed('dist-app', UPRIGHT, 22, store(false));

await packed('dist-page', { ...PHONE, hasTouch: false, isMobile: false }, 45, async ({ page, is, until, start }) => {
  await start('dev=1&zone=undercroft');
  await page.evaluate(() => [...document.querySelectorAll('.titem')][1].click());
  await until(`document.querySelector('.advc')`);
  await page.evaluate(() =>
    [...document.querySelectorAll('.advc .btn')].find(b => b.textContent === 'New game').click(),
  );
  await until(`document.querySelector('.intro')`);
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
await Promise.all([framed(), framed(true)]);
await browser.close();
if (failed) process.exit(1);
