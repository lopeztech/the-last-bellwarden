// Films a whole run of the Sky Run for the council, and measures what a still picture cannot show.
//   npm run film -- sunset            a player who knows the game
//   npm run film -- storm new         on a second run ever
//   npm run film -- sunset 16 6 32    a close look: from second 16, every 6th frame, 32 pictures
// Writes check-results/film-*.jpg (read left to right, top to bottom) and, for a whole run, the numbers of every frame.
// It reports and never fails: docs/council.md says what the numbers mean. The time a phone needs for a frame cannot be measured here.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const [road = 'sunset', ...rest] = process.argv.slice(2),
  fresh = rest.includes('new'),
  [from, every = 6, count = 32] = rest.filter(w => w !== 'new').map(Number),
  close = from !== undefined,
  out = `check-results/film-${road}${fresh ? '-new' : ''}${close ? `-${from}` : ''}`,
  TILE = { w: 201, h: 437, across: 10 };
if (rest.some(w => w !== 'new' && !(Number(w) >= 0))) throw new Error(`what does "${rest.join(' ')}" mean?`);

const server = await serve(),
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });

/** A page with the road ready to run. The game gets itself ready as it does for a player, and only then is the clock taken over. */
async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
  page.on('pageerror', e => console.error(e.message));
  await page.addInitScript(
    ([road, fresh]) => {
      const known = [
        'side',
        'jump',
        'roll',
        ...(fresh ? [] : 'log wave blade strike reach ball flame swoop'.split(' ')),
      ];
      const kept = {
        v: 1,
        runs: fresh ? 1 : 30,
        road,
        tries: { [road]: fresh ? 1 : 6 },
        learned: Object.fromEntries(known.map(k => [k, 1])),
        ends:
          fresh && road === 'sunset' ? {} : { sunset: 9, meadow: 9, vault: 9, storm: 9, nest: road === 'pass' ? 9 : 0 },
      };
      localStorage.setItem('bellfall.dash.v1', JSON.stringify(kept));
    },
    [road, fresh],
  );
  await page.goto(`${server.url}?q=light&dev=1&zone=dash`);
  await page.waitForFunction(() => window.G?.ready, null, { timeout: 120000 });
  await page.evaluate(async () => {
    const pause = ms => new Promise(r => setTimeout(r, ms));
    await G.gfx.warming;
    await pause(1500);
    await G.gfx.warm();
    G.manual = true;
    for (let i = 0; i < 200 && (G.mode !== 'field' || G.flow.busy); i++) await G.sim(0.1);
    G.draw();
  });
  const on = await page.evaluate(() => G.zone.way.id);
  if (on !== road) throw new Error(`asked for the road "${road}" and got "${on}"`);
  return page;
}

/** Every frame of a run, from the tap to two seconds after it ends */
const measure = page =>
  page.evaluate(async () => {
    const { helm } = await import('/tools/test/dashbot.mjs'),
      z = G.zone,
      cam = G.camera,
      { info } = G.gfx.renderer,
      v = new THREE.Vector3(),
      was = cam.quaternion.clone(),
      at = new THREE.Vector3(),
      rows = [],
      seen = o => {
        o.getWorldPosition(v).project(cam);
        return v.z < 1 ? [Math.round((v.x + 1) * 2010) / 10, Math.round((1 - v.y) * 4370) / 10] : null;
      };
    z.run.go();
    z.hud.go();
    for (let after = 0, made = 0; after < 120 && rows.length < 7200;) {
      const R = z.run;
      if (R.state === 'running') helm(R);
      else after++;
      was.copy(cam.quaternion);
      at.copy(cam.position);
      await G.sim(1 / 60, 60);
      G.gfx.render(1 / 60);
      const all = info.memory.geometries + info.memory.textures + info.programs.length,
        D = z.mother.dive;
      rows.push({
        state: R.state,
        d: R.d,
        turn: (was.angleTo(cam.quaternion) * 180) / Math.PI,
        went: at.distanceTo(cam.position) * 60,
        leo: seen(G.player.char.root),
        her: z.mother.root.visible ? seen(z.mother.root) : null,
        // what she is doing that comes from the rules
        act: R.held
          ? 'holds him'
          : D
            ? D.grab
              ? 'snatch'
              : D.rows
                ? 'volley'
                : D.row
                  ? 'swoop'
                  : D.way
                    ? ''
                    : 'reach'
            : '',
        behind: R.near > 0,
        made: rows.length ? all - made : 0,
        calls: G.gfx.stats.calls,
      });
      made = all;
    }
    return rows;
  });

function report(rows) {
  const s = i => `${(i / 60).toFixed(1)} s`,
    end = rows.findIndex(r => r.state !== 'running'),
    run = end < 0 ? rows.length : end,
    lines = [`${road}: ${s(run)}, ended "${rows.at(-1).state}"`],
    worst = (name, a, b, of) => {
      let k = a;
      for (let i = a; i < b; i++) if (of(i) > of(k)) k = i;
      lines.push(`  ${name}: at most ${of(k).toFixed(2)} at ${s(k)}`);
    },
    jolt = i => Math.abs(rows[i].turn - rows[i - 1].turn),
    leap = i => Math.abs(rows[i].went - rows[i - 1].went);
  for (const [name, a, b] of [
    ['first second', 1, 60],
    ['run', 60, run],
    ['after the finish', run, rows.length],
  ]) {
    if (b <= a) continue;
    worst(`${name}, camera turn in one frame (degrees)`, a, b, i => rows[i].turn);
    worst(`${name}, change of that turn`, a, b, jolt);
    worst(`${name}, change of camera speed (units a second)`, a, b, leap);
  }
  const off = i =>
    !rows[i].leo || rows[i].leo[0] < 0 || rows[i].leo[0] > 402 || rows[i].leo[1] < 0 || rows[i].leo[1] > 874;
  lines.push(`  frames with Leo off the screen: ${rows.filter((_, i) => off(i)).length}`);
  const made = rows.flatMap((r, i) => (i > 60 && i < run && r.made > 0 ? [s(i)] : []));
  lines.push(`  something made ready in the middle of the run: ${made.join(', ') || 'never'}`);
  let gap = [0, 0],
    from = 0;
  const acts = [];
  for (let i = 0; i <= run; i++) {
    const busy = i === run || rows[i].act;
    if (busy && i - from > gap[1] - gap[0]) gap = [from, i];
    if (i < run && rows[i].act) {
      if (rows[i].act !== rows[i - 1]?.act) acts.push(`${rows[i].act} ${s(i)}`);
      from = i + 1;
    }
  }
  lines.push(`  the dragon: ${acts.join(', ') || 'nothing'}`);
  lines.push(`  longest time without a move of hers: ${s(gap[1] - gap[0])}, from ${s(gap[0])} to ${s(gap[1])}`);
  lines.push(`  most draw calls: ${Math.max(...rows.slice(0, run).map(r => r.calls))}`);
  return lines.join('\n');
}

/** Pictures with the interface on them, laid out on one sheet */
async function film(page, start, step, most) {
  const shots = [];
  await page.evaluate(async seconds => {
    const { helm } = await import('/tools/test/dashbot.mjs');
    window.ahead = async frames => {
      for (let i = 0; i < frames; i++) {
        if (G.zone.run.state === 'running') helm(G.zone.run);
        await G.sim(1 / 60, 60);
        if (i >= frames - 2) G.gfx.render(1 / 60); // twice, because on some levels shadows take turns
      }
    };
    G.zone.run.go();
    G.zone.hud.go();
    await window.ahead(Math.round(seconds * 60));
  }, start);
  for (let past = 0; shots.length < most && past < 3;) {
    const over = await page.evaluate(async step => {
      await window.ahead(step);
      // what was drawn is gone by the time the screenshot is taken, so a copy is put in its place
      let c = document.getElementById('kept');
      if (!c) {
        c = document.createElement('canvas');
        c.id = 'kept';
        c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0';
        G.canvas.after(c);
      }
      c.width = G.canvas.width;
      c.height = G.canvas.height;
      c.getContext('2d').drawImage(G.canvas, 0, 0);
      return G.zone.run.state !== 'running';
    }, step);
    if (over) past++;
    shots.push((await page.screenshot({ type: 'jpeg', quality: 90 })).toString('base64'));
  }
  const sheet = await browser.newPage();
  const jpg = await sheet.evaluate(
    async ({ shots, T }) => {
      const c = document.createElement('canvas');
      c.width = T.w * T.across;
      c.height = T.h * Math.ceil(shots.length / T.across);
      const x = c.getContext('2d');
      for (const [i, s] of shots.entries()) {
        const im = new Image();
        im.src = `data:image/jpeg;base64,${s}`;
        await im.decode();
        x.drawImage(im, (i % T.across) * T.w, Math.floor(i / T.across) * T.h, T.w, T.h);
      }
      return c.toDataURL('image/jpeg', 0.88).split(',')[1];
    },
    { shots, T: TILE },
  );
  writeFileSync(`${out}.jpg`, Buffer.from(jpg, 'base64'));
  console.log(`  ${shots.length} pictures, one every ${(step / 60).toFixed(2)} s from ${start} s: ${out}.jpg`);
}

mkdirSync('check-results', { recursive: true });
try {
  if (!close) {
    // drawn very small: only the numbers matter, and a software renderer is slow
    const rows = await measure(await open(100, 218));
    writeFileSync(`${out}.json`, JSON.stringify(rows));
    console.log(report(rows));
  }
  await film(await open(402, 874), from ?? 0, close ? every : 45, close ? count : 120);
} finally {
  await browser.close();
  server.close();
}
