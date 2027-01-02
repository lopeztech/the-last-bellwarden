// Plays the real game in headless Chromium. Any page error, console error, failed request or missing prop fails the run.
//   node tools/check/play.mjs            everything
//   node tools/check/play.mjs battle     only the checks whose name contains "battle"
//   node tools/check/play.mjs look "Sky Run"     those with "look", but without "Sky Run"
// The game clock is stepped by hand (G.sim), so results do not depend on how fast the machine draws.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { availableParallelism } from 'node:os';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import { VIEWS, LIGHT_VIEWS, LIGHT_BUDGET, ARENAS, photograph, judge } from './look.mjs';
import { STORY } from './story.mjs';
import { PHONE, UPRIGHT, UPRIGHT_NOTCH, fingers, awkward } from './phone.mjs';
import { VERSION } from '../../src/version.js';
import { ENCOUNTERS } from '../../src/data/encounters.js';

const only = process.argv[2] ?? '',
  but = process.argv[3],
  OUT = 'check-results';
const LIMIT = 240_000; // real milliseconds one check may take
mkdirSync(OUT, { recursive: true });

// The art comes from the packed page, so a prop or an animation that the packer wrongly left out is missed here.
const PACKED = resolve('dist-page/app', VERSION, 'art');
if (!existsSync(PACKED)) throw new Error('Run "node tools/build.mjs --page" first.');
const server = await serve(undefined, { art: PACKED });
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const checks = [],
  results = [];
const check = (name, run, device = { viewport: { width: 960, height: 540 } }) => {
  if (name.includes(only) && !(but && name.includes(but))) checks.push({ name, run, device });
};

async function perform({ name, run, device }) {
  const context = await browser.newContext(device);
  const page = await context.newPage(),
    started = Date.now(),
    errors = [],
    note = m => errors.push(page.doing ? `${page.doing}: ${m}` : m);
  // The game must need nothing from anywhere else.
  await page.route(
    u => !u.href.startsWith(server.url) && /^https?:/.test(u.protocol),
    r => r.abort(),
  );
  page.on('pageerror', e => note(`page error: ${e.message}\n${e.stack ?? ''}`));
  page.on('console', m => {
    if (m.location().url && !m.location().url.startsWith(server.url)) return;
    if (/broke for the check/.test(m.text())) return; // a fault the check itself made
    if (m.type() === 'error' || /^no (prop|clip)\b/.test(m.text())) note(`console: ${m.text()}`);
  });
  page.on('response', r => {
    if (r.status() >= 400) note(`${r.status()}: ${r.url()}`);
  });
  page.crashed = new Promise((_, no) => page.once('pageerror', () => no(new Error('the page broke'))));
  page.crashed.catch(() => {});
  await page.addInitScript({ path: new URL('./driver.mjs', import.meta.url).pathname });
  // The same dice every time, so a failure can be repeated.
  await page.addInitScript(() => {
    let s = 20261229;
    Math.random = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  // Take the clock away from the page before the first frame.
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

  let timer;
  try {
    await Promise.race([
      run(page),
      new Promise((_, no) => {
        timer = setTimeout(() => no(new Error(`took longer than ${LIMIT / 1000} s`)), LIMIT);
      }),
    ]);
  } catch (e) {
    note(e.message);
  }
  clearTimeout(timer);
  const seconds = ((Date.now() - started) / 1000).toFixed(1),
    ok = !errors.length;
  results.push({ name, ok, seconds });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${seconds} s)`);
  if (!ok) {
    const text = [...new Set(errors)].slice(0, 12).join('\n').slice(0, 6000);
    console.error(text.replace(/^/gm, '     '));
    const file = `${OUT}/${name.replace(/\W+/g, '-')}`;
    writeFileSync(`${file}.txt`, text);
    await page.screenshot({ path: `${file}.png`, timeout: 20_000 }).catch(() => {});
  }
  await context.close();
}

const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
const open = async (page, query = '', quality = 'low') => {
  await page.goto(`${server.url}?q=${quality}${query}`, { timeout: 120_000 }); // as long as the start below: a busy machine once missed the usual 30 s
  // A module that will not parse never sets G, so stop at the first page error too.
  await Promise.race([
    page.crashed,
    page.waitForFunction(() => window.G?.ready || window.G?.failed, null, { timeout: 120_000 }),
  ]);
  const failed = await page.evaluate(() => G.failed?.message);
  assert(!failed, `the game did not start: ${failed}`);
};
/** Steps the clock until the condition holds, pressing `press` twice a second if given */
const simUntil = (page, condition, { press, limit = 60, what }) =>
  page.evaluate(
    async ({ condition, press, limit, what }) => {
      const done = new Function(`return ${condition}`);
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
    { condition: String(condition), press, limit, what },
  );
const sim = (page, seconds) => page.evaluate(s => G.sim(s), seconds);
const draw = page =>
  page.evaluate(() => {
    G.draw();
    const gl = G.gfx.renderer?.getContext?.() ?? G.renderer.getContext();
    const e = gl.getError();
    if (e) throw new Error(`WebGL error ${e} while drawing`);
  });
const intoZone = async (page, zone, quality) => {
  await open(page, `&dev=1&zone=${zone}`, quality);
  await simUntil(page, `G.mode === 'field' && !G.flow.busy`, { what: `the ${zone} to load` });
};

/** Opens the adventure's own menu from the title, and presses `label` there if it is given */
const adventure = async (page, label) => {
  await page.evaluate(() =>
    [...document.querySelectorAll('.titem')].find(b => b.textContent.includes('Adventure')).click(),
  );
  await simUntil(page, `document.querySelector('.advc')`, { what: "the adventure's menu" });
  if (label)
    await page.evaluate(
      l => [...document.querySelectorAll('.advc .btn')].find(b => b.textContent.startsWith(l)).click(),
      label,
    );
};

check('new game, walk, jump, save and continue', async page => {
  await open(page);
  await simUntil(page, `G.ui.layers.length && document.querySelector('.titem')`, { what: 'the title menu' });
  await draw(page);
  await adventure(page, 'New game');
  await simUntil(page, `document.querySelector('.intro')`, { press: 'confirm', what: 'the opening story' });
  await simUntil(page, `G.zone && !document.querySelector('.intro:not(.leaving)')`, {
    press: 'cancel',
    what: 'the island to load',
  });
  // The scene starts a moment after the island is ready, so wait for it to have begun as well.
  await simUntil(page, `G.state.flags.opened_eyes && G.mode === 'field' && !G.flow.busy && !G.ui.layers.length`, {
    press: 'confirm',
    limit: 240,
    what: 'the opening scene to finish',
  });
  await sim(page, 1);
  const move = await page.evaluate(async () => {
    const p = () => G.player.body.position,
      start = p().clone();
    // some directions face a wall, so any one of them may count
    let walked = 0;
    for (const d of ['up', 'left', 'down', 'right']) {
      const a = p().clone();
      G.input.press(d, 'check');
      await G.sim(1);
      G.input.release(d, 'check');
      await G.sim(0.3);
      walked = Math.max(walked, a.distanceTo(p()));
    }
    const y = p().y;
    let top = y;
    G.input.press('jump', 'check');
    for (let i = 0; i < 12; i++) {
      await G.sim(1 / 15);
      top = Math.max(top, p().y);
    }
    G.input.release('jump', 'check');
    await G.sim(1.5);
    return { walked, jumped: top - y, start: start.toArray() };
  });
  assert(move.walked > 2, `one second of walking moved Leo ${move.walked.toFixed(2)} units`);
  assert(move.jumped > 1, `a jump rose ${move.jumped.toFixed(2)} units`);
  await draw(page);
  await page.evaluate(async () => {
    const s = await import('./src/data/state.js');
    s.addGlints(123);
    s.save(true);
  });
  const before = await page.evaluate(() => G.state.glints);
  await open(page);
  await simUntil(page, `document.querySelector('.titem')`, { what: 'the title menu after a reload' });
  await adventure(page, 'Continue');
  await simUntil(page, `G.mode === 'field' && !G.flow.busy`, { press: 'confirm', what: 'Continue to load the save' });
  const after = await page.evaluate(() => G.state.glints);
  assert(after === before, `saved ${before} glints but loaded ${after}`);
});

check('story from the first morning to the ending', async page => {
  await open(page);
  await simUntil(page, `document.querySelector('.titem')`, { what: 'the title menu' });
  await adventure(page, 'New game');
  await simUntil(page, `document.querySelector('.intro')`, { press: 'confirm', what: 'the opening story' });
  await simUntil(page, `G.zone`, { press: 'cancel', what: 'the island' });
  await page.evaluate(async () => {
    G.state.settings.textSpeed = 9;
    G.state.settings.battleSpeed = 2;
    await D.settle('the opening scene to finish');
  });
  for (const [name, step] of STORY) {
    page.doing = name;
    const t = Date.now();
    await page.evaluate(step);
    if (process.env.VERBOSE) console.log(`       ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
  }
  page.doing = 'lighting the nest';
  await page.evaluate(async () => {
    const e = D.entity('ring_bell');
    await D.put(e.pos.x, e.pos.y + 0.2, e.pos.z + 1);
    D.tap('interact');
    await G.sim(0.3);
    await D.until(() => G.mode === 'ending', 'the ending to begin', 240);
  });
  // the game goes back to its title when the credits end
  const home = page.waitForEvent('load', { timeout: 120_000 }).then(() => true);
  const credits = page
    .evaluate(() => D.until(() => false, 'the credits to end', 240))
    .catch(e => {
      if (!/navigat|destroyed|closed/i.test(e.message)) throw e;
    });
  await Promise.race([home, credits.then(() => home)]);
  await page.waitForFunction(() => window.G?.ready, null, { timeout: 60_000 });
  const s = await page.evaluate(async () => (await import('/src/data/state.js')).load());
  assert(s?.flags.finished, 'the finished game was not saved');
});

// A new player who knows nothing and does only what the game says: watches the story, reads the goal, follows the lights.
check(
  'story start: one clear goal, and a trail of light that leads to it',
  async page => {
    await open(page);
    await simUntil(page, `document.querySelector('.titem')`, { what: 'the title menu' });
    await adventure(page, 'New game');
    await simUntil(page, `document.querySelector('.intro')`, { press: 'confirm', what: 'the opening story' });
    assert(await page.evaluate(() => G.zone?.id === 'overworld'), 'the opening story should be told in the game world');
    await page.evaluate(() => {
      G.state.settings.textSpeed = 9;
    });
    page.doing = 'watching the egg fall, hatch and be missed';
    const seen = await page.evaluate(async () => {
      const was = { egg: false, mother: Infinity };
      for (let i = 0; i < 400 && document.querySelector('.intro:not(.done)'); i++) {
        await G.sim(0.1);
        const P = G.player.position;
        G.zone.root.traverse(o => (was.egg ||= o.visible && o.name === 'egg' && o.position.distanceTo(P) < 3));
        was.mother = Math.min(was.mother, G.zone.nest.mother.root.position.distanceTo(P));
      }
      return was;
    });
    assert(seen.egg, 'Leo should catch the egg');
    assert(seen.mother < 18, `the mother should come right up to Leo, not stay ${seen.mother.toFixed(0)} m away`);
    await simUntil(page, `G.state.flags.opened_eyes && D.calm()`, { press: 'confirm', limit: 120, what: 'the story' });
    const rider = await page.evaluate(() => {
      const T = G.player.toast.root;
      return T?.visible && T.position.clone().sub(G.player.position).toArray();
    });
    assert(
      rider && rider[1] > 1.2 && Math.hypot(rider[0], rider[2]) < 0.8,
      `Toast should ride on the helmet (${JSON.stringify(rider)})`,
    );
    /** What the screen says now, once the goal has been told */
    const told = async goal => {
      await simUntil(page, `document.querySelector('.gcard.go')`, {
        limit: 12,
        what: `the goal "${goal}" to be shown`,
      });
      await sim(page, 1.5);
      const t = await page.evaluate(() => ({
        card: document.querySelector('.gcard b').textContent,
        corner: document.querySelector('.otx').textContent,
        mark: +getComputedStyle(document.querySelector('.hmark')).opacity,
        lights: G.zone.guide.amount,
      }));
      assert(t.card.includes(goal) && t.corner.includes(goal), `the goal should be "${goal}", not "${t.card}"`);
      assert(t.lights > 0.5, 'no lights lead to the goal');
    };
    /** Walks where the lights go until something happens */
    const follow = (what, until) =>
      page.evaluate(
        async ({ what, until }) => {
          const done = new Function(`return ${until}`);
          for (let leg = 0; leg < 60 && !done(); leg++) {
            const p = G.player.position,
              way = G.zone.guide.way.slice(1),
              next = way.find(q => Math.hypot(q.x - p.x, q.z - p.z) > 1.2) ?? way.at(-1);
            for (let t = 0; t < 4 && !done(); t += 1 / 15) {
              const dx = next.x - p.x,
                dz = next.z - p.z;
              if (Math.hypot(dx, dz) < 0.8) break;
              D.aim(dx, dz);
              G.input.press('up', 'check');
              await G.sim(1 / 15);
            }
            G.input.release('up', 'check');
            await G.sim(0.45); // the way is worked out afresh
          }
          const p = G.player.position;
          if (!done())
            throw new Error(
              `the lights do not lead to ${what} (stopped at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}; the way: ${G.zone.guide.way.map(q => q.x.toFixed(1) + ',' + q.z.toFixed(1)).join(' ')})`,
            );
        },
        { what, until },
      );
    page.doing = 'finding Maren';
    await told('Find Elder Maren');
    await follow('Elder Maren', `G.player.focusE?.id === 'maren'`);
    await page.evaluate(async () => {
      D.tap('interact');
      await G.sim(0.3);
      await D.settle('Maren and Odile to finish');
    });
    page.doing = 'leaving the village';
    await told('village gate');
    await follow('the gate', `G.mode !== 'field' || G.state.flags.t_gate_talk`);
    await page.evaluate(() => D.settle('the first fight'));
    page.doing = 'after the first fight';
    await told('Skystair');
    const minutes = await page.evaluate(() => G.state.playtime / 60);
    assert(minutes < 4, `the first fight should be won within four minutes of play, not ${minutes.toFixed(1)}`);
  },
  PHONE,
);

check('story dragons: she dives and always misses, Toast grows, and she comes home', async page => {
  await intoZone(page, 'overworld', 'meadow_cross');
  const r = await page.evaluate(async () => {
    const S = G.state,
      R = G.zone.nest,
      P = G.player,
      hp = () => S.party.reduce((n, m) => n + m.hp, 0),
      out = {};
    S.flags.opened_eyes = S.flags.gate_cleared = true;
    S.quest = 'skystair';
    await G.sim(0.5);
    out.small = P.toast.size;
    const before = hp(),
      burst = G.vfx.burst.bind(G.vfx);
    let near = Infinity;
    out.fires = 0;
    G.vfx.burst = (n, at, o) => {
      if (n === 'ember') {
        out.fires++;
        near = Math.min(near, Math.hypot(at.x - P.position.x, at.z - P.position.z));
      }
      return burst(n, at, o);
    };
    R.next = 0;
    let close = Infinity;
    for (let i = 0; i < 70; i++) {
      await G.sim(0.1);
      close = Math.min(close, R.mother.root.position.distanceTo(P.position));
    }
    G.vfx.burst = burst;
    Object.assign(out, { near, close, hurt: before - hp(), still: !!R.dive });
    S.flags.shard_sky = true;
    await G.sim(1);
    out.half = P.toast.size;
    S.flags.shard_deep = true;
    await G.sim(1);
    out.full = P.toast.size;
    const t = P.toast.root.position;
    out.gap = Math.hypot(t.x - P.position.x, t.z - P.position.z);
    out.cold = R.nest.fire.level;
    S.flags.finished = true;
    await G.sim(3);
    out.home = R.mother.root.position.distanceTo(R.pos);
    out.warm = R.nest.fire.level;
    return out;
  });
  assert(r.close < 20, `she should come close when she dives (${r.close.toFixed(0)} m)`);
  assert(
    r.fires >= 3 && r.near > 3,
    `her fire should land near Leo but never on him (${r.fires}, ${r.near.toFixed(1)} m)`,
  );
  assert(r.hurt === 0 && !r.still, 'a dive should hurt nobody, and end');
  assert(
    r.small === 0 && r.half === 0.5 && r.full === 1,
    `Toast should grow with each ember (${r.small}, ${r.half}, ${r.full})`,
  );
  assert(r.gap < 3, `Toast should stay beside Leo (${r.gap.toFixed(1)} m)`);
  assert(r.cold < 0.1 && r.warm > 0.8 && r.home < 4, 'at the end the nest should be lit, with her in it');
});

check(
  'story talk can be skipped with one tap, and nothing it gives is lost',
  async page => {
    await intoZone(page, 'overworld');
    const r = await page.evaluate(async () => {
      let taps = 0;
      const pass = async until => {
        for (let t = 0; t < 40 && !until(); t += 0.2) {
          const b = document.querySelector('.dialogue:not([hidden]) .dskip:not([hidden])');
          if (b && G.mode !== 'field' && !G.ui.dlg.skip) {
            b.click();
            taps++;
          } else if (!G.ui.dlg.active && G.mode !== 'field') D.tap('confirm'); // the card that says Odile has joined
          await G.sim(0.2);
        }
      };
      const { talkTo } = await import('/src/data/story.js');
      talkTo('maren');
      await G.sim(0.5);
      await pass(() => G.state.quest === 'gate' && G.mode === 'field');
      const met = { taps, quest: G.state.quest, odile: !!G.state.flags.odile_joined, mode: G.mode };
      // a choice is never passed over
      G.state.flags.t_isolde_gate = true;
      talkTo('isolde');
      await G.sim(0.4);
      document.querySelector('.dskip:not([hidden])')?.click();
      await G.sim(2);
      met.choices = document.querySelectorAll('.dchoices .cbtn').length;
      met.button = !document.querySelector('.dskip').hidden;
      return met;
    });
    assert(
      r.quest === 'gate' && r.mode === 'field' && r.odile,
      `skipping lost part of the story: ${JSON.stringify(r)}`,
    );
    assert(r.taps <= 3, `one scene took ${r.taps} taps to skip`);
    assert(r.choices === 2 && !r.button, 'a choice was passed over, or can be');
  },
  PHONE,
);

check('explore every door in the village and get an answer', async page => {
  await intoZone(page, 'overworld');
  const silent = await page.evaluate(async () => {
    const bad = [];
    for (const [id] of G.zone.doors) {
      const e = D.entity('door_' + id);
      let heard = false;
      for (let i = 0; i < 12 && !heard; i++) {
        const a = (i * Math.PI) / 6;
        await D.put(e.pos.x + Math.sin(a) * 1.3, e.pos.y + 0.6, e.pos.z + Math.cos(a) * 1.3);
        await G.sim(0.3);
        if (G.player.focusE !== e) continue;
        D.tap('interact');
        await G.sim(0.4);
        heard = G.mode === 'dialogue' && document.querySelector('.dtext').textContent.length > 5;
        await D.settle();
      }
      if (!heard) bad.push(id);
    }
    return bad;
  });
  assert(!silent.length, `nobody answers at: ${silent}`);
});

check('story travel does not pile up memory', async page => {
  await intoZone(page, 'overworld');
  const visit = zone =>
    page.evaluate(async z => {
      G.flow.goto(z).catch(e => console.error(e));
      await G.sim(0.5);
      await D.settle(z);
      await G.sim(1);
      G.draw();
      const m = G.gfx.renderer.info.memory;
      return { geometries: m.geometries, textures: m.textures };
    }, zone);
  const round = async () => {
    await visit('undercroft');
    return visit('overworld');
  };
  await round();
  const first = await round();
  await round();
  const last = await round();
  if (process.env.VERBOSE) console.log('       ', first, last);
  for (const k of ['geometries', 'textures'])
    assert(
      last[k] <= first[k] * 1.1 + 5,
      `${k} grew from ${first[k]} to ${last[k]} over two trips to the Undercroft and back`,
    );
});

check('a save from the first release still loads', async page => {
  // The keys keep the game's first name on purpose. Renaming them would wipe every player's progress.
  await page.addInitScript(() =>
    localStorage.setItem(
      'bellfall.save.v1',
      JSON.stringify({
        v: 1,
        party: [],
        glints: 321,
        quest: 'undercroft',
        zone: 'overworld',
        spawn: 'village_start',
        flags: { marshal_defeated: true },
      }),
    ),
  );
  await open(page);
  const s = await page.evaluate(async () => (await import('./src/data/state.js')).load());
  assert(s?.glints === 321 && s.quest === 'undercroft', 'the old save was not read');
  assert(s.items && s.settings, 'the old save was not filled in with newer fields');
});

check('a save keeps its Graphics choice, and Auto suits the machine', async page => {
  // Pretend to be Chrome on a 2018 MacBook Air
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype,
      real = P.getParameter;
    P.getParameter = function (k) {
      return k === 0x9246
        ? 'ANGLE (Intel Inc., ANGLE Metal Renderer: Intel(R) UHD Graphics 617, Unspecified Version)'
        : real.call(this, k);
    };
  });
  const start = async settings => {
    await page.goto('about:blank');
    await page.goto(server.url);
    await page.evaluate(s => {
      localStorage.clear();
      if (s) localStorage.setItem('bellfall.settings.v1', JSON.stringify(s));
    }, settings);
    await page.goto(server.url);
    await page.waitForFunction(() => window.G?.ready || window.G?.failed, null, { timeout: 120_000 });
    return page.evaluate(() => `${G.gfx.picked}/${G.quality}`);
  };
  for (const [what, settings, want] of [
    ['a new player', null, 'auto/light'],
    ['an older save on the old default', { quality: 'high' }, 'auto/light'],
    ['an older save set to low', { quality: 'low' }, 'low/low'],
    ['a player who picked high', { quality: 'high', graphics: 'high' }, 'high/high'],
  ]) {
    const got = await start(settings);
    assert(got === want, `${what} got ${got}, expected ${want}`);
  }
  await start(null);
  assert(await page.evaluate(() => G.gfx.pacer.held), 'a 2018 MacBook Air should start at a steady 30 frames a second');
  await page.keyboard.press('0');
  assert(await page.evaluate(() => !!document.querySelector('.framemeter')), 'the 0 key should show the frame rate');
  await page.keyboard.press('0');
  // what Auto learnt has to outlive walking into another zone
  const kept = await page.evaluate(() => {
    G.ui.setSetting('graphics', 'auto');
    G.gfx.pacer.step = 2;
    G.gfx.resize();
    G.bus.emit('zone', 'overworld');
    return `${G.quality} at ${G.gfx.renderScale}`;
  });
  assert(kept === 'light at 0.76', `after a zone change Auto was ${kept}`);
});

check('a damaged save is replaced by the one before it, and New game keeps the old game', async page => {
  await page.addInitScript(() => {
    if (sessionStorage.seeded) return;
    sessionStorage.seeded = 1;
    const s = g =>
      JSON.stringify({ v: 1, party: [], glints: g, quest: 'undercroft', zone: 'overworld', spawn: 'village_start' });
    localStorage.setItem('bellfall.save.v1', '{"v":1,');
    localStorage.setItem('bellfall.save.v1.back', s(55));
  });
  await open(page);
  await simUntil(page, `document.querySelector('.titem')`, { what: 'the title menu' });
  const items = async () => {
    await adventure(page);
    return page.evaluate(() => [...document.querySelectorAll('.advc .btn')].map(e => e.innerText));
  };
  assert((await items())[0].startsWith('Continue'), 'the backup was not offered');
  await page.evaluate(async () => {
    const s = await import('/src/data/state.js');
    G.state = s.load();
    s.keepEarlier();
    G.state = s.newState();
    s.save(true);
  });
  await open(page);
  await simUntil(page, `document.querySelector('.titem')`, { what: 'the title menu' });
  assert(
    (await items()).some(t => t.startsWith('Earlier game')),
    'the earlier game was not offered',
  );
});

check('explore for all twelve echo feathers', async page => {
  for (const zone of ['overworld', 'undercroft']) {
    if (zone === 'overworld') await intoZone(page, zone);
    else {
      await page.evaluate(z => {
        G.flow.goto(z).catch(e => console.error(e));
      }, zone);
      await simUntil(page, `G.zone.id === 'undercroft' && G.mode === 'field' && !G.flow.busy`, {
        what: 'the Undercroft',
      });
    }
    await page.evaluate(async () => {
      const bad = [];
      for (const { id, pos } of G.zone.entities.list
        .filter(e => e.kind === 'feather')
        .map(e => ({ id: e.id, pos: e.pos.clone() }))) {
        await D.settle();
        G.player.teleport(new THREE.Vector3(pos.x, pos.y - 1, pos.z), 0);
        await G.sim(0.2);
        await D.settle();
        if (!D.opened(id)) bad.push(id);
      }
      if (bad.length) throw new Error(`could not pick up ${bad}`);
    });
  }
  const got = await page.evaluate(async () => {
    const { featherCount } = await import('/src/data/quests.js'),
      { talkTo } = await import('/src/data/story.js'),
      n = featherCount(),
      had = G.state.equipment.length;
    G.flow.goto('overworld').catch(e => console.error(e));
    await G.sim(0.5);
    await D.settle('the island');
    for (let i = 0; i < 4 && !G.state.flags.feathers_12; i++) {
      talkTo('wick').catch(e => console.error(e));
      await G.sim(0.2);
      await D.settle('Wick to finish');
    }
    return { n, paid: G.state.flags.feathers_12, gear: G.state.equipment.length - had };
  });
  assert(got.n === 12, `${got.n} of 12 feathers can be found`);
  assert(got.paid && got.gear === 1, 'Wick does not hand over the reward for twelve feathers');
});

check('explore the night watch and the prizes for strays', async page => {
  await intoZone(page, 'overworld');
  await page.evaluate(async () => {
    const [{ setFlag, setQuest }, { WATCHES }, { STRAY_IDS, keepStray }, story, quests] = await Promise.all(
      ['data/state', 'data/watches', 'data/strays', 'data/story', 'data/quests'].map(f => import(`/src/${f}.js`)),
    );
    setFlag('finished');
    setFlag('t_gruff_done');
    setQuest('done');
    window.watch = {
      WATCHES,
      goal: () => quests.objective().text,
      favour: id => quests.FAVOURS.find(f => f.id === id).step(),
      strays: n => {
        for (const id of STRAY_IDS.slice(0, n)) if (!G.state.strays.some(s => s.id === id)) keepStray(id, 3);
      },
      talk: who => {
        story.talkTo(who).catch(e => console.error(e));
        return G.sim(0.2);
      },
    };
  });
  page.doing = 'losing an hour';
  await page.evaluate(() => watch.talk('gruff'));
  await simUntil(page, `G.battle.active && G.battle.ui.top`, {
    press: 'confirm',
    limit: 120,
    what: 'the first hour to begin',
  });
  await page.evaluate(() => {
    const c = G.battle.combat;
    for (const h of c.heroes) h.hp = 1;
    for (const f of c.foes) f.str *= 50;
  });
  await simUntil(page, `!G.battle.active && G.mode === 'field' && !G.flow.busy`, {
    press: 'confirm',
    limit: 200,
    what: 'the party to lose and wake up',
  });
  assert(
    await page.evaluate(() => !G.state.flags.watch_1 && G.player.control && G.state.party.every(m => m.hp > 1)),
    'a lost hour should count for nothing and cost nothing',
  );
  for (const id of await page.evaluate(() => watch.WATCHES.map(w => w.id))) {
    page.doing = `standing ${id}`;
    const r = await page.evaluate(async id => {
      const w = watch.WATCHES.find(w => w.id === id),
        had = G.state.equipment.length,
        goal = watch.goal();
      await D.settle();
      await watch.talk('gruff');
      await D.until(() => G.state.flags[id] && D.calm(), 'the hour to be stood', 400);
      return { gear: G.state.equipment.length - had, want: w.prize.gear ? 1 : 0, goal };
    }, id);
    assert(r.gear === r.want, `${id} gave ${r.gear} pieces of gear instead of ${r.want}`);
    assert(/Gruff/.test(r.goal), 'the log should send the player to Gruff');
  }
  assert(
    await page.evaluate(() => watch.favour('watch').done && !/Gruff/.test(watch.goal())),
    'six hours stood should close the night watch in the log',
  );
  page.doing = 'standing an hour again';
  const again = await page.evaluate(async () => {
    const had = G.state.equipment.length,
      fights = G.state.stats.battles;
    await D.settle();
    await watch.talk('gruff');
    await D.until(() => G.state.stats.battles > fights && D.calm(), 'the hour to be stood again', 400);
    return G.state.equipment.length - had;
  });
  assert(again === 0, 'a prize should be given only once');
  page.doing = 'showing Pell the strays';
  for (const [n, gear, chimes] of [
    [3, 0, 0],
    [4, 0, 1],
    [8, 1, 0],
    [12, 1, 0],
  ]) {
    const r = await page.evaluate(async n => {
      watch.strays(n);
      const g = G.state.equipment.length,
        c = G.state.chimes.length;
      for (let i = 0; i < 2; i++) {
        await D.settle();
        await watch.talk('pell');
        await D.settle('Pell to finish');
      }
      return [G.state.equipment.length - g, G.state.chimes.length - c];
    }, n);
    assert(r[0] === gear && r[1] === chimes, `${n} strays earned ${r[0]} pieces of gear and ${r[1]} Chimes`);
  }
  assert(await page.evaluate(() => watch.favour('strays').done), 'all twelve strays should close the book in the log');
});

check('explore every talk with the speaker in view', async page => {
  await intoZone(page, 'overworld');
  await page.evaluate(async () => {
    const { setFlag, setQuest } = await import('/src/data/state.js');
    setFlag('met_maren');
    setQuest('skystair');
  });
  for (const id of ['maren', 'pell', 'isolde', 'gruff', 'wick']) {
    page.doing = `talking to ${id}`;
    const hidden = await page.evaluate(async id => {
      const e = D.entity(id),
        r = e.radius + 0.8,
        bad = [],
        tried = [],
        turned = [];
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        await D.put(e.pos.x + Math.sin(a) * r, e.pos.y + 0.3, e.pos.z + Math.cos(a) * r);
        if (G.player.focusE !== e) continue;
        tried.push(i);
        D.tap('interact');
        await G.sim(1.2);
        const cam = G.player.camera.position,
          face = e.pos.clone().setY(e.pos.y + 1.6 * (e.height / 2.2)),
          way = face.clone().sub(cam),
          hit = G.zone.physics.raycast(cam, way.clone().normalize(), way.length() - 0.3);
        if (hit) bad.push(i);
        const look = new THREE.Vector3(0, 0, 1).applyQuaternion(
            e.actor.head.getWorldQuaternion(new THREE.Quaternion()),
          ),
          off = Math.atan2(look.x, look.z) - e.actor.root.rotation.y;
        if (Math.cos(off) < 0.3) turned.push(i);
        await D.settle();
      }
      return { bad, turned, tried: tried.length };
    }, id);
    assert(hidden.tried >= 2, `${id} can hardly be talked to`);
    assert(!hidden.turned.length, `${id} turns their head away when Leo stands at side ${hidden.turned} of 8`);
    assert(!hidden.bad.length, `a wall hides ${id} when Leo stands at side ${hidden.bad} of 8`);
  }
});

check('explore the Tolling Road from the meadow to the finish', async page => {
  await intoZone(page, 'overworld');
  await page.evaluate(() => D.use('road_gate', () => G.zone.id === 'road', 'the gate to lead to the road'));
  const r = await page.evaluate(() => D.runRoad());
  assert(r.state === 'done', `the runner stopped ${r.d.toFixed(0)} units along the road, after ${r.falls} falls`);
  assert(r.falls <= 1, `a steady runner fell ${r.falls} times`);
  await simUntil(page, `document.querySelector('.runcard')`, { press: 'confirm', what: 'the result card' });
  const kept = await page.evaluate(() => ({ ...G.state.runs.road, haste: G.state.chimes.some(c => c.id === 'haste') }));
  assert(
    kept.runs === 1 && Math.abs(kept.time - r.time) < 0.2 && kept.haste,
    `the run was recorded as ${JSON.stringify(kept)}`,
  );
  await page.evaluate(async () => {
    document.querySelector('.runcard .btn:not(.main)').click();
    await D.until(() => G.zone.id === 'overworld' && D.calm(), 'the way back to the meadow');
  });
});

check('explore what happens when the runaway bell catches Leo', async page => {
  await intoZone(page, 'road');
  const r = await page.evaluate(async () => {
    await D.runRoad({ until: () => G.zone.run.awake });
    await D.until(() => G.zone.run.falls === 1 && D.calm(), 'the bell to catch Leo', 20);
    const back = G.zone.place.d,
      first = G.zone.bell.d;
    await G.sim(2.5);
    return { back, first, moved: G.zone.bell.d - first, chasing: G.zone.facing };
  });
  assert(Math.abs(r.back - 156) < 3, `Leo came back ${r.back.toFixed(0)} units along the road`);
  assert(r.first < r.back - 8 && r.moved > 3 && r.chasing, 'the bell does not start again behind him');
  page.doing = 'holding the stick through a fall';
  const sure = await page.evaluate(async () => {
    G.input.touch.move = { x: 0, y: 1 };
    await G.sim(0.2);
    G.player.rig.stick = { yaw: 1, x: 0, y: 1 }; // as it is just after the view has swung round
    G.zone.bell.d = G.zone.place.d - 6;
    await D.until(() => G.zone.run.falls === 2 && D.calm(), 'a second fall', 20);
    const kept = !!G.player.rig.stick;
    G.input.touch.move = null;
    await G.sim(0.3);
    return { kept, gone: !G.player.rig.stick };
  });
  assert(sure.kept && sure.gone, 'a thumb held through a fall should keep its direction, and lose it when lifted');
});

/** Lets the steady player of the plain tests run on until the condition holds */
/** A frame must stay round its card when what is in the card scrolls */
const framed = page =>
  page.evaluate(() => {
    for (const e of document.querySelectorAll('.layer:not(.leaving) .metal')) {
      if (!/auto|scroll/.test(getComputedStyle(e).overflowY)) continue;
      const own = getComputedStyle(e),
        apart = getComputedStyle(e, '::after');
      if (apart.content !== 'none' || !own.borderImageSource.includes('url') || !(parseFloat(own.borderTopWidth) > 0))
        throw new Error(`the frame of "${e.className}" would scroll away with what is in it`);
    }
  });
const runOn = (page, until, limit = 110) =>
  page.evaluate(
    async ([until, limit]) => {
      const { helm } = await import('/tools/test/dashbot.mjs'),
        done = new Function('R', `return ${until}`);
      for (let i = 0; i < limit * 30; i++) {
        const R = G.zone.run;
        if (done(R)) return;
        if (G.mode === 'field' && R.state === 'running') helm(R);
        await G.sim(1 / 30);
      }
      throw new Error(`waited ${limit} game seconds for ${until}; the run is ${G.zone.run.state} at ${G.zone.run.d}`);
    },
    [until, limit],
  );
const still = (page, name) =>
  page
    .evaluate(() => {
      G.draw();
      const c = document.createElement('canvas');
      c.id = 'still';
      c.width = G.canvas.width;
      c.height = G.canvas.height;
      c.getContext('2d').drawImage(G.canvas, 0, 0);
      c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
      G.canvas.after(c);
    })
    .then(() => page.screenshot({ path: `${OUT}/${name}.png` }))
    .then(() => page.evaluate(() => document.getElementById('still').remove()));
check(
  'explore the Sky Run on an upright iPhone with one thumb',
  async page => {
    const F = await fingers(page, UPRIGHT_NOTCH);
    const reach = what =>
      page.evaluate(what => {
        for (const e of document.querySelectorAll('.layer button, .dash.running .dpause')) {
          const r = e.getBoundingClientRect();
          if (r.left < 0 || r.right > innerWidth || r.top < 20 || r.bottom > innerHeight - 20 || r.height < 44)
            throw new Error(
              `${what}: "${e.textContent}" is hard to press at ${[r.x, r.y, r.width, r.height].map(Math.round)}`,
            );
        }
      }, what);
    // watched from the first frame, because the loading screen once asked for the phone to be turned
    await page.addInitScript(() => {
      window.turned = [];
      const watch = () => {
        const e = document.querySelector('.turnme');
        if (e && getComputedStyle(e).display !== 'none') window.turned.push(window.G?.mode ?? 'loading');
        requestAnimationFrame(watch);
      };
      watch();
    });
    const notTurned = async when => {
      const seen = await page.evaluate(() => [...new Set(window.turned)]);
      assert(!seen.length, `${when}, the game asked for the phone to be turned: ${seen}`);
    };
    await open(page, '', 'light');
    await simUntil(page, `document.querySelector('.titem')`, { what: 'the title menu' });
    await sim(page, 1);
    await notTurned('up to the title');
    await reach('the title');
    await still(page, 'run-title');
    const face = await page.evaluate(() => {
      let head = null;
      G.scene.updateMatrixWorld(true);
      G.scene.traverse(o => (head ??= o.isBone && o.name === 'head' ? o : null));
      const at = head.localToWorld(new THREE.Vector3(0, 0.5, 0)),
        front = head
          .localToWorld(new THREE.Vector3(0, 0.5, 1))
          .sub(at)
          .normalize(),
        toUs = G.camera.position.clone().sub(at).normalize(),
        p = at.clone().project(G.camera);
      return {
        x: ((p.x + 1) / 2) * innerWidth,
        y: ((1 - p.y) / 2) * innerHeight,
        facing: front.dot(toUs),
        menu: document.querySelector('.titem').getBoundingClientRect().top,
      };
    });
    assert(
      face.x > 50 && face.x < 350 && face.y > 200 && face.y < face.menu && face.facing > 0.5,
      `the title should show Leo's face, clear of the name and the menu: ${JSON.stringify(face)}`,
    );
    await F.tap('.titem', 'Play');
    await simUntil(page, `G.zone?.id === 'dash' && G.mode === 'field' && !G.flow.busy`, { what: 'the Sky Run' });
    await notTurned('on the way into the run');
    await sim(page, 1);
    await still(page, 'run-ready');
    assert(await page.evaluate(() => G.zone.run.state === 'ready'), 'the run should wait for a tap');
    assert(!/null|undefined/.test(await page.evaluate(() => G.ui.root.textContent)), 'the screen shows a word of code');
    await F.tapAt(200, 600);
    assert(await page.evaluate(() => G.zone.run.state === 'running'), 'a tap did not start the run');

    page.doing = 'swiping';
    const did = () => page.evaluate(() => [G.zone.run.lane, G.zone.run.h > 0, G.zone.run.roll > 0]);
    await F.swipe(200, 600, 60, 8);
    assert((await did())[0] === 2, 'a swipe to the right did not change lane');
    await F.swipe(200, 600, -60, 8);
    assert((await did())[0] === 1, 'a swipe to the left did not change lane');
    await F.swipe(200, 600, 60, 8);
    for (const far of [80, 200]) {
      await F.swipe(300, 600, -far, 8);
      assert((await did())[0] === 1, `a swipe of ${far} points should be one lane`);
      await F.swipe(100, 600, far, 8);
      assert((await did())[0] === 2, `a swipe of ${far} points should be one lane`);
    }
    await F.swipe(200, 600, -60, 8);
    assert(
      await page.evaluate(() => {
        const P = G.player;
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(P.camera.quaternion),
          a = P.position.clone();
        G.zone.run.act('right');
        return G.sim(0.3).then(() => P.position.clone().sub(a).dot(right) > 1);
      }),
      'a swipe to the right should move Leo to the right of the screen',
    );
    const lane = (await did())[0];
    await F.swipe(200, 600, -16, 2);
    assert(
      (await did()).join() === [lane - 1, false, false].join(),
      'a short flick to the left should be a step, not a jump',
    );
    await F.swipe(200, 600, 16, 2);
    await F.swipe(200, 600, 6, -60);
    assert((await did())[1], 'a swipe up did not jump');
    await sim(page, 0.8);
    await F.swipe(200, 600, 6, 60);
    assert((await did())[2], 'a swipe down did not slide');
    // it has to be seen: he goes down, and his legs show beside him and not behind his own helmet
    const pose = await page.evaluate(async () => {
      const P = G.player,
        R = G.zone.run,
        measure = () => {
          const at = n => P.char.root.getObjectByName(n).getWorldPosition(new THREE.Vector3()),
            head = at('head'),
            foot = at('footl'),
            sc = v => v.clone().project(P.camera);
          return { high: head.y - G.zone.way.at(R.d).y, apart: Math.abs(sc(head).x - sc(foot).x) * innerWidth * 0.5 };
        };
      R.roll = 0;
      await G.sim(0.5);
      const up = measure();
      R.act('roll');
      await G.sim(0.3);
      return { up, down: measure() };
    });
    await still(page, 'run-slide');
    assert(
      pose.down.high < pose.up.high * 0.75 && pose.down.apart > 25 && pose.up.apart < pose.down.apart / 2,
      `the slide should be plain to see: ${JSON.stringify(pose)}`,
    );

    page.doing = 'pausing';
    await F.tap('.dpause');
    const at = await page.evaluate(() => G.zone.run.d);
    await sim(page, 1);
    await reach('the pause card');
    const paused = await page.evaluate(() => [G.mode, G.zone.run.d, G.zone.run.state]);
    assert(paused[0] === 'menu' && paused[1] === at, `the run goes on while paused: from ${at} to ${paused}`);
    await F.tap('.dcard .btn', 'Keep running');
    assert(await page.evaluate(() => G.mode === 'field'), 'the run did not go on');
    await page.evaluate(() => dispatchEvent(new Event('blur'))); // a call comes in
    await sim(page, 0.3);
    assert(await page.evaluate(() => G.mode === 'menu'), 'an interruption should pause the run');
    await F.tap('.dcard .btn', 'Keep running');

    page.doing = 'running to the end';
    await runOn(page, `R.strays[0].state === 'running' && R.strays[0].d - R.d < 9`);
    await still(page, 'run-stray');
    await runOn(page, `R.d > 520`);
    await still(page, 'run-middle');
    await runOn(page, `R.state !== 'running'`);
    const end = await page.evaluate(() => ({ state: G.zone.run.state, caught: G.zone.run.caught.length }));
    assert(end.state === 'done' && end.caught === 3, `the run ended ${JSON.stringify(end)}`);
    await sim(page, 1.7);
    await still(page, 'run-finish');
    await simUntil(page, `document.querySelector('.dpick')`, { limit: 6, what: 'the choice of an upgrade' });
    await sim(page, 0.5);
    await reach('the result card');
    const picks = await page.evaluate(async () => {
      const all = [...document.querySelectorAll('.dpick')];
      await Promise.all(all.map(p => p.querySelector('img').decode()));
      return all.map(p => {
        const i = p.querySelector('img'),
          r = i.getBoundingClientRect();
        return { src: i.src, wide: r.width, high: r.height, pips: p.querySelectorAll('.dpips .next').length };
      });
    });
    assert(
      picks.length === 3 && new Set(picks.map(p => p.src)).size === 3,
      'each choice needs a picture of its own, so that nobody has to read to tell them apart',
    );
    assert(
      picks.every(p => p.wide >= 90 && p.high >= 70 && p.pips === 1),
      `the pictures are too small: ${JSON.stringify(picks.map(p => [p.wide, p.high, p.pips]))}`,
    );
    await still(page, 'run-card');
    await F.tap('.dpick');
    await reach('the result card after choosing');
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('bellfall.dash.v1')));
    assert(
      kept.runs === 1 && Object.keys(kept.strays).length === 3 && Object.values(kept.ranks).join() === '1',
      `the run was kept as ${JSON.stringify(kept)}`,
    );
    assert(
      await page.evaluate(() => !localStorage.getItem('bellfall.save.v1')),
      'the Sky Run must leave the adventure alone',
    );

    page.doing = 'running again and doing nothing';
    await F.tap('.dcard .btn', 'Run again');
    await sim(page, 1.5);
    await F.tapAt(200, 600);
    await simUntil(page, `G.zone.run.near > 0 && G.zone.run.behind < 4.5`, {
      limit: 60,
      what: 'a knock, and the dragon to come close',
    });
    await still(page, 'run-close');
    const seen = await page.evaluate(() => {
      const b = G.zone.mother.actor.headG.getWorldPosition(new THREE.Vector3()).project(G.player.camera);
      return Math.abs(b.x) < 1 && Math.abs(b.y) < 1;
    });
    assert(seen, 'the dragon at his heels should be in the picture');
    await simUntil(page, `G.zone.run.state === 'caught'`, { limit: 60, what: 'the second knock' });
    await sim(page, 0.3);
    await still(page, 'run-under');
    await simUntil(page, `document.querySelector('.dcard')`, { limit: 60, what: 'the dragon to catch Leo' });
    assert(await page.evaluate(() => G.zone.run.state === 'caught'), 'the dragon should have caught him');
    await sim(page, 0.5);
    await still(page, 'run-caught');
    page.doing = 'leaving';
    if (await page.evaluate(() => !!document.querySelector('.dpick'))) await F.tap('.dpick');
    const home = page.waitForEvent('load', { timeout: 60_000 });
    home.catch(() => {});
    await F.tap('.dcard .btn', 'Map');
    await sim(page, 0.5);
    await F.tap('.dback');
    await simUntil(page, `G.zone.run.state === 'ready' && G.mode === 'field'`, { what: 'the ready screen' });
    await F.tap('.dpack');
    await sim(page, 0.5);
    await F.tap('.dcard .btn', 'Title screen').catch(e => {
      if (!/navigat|destroyed|closed/i.test(e.message)) throw e;
    });
    await home;
  },
  UPRIGHT,
);
check(
  'explore the roads of the Sky Run: opening the morning meadow, and running it',
  async page => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('bellfall.dash.v1'))
        localStorage.setItem(
          'bellfall.dash.v1',
          JSON.stringify({ v: 1, runs: 4, finished: 0, learned: { side: true, jump: true, roll: true } }), // as 0.23.0 kept it
        );
    });
    await intoZone(page, 'dash', 'light');
    const F = await fingers(page, UPRIGHT_NOTCH);
    const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('bellfall.dash.v1')));
    const memory = () => page.evaluate(() => (G.draw(), G.gfx.renderer.info.memory.geometries));
    await sim(page, 1);
    assert(await page.evaluate(() => G.zone.way.id === 'sunset'), 'the first road should be the sunset bridge');

    page.doing = 'the ready screen';
    const offered = await page.evaluate(() =>
      [...document.querySelectorAll('.dopen button')].map(b => `${b.ariaLabel}${b.textContent}`),
    );
    assert(offered.join() === 'Map,Backpack', `there is one thing to do before a run, and not also ${offered}`);
    page.doing = 'a road that is still shut';
    await F.tap('.dmap');
    await sim(page, 0.4);
    assert(await page.evaluate(() => document.querySelector('.droad.meadow').disabled), 'the meadow should be shut');
    const world = await page.evaluate(() => {
      const mid = e => ((e = e.getBoundingClientRect()), { x: e.x + e.width / 2, y: e.y + e.height / 2 }),
        view = document.querySelector('.dview').getBoundingClientRect(),
        leo = mid(document.querySelector('.dleo canvas')),
        isle = mid(document.querySelector('.droad.sunset .disle'));
      return {
        isles: document.querySelectorAll('.droad').length,
        // the same picture as the game: drawn from its models, and there when the card opens
        picture: document.querySelector('img.dsky').naturalWidth,
        asleep: document.querySelectorAll('.dshade').length,
        names: [...document.querySelectorAll('.dplate')].map(e => e.getBoundingClientRect().toJSON()),
        gold: document.querySelectorAll('.dgold').length,
        near: Math.hypot(leo.x - isle.x, leo.y - isle.y),
        seen: leo.y > view.top && leo.y < view.bottom,
      };
    });
    assert(
      world.isles === 6 && world.gold === 0 && world.near < 90 && world.seen,
      `the world map should show Leo on the bridge, and no way on yet: ${JSON.stringify(world)}`,
    );
    assert(world.picture > 800 && world.asleep === 5, `the picture of the world: ${JSON.stringify(world)}`);
    // an island that is shut is darkened by its own outline, so nothing of it may be cut off by the edge of that picture
    const cut = await page.evaluate(async () => {
      const { SHAPES_PICTURE } = await import('/src/ui/worldpicture.js'),
        img = Object.assign(new Image(), { src: SHAPES_PICTURE });
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }),
        x = c.getContext('2d'),
        wide = img.width / 6,
        seen = (...at) => x.getImageData(...at).data.some((v, i) => i % 4 === 3 && v > 40);
      x.drawImage(img, 0, 0);
      return [0, 1, 2, 3, 4, 5].filter(
        i =>
          seen(Math.round(i * wide), 0, Math.floor(wide) - 1, 1) ||
          seen(Math.round(i * wide), 0, 1, img.height) ||
          seen(Math.round((i + 1) * wide) - 2, 0, 1, img.height),
      );
    });
    assert(!cut.length, `islands cut off in the outline: ${cut}`);
    for (const [i, a] of world.names.entries()) {
      assert(a.left >= 0 && a.right <= 402, `the name of island ${i + 1} is cut off`);
      for (const b of world.names.slice(i + 1))
        assert(
          a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top,
          `the name of island ${i + 1} lies over another`,
        );
    }
    await still(page, 'roads-world');
    await F.tap('.dback');
    assert(await page.evaluate(() => G.zone.run.state === 'ready'), 'looking at the map should not start the run');

    page.doing = 'opening the meadow';
    await F.tapAt(200, 300);
    await page.evaluate(() => (G.zone.run.d = 640));
    await runOn(page, `R.state !== 'running'`);
    await simUntil(page, `document.querySelector('.dcard')`, { limit: 8, what: 'the card' });
    await sim(page, 0.5);
    if (await page.evaluate(() => !!document.querySelector('.dpick'))) await F.tap('.dpick');
    await sim(page, 0.2);
    await still(page, 'roads-opened');
    await framed(page);
    // one large button leads on, and it can be seen without scrolling
    const ways = await page.evaluate(() =>
      [...document.querySelectorAll('.dresult .btn')].map(b => {
        const r = b.getBoundingClientRect();
        return { text: b.textContent, size: r.width * r.height, seen: r.top > 0 && r.bottom < innerHeight };
      }),
    );
    assert(
      ways[0].text === 'Next: Morning Meadow' &&
        ways.every(w => w.seen) &&
        ways.slice(1).every(w => w.size < ways[0].size / 2),
      `the way on should be plain: ${JSON.stringify(ways)}`,
    );
    await F.tap('.dcard .btn', 'Next: Morning Meadow');
    await sim(page, 0.5);
    await page.waitForTimeout(1500);
    await still(page, 'roads-map');
    // and he walks there by himself
    await simUntil(page, `G.zone?.way?.id === 'meadow' && G.mode === 'field' && !G.flow.busy`, { what: 'the meadow' });
    await sim(page, 1);
    await still(page, 'roads-meadow');
    assert((await kept()).road === 'meadow', 'the road picked was not kept');
    const first = await memory();

    page.doing = 'running through the meadow';
    await F.tapAt(200, 300);
    await simUntil(page, `G.zone.run.lesson === 'log'`, { limit: 20, what: 'the lesson on logs' });
    await sim(page, 1);
    await still(page, 'roads-log');
    await runOn(page, `R.state !== 'running'`);
    assert(await page.evaluate(() => G.zone.run.state === 'done'), 'the steady player should reach the end');
    await simUntil(page, `document.querySelector('.dcard')`, { limit: 8, what: 'the card' });
    await sim(page, 0.5);
    if (await page.evaluate(() => !!document.querySelector('.dpick'))) await F.tap('.dpick');
    const now = await kept();
    assert(now.ends.sunset === 1 && now.ends.meadow === 1, `the finishes were kept as ${JSON.stringify(now.ends)}`);
    assert(now.learned.log, 'the log lesson should be over');

    page.doing = 'going back and forth between the roads';
    const go = async id => {
      await page.evaluate(async () => {
        const b = document.querySelector('.dmap');
        if (!document.querySelector('.dcard')) b.click();
        else [...document.querySelectorAll('.dcard .btn')].find(x => x.textContent === 'Map').click();
        await G.sim(0.3);
      });
      await F.tap(`.droad.${id}`);
      await simUntil(page, `G.zone?.way?.id === '${id}' && G.mode === 'field' && !G.flow.busy`, { what: id });
      await sim(page, 0.5);
    };
    await go('sunset');
    await go('meadow');
    const last = await memory();
    assert(last <= first * 1.1 + 5, `geometries on the meadow: ${first}, and after coming back ${last}`);
  },
  UPRIGHT,
);
for (const [road, extra, title] of [
  ['vault', 'blade', 'the old vault'],
  ['storm', 'strike', 'the night storm'],
  ['nest', 'wave', 'the nest'],
  ['pass', 'ball', 'the high pass'],
])
  check(`explore ${title} of the Sky Run from end to end`, async page => {
    await page.addInitScript(
      road =>
        localStorage.setItem(
          'bellfall.dash.v1',
          JSON.stringify({
            v: 1,
            runs: 9,
            road,
            learned: { side: true, jump: true, roll: true },
            ends: { sunset: 3, meadow: 3, vault: 3, storm: 3, nest: road === 'pass' ? 3 : 0 },
          }),
        ),
      road,
    );
    await intoZone(page, 'dash');
    assert((await page.evaluate(() => G.zone.way.id)) === road, `this should be ${title}`);
    await page.evaluate(() => (G.zone.run.go(), G.zone.hud.go()));
    await simUntil(page, `G.zone.run.lesson === '${extra}'`, { limit: 20, what: 'the lesson of this road' });
    if (road === 'pass') {
      // where the road stops, Toast carries him, and he is in the middle of the picture all the way
      await runOn(page, `R.flying && R.h > 3.2`);
      const air = await page.evaluate(() => {
        const z = G.zone,
          p = G.player.position.clone();
        return {
          up: z.toast.root.position.y - p.y,
          road: z.way.solid(z.run.d),
          shade: z.mother.shade.visible,
          x: p.setY(p.y + 1).project(G.player.camera).x,
          y: p.y,
        };
      });
      assert(
        air.up > 1 && !air.road && !air.shade && Math.abs(air.x) < 0.8 && Math.abs(air.y) < 0.8,
        JSON.stringify(air),
      );
      await still(page, 'flight');
      page.doing = 'her dive, when nobody ducks';
      await page.evaluate(() => {
        // this layout has none, so one is put in place of what would come next
        const R = G.zone.run,
          row = R.rows.find(r => r.d > R.d + 60);
        R.learned.swoop = true;
        R.rows = R.rows.filter(r => r === row || Math.abs(r.d - row.d) > 30);
        Object.assign(row, { kinds: ['swoop', 'swoop', 'swoop'], mark: 'swoop', broken: [false, false, false] });
        G.zone.hurdles.lay(R.rows);
      });
      await runOn(page, `R.rows.some(r => r.kinds[1] === 'swoop' && r.d > R.d && r.d < R.d + 14)`);
      const dive = await page.evaluate(async () => {
        const R = G.zone.run,
          { root } = G.zone.mother,
          ray = new THREE.Raycaster(),
          v = new THREE.Vector3(),
          got = { hit: 0, hidden: 0 };
        R.hearts = 1;
        for (let i = 0; i < 45; i++) {
          await G.sim(1 / 30);
          got.hit = R.saves + R.knocks;
          root.updateMatrixWorld(true);
          let over = 0;
          for (const up of [0.5, 1.2, 1.9])
            for (const side of [-0.35, 0, 0.35]) {
              v.copy(G.player.position).add({ x: side, y: up, z: 0 });
              const far = v.sub(G.camera.position).length();
              ray.set(G.camera.position, v.normalize());
              ray.far = far - 0.3;
              over += ray.intersectObject(root).length > 0;
            }
          if (over > 4) got.hidden++;
        }
        Object.assign(R, { saves: 0, knocks: 0, near: 0, hearts: 0 });
        return got;
      });
      assert(dive.hit && !dive.hidden, `she should hit him without hiding him: ${JSON.stringify(dive)}`);
    }
    if (road === 'nest') {
      page.doing = "the Warden's fist";
      await runOn(page, `G.zone.mother.grasp?.down > 0.2`);
      const fist = await page.evaluate(() => {
        const { arm, grasp } = G.zone.mother,
          p = arm.position.clone().project(G.camera);
        return {
          seen: arm.visible,
          x: p.x,
          y: p.y,
          z: p.z,
          lane: grasp.row.kinds.indexOf('reach'),
          his: G.zone.run.lane,
        };
      });
      assert(
        fist.seen && Math.abs(fist.x) < 1 && Math.abs(fist.y) < 1 && fist.z < 1 && fist.lane !== fist.his,
        `his fist should be seen coming down beside Leo: ${JSON.stringify(fist)}`,
      );
      await still(page, 'fist');
      // whichever way he dodges, the arm must not come between him and whoever watches
      const dodges = await page.evaluate(async () => {
        const { helm } = await import('/tools/test/dashbot.mjs'),
          { arm } = G.zone.mother,
          R = G.zone.run,
          ray = new THREE.Raycaster(),
          v = new THREE.Vector3(),
          seen = { left: 0, right: 0, hit: 0, hidden: 0, gone: 0 };
        let row = null,
          turn = 0;
        while (R.state === 'running' && (!seen.left || !seen.right || !seen.hit || G.zone.mother.grasp)) {
          const now = G.zone.mother.grasp?.row;
          if (now && now !== row) {
            row = now;
            const side = [2, 0, 1][turn++ % 3]; // the last of the three stays where he is
            if (row.kinds[1] === 'reach' && (side === 1 || !row.kinds[side])) row.lane = side;
          }
          helm(R);
          await G.sim(1 / 30);
          seen.hit = R.knocks + R.saves;
          if (!G.player.char.root.visible) seen.gone++;
          if (!arm.visible) continue;
          if (row.kinds[1] === 'reach' && R.d > row.d && R.lane !== 1) seen[R.lane ? 'right' : 'left']++;
          arm.updateMatrixWorld(true);
          for (const up of [0.5, 1.2, 1.9]) {
            v.copy(G.player.position).y += up;
            const far = v.sub(G.camera.position).length();
            ray.set(G.camera.position, v.normalize());
            ray.far = far - 0.3;
            if (ray.intersectObject(arm).length) seen.hidden++;
          }
        }
        Object.assign(R, { knocks: 0, near: 0 }); // the rest is run as if nothing had happened
        return seen;
      });
      assert(
        dodges.left && dodges.right && dodges.hit && !dodges.hidden && !dodges.gone,
        `his arm should never hide Leo, whichever way he goes: ${JSON.stringify(dodges)}`,
      );
      // nor when he dodges and then steps straight back into the lane, a little sooner or later
      const back = await page.evaluate(async () => {
        const Z = G.zone,
          { arm } = Z.mother,
          R = Z.run,
          ray = new THREE.Raycaster(),
          v = new THREE.Vector3(),
          kept = R.rows,
          from = R.d,
          got = { fists: 0, hidden: 0, wall: 0, unseen: 0, when: '' };
        ray.camera = G.camera;
        for (const side of ['left', 'right'])
          for (const step of [-2, 0, 1.5, 3, 4.5, 6, 8, 10]) {
            const row = { d: from + 32, kinds: [null, null, null], lane: 1, mark: 'reach', len: 6.5, way: 1 };
            R.rows = [Object.assign(row, { broken: [false, false, false] })];
            Object.assign(R, { d: from, lane: 1, off: 0, safe: 0, hearts: 3, near: 0 });
            Z.mother.grasp = null;
            let out = false,
              again = false;
            for (let i = 0; i < 200 && R.d < row.d + 26; i++) {
              if (row.aimed && !out) out = R.act(side) || true;
              if (R.d > row.d + step && !again) again = R.act(side === 'left' ? 'right' : 'left') || true;
              const hurt = R.saves + R.knocks;
              await G.sim(1 / 30);
              if (R.saves + R.knocks > hurt && !arm.visible) got.unseen++; // an empty lane must not hurt him
              if (!arm.visible) continue;
              if (R.d > row.d) got.fists++;
              arm.updateMatrixWorld(true);
              let over = 0,
                wall = 0;
              for (const up of [0.5, 1.2, 1.9])
                for (const x of [-0.35, 0, 0.35]) {
                  v.copy(G.player.position).add({ x, y: up, z: 0 });
                  const far = v.sub(G.camera.position).length();
                  ray.set(G.camera.position, v.normalize());
                  ray.far = far - 0.3;
                  over += ray.intersectObject(arm).length > 0;
                }
              ray.far = Infinity;
              for (let x = -0.8; x < 1; x += 0.4)
                for (let y = -0.9; y < 1; y += 0.3) {
                  ray.setFromCamera({ x, y }, G.camera);
                  wall += ray.intersectObject(arm).length > 0;
                }
              if (over > 1) got.when += `${side} ${step}: ${over} at ${(R.d - row.d).toFixed(1)}; `;
              got.hidden += over > 1;
              got.wall = Math.max(got.wall, wall / 35);
            }
          }
        R.rows = kept.filter(r => r.d > R.d + 20);
        Object.assign(R, { knocks: 0, saves: 0, near: 0, safe: 0, hearts: 0 });
        return got;
      });
      assert(
        back.fists > 32 && !back.hidden && !back.unseen && back.wall < 0.35,
        `stepping back into his lane: ${JSON.stringify(back)}`,
      );
      // and after a knock the Warden is there to be seen, but never in front of Leo, wherever he goes
      const chased = await page.evaluate(async () => {
        const { root } = G.zone.mother,
          R = G.zone.run,
          ray = new THREE.Raycaster(),
          v = new THREE.Vector3(),
          got = { frames: 0, hidden: 0, seen: 0 };
        ray.camera = G.camera;
        for (let i = 0; i < 300 && R.state === 'running'; i++) {
          R.near = 2;
          R.hearts = 3; // for the gaps
          R.safe = 1; // he is to go through all three lanes, whatever stands there
          if (i % 40 === 0) R.act((i / 40) % 4 < 2 ? 'left' : 'right');
          await G.sim(1 / 30);
          root.updateMatrixWorld(true);
          got.frames++;
          let shown = false;
          root.traverse(o => {
            if (shown || !o.isMesh) return;
            o.getWorldPosition(v).project(G.camera);
            shown = v.z < 1 && Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.9;
          });
          got.seen += shown;
          for (const up of [0.5, 1.2, 1.9])
            for (const side of [-0.35, 0, 0.35]) {
              v.copy(G.player.position).add({ x: side, y: up, z: 0 });
              const far = v.sub(G.camera.position).length();
              ray.set(G.camera.position, v.normalize());
              ray.far = far - 0.3;
              if (ray.intersectObject(root).length) got.hidden++;
            }
        }
        Object.assign(R, { knocks: 0, saves: 0, near: 0, safe: 0, hearts: 0 });
        return got;
      });
      assert(
        chased.frames === 300 && !chased.hidden && chased.seen > 120,
        `the Warden at his heels: ${JSON.stringify(chased)}`,
      );
      page.doing = 'the camera at the last finish';
      await runOn(page, `R.d > 715`);
      const turn = await page.evaluate(async () => {
        const { helm } = await import('/tools/test/dashbot.mjs'),
          way = new THREE.Vector3(),
          was = G.camera.getWorldDirection(new THREE.Vector3()),
          worst = { turn: 0, bend: 0, side: 0 };
        let before = null;
        for (let i = 0; i < 215; i++) {
          if (G.zone.run.state === 'running') helm(G.zone.run);
          await G.sim(1 / 60, 60);
          const by = (G.camera.getWorldDirection(way).angleTo(was) * 180) / Math.PI;
          was.copy(way);
          worst.turn = Math.max(worst.turn, by);
          if (before !== null) worst.bend = Math.max(worst.bend, Math.abs(by - before));
          before = by;
          way.copy(G.player.position).y += 1.1;
          worst.side = Math.max(worst.side, Math.abs(way.project(G.camera).x));
        }
        return worst;
      });
      assert(turn.turn < 1.5 && turn.bend < 0.5 && turn.side < 0.75, `it should turn gently: ${JSON.stringify(turn)}`);
    }
    await runOn(page, `R.state !== 'running'`);
    const end = await page.evaluate(k => [G.zone.run.state, G.zone.run.knocks, !!G.zone.run.learned[k]].join(), extra);
    assert(end === 'done,0,true', `the run through ${title} ended ${end}`);
    if (road !== 'nest') return;
    // the end of the story: she lands, Toast goes to her, and only then comes the card
    const far = () =>
      page.evaluate(() => [
        G.zone.toast.root.position.distanceTo(G.zone.home.lap),
        G.zone.home.landed && G.zone.home.lit,
        !!document.querySelector('.dcard'),
      ]);
    assert((await far())[0] > 8, 'Toast should still be with Leo');
    await simUntil(page, `G.zone.home.lit`, { limit: 6, what: 'the nest to be lit' });
    const [gap, home, card] = await far();
    assert(gap < 0.1 && home && !card, `the ending: Toast ${gap} from her, home ${home}, card ${card}`);
    judge('dash-home', await photograph(page), OUT, LIGHT_BUDGET);
    await simUntil(page, `document.querySelector('.dcard h2')?.textContent === 'Home'`, {
      limit: 8,
      what: 'the last card',
    });
  });
check(
  'explore the album and the wardrobe of the Sky Run, and Toast growing up',
  async page => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('bellfall.dash.v1'))
        localStorage.setItem(
          'bellfall.dash.v1',
          JSON.stringify({
            v: 1,
            runs: 9,
            glints: 1000,
            growth: 0.9,
            learned: { side: true, jump: true, roll: true },
            ranks: { ear: 3, heart: 3 },
            strays: { murkling: 4, dawnwick: 1 },
            tries: { sunset: 9 },
            ends: { sunset: 3 },
          }),
        );
    });
    const F = await fingers(page, UPRIGHT_NOTCH);
    await intoZone(page, 'dash', 'light');
    const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('bellfall.dash.v1')));
    const reach = what =>
      page.evaluate(what => {
        for (const e of document.querySelectorAll('.layer:not(.leaving) button')) {
          if (e.closest('.dview')) continue; // the islands are scrolled to
          const r = e.getBoundingClientRect();
          const aside = e.closest('.dshelf'); // a shelf slides sideways
          if (
            (!aside && (r.left < 0 || r.right > innerWidth)) ||
            r.top < 20 ||
            r.bottom > innerHeight - 20 ||
            r.height < 44
          )
            throw new Error(`${what}: "${e.ariaLabel || e.textContent}" is hard to press`);
        }
      }, what);
    page.doing = 'the album';
    await F.tap('.dpack');
    await sim(page, 0.5);
    await page.waitForTimeout(400); // the card grows to its size by the clock
    await reach('the backpack');
    await still(page, 'run-backpack');
    await F.tap('.dalbum');
    await sim(page, 0.5);
    await reach('the album');
    const album = await page.evaluate(() => [
      document.querySelectorAll('.dcell').length,
      document.querySelectorAll('.dcell.unmet').length,
    ]);
    assert(album.join() === '15,13', `the album shows ${album}`);
    await still(page, 'run-album');
    await page.evaluate(() => document.querySelector('.dcell.unmet').click());
    assert(
      /Seen on/.test(await page.evaluate(() => document.querySelector('.dabout').textContent)),
      'no hint of where',
    );
    await F.tap('.dcard .btn', 'Back');

    page.doing = 'the wardrobe';
    await sim(page, 0.5);
    await F.tap('.dwardrobe');
    await sim(page, 0.5);
    await reach('the wardrobe');
    const clear = await page.evaluate(() => {
      const card = document.querySelector('.layer:not(.leaving) .dcard').getBoundingClientRect(),
        head = G.zone.toast.root.position.clone().project(G.camera);
      return card.top - ((1 - head.y) / 2) * innerHeight;
    });
    assert(clear > 0, `the card should not hide Toast, who is trying things on: ${clear}`);
    const pick = name =>
      page.evaluate(name => [...document.querySelectorAll('.dcell')].find(b => b.ariaLabel === name).click(), name);
    const looks = () =>
      page.evaluate(() => {
        const { Knight_Cape: cape, Knight_Body: body } = G.player.char.parts;
        return [cape.material !== body.material, !!G.zone.toast.actor._hat].join();
      });
    await pick('Crown');
    assert(
      /1500 more/.test(await page.evaluate(() => document.querySelector('.dcard').textContent)),
      'a crown should be too dear',
    );
    await pick('Night cape');
    assert((await looks()) === 'true,false', `trying on a cape gave ${await looks()}`);
    assert(!(await kept()).spent, 'trying on should cost nothing');
    await pick('Flower ring');
    assert((await looks()) === 'false,true', `trying on a hat gave ${await looks()}`);
    await page.evaluate(() => G.draw()); // a new hat may take a frame to get ready
    await still(page, 'run-wardrobe');
    await F.tap('.dcard .btn', 'Buy for 300');
    assert((await kept()).spent === 300, 'the hat was not paid for');
    await pick('Sea cape');
    await F.tap('.dcard .btn', 'Back');
    await sim(page, 0.5);
    await F.tap('.dcard .btn', 'Back');
    await sim(page, 0.3);
    assert((await looks()) === 'false,true', 'what was not bought should come off again');

    page.doing = 'a run, and growing up';
    const before = await page.evaluate(() => G.zone.toast.actor.growth);
    await page.evaluate(() => (G.zone.run.go(), G.zone.hud.go()));
    await runOn(page, `R.state !== 'running'`);
    await simUntil(page, `document.querySelector('.dpick')`, { limit: 8, what: 'the choice of an upgrade' });
    await sim(page, 0.5);
    assert(
      /Friend/.test(await page.evaluate(() => document.querySelector('.dpals').textContent)),
      'the fifth murkling should be a friend',
    );
    const stars = await page.evaluate(() => [
      document.querySelectorAll('.dstars .won').length,
      document.querySelector('.dgot').textContent,
      G.zone.run.glints,
      G.zone.run.there,
      document.querySelector('.dall').textContent,
    ]);
    assert(
      stars[0] === 3 && stars[1].startsWith(`${stars[2]}/${stars[3]}`) && /Stage mastered.*Sunset hat/.test(stars[4]),
      `three stars, the count and the hat should be shown: ${stars}`,
    );
    await F.tap('.dpick');
    assert(
      /is a Fledgling now/.test(await page.evaluate(() => document.querySelector('.dresult').textContent)),
      'a seventh step should make him a fledgling',
    );
    await reach('the card on which he grew up');
    await still(page, 'run-grown');
    assert((await page.evaluate(() => G.zone.toast.actor.growth)) > before, 'he should be bigger');
    assert(
      await page.evaluate(() => {
        const s = G.zone.kept;
        return s.medals.sunset === 7 && s.worn.hat === 'flowers';
      }),
      'what was won is kept, and he goes on wearing what was chosen for him',
    );

    page.doing = 'opening every road, which only the page offers';
    await F.tap('.dcard .btn', 'Map');
    await sim(page, 0.5);
    assert(
      (await page.evaluate(() => document.querySelectorAll('.droad.sunset .won').length)) === 3,
      'stars on the map',
    );
    await reach('the map');
    await F.tap('.dcard .btn', 'Open them all');
    await sim(page, 0.5);
    await page.evaluate(() =>
      document.querySelector('.layer:not(.leaving) .droad.nest').scrollIntoView({ block: 'center' }),
    );
    await F.tap('.droad.nest');
    await simUntil(page, `G.zone?.way?.id === 'nest' && !G.flow.busy`, { what: 'the nest' });
    assert((await looks()) === 'false,true', 'the hat should go with him');
    await page.reload();
    const s = await kept();
    assert(s.road === 'nest' && s.worn.hat === 'flowers' && s.all === 1, `kept as ${JSON.stringify(s)}`);
  },
  UPRIGHT,
);
check(
  "explore the Long Run and Today's Road of the Sky Run",
  async page => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('bellfall.dash.v1'))
        localStorage.setItem(
          'bellfall.dash.v1',
          JSON.stringify({
            v: 1,
            runs: 9,
            learned: Object.fromEntries(['side', 'jump', 'roll', 'log', 'blade', 'strike', 'wave'].map(k => [k, true])),
            ranks: { heart: 1 },
            tries: { sunset: 5, meadow: 4 },
            ends: { sunset: 3, meadow: 3 },
          }),
        );
    });
    const F = await fingers(page, UPRIGHT_NOTCH);
    await intoZone(page, 'dash', 'light');
    const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('bellfall.dash.v1'))),
      words = q => page.evaluate(q => document.querySelector(q)?.textContent, q),
      go = async q => {
        await F.tap('.dmap');
        await sim(page, 0.5);
        const low = await page.evaluate(
          () =>
            [...document.querySelectorAll('.dextra')].filter(e => {
              const r = e.getBoundingClientRect();
              return r.height < 44 || r.bottom > innerHeight - 20;
            }).length,
        );
        assert(!low, 'both extra runs should be in reach on the map');
        await page.waitForTimeout(400); // the card fades in by the clock
        await still(page, `extra-map-${q}`);
        await F.tap('.dextra', q);
        await simUntil(page, `G.zone?.run?.course.kind && !G.flow.busy && G.mode === 'field'`, { what: q });
      };
    page.doing = 'the Long Run';
    await go('The Long Run');
    const first = await page.evaluate(() => G.zone.way.id);
    assert((await words('.dopen h2')) === 'The Long Run', 'the Long Run should say what it is');
    await F.tapAt(200, 600);
    await runOn(page, `R.passed`);
    await simUntil(page, `G.zone.run.before > 0 && !G.flow.busy`, { limit: 10, what: 'the second stretch' });
    await sim(page, 1.5);
    await still(page, 'extra-second');
    const now = await page.evaluate(() => {
      const R = G.zone.run;
      return {
        road: G.zone.way.id,
        state: R.state,
        total: R.total,
        speed: R.speed,
        knocks: R.knocks,
        glints: R.glints,
      };
    });
    assert(
      now.road !== first &&
        now.state === 'running' &&
        now.total > 740 &&
        now.speed > 14 &&
        !now.knocks &&
        now.glints > 40,
      `the second stretch: ${JSON.stringify(now)}`,
    );
    // nobody touches the screen from here on, so no lesson may wait for them
    await page.evaluate(() => Object.assign(G.zone.run, { hearts: 0, learned: new Proxy({}, { get: () => true }) }));
    await simUntil(page, `document.querySelector('.dcard')`, { limit: 90, what: 'the card, once they are caught' });
    await sim(page, 0.5);
    await still(page, 'extra-card');
    let s = await kept();
    assert(s.long.tries === 1 && s.long.best > 740 && s.ends.sunset === 3, `kept as ${JSON.stringify(s)}`);
    if (await words('.dpick')) await F.tap('.dpick');
    await F.tap('.dcard .btn', 'Run again');
    await simUntil(page, `G.zone.run.state === 'ready' && !G.flow.busy && G.mode === 'field'`, { what: 'another' });
    assert(
      await page.evaluate(() => G.zone.run.before === 0 && G.zone.run.course.kind === 'long'),
      'another Long Run should start from nothing',
    );
    assert(/furthest/.test(await words('.dopen p')), 'the furthest should be there to beat');

    page.doing = "Today's Road";
    await go("Today's Road");
    await F.tapAt(200, 600);
    await runOn(page, `R.state !== 'running'`);
    await simUntil(page, `document.querySelector('.dcard')`, { limit: 12, what: 'the card of the day' });
    await sim(page, 0.5);
    await still(page, 'extra-day');
    s = await kept();
    assert(s.day.done === 1 && s.ends.sunset === 3 && s.ends.meadow === 3, `kept as ${JSON.stringify(s)}`);
    assert(/100 for today/.test(await words('.dearned')), 'the present should be on the card');
    if (await words('.dpick')) await F.tap('.dpick');
    await F.tap('.dcard .btn', 'Map');
    await sim(page, 0.5);
    assert(/Done/.test(await words('.dextras')), 'the map should say that today is done');
    await page.evaluate(() => document.querySelector('.droad.sunset').scrollIntoView({ block: 'center' }));
    await F.tap('.droad.sunset');
    await simUntil(page, `G.zone?.way?.id === 'sunset' && !G.zone.run.course.kind && !G.flow.busy`, {
      what: 'the first road again',
    });
  },
  UPRIGHT,
);
check('explore the Sky Run with keys, over and over, without piling up memory', async page => {
  await intoZone(page, 'dash', 'light'); // as on a phone
  const tap = key =>
    page.evaluate(async key => {
      dispatchEvent(new KeyboardEvent('keydown', { code: key }));
      dispatchEvent(new KeyboardEvent('keyup', { code: key }));
      await G.sim(0.06);
      const R = G.zone.run;
      return [R.state, R.lane, R.h > 0, R.roll > 0];
    }, key);
  assert((await tap('Space'))[0] === 'running', 'Space did not start the run');
  assert((await tap('ArrowLeft'))[1] === 0, 'the left arrow did not change lane');
  assert((await tap('ArrowUp'))[2], 'the up arrow did not jump');
  await sim(page, 0.8);
  assert((await tap('ArrowDown'))[3], 'the down arrow did not roll');
  const memory = [];
  for (let i = 0; i < 3; i++) {
    page.doing = `run ${i + 1}`;
    await runOn(page, `R.state !== 'running'`);
    await simUntil(page, `document.querySelector('.dcard .btn, .dpick')`, { limit: 8, what: 'the card' });
    await sim(page, 0.4);
    memory.push(
      await page.evaluate(async () => {
        document.querySelector('.dpick')?.click();
        await G.sim(0.3);
        [...document.querySelectorAll('.dcard .btn')].find(b => b.textContent === 'Run again').click();
        await G.sim(1.5);
        G.draw();
        G.zone.run.go();
        G.zone.hud.go();
        return G.gfx.renderer.info.memory.geometries;
      }),
    );
  }
  assert(memory[2] <= memory[0] * 1.1 + 5, `geometries over three runs: ${memory}`);
  page.doing = 'getting the next run ready under cover';
  await runOn(page, `R.state !== 'running'`);
  await simUntil(page, `document.querySelector('.dcard .btn, .dpick')`, { limit: 8, what: 'the card' });
  await sim(page, 0.4);
  const late = await page.evaluate(async () => {
    document.querySelector('.dpick')?.click();
    await G.sim(0.3);
    const before = G.zone.run;
    // on some roads the sun comes into the picture only in the middle of the run
    let sunbeams = 0;
    const { post } = G.gfx,
      { ready } = post;
    post.ready = function (r) {
      sunbeams++;
      return ready.call(this, r);
    };
    G.manual = false; // as a player has it
    [...document.querySelectorAll('.dcard .btn')].find(b => b.textContent === 'Run again').click();
    for (let i = 0; i < 300 && (G.zone.run === before || G.flow.busy || G.mode !== 'field'); i++)
      await new Promise(r => setTimeout(r, 100));
    G.manual = true;
    G.draw();
    const { memory, programs } = G.gfx.renderer.info,
      was = [memory.geometries, programs.length];
    post.ready = ready;
    // everything that can turn up during the run is shown at once: nothing may have to be made ready only now
    for (const o of [...G.zone.pals.map(p => p.root), G.zone.mother.root, ...G.zone.mother.balls.map(b => b.mesh)])
      o.traverse(c => {
        c.visible = true;
        c.frustumCulled = false;
      });
    G.draw();
    return [memory.geometries - was[0], programs.length - was[1], sunbeams];
  });
  assert(!late[0] && !late[1], `shapes and shaders left to make ready in the middle of a run: ${late}`);
  assert(late[2], 'the sunbeams should be made ready under cover');
  page.doing = 'looking for jolts from frame to frame';
  const smooth = await page.evaluate(async () => {
    const { helm } = await import('/tools/test/dashbot.mjs'),
      z = G.zone,
      turn = new THREE.Euler(),
      seen = [],
      way = new THREE.Vector3(),
      was = new THREE.Vector3(),
      him = new THREE.Vector3(),
      whole = { most: 0, bend: 0, side: 0, high: 0, cuts: 0 };
    let last = 0;
    // how far the camera turns in all from one frame to the next, and where on the screen he is
    const watch = () => {
      G.camera.getWorldDirection(way);
      const by = (way.angleTo(was) * 180) / Math.PI;
      if (by > 45) whole.cuts++;
      else {
        whole.most = Math.max(whole.most, by);
        whole.bend = Math.max(whole.bend, Math.abs(by - last));
        last = by;
      }
      was.copy(way);
      him.copy(G.player.position).y += 1.1;
      him.project(G.camera);
      whole.side = Math.max(whole.side, Math.abs(him.x));
      whole.high = Math.max(whole.high, him.z < 1 ? Math.abs(him.y) : 9);
    };
    await G.sim(0.2); // he stands there for a moment first
    G.camera.getWorldDirection(was);
    z.run.go();
    z.hud.go();
    let worst = 0,
      at = '',
      snatched = false;
    for (let i = 0; i < 1900 && z.run.state === 'running'; i++) {
      helm(z.run);
      z.run.near = 0;
      const what = z.run.held ? 'held' : z.run.roll > 0 ? 'sliding' : z.run.h > 0 ? 'in the air' : 'running';
      snatched ||= z.run.held;
      await G.sim(1 / 60, 60);
      watch();
      turn.setFromQuaternion(G.camera.quaternion, 'YXZ');
      seen.push((turn.x * 180) / Math.PI);
      const [a, b, c] = seen.slice(-3);
      if (i > 90 && Math.abs(c - 2 * b + a) > worst)
        [worst, at] = [Math.abs(c - 2 * b + a), `${what} at ${z.run.d.toFixed(0)}`];
    }
    // she snaps at his heels while he slides: her head must not be drawn over him
    const head = new THREE.Vector3();
    let hidden = 0,
      slid = 0;
    z.run.near = 0;
    z.run.surge = 1.7;
    for (let i = 0; i < 90 && z.run.state === 'running'; i++) {
      helm(z.run);
      if (i === 48) z.run.act('roll');
      await G.sim(1 / 60, 60);
      if (z.run.roll <= 0 || i < 56) continue;
      slid++;
      z.mother.actor.head.getWorldPosition(head).project(G.camera);
      him.copy(G.player.position).project(G.camera);
      if (head.z < 1 && head.y > him.y - 0.04 && Math.abs(head.x - him.x) < 0.5) hidden++;
    }
    // and over the finish
    const start = { ...whole };
    z.run.d = 728;
    for (let i = 0; i < 60; i++) {
      z.run.near = 0;
      await G.sim(1 / 60, 60);
    }
    G.camera.getWorldDirection(was);
    Object.assign(whole, { most: 0, bend: 0, side: 0, high: 0, cuts: 0 });
    last = 0;
    for (let i = 0; i < 170; i++) {
      await G.sim(1 / 60, 60);
      watch();
    }
    return { worst, at, frames: seen.length, snatched, hidden, slid, start, end: { ...whole, state: z.run.state } };
  });
  assert(
    smooth.frames > 600 && smooth.snatched && smooth.worst < 0.35,
    `the camera jolts by ${smooth.worst.toFixed(2)} degrees in one frame: ${JSON.stringify(smooth)}`,
  );
  for (const [where, w] of Object.entries({ 'from the start': smooth.start, 'over the finish': smooth.end }))
    assert(
      w.most < 6 && w.bend < 0.7 && w.side < 0.75 && w.high < 0.8 && w.cuts <= (w === smooth.end ? 1 : 0),
      `${where} the camera should turn gently, with him in the picture: ${JSON.stringify(smooth)}`,
    );
  assert(smooth.end.state === 'done', 'he should be through the arch');
  assert(smooth.slid > 15, `he should have slid with her at his heels, and did so for ${smooth.slid} frames`);
  assert(!smooth.hidden, `her head hid him as he slid, in ${smooth.hidden} frames`);
});

check('explore how each kind of foe comes at Leo', async page => {
  await intoZone(page, 'overworld');
  const meet = (id, dodge) =>
    page.evaluate(
      async ([id, dodge]) => {
        const P = G.player,
          e = G.zone.entities.list.find(x => x.id === id),
          real = G.flow.battle,
          saw = new Set();
        let caught = false,
          taught = '';
        G.flow.battle = async () => ((caught = true), { result: 'busy' });
        P.invuln = 0;
        // on open ground a few steps away
        let best = null;
        for (let a = 0; a < 6.28 && !best; a += 0.4) {
          const x = e.pos.x + Math.cos(a) * 6.5,
            z = e.pos.z + Math.sin(a) * 6.5,
            g = G.zone.physics.raycast(new THREE.Vector3(x, e.pos.y + 3, z), new THREE.Vector3(0, -1, 0), 6);
          if (g && Math.abs(g.point.y - e.pos.y) < 0.6) best = [x, g.point.y + 0.05, z];
        }
        await D.put(...best);
        P.invuln = 0;
        G.state.flags.taught = true;
        let busy = 0;
        for (let i = 0; i < 700 && !caught; i++) {
          if (i % 30 === 0 && /idle|roam|home/.test(e.state)) await D.put(...best); // it has not noticed him: wait in its way
          await G.sim(1 / 60);
          if (!saw.has(e.state)) saw.add(e.state);
          taught ||= document.querySelector('.coach.on')?.textContent ?? '';
          if (dodge && e.state === 'wind' && !busy) {
            busy = 1;
            const dx = P.position.x - e.pos.x,
              dz = P.position.z - e.pos.z;
            D.aim(-dz, dx);
            G.input.press('up', 'check');
          }
          if (dodge && /tired|stun/.test(e.state)) break;
        }
        G.input.release('up', 'check');
        G.flow.battle = real;
        return { caught, saw: [...saw], taught };
      },
      [id, dodge],
    );
  const need = {
    m_murk1: 'chase',
    m_wisp1: 'ring',
    m_bones1: 'lunge',
    m_mixed1: 'wind',
  };
  for (const [id, state] of Object.entries(need)) {
    page.doing = `standing still near ${id}`;
    const r = await meet(id, false);
    assert(r.caught && r.saw.includes(state), `${id}: caught ${r.caught}, did ${r.saw}`);
    if (id === 'm_murk1') assert(/Roll|Strike/.test(r.taught), `no move was taught: "${r.taught}"`);
  }
  page.doing = 'stepping aside from a charge';
  const r = await meet('m_mixed2', true);
  assert(!r.caught && r.saw.includes('lunge'), `a step aside did not avoid the charge: ${r.saw}`);
});

check('explore the vows on the Party page', async page => {
  await intoZone(page, 'overworld');
  await page.setViewportSize(PHONE.viewport);
  const told = await page.evaluate(async () => {
    for (const m of G.state.party) m.level = 6;
    G.flow.tellVows();
    G.flow.tellVows(); // once is enough
    await G.sim(0.3);
    const n = document.querySelector('#ui').textContent.split('can make a vow').length - 1;
    G.ui.openMenu('party');
    await G.sim(1);
    return n;
  });
  assert(told === 1, `the player was told ${told} times`);
  const r = await page.evaluate(async () => {
    const pick = async v => {
      document.querySelector(`[data-vow="${v}"]`).click();
      await G.sim(0.2);
    };
    const might = () =>
      +[...document.querySelectorAll('.st')].find(e => /Might/.test(e.textContent)).lastChild.textContent;
    const a = might();
    await pick('3-1');
    const b = might();
    await pick('3-0');
    return [
      a,
      b,
      might(),
      document.querySelectorAll('.vow').length,
      document.querySelectorAll('.vow[aria-pressed=true]').length,
    ];
  });
  assert(r[1] === r[0] + 3 && r[2] === r[0] && r[3] === 4 && r[4] === 1, `vows did not take: ${r}`);
  await page.evaluate(async () => {
    const card = document.querySelector('.mcard');
    card.scrollTop = 250;
    await G.sim(0.2);
  });
  await page.screenshot({ path: `${OUT}/vows.png` });
});

check('explore springs and the Chimes page', async page => {
  await intoZone(page, 'overworld');
  const r = await page.evaluate(async () => {
    const s = G.zone.entities.list.find(
      e =>
        e.kind === 'spring' &&
        Math.abs(
          G.zone.physics.raycast(new THREE.Vector3(e.pos.x + 3, e.pos.y + 3, e.pos.z), new THREE.Vector3(0, -1, 0), 6)
            ?.point.y - e.pos.y,
        ) < 0.5,
    );
    await D.put(s.pos.x + 3, s.pos.y + 0.1, s.pos.z);
    D.aim(-1, 0);
    let top = 0;
    G.input.press('up', 'check');
    for (let i = 0; i < 20; i++) {
      await G.sim(0.1);
      top = Math.max(top, G.player.position.y - s.pos.y);
    }
    G.input.release('up', 'check');
    await D.settle();
    G.ui.openMenu('chimes');
    await G.sim(1);
    const text = document.querySelector('.mbody').innerText;
    return { top, text };
  });
  assert(r.top > 4, `walking into a spring lifted Leo ${r.top.toFixed(1)} units`);
  assert(!/null|undefined/.test(r.text), 'the Chimes page prints a missing value');
});

for (const zone of ['overworld', 'undercroft', 'road'])
  check(`explore the ${zone} from every entry point`, async page => {
    await intoZone(page, zone);
    const spawns = await page.evaluate(() => Object.keys(G.zone.spawns));
    assert(spawns.length > 1, `${zone} has ${spawns.length} entry points`);
    for (const spawn of spawns) {
      page.doing = spawn;
      await page.evaluate(
        ([z, s]) => {
          G.flow.goto(z, s).catch(e => console.error(e));
        },
        [zone, spawn],
      );
      await simUntil(page, `G.mode !== 'transition' && !G.flow.busy`, { what: `${spawn} to load` });
      await sim(page, 2);
      const p = await page.evaluate(s => {
        const b = G.player.body.position,
          at = G.zone.spawns[s].pos;
        return { ok: [b.x, b.y, b.z].every(Number.isFinite), off: b.distanceTo(at), y: b.y, kill: G.zone.killY };
      }, spawn);
      assert(
        p.ok && p.y > p.kill && p.off < 6,
        `at ${zone}/${spawn} Leo ended ${p.off.toFixed(1)} units from the entry point`,
      );
      await draw(page);
    }
  });

for (const [place, [zone, spawns]] of Object.entries(VIEWS))
  check(`look at the ${place}`, async page => {
    await intoZone(page, zone, 'high');
    for (const spawn of spawns) {
      page.doing = spawn;
      await page.evaluate(
        ([z, s]) => {
          G.flow.goto(z, s).catch(e => console.error(e));
        },
        [zone, spawn],
      );
      await simUntil(page, `G.mode !== 'transition' && !G.flow.busy`, { what: `${spawn} to load` });
      await sim(page, 1.5);
      judge(`${zone}-${spawn}`, await photograph(page), OUT);
    }
  });
check('look at the light tier', async page => {
  await intoZone(page, 'overworld', 'light');
  for (const spot of LIGHT_VIEWS) {
    page.doing = spot;
    const [zone, spawn] = spot.split('-');
    await page.evaluate(
      ([z, s]) => {
        G.flow.goto(z, s).catch(e => console.error(e));
      },
      [zone, spawn],
    );
    await simUntil(page, `G.mode !== 'transition' && !G.flow.busy`, { what: `${spawn} to load` });
    await sim(page, 1.5);
    judge(`light-${spot}`, await photograph(page), OUT, LIGHT_BUDGET);
  }
});
// a check for each road, so that no one of them runs out of time as roads are added
for (const road of ['sunset', 'meadow', 'vault', 'storm', 'nest', 'pass'])
  check(`look at the Sky Run, ${road}`, async page => {
    await page.addInitScript(
      road =>
        localStorage.setItem(
          'bellfall.dash.v1',
          JSON.stringify({
            v: 1,
            runs: 9,
            road,
            tries: {},
            ends: { sunset: 9, meadow: 9, vault: 9, storm: 9, nest: road === 'pass' ? 9 : 0 },
          }),
        ),
      road,
    );
    await intoZone(page, 'dash', 'light');
    assert((await page.evaluate(() => G.zone.way.id)) === road, `this should be ${road}`);
    assert(
      await page.evaluate(() => {
        const open = G.zone.run.course.gaps;
        return G.zone.way.gaps.every((g, i) => G.zone.planks.all[i].visible !== open.includes(g));
      }),
      'there should be planks over just those gaps that this run leaves shut',
    );
    for (const d of [60, 380, 700]) {
      page.doing = `${road}, ${d} units along`;
      await page.evaluate(d => {
        const R = G.zone.run;
        R.go();
        R.d = d;
        R.safe = 9;
        R.time = 5;
        G.zone.view.cut = true;
        G.zone.hud.go();
        return G.sim(0.1);
      }, d);
      judge(`dash-${road === 'sunset' ? '' : `${road}-`}${d}`, await photograph(page), OUT, LIGHT_BUDGET);
    }
  });

// A phone is held upright, and no single spot says what the run costs. So this drives each road from end to end, and judges the dearest moment.
for (const road of ['sunset', 'meadow', 'vault', 'storm', 'nest', 'pass'])
  check(
    `look at the Sky Run upright, ${road}`,
    async page => {
      await page.addInitScript(
        road =>
          localStorage.setItem(
            'bellfall.dash.v1',
            JSON.stringify({
              v: 1,
              runs: 30,
              road,
              tries: {},
              ends: { sunset: 9, meadow: 9, vault: 9, storm: 9, nest: road === 'pass' ? 9 : 0 },
            }),
          ),
        road,
      );
      await intoZone(page, 'dash', 'light');
      const to = d =>
        page.evaluate(d => {
          const R = G.zone.run;
          R.go();
          R.d = d;
          R.safe = 9;
          R.time = 5;
          G.zone.view.cut = true;
          G.zone.hud.go();
          return G.sim(0.1);
        }, d);
      const length = await page.evaluate(async () => (await import('/src/world/dash/course.js')).LENGTH),
        most = { calls: [0, 0], triangles: [0, 0] };
      for (let d = 30; d < length - 20; d += 50) {
        page.doing = `${road}, ${d} units along`;
        await to(d);
        const now = await page.evaluate(() => {
          G.draw();
          G.draw();
          return G.gfx.stats;
        });
        for (const k in most) if (now[k] > most[k][0]) most[k] = [now[k], d];
      }
      console.log(
        `       ${road} upright: at most ${most.calls[0]} draw calls (${most.calls[1]} units along) and ${(most.triangles[0] / 1e6).toFixed(2)} M triangles (${most.triangles[1]} along)`,
      );
      assert(most.calls[0] > 50, 'nothing was measured');
      for (const k in most) {
        await to(most[k][1]);
        judge(`dash-upright-${road}-${k}`, await photograph(page), OUT, LIGHT_BUDGET);
      }
    },
    UPRIGHT,
  );

check('look at every hour of the day', async page => {
  await intoZone(page, 'overworld', 'light');
  const hours = { morning: 'gate', noon: 'skystair', gold: 'undercroft', dusk: 'ring', night: 'done' };
  for (const [hour, quest] of Object.entries(hours)) {
    page.doing = hour;
    const light = await page.evaluate(async quest => {
      G.state.quest = quest;
      if (quest === 'done') G.state.playtime = 17 * 60; // the days pass by themselves after the story
      await G.sim(0.1);
      return G.zone.preset;
    }, quest);
    assert(hour === 'noon' ? !light.includes('_') : light.endsWith(`_${hour}`), `the light is ${light}`);
    await sim(page, 12.5); // the light turns slowly
    await page.evaluate(() => [1, 2, 3].forEach(G.draw)); // far shadows catch up with the sun once, which photograph() must not count
    judge(`hour-${hour}`, await photograph(page), OUT, LIGHT_BUDGET);
  }
  page.doing = 'a fight by night';
  await startFight(page, 'field_mixed');
  await simUntil(page, `G.battle.active && G.battle.ui.top`, { limit: 90, what: 'the first turn' });
  judge('battle-night', await photograph(page), OUT, LIGHT_BUDGET);
});
check('look at Toast, the egg and the Ashmother', async page => {
  await intoZone(page, 'overworld', 'high');
  const r = await page.evaluate(async () => {
    const { createActor } = await import('/src/actors/character.js'),
      { Egg } = await import('/src/actors/dragons.js'),
      at = G.player.position.clone().setY(G.player.position.y + 60), // up in the open, where nothing stands in the way
      bad = [],
      add = (o, x, y, z, yaw) => {
        o.root.position.set(at.x + x, at.y + y, at.z + z);
        o.root.rotation.y = yaw;
        G.scene.add(o.root);
        return o;
      },
      mother = add(createActor('mother_dragon'), -3, 1, -12, 0.55),
      toast = add(createActor('baby_dragon'), -1.3, 0, 1.6, 0.4),
      grown = add(createActor('baby_dragon', { growth: 1 }), 1.5, 0, 1.2, -0.4),
      egg = add(new Egg(), -2.3, 0, 0.6, 0);
    // every clip plays, ends if it should, and never tears the shape apart
    for (const a of [mother, toast]) {
      let n = 0;
      a.root.traverse(m => {
        if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
        if (m.isMesh && m.geometry.attributes.position.array.some(Number.isNaN)) bad.push(`${a.id} has a hole`);
        const d = m.isSkinnedMesh && m.geometry.attributes.normal;
        for (let i = 0; d && i < d.count; i++)
          if (!(Math.hypot(d.getX(i), d.getY(i), d.getZ(i)) > 0.1)) return bad.push(`${a.id} has a spark`);
      });
      if (n > 25000) bad.push(`${a.id} has ${n} triangles`);
      for (const clip of [...a.LOOPS, 'Roar', 'Fire']) {
        let ended = false;
        a.play(clip, { loop: a.LOOPS.includes(clip), onEnd: () => (ended = true) });
        for (let i = 0; i < 90; i++) a.update(1 / 30);
        if (a.currentName !== clip) bad.push(`${a.id} has no ${clip}`);
        if (!a.LOOPS.includes(clip) && !ended) bad.push(`${a.id} never ends ${clip}`);
      }
    }
    mother.play('Roar', { loop: false });
    toast.play('Cheer', { loop: false });
    for (let i = 0; i < 40; i++) [mother, toast, grown, egg].forEach(a => a.update(1 / 30));
    G.player.shot({
      pos: at.clone().set(at.x, at.y + 1.9, at.z + 7),
      look: at.clone().set(at.x, at.y + 2.2, at.z),
      fov: 46,
      dur: 0,
    });
    await G.sim(0.1);
    return bad;
  });
  assert(!r.length, r.join('; '));
  judge('dragons', await photograph(page), OUT);
});

check('look at every arena', async page => {
  await open(page, '&dev=1&zone=none', 'high');
  for (const [arena, id] of Object.entries(ARENAS)) {
    page.doing = arena;
    await page.evaluate(
      ([id, arena]) => {
        window.fight = null;
        G.flow.battle(id, { arena }).then(
          r => {
            window.fight = r;
          },
          e => console.error(e),
        );
      },
      [id, arena],
    );
    await simUntil(page, `G.battle.active && G.battle.ui.finish`, { limit: 90, what: 'the first turn' });
    judge(`battle-${arena}`, await photograph(page), OUT);
    await page.evaluate(() => {
      for (const f of G.battle.combat.foes) f.hp = 1;
      for (const h of G.battle.combat.heroes) {
        h.hp = h.hpMax = 9999;
      }
    });
    await simUntil(page, `window.fight`, { press: 'confirm', limit: 200, what: 'the battle to end' });
  }
});

check(
  'battle view on a phone keeps its shape and the foes in sight',
  async page => {
    await intoZone(page, 'overworld');
    for (const size of ['normal', 'large']) {
      await page.evaluate(size => {
        document.documentElement.dataset.text = size;
        document.documentElement.style.cssText = '--sl:59px;--sr:59px;--sb:20px';
        document.body.dataset.device = 'touch';
      }, size);
      if (size === 'normal') {
        await page.evaluate(() => {
          G.flow.battle('field_mixed', {});
        });
        await simUntil(page, `G.battle.active && G.battle.ui.finish`, { limit: 90, what: 'the first turn' });
      }
      await sim(page, 1.5);
      // the cards slide in by the browser's clock, not the game's, so a slow machine could measure them half way
      await page.evaluate(() => {
        for (const a of document.querySelector('.bt').getAnimations({ subtree: true }))
          if (a instanceof CSSTransition || a.effect.getComputedTiming().endTime < Infinity) a.finish();
      });
      const at = await page.evaluate(() => {
        const box = q => document.querySelector(q).getBoundingClientRect(),
          cards = ['.bt-menu', '.bt-tip', ...[1, 2, 3].map(i => `.bt-row:nth-child(${i})`)].map(q => [q, box(q)]),
          hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1,
          bad = [];
        cards.forEach(([q, a], i) => {
          for (const [r, b] of cards.slice(i + 1)) if (hit(a, b)) bad.push(`${q} covers ${r}`);
          if (a.right > innerWidth - 50 || a.bottom > innerHeight) bad.push(`${q} is off the screen`);
          for (const u of G.battle.units.values()) {
            if (u.hero) continue;
            const p = u.chest.project(G.battle.dir.camera),
              x = ((p.x + 1) / 2) * innerWidth,
              y = ((1 - p.y) / 2) * innerHeight;
            if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) bad.push(`${u.f.id} is out of view`);
            if (hit(a, { left: x - 2, right: x + 2, top: y - 2, bottom: y + 2 })) bad.push(`${q} covers ${u.f.id}`);
          }
        });
        return bad;
      });
      assert(!at.length, `with ${size} text: ${at.join('; ')}`);
    }
    await page.evaluate(() => D.tap('confirm')); // choosing a target moves the view sideways
    await sim(page, 1);
    const shape = await page.evaluate(() => {
      const e = G.battle.dir.camera.projectionMatrix.elements;
      return { moved: Math.abs(G.battle.dir.shift), off: e[5] / e[0] / (innerWidth / innerHeight) };
    });
    assert(shape.moved > 0.02, 'the view should have moved aside for the target');
    assert(Math.abs(shape.off - 1) < 0.02, `the battle is stretched ${shape.off.toFixed(2)} times`);
  },
  PHONE,
);

// Fights run back to back in one visit, as they do in play, which also shows whether one leaves a mess for the next.
const below = id => ['undercroft', 'boss'].includes(ENCOUNTERS[id].arena);
for (const zone of ['overworld', 'undercroft'])
  check(`battle every encounter in the ${zone}`, async page => {
    await intoZone(page, zone);
    for (const id of Object.keys(ENCOUNTERS).filter(id => below(id) === (zone === 'undercroft'))) {
      page.doing = `battle ${id}`;
      await page.evaluate(id => {
        window.fight = null;
        G.flow.battle(id, {}).then(
          r => {
            window.fight = r;
          },
          e => console.error(e),
        );
      }, id);
      await simUntil(page, `G.battle.active && G.battle.ui.finish`, { limit: 90, what: 'the first turn' });
      await draw(page);
      // First the foes use every move they have while the party stands and takes it...
      await page.evaluate(() => {
        const c = G.battle.combat,
          think = c.think,
          done = (window.movesSeen ??= new Set());
        window.party = c.heroes.map(h => h.spd);
        const unseen = f => [...f.def_.moves, ...(f.def_.hidden ?? [])].filter(m => !done.has(`${f.id}/${m.id}`));
        for (const h of c.heroes) {
          h.hp = h.hpMax = 1e6;
          h.gauge = 0;
          h.spd = 0;
        }
        for (const f of c.foes) f.spd *= 5;
        window.movesLeft = () => c.foes.filter(f => f.alive).reduce((n, f) => n + unseen(f).length, 0);
        c.think = f => {
          const m = unseen(f)[0];
          if (!m) return think.call(c, f);
          done.add(`${f.id}/${m.id}`);
          const H = c.alive('hero');
          return {
            move: m,
            targets:
              m.kind === 'summon'
                ? []
                : m.kind === 'mend'
                  ? [f]
                  : ['wave', 'chains', 'breath', 'toll'].includes(m.kind)
                    ? H
                    : m.kind === 'halo'
                      ? Array.from({ length: m.hits }, (_, i) => H[i % H.length])
                      : [H[0]],
          };
        };
      });
      // the turn that was already offered to a hero has to be taken before the foes can move
      await simUntil(page, `movesLeft() === 0`, { press: 'confirm', limit: 200, what: 'the foes to use every move' });
      // ...then the party wins, opening with its limit breaks. This checks that the fight ends, not that it is fair.
      await page.evaluate(() => {
        const c = G.battle.combat;
        delete c.think;
        for (const f of c.foes) {
          f.spd /= 5;
          f.hp = Math.min(f.hp, f.boss ? f.hpMax * 0.4 : 5);
        }
        c.heroes.forEach((h, i) => {
          h.spd = window.party[i];
          h.str *= 6;
          h.res = 100;
        });
      });
      await simUntil(page, `window.fight`, { press: 'confirm', limit: 400, what: 'the battle to end' });
      const r = await page.evaluate(() => ({ result: window.fight.result, xp: window.fight.xp }));
      assert(r.result === 'win' && r.xp > 0, `the battle ended with ${JSON.stringify(r)}`);
      await simUntil(page, `G.mode === 'field' && !G.flow.busy`, { what: 'the return to the field' });
    }
  });

const startFight = async (page, id) => {
  await page.evaluate(id => {
    window.fight = null;
    G.flow.battle(id, {}).then(
      r => {
        window.fight = r;
      },
      e => console.error(e),
    );
  }, id);
  await simUntil(page, `G.battle.active && G.battle.ui.top`, { limit: 90, what: 'a hero to be asked for orders' });
  await sim(page, 0.5);
};
check(
  'explore, talk and fight on an iPhone with fingers alone',
  async page => {
    const F = await fingers(page),
      at = () => page.evaluate(() => G.player.position.toArray()),
      fits = async what => {
        const bad = await awkward(page);
        assert(!bad.length, `on ${what}: ${bad.join('; ')}`);
      };
    await page.addInitScript(() => {
      if (!sessionStorage.seen) {
        sessionStorage.seen = 1;
        localStorage.setItem(
          'bellfall.save.v1',
          JSON.stringify({
            v: 1,
            party: [],
            glints: 5,
            quest: 'undercroft',
            zone: 'overworld',
            spawn: 'village_start',
            flags: { met_maren: true, marshal_defeated: true },
          }),
        );
      }
    });
    await open(page);
    await simUntil(page, `document.querySelector('.titem')`, { what: 'the title menu' });
    await sim(page, 1);
    await fits('the title');
    page.doing = 'the title pages';
    await F.tap('.titem', 'Adventure');
    await sim(page, 0.5);
    await fits('the adventure menu');
    await F.tap('.advc .btn', 'Controls');
    await fits('the controls');
    assert(
      await page.evaluate(() => document.querySelectorAll('.ctl .tbtn').length >= 6),
      'the controls should show the buttons on the screen',
    );
    await F.tap('.btn', 'Got it');
    await F.tap('.advc .btn', 'Back');
    await F.tap('.titem', 'About');
    await F.tap('.btn', 'problem report');
    await fits('About');
    assert(
      await page.evaluate(() => /Graphics: .+/.test(document.querySelector('.atext').textContent)),
      'the problem report is empty',
    );
    await F.tap('.btn', 'Done');
    await F.tap('.titem', 'Adventure');
    await F.tap('.advc .btn', 'Continue');
    await simUntil(page, `G.mode === 'field' && !G.flow.busy`, { what: 'Continue to load the save' });
    await sim(page, 1);
    await fits('the island');
    await page.evaluate(async () => {
      const P = await import('./src/data/party.js');
      for (const id of ['bram', 'odile', 'sable']) P.joinParty(id);
    });

    page.doing = 'walking';
    const from = await at();
    await F.press(1, 130, 300);
    await F.move(1, 130, 262);
    await sim(page, 1);
    const walk = await at();
    page.doing = 'jumping while walking';
    const [jx, jy] = await F.find('.tb.b2');
    await F.press(2, jx, jy);
    const top = await page.evaluate(async () => {
      const y = G.player.position.y;
      let t = y;
      for (let i = 0; i < 12; i++) {
        await G.sim(1 / 15);
        t = Math.max(t, G.player.position.y);
      }
      return t - y;
    });
    await F.lift(2);
    page.doing = 'running';
    await F.move(1, 130, 200);
    await sim(page, 0.2);
    assert(await page.evaluate(() => G.input.held('dash')), 'pushing the stick past its edge should run');
    await F.lift(1);
    await sim(page, 0.5);
    assert(Math.hypot(walk[0] - from[0], walk[2] - from[2]) > 1, 'the stick did not move Leo');
    assert(top > 0.8, `the Jump button raised Leo ${top.toFixed(2)} units`);
    assert(
      await page.evaluate(() => !G.input.held('dash') && !G.input.touch.move),
      'lifting the finger should stop Leo',
    );
    page.doing = 'turning the view';
    const yaw = () =>
      page.evaluate(() =>
        Math.atan2(G.player.camera.matrixWorld.elements[8], G.player.camera.matrixWorld.elements[10]),
      );
    const y0 = await yaw();
    await F.press(1, 500, 150);
    await F.move(1, 620, 150);
    await sim(page, 0.5);
    await F.lift(1);
    assert(Math.abs((await yaw()) - y0) > 0.1, 'dragging did not turn the view');

    page.doing = 'turning the view while holding Jump';
    const y1 = await yaw();
    await F.press(2, jx, jy);
    await F.move(2, jx - 40, jy);
    await sim(page, 0.1);
    await F.move(2, jx - 120, jy);
    await sim(page, 0.3);
    await F.lift(2);
    assert(Math.abs((await yaw()) - y1) > 0.1, 'dragging from the Jump button did not turn the view');
    page.doing = 'the first lessons';
    const lesson = () => page.evaluate(() => document.querySelector('.coach.on')?.textContent);
    await simUntil(page, `document.querySelector('.coach.on')`, { limit: 10, what: 'a line on how to play' });
    const line = await lesson();
    await simUntil(page, `G.state.flags.taught`, { limit: 90, what: 'the lessons to end' });
    assert(line && !(await lesson()), 'the lessons should go away');

    page.doing = 'talking';
    await page.evaluate(async () => {
      const m = G.zone.entities.list.find(e => /maren/.test(e.id)).pos;
      await D.put(m.x + 1.3, m.y, m.z);
    });
    await F.tap('.tb.b5');
    await simUntil(page, `G.mode === 'dialogue'`, { limit: 5, what: 'the Use button to start a talk' });
    for (let i = 0; i < 40 && (await page.evaluate(() => G.mode !== 'field')); i++) await F.tapAt(437, 340);
    assert(await page.evaluate(() => G.mode === 'field'), 'taps did not finish the talk');

    page.doing = 'the menu';
    await F.tap('.hmenu');
    await simUntil(page, `document.querySelector('.mtab')`, { limit: 5, what: 'the menu button to work' });
    for (const t of ['Gear', 'Chimes', 'Items', 'Strays', 'Quests', 'Map', 'Settings', 'Party']) {
      await F.tap('.mtab', t);
      await fits(`the ${t} page`);
    }
    page.doing = 'a page with more below';
    await F.tap('.mtab', 'Settings');
    await simUntil(page, `document.querySelector('.more')`, { limit: 3, what: 'the arrow that says there is more' });
    for (let i = 0; i < 8 && (await page.evaluate(() => document.querySelector('.more'))); i++) {
      await F.tap('.more');
      await page.waitForTimeout(500); // the browser scrolls in its own time
      await sim(page, 0.5);
    }
    assert(
      await page.evaluate(() => !document.querySelector('.more') && document.querySelector('.setw').scrollTop > 100),
      'the arrow should lead to the end of the page and then go',
    );
    await F.tap('.mtab', 'Party');
    const wide = await page.addStyleTag({ content: '*{font-family:"DejaVu Sans",Verdana,sans-serif!important}' });
    await fits('the menu, in the wide lettering shown when the typefaces cannot load');
    await wide.evaluate(e => e.remove());
    page.doing = 'larger text';
    await page.evaluate(() => G.ui.setSetting('text', 'large'));
    for (const t of ['Party', 'Gear', 'Strays', 'Settings']) {
      await F.tap('.mtab', t);
      await fits(`the ${t} page in large text`);
    }
    await F.tap('.mclose');
    await simUntil(page, `G.mode === 'field'`, { limit: 5, what: 'the menu to close' });

    page.doing = 'a fight';
    await startFight(page, 'field_mixed');
    await fits('the battle menu in large text');
    await page.evaluate(() => G.ui.setSetting('text', 'usual'));
    await sim(page, 0.2);
    await fits('the battle menu');
    await F.tap('.bt-i', 'Items');
    await F.tap('.bt-back');
    assert(await page.evaluate(() => G.battle.ui.stack.length === 1), 'Back should return to the first battle menu');
    await F.tap('.bt-i', 'Attack');
    assert(await page.evaluate(() => !!G.battle.ui.top?.target), 'Attack should ask for a target');
    const foe = n =>
      page.evaluate(n => {
        const B = G.battle,
          u = B.foes[n],
          p = u.root.position.clone();
        p.y += u.height / 2;
        const q = B.ui.project(p, {});
        return [q.x, q.y];
      }, n);
    await F.tapAt(...(await foe(0)));
    if (await page.evaluate(() => !!G.battle.ui.top?.target)) await F.tapAt(...(await foe(0)));
    assert(await page.evaluate(() => !G.battle.ui.top?.target), 'touching a foe should attack it');
    await page.evaluate(() => {
      for (const f of G.battle.combat.foes) f.hp = 1;
      for (const h of G.battle.combat.heroes) h.hp = h.hpMax = 9999;
    });
    await simUntil(page, `window.fight`, { press: 'confirm', limit: 200, what: 'the battle to end' });
    await simUntil(page, `G.mode === 'field' && !G.flow.busy`, { what: 'the return to the field' });

    page.doing = 'leaving the game';
    await page.evaluate(() => {
      G.state.glints = 777;
      Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert(
      await page.evaluate(() => JSON.parse(localStorage.getItem('bellfall.save.v1')).glints === 777),
      'the game should be kept when the player leaves it',
    );
    assert(await page.evaluate(() => G.input.device === 'touch'), 'a tap was mistaken for a mouse');
    await page.setViewportSize({ width: 402, height: 874 });
    assert(
      await page.evaluate(() => getComputedStyle(document.querySelector('.turnme')).display !== 'none'),
      'held upright, the game should ask to be turned',
    );
  },
  PHONE,
);

check(
  'look at the phone screens',
  async page => {
    await fingers(page);
    await intoZone(page, 'overworld', 'light');
    const keep = async name => {
      page.doing = `keeping ${name}`;
      await page.evaluate(() => {
        G.draw();
        const c = document.createElement('canvas');
        c.id = 'still';
        c.width = G.canvas.width;
        c.height = G.canvas.height;
        c.getContext('2d').drawImage(G.canvas, 0, 0);
        c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
        G.canvas.after(c);
      });
      await page.screenshot({ path: `${OUT}/phone-${name}.png` });
      await page.evaluate(() => document.getElementById('still').remove());
    };
    page.doing = 'measuring';
    await sim(page, 1);
    judge('phone', await photograph(page), OUT, LIGHT_BUDGET);
    await keep('island');
    page.doing = 'the party page';
    await page.evaluate(() => {
      G.ui.openMenu('party');
    });
    await sim(page, 1);
    await keep('party');
    await page.evaluate(() => {
      D.tap('cancel');
    });
    await sim(page, 1);
    await startFight(page, 'field_mixed');
    await keep('battle');
  },
  PHONE,
);

/** A make-believe shop */
const openTill = page =>
  page.addInitScript(() => {
    const T = (window.till = { asked: 0, has: false, down: false, next: 'cancelled' });
    window.bramShop = {
      price: async () => {
        if (T.down) throw new Error('the store is away');
        return 'US$4.99';
      },
      owned: async () => T.has,
      buy: async () => {
        T.asked++;
        if (T.next === 'bought') T.has = true;
        return T.next;
      },
      restore: async () => T.has,
    };
  });
check('explore the Sky Run up to its free end, then pay', async page => {
  await openTill(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('bellfall.dash.v1'))
      localStorage.setItem(
        'bellfall.dash.v1',
        JSON.stringify({ v: 1, runs: 9, road: 'meadow', ends: { sunset: 3, meadow: 3 } }),
      );
  });
  await intoZone(page, 'dash');
  await page.setViewportSize(UPRIGHT.viewport);
  const ask = async () => {
    await page.evaluate(async () => {
      document.querySelector('.dmap').click();
      await G.sim(0.3);
      document.querySelector('.confirm:not(.leaving) .droad.vault').click();
    });
    await simUntil(
      page,
      `document.querySelector('.confirm:not(.leaving) .offer .btn.main')?.textContent.includes('US$')`,
      {
        limit: 5,
        what: 'the offer',
      },
    );
    await sim(page, 0.3);
  };
  const press = t =>
    page.evaluate(async t => {
      [...document.querySelectorAll('.confirm:not(.leaving) .offer .btn')].find(b => b.textContent.includes(t)).click();
      await G.sim(0.4);
    }, t);
  await ask();
  await page.waitForTimeout(400); // the map before it fades by the clock
  await page.screenshot({ path: `${OUT}/offer-roads.png` });
  await press('Not now');
  assert(
    await page.evaluate(() => G.zone.way.id === 'meadow' && G.mode === 'field' && G.zone.run.state === 'ready'),
    'somebody who would rather not should be back at the start of their road',
  );
  page.doing = 'the button that leads on, at the free end';
  await page.evaluate(() => {
    G.zone.run.go();
    G.zone.hud.go();
    G.zone.run.d = 735;
  });
  await simUntil(page, `document.querySelector('.dresult')`, { limit: 12, what: 'the result' });
  await page.evaluate(async () => {
    document.querySelector('.dpick')?.click();
    await G.sim(0.3);
    const on = document.querySelector('.dresult .btn.main');
    if (on.textContent !== 'Next: The Old Vault' || !/full game/.test(document.querySelector('.dlead').textContent))
      throw new Error(
        `what lies beyond should be said before it is pressed: ${document.querySelector('.dlead').textContent}`,
      );
    on.click();
  });
  await simUntil(page, `document.querySelector('.confirm:not(.leaving) .offer')`, { limit: 5, what: 'the offer' });
  await sim(page, 0.3);
  await press('Not now');
  await simUntil(page, `G.zone.run.state === 'ready' && G.mode === 'field' && !G.flow.busy`, {
    what: 'the meadow again',
  });
  page.doing = 'paying';
  await ask();
  await page.evaluate(() => (window.till.next = 'bought'));
  await press('US$4.99');
  await simUntil(page, `G.zone.way.id === 'vault' && G.mode === 'field' && !G.flow.busy`, { what: 'the vault' });
  page.doing = 'after a refund';
  await intoZone(page, 'dash'); // this shop has forgotten the payment
  assert(await page.evaluate(() => G.zone.way.id === 'meadow'), 'after a refund the last free road should be there');
});

check(
  "explore a friend, the errands, her claws and today's road of the Sky Run",
  async page => {
    await page.addInitScript(() => {
      if (localStorage.getItem('bellfall.dash.v1')) return;
      localStorage.setItem(
        'bellfall.dash.v1',
        JSON.stringify({
          v: 1,
          runs: 9,
          ends: { sunset: 3 },
          tries: { sunset: 4 },
          strays: { rimeling: 6, murkling: 2 },
          jobs: { hops: 19 },
          learned: Object.fromEntries(['side', 'jump', 'roll', 'log'].map(k => [k, true])),
        }),
      );
    });
    const F = await fingers(page, UPRIGHT_NOTCH);
    await intoZone(page, 'dash', 'light');
    const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('bellfall.dash.v1'))),
      at = what => page.evaluate(w => document.querySelector(w)?.textContent ?? '', what);
    page.doing = 'asking a friend along';
    await F.tap('.dpack');
    await sim(page, 0.5);
    await F.tap('.dalbum');
    await sim(page, 0.5);
    await page.evaluate(() => document.querySelector('.dcell[data-id=murkling]').click());
    assert(!(await at('.dalong')), 'who was caught twice is no friend yet');
    await page.evaluate(() => document.querySelector('.dcell[data-id=rimeling]').click());
    await F.tap('.dalong');
    await sim(page, 0.2);
    assert((await at('.dalong')) === 'Runs with you');
    await still(page, 'friend');
    await F.tap('.dcard .btn', 'Back');
    await sim(page, 0.5);
    assert((await kept()).with === 'rimeling' && /Rimeling runs with you/.test(await at('.dpage.dalbum')));
    page.doing = 'the errands';
    await F.tap('.derrands');
    await sim(page, 0.5);
    assert((await page.evaluate(() => document.querySelectorAll('.derrand').length)) === 3);
    await still(page, 'errands');
    await F.tap('.dcard .btn', 'Back');
    await sim(page, 0.5);
    await F.tap('.dcard .btn', 'Back');
    await sim(page, 0.5);
    assert(await page.evaluate(() => G.zone.pals.some(p => p.stray.along && p.root.visible)), 'it should be there');
    page.doing = 'her claws';
    await F.tapAt(200, 200);
    await sim(page, 0.2);
    const built = await page.evaluate(() => G.zone.pals.length);
    assert(built === 4, `the friend and the three ahead should be ready before the run, not ${built}`);
    page.doing = 'her fire from ahead';
    const fire = await page.evaluate(async () => {
      const { helm } = await import('/tools/test/dashbot.mjs'),
        z = G.zone,
        first = z.run.rows.find(r => r.first),
        last = z.run.rows.find(r => r.last),
        seen = { shown: 0, faces: 0, ball: 0, hurt: 0 },
        v = new THREE.Vector3(),
        frame = async () => {
          helm(z.run);
          await G.sim(1 / 30);
        };
      for (let i = 0; i < 900 && !first.aimed; i++) await frame();
      const knocks = z.run.knocks + z.run.saves;
      for (let i = 0; i < 300 && !last.struck; i++) {
        await frame();
        v.copy(z.mother.root.position).project(G.camera);
        if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) seen.shown++;
        z.mother.root.getWorldDirection(v);
        if (v.dot(G.camera.getWorldDirection(new THREE.Vector3())) < -0.7) seen.faces++;
        if (z.mother.balls.some(b => b.mesh.visible && b.row)) seen.ball++;
      }
      seen.hurt = z.run.knocks + z.run.saves - knocks;
      return { ...seen, all: last.struck === true };
    });
    assert(
      fire.all && fire.shown > 20 && fire.faces > 20 && fire.ball > 20 && !fire.hurt,
      `she should be seen ahead of him, facing him and spitting: ${JSON.stringify(fire)}`,
    );
    await still(page, 'fire-ahead');
    page.doing = 'his shadow, which must not be a frame late';
    const late = await page.evaluate(async () => {
      let late = 0;
      for (let i = 0; i < 6; i++) {
        await G.sim(1 / 60, 60);
        G.draw();
        if (G.gfx._shN) late++;
      }
      return late;
    });
    assert(!late, `his shadow was left from the frame before in ${late} of 6 frames`);
    page.doing = 'how she snatches him off the road';
    const grab = await page.evaluate(async () => {
      const { helm } = await import('/tools/test/dashbot.mjs'),
        z = G.zone,
        { a, b } = z.run.course.grab,
        M = z.mother.root.position,
        seen = { over: 0, far: 0, held: 0, loose: 0, fires: [] },
        foot = new THREE.Vector3(),
        burst = G.vfx.burst;
      G.vfx.burst = function (name, ...more) {
        if (z.run.held) seen.fires.push(name);
        return burst.call(this, name, ...more);
      };
      for (let i = 0; i < 1500 && z.run.d < (a + b) / 2; i++) {
        helm(z.run);
        z.run.near = 0;
        await G.sim(1 / 30);
        if (!z.run.held) continue;
        const P = G.player.position;
        seen.held++;
        if (z.run.d > a + 3) seen.far = Math.max(seen.far, Math.hypot(M.x - P.x, M.z - P.z));
        if (M.y > P.y + 1.5 && M.y < P.y + 4.5) seen.over++;
        // both feet on his shoulders, which are about 1.3 above his own
        for (const f of z.mother.actor.feet) {
          f.getWorldPosition(foot);
          seen.loose = Math.max(seen.loose, Math.hypot(foot.x - P.x, foot.y - P.y - 1.32, foot.z - P.z));
        }
        if (seen.held === 20) z.run.act('roll');
      }
      G.vfx.burst = burst;
      seen.wriggles = z.run.wriggles;
      return seen;
    });
    assert(
      grab.held > 30 && grab.over > grab.held * 0.8 && grab.far < 3.5,
      `she should have him in her claws, close over him: ${JSON.stringify(grab)}`,
    );
    assert(grab.loose < 0.75, `her feet should be on his shoulders all the way: ${JSON.stringify(grab)}`);
    assert(
      grab.wriggles && grab.fires.includes('fire_puff') && !grab.fires.includes('ember'),
      `a swipe down should count too, and no scorch or smoke should hang in the air: ${JSON.stringify(grab)}`,
    );
    await still(page, 'snatched');
    page.doing = 'her claws';
    const claws = await page.evaluate(async () => {
      const { helm } = await import('/tools/test/dashbot.mjs'),
        z = G.zone,
        r = z.run.rows.find(r => r.mark === 'reach' && r.d > z.run.d + 30);
      while (z.run.d < r.d - 30) {
        helm(z.run);
        await G.sim(1 / 30);
      }
      z.run.learned = { ...z.run.learned, reach: false }; // he may have met her claws already on the way here
      for (let i = 0; i < 300 && !z.run.lesson; i++) {
        Object.assign(z.run, { ram: 0, near: 0, safe: 0 }); // she does not reach into hot breath, which he may just have caught
        await G.sim(1 / 30);
      }
      await G.sim(0.9);
      return {
        lesson: z.run.lesson,
        flies: z.mother.root.position.distanceTo(G.player.position) < 30,
        drawn: z.hurdles.parts.reach.count,
      };
    });
    assert(claws.lesson === 'reach' && claws.flies && claws.drawn === 5, JSON.stringify(claws));
    await still(page, 'claws');
    page.doing = 'her swoop';
    const swoop = await page.evaluate(async () => {
      const { helm } = await import('/tools/test/dashbot.mjs'),
        z = G.zone,
        M = z.mother.root.position,
        r = z.run.rows.find(r => r.mark === 'swoop' && r.d > z.run.d),
        on = async done => {
          for (let i = 0; i < 900 && !done(); i++) {
            helm(z.run);
            await G.sim(1 / 30);
          }
        },
        up = () => M.y - G.player.position.y;
      await on(() => z.run.d > r.d - 24);
      Object.assign(z.run, { ram: 0, near: 0, learned: { ...z.run.learned, swoop: true } });
      await on(() => r.aimed);
      const from = up(),
        knocks = z.run.knocks + z.run.saves;
      let low = 99,
        down = true;
      await on(() => {
        if (z.run.d > r.d && z.run.d < r.d + r.len) {
          low = Math.min(low, up());
          down &&= z.run.roll > 0;
        }
        return z.run.d > r.d + r.len / 2;
      });
      return { from, low, down, hurt: z.run.knocks + z.run.saves - knocks, size: z.mother.size };
    });
    assert(
      swoop.from > 8 && swoop.low < 3 && swoop.down && !swoop.hurt && swoop.size > 0.5,
      `she should come down over his head from high up: ${JSON.stringify(swoop)}`,
    );
    await still(page, 'swoop');
    await runOn(page, `R.state !== 'running'`);
    await simUntil(page, `document.querySelector('.dresult')`, { what: 'the result' });
    await sim(page, 0.5);
    assert(/Jump 20 times/.test(await at('.ddone')), 'the errand should be done');
    const s = await kept();
    assert(s.jobs.hops === 20 && s.learned.reach, JSON.stringify(s));
    page.doing = "today's road, which the map button has a mark for";
    await page.evaluate(() => {
      document.querySelector('.dpick')?.click();
    });
    await sim(page, 0.3);
    await F.tap('.dcard .btn', 'Run again');
    await simUntil(page, `G.zone.run.state === 'ready' && G.mode === 'field' && !G.flow.busy`, { what: 'the road' });
    await sim(page, 0.3);
    assert(await page.evaluate(() => !!document.querySelector('.dmap.fresh')), 'the map has something new');
    await F.tap('.dmap');
    await sim(page, 0.5);
    await F.tap('.dextra', "Today's Road");
    await simUntil(page, `G.zone.run.course.kind === 'day' && G.mode === 'field' && !G.flow.busy`, { what: 'the day' });
    assert(!(await page.evaluate(() => !!document.querySelector('.dmap.fresh'))), 'it is on already');
  },
  UPRIGHT,
);
check(
  'explore paying early in the Sky Run, large words, and leaving a run half way',
  async page => {
    await openTill(page);
    await page.addInitScript(() => {
      if (localStorage.getItem('bellfall.dash.v1')) return;
      localStorage.setItem(
        'bellfall.dash.v1',
        JSON.stringify({
          v: 1,
          runs: 5,
          ends: { sunset: 1 },
          tries: { sunset: 5 },
          medals: { sunset: 1 },
          learned: Object.fromEntries(['side', 'jump', 'roll', 'log', 'blade', 'strike', 'wave'].map(k => [k, true])),
        }),
      );
    });
    const F = await fingers(page, UPRIGHT_NOTCH);
    await intoZone(page, 'dash', 'light');
    const fits = what =>
      page.evaluate(what => {
        for (const e of document.querySelectorAll('.layer:not(.leaving) button, .dopen.on *, .dcard')) {
          const r = e.getBoundingClientRect();
          if (r.width && (r.left < -1 || r.right > innerWidth + 1))
            throw new Error(`${what}: "${e.textContent}" is cut off`);
        }
      }, what);
    await page.evaluate(() => (document.documentElement.dataset.text = 'large'));
    await fits('the ready screen in large words');
    assert(
      /Still to get here|Reach the end/.test(
        await page.evaluate(() => document.querySelector('.dopen p:not(.dwhich)').textContent),
      ),
      'there should be something to run for',
    );
    await still(page, 'large-ready');
    await F.tap('.dmap');
    await sim(page, 0.5);
    await page.waitForTimeout(400);
    await fits('the map in large words');
    await still(page, 'large-map');
    await framed(page);
    page.doing = 'paying before the road was earned';
    await page.evaluate(() => (window.till.next = 'bought'));
    await page.evaluate(() => document.querySelector('.droad.storm').scrollIntoView({ block: 'center' }));
    await F.tap('.droad.storm');
    await simUntil(page, `document.querySelector('.offer .btn.main')?.textContent.includes('US$')`, {
      limit: 5,
      what: 'the offer',
    });
    await sim(page, 0.3);
    await F.tap('.offer .btn', 'US$');
    await simUntil(page, `G.zone.way.id === 'storm' && G.mode === 'field' && !G.flow.busy`, { what: 'the storm' });
    page.doing = 'leaving half way';
    await F.tapAt(200, 600);
    await runOn(page, `R.d > 300`);
    const moved = await page.evaluate(async () => {
      // somebody new in the picture is what once threw the camera off
      const { createActor } = await import('/src/actors/character.js'),
        someone = createActor('knight'),
        at = G.camera.position.clone();
      G.scene.add(someone.root);
      G.gfx.shake(0.4, 0.5);
      for (let i = 0; i < 3; i++) G.draw();
      someone.root.removeFromParent();
      someone.dispose();
      return G.camera.position.distanceTo(at);
    });
    assert(moved < 1e-6, `a shake should leave the camera where it was, and it moved ${moved}`);
    const had = await page.evaluate(() => G.zone.run.worth);
    await F.tap('.dpause');
    await sim(page, 0.4);
    await fits('the pause in large words');
    await Promise.all([page.waitForEvent('load'), F.tap('.dcard .btn', 'Leave').catch(() => {})]);
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('bellfall.dash.v1')));
    assert(
      had > 10 && s.glints >= had && s.runs === 6 && s.growth > 0.4,
      `${had} glints, kept as ${JSON.stringify(s)}`,
    );
    assert(!('paid' in s), 'a payment is for the shop to remember');
  },
  UPRIGHT,
);
check('explore up to the end of the free part, then pay', async page => {
  await openTill(page);
  await intoZone(page, 'overworld');
  await page.evaluate(() => {
    G.player.surfaced = true;
    window.till.down = true;
  });
  const card = `document.querySelector('.offer')`,
    press = t =>
      page.evaluate(async t => {
        [...document.querySelectorAll('.offer .btn')].find(b => b.textContent.includes(t)).click();
        await G.sim(0.4);
      }, t),
    text = () => page.evaluate(() => document.querySelector('.offer')?.textContent ?? '');
  const knock = async () => {
    await page.evaluate(() => {
      G.flow.goto('undercroft', 'entrance');
    });
    await simUntil(page, card, { limit: 5, what: 'the offer' });
    await sim(page, 0.3);
  };
  await page.setViewportSize(PHONE.viewport);
  page.doing = 'when the store is away';
  await knock();
  assert(/could not be reached/.test(await text()), 'the player should hear that the store is away');
  await page.evaluate(() => {
    window.till.down = false;
  });
  await press('Try again');
  assert(/US\$4\.99/.test(await text()), 'the price should show');
  await page.screenshot({ path: `${OUT}/offer.png` });
  page.doing = 'changing their mind';
  await press('US$4.99');
  assert(/Nothing was paid/.test(await text()), 'a cancelled payment should say so');
  await press('paid before');
  assert(/No earlier payment/.test(await text()), 'an account without a payment should say so');
  await press('Not now');
  await simUntil(page, `!${card} && G.mode === 'field' && !G.flow.busy`, { limit: 5, what: 'the game to go on' });
  assert(
    await page.evaluate(() => G.zone.id === 'overworld' && G.player.control && window.till.asked === 1),
    'saying no should leave the player at the door',
  );
  page.doing = 'paying';
  await knock();
  await page.evaluate(() => {
    window.till.next = 'bought';
  });
  await press('US$4.99');
  await simUntil(page, `G.zone.id === 'undercroft' && G.mode === 'field' && !G.flow.busy`, {
    what: 'the door to open',
  });
  page.doing = 'coming back without a network';
  await page.addInitScript(() => {
    window.bramShop.owned = async () => {
      throw new Error('the store is away');
    };
  });
  await intoZone(page, 'undercroft');
  assert(await page.evaluate(() => G.zone.id === 'undercroft'), 'someone who paid must get in without a network');
  page.doing = 'after a refund';
  await page.addInitScript(() => {
    window.bramShop.owned = async () => false;
  });
  await intoZone(page, 'undercroft');
  assert(await page.evaluate(() => G.zone.id === 'overworld'), 'a refunded player should wake at the door');
});

check('battle that breaks off lets the player go on', async page => {
  await intoZone(page, 'overworld');
  const broken = [];
  page.on('console', m => {
    if (/broke for the check/.test(m.text())) broken.push(m.text());
  });
  const before = await page.evaluate(() => JSON.stringify([G.state.party, G.state.items, G.state.glints]));
  const over = async what => {
    await simUntil(page, `window.fight && G.mode === 'field' && !G.flow.busy`, { what });
    const r = await page.evaluate(() => ({
      result: window.fight.result,
      state: JSON.stringify([G.state.party, G.state.items, G.state.glints]),
      field: G.scene === G.zone.scene,
      can: G.player.control,
    }));
    assert(r.result === 'broken' && r.field && r.can, `${what}: ${r.result}`);
    assert(r.state === before, `${what}: the party, items or glints changed`);
  };
  const fail = `throw new Error('broke for the check')`;
  page.doing = 'breaking before it starts';
  await page.evaluate(fail => {
    const B = G.battle;
    B.openShot = () => {
      delete B.openShot;
      new Function(fail)();
    };
    window.fight = null;
    G.flow.battle('field_murk', {}).then(r => {
      window.fight = r;
    });
  }, fail);
  await over('a fight that cannot start');
  page.doing = 'breaking in the middle';
  await startFight(page, 'field_murk');
  await page.evaluate(fail => {
    G.battle.perform = () => {
      delete G.battle.perform;
      // by now the player had used a potion, taken a blow and won some glints
      G.state.items.potion--;
      G.state.party[0].hp -= 5;
      G.state.glints += 9;
      new Function(fail)();
    };
  }, fail);
  await simUntil(page, `window.fight`, { press: 'confirm', what: 'the fight to stop' });
  await over('a fight that stops half way');
  page.doing = 'fighting again';
  await startFight(page, 'field_murk');
  await page.evaluate(() => {
    for (const f of G.battle.combat.foes) f.hp = 1;
    for (const h of G.battle.combat.heroes) h.hp = h.hpMax = 9999;
  });
  await simUntil(page, `window.fight`, { press: 'confirm', limit: 200, what: 'the battle to end' });
  assert(await page.evaluate(() => window.fight.result === 'win'), 'the next fight should work');
  assert(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('bellfall.trouble.v1')).filter(f => /^battle/.test(f.where)).length === 2,
    ),
    'both faults should be remembered',
  );
});

check('explore how the name of a place waits while people talk', async page => {
  await intoZone(page, 'overworld');
  const on = () => page.evaluate(() => document.querySelector('.zcard').classList.contains('go'));
  await page.evaluate(async () => {
    G.ui.zoneCard('Larkfall Meadow', 'For the check');
    await G.sim(0.2);
  });
  assert(await on(), 'the name should show');
  await page.evaluate(async () => {
    G.mode = 'dialogue';
    await G.sim(0.2);
  });
  assert(!(await on()), 'the name should leave when a talk starts');
  await page.evaluate(async () => {
    G.mode = 'field';
    await G.sim(0.2);
  });
  assert(await on(), 'the name should come back after the talk');
  const over = await page.evaluate(async () => {
    G.state.settings.meter = true;
    G.ui.applySettings();
    G.ui.openMenu('party');
    await G.sim(0.5);
    const m = document.querySelector('.layer .meter');
    return [getComputedStyle(m).position, !!document.querySelector('.framemeter')];
  });
  assert(over[0] !== 'fixed' && over[1], `the frame counter should leave the Party page alone: ${over}`);
});

check('explore a scene that breaks is remembered and lets the player go on', async page => {
  await intoZone(page, 'overworld');
  const r = await page.evaluate(async () => {
    const talk = G.ui.dialogue,
      out = [];
    const { beat, talkTo } = await import('/src/data/story.js');
    for (const go of [
      () => talkTo('maren'),
      () => {
        delete G.state.flags.opened_eyes;
        return beat('opening');
      },
    ]) {
      G.ui.dialogue = () => {
        G.ui.dialogue = talk;
        throw new Error('broke for the check');
      };
      let over = false;
      go().then(() => (over = true));
      for (let i = 0; i < 40 && !over; i++) await G.sim(0.5);
      await G.sim(0.5);
      out.push([
        over,
        G.mode,
        G.player.control,
        !!document.querySelector('.hud, #ui')?.textContent.includes('Something went wrong there'),
      ]);
    }
    return { out, kept: JSON.parse(localStorage.getItem('bellfall.trouble.v1')).map(f => f.where) };
  });
  for (const [over, mode, can, told] of r.out)
    assert(over && mode === 'field' && can && told, `after a broken scene: ${JSON.stringify(r.out)}`);
  assert(r.kept.includes('talk maren') && r.kept.includes('beat opening'), `kept: ${r.kept}`);
});

const keepTime = page =>
  page.evaluate(async () => {
    // presses as each ring closes, as a player with good timing would
    for (let i = 0; i < 900 && !G.state.strays.length; i++) {
      const r = G.battle.ui.ringList.find(r => r.grade === null && !r.done);
      if (r && r.t > r.lead - 0.02) D.tap('confirm');
      await G.sim(1 / 60);
    }
  });
const choose = (page, id) =>
  page.evaluate(async id => {
    const U = G.battle.ui,
      L = U.top,
      i = L.items.findIndex(x => x.id === id);
    if (i < 0 || L.items[i].off) throw new Error(`"${id}" is not offered`);
    L.i = i;
    U.act(L);
    await G.sim(0.3);
    if (U.top?.target) U.top.go();
  }, id);
check('battle a stray, befriend it and call it', async page => {
  await intoZone(page, 'overworld');
  await startFight(page, 'wild_moss');
  page.doing = 'missing a beat';
  await choose(page, 'befriend');
  await sim(page, 6);
  assert(await page.evaluate(() => !G.state.strays.length), 'a stray came home though no beat was matched');
  await simUntil(page, `G.battle.ui.top`, { limit: 60, what: 'the next turn' });
  page.doing = 'befriending';
  await page.evaluate(() => {
    for (const f of G.battle.combat.foes) {
      f.hp = Math.ceil(f.hpMax * 0.2);
      f.spd = 0;
      f.gauge = 0;
    }
  });
  await choose(page, 'befriend');
  await keepTime(page);
  await sim(page, 3);
  const first = await page.evaluate(() => G.state.strays.map(s => s.id).join());
  assert(first, 'matching every beat did not befriend the stray');
  await simUntil(page, `window.fight`, { press: 'confirm', limit: 200, what: 'the battle to end' });
  await simUntil(page, `G.mode === 'field' && !G.flow.busy`, { what: 'the return to the field' });
  page.doing = 'walking with it';
  await sim(page, 2);
  assert(
    await page.evaluate(() => G.zone.entities.list.some(e => /^stray/.test(e.id))),
    'the stray does not follow Leo',
  );
  for (const id of ['mossback', 'dawnwick', 'gildling', 'frostwick', 'gloomwisp']) {
    page.doing = `calling ${id}`;
    await page.evaluate(async id => {
      const S = await import('./src/data/strays.js');
      const s = S.keepStray(id, 8).stray;
      S.walkWith(s.uid);
    }, id);
    await startFight(page, 'field_murk');
    await page.evaluate(() => {
      G.battle.charge = 3;
      for (const f of G.battle.combat.foes) f.hp = 1;
      for (const h of G.battle.combat.heroes) h.hp = Math.ceil(h.hpMax / 2);
    });
    await simUntil(page, `G.battle.ui.top?.items.find(i => i.id === 'call')`, { limit: 5, what: 'the menu' });
    await page.evaluate(() => {
      const U = G.battle.ui,
        it = U.top.items.find(i => i.id === 'call');
      it.off = false;
    });
    await choose(page, 'call');
    await sim(page, 1.2);
    await draw(page);
    await sim(page, 4);
    const r = await page.evaluate(() => ({
      ko: G.battle.combat ? G.battle.combat.foes.filter(f => !f.alive).length : 3,
      healed: G.battle.combat?.heroes.some(h => h.hp > h.hpMax / 2 + 1),
      ward: G.battle.combat?.heroes.some(h => h.status.ward),
    }));
    assert(r.ko || r.healed || r.ward, `${id} did nothing when called`);
    await page.evaluate(() => {
      for (const f of G.battle.combat?.foes ?? []) f.hp = Math.min(f.hp, 1);
    });
    await simUntil(page, `window.fight`, { press: 'confirm', limit: 200, what: 'the battle to end' });
    await simUntil(page, `G.mode === 'field' && !G.flow.busy`, { what: 'the return to the field' });
  }
});
check('explore the strays of the meadow and their page', async page => {
  await intoZone(page, 'overworld');
  await page.evaluate(async () => {
    const { setFlag } = await import('./src/data/state.js');
    setFlag('marshal_defeated');
  });
  const lost = await page.evaluate(async () => {
    const { STRAY_IDS } = await import('./src/data/strays.js'),
      out = [];
    const L = () => G.zone.entities.list.filter(e => /^m_stray_/.test(e.id));
    if (L().length !== 9) out.push(`${L().length} strays instead of 9`);
    for (const e of L()) {
      const p = e.pos,
        g = G.zone.physics.raycast(new THREE.Vector3(p.x, p.y + 3, p.z), new THREE.Vector3(0, -1, 0), 8),
        w = G.zone.water?.y;
      if (!g || g.normal.y < 0.8 || Math.abs(g.point.y - p.y) > 0.6) out.push(`${e.id} is not on open ground`);
      for (let a = 0; a < 6; a++) {
        const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        if (G.zone.physics.raycast(new THREE.Vector3(p.x, p.y + 1, p.z), d, 1.5)) out.push(`${e.id} is against a wall`);
      }
      void w;
    }
    const S = await import('./src/data/strays.js');
    for (const id of STRAY_IDS.slice(0, 7)) S.keepStray(id, 3);
    G.ui.openMenu('strays');
    await G.sim(1);
    return out;
  });
  assert(!lost.length, lost.join('; '));
  assert(
    await page.evaluate(
      () => document.querySelectorAll('.strayc').length === 12 && document.querySelectorAll('.strayc.un').length === 5,
    ),
    'the Strays page does not show what was befriended',
  );
  await page.evaluate(async () => {
    document.querySelectorAll('.strayc')[3].click();
    document.querySelector('.sinfo .btn').click();
    await G.sim(0.3);
  });
  assert(
    await page.evaluate(async () => (await import('./src/data/strays.js')).companion().id === 'gildling'),
    'choosing a stray to walk with did nothing',
  );
  await page.setViewportSize(PHONE.viewport);
  await sim(page, 0.3);
  await page.screenshot({ path: `${OUT}/strays-page.png` });
});

// Each check has its own browser context, so they can share the machine.
const queue = [...checks],
  lanes = Math.min(4, Math.max(1, availableParallelism() - 1));
await Promise.all(
  Array.from({ length: lanes }, async () => {
    while (queue.length) await perform(queue.shift());
  }),
);
await browser.close();
server.close();
const failed = results.filter(r => !r.ok);
if (process.env.GITHUB_STEP_SUMMARY)
  writeFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Playthrough\n\n| Check | Result | Seconds |\n|---|---|---|\n${results.map(r => `| ${r.name} | ${r.ok ? 'passed' : '**failed**'} | ${r.seconds} |`).join('\n')}\n`,
    { flag: 'a' },
  );
if (!results.length) {
  console.error(`No check has "${only}" in its name.`);
  process.exit(1);
}
console.log(`\n${results.length - failed.length} of ${results.length} passed.`);
process.exit(failed.length ? 1 : 0);
