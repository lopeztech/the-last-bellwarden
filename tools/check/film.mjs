// Films a whole run of the Sky Run for the council, and measures what a still picture cannot show.
//   npm run film -- sunset            a player who knows the game
//   npm run film -- storm new         on a second run ever
//   npm run film -- storm clumsy      someone who stops playing for a second and a half in every five, and never wriggles
//   npm run film -- nest hit 7 3 40   someone who runs into every one of the chaser's attacks that marks a lane
//   npm run film -- nest other 21 4    someone who takes the safe lane that the rules do not name
//   npm run film -- sunset 16 6 32    a close look: from second 16, every 6th frame, 32 pictures
// Writes check-results/film-*.jpg (read left to right, top to bottom) and, for a whole run, the numbers of every frame.
// It reports and never fails: docs/council.md says what the numbers mean. The time a phone needs for a frame cannot be measured here.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const [road = 'sunset', ...rest] = process.argv.slice(2),
  words = ['new', 'clumsy', 'hit', 'other'],
  fresh = rest.includes('new'),
  how = ['clumsy', 'hit', 'other'].find(w => rest.includes(w)) ?? '',
  [from, every = 6, count = 32] = rest.filter(w => !words.includes(w)).map(Number),
  close = from !== undefined,
  out = `check-results/film-${road}${fresh ? '-new' : ''}${how && `-${how}`}${close ? `-${from}` : ''}`,
  TILE = { w: 201, h: 437, across: 10 };
if (rest.some(w => !words.includes(w) && !(Number(w) >= 0))) throw new Error(`what does "${rest.join(' ')}" mean?`);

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
        learned: Object.fromEntries(known.map(k => [k, true])),
        ends:
          fresh && road === 'sunset' ? {} : { sunset: 9, meadow: 9, vault: 9, storm: 9, nest: road === 'pass' ? 9 : 0 },
      };
      localStorage.setItem('bellfall.dash.v1', JSON.stringify(kept));
    },
    [road, fresh],
  );
  await page.goto(`${server.url}?q=light&dev=1&zone=dash`);
  await page.waitForFunction(() => window.G?.ready, null, { timeout: 120000 });
  await page.evaluate(async how => {
    const pause = ms => new Promise(r => setTimeout(r, ms));
    await G.gfx.warming;
    await pause(1500);
    await G.gfx.warm();
    const { helm } = await import('/tools/test/dashbot.mjs');
    const go = (R, lane) => R.lane !== lane && R.act(R.lane < lane ? 'right' : 'left');
    window.steer = R => {
      if (how === 'clumsy' && (R.held || R.time % 5 > 3.5)) return;
      const q = R.rows.find(r => ['reach', 'swoop'].includes(r.mark) && r.d > R.d - 9 && r.d < R.d + 22),
        lane = q ? q.kinds.indexOf(q.mark) : -1;
      if (how === 'hit' && lane >= 0) go(R, lane);
      // both sides of the middle are safe, and the rules name one of them
      else if (how === 'other' && lane === 1 && q.lane !== 1) go(R, 2 - q.lane);
      else helm(R);
    };
    G.manual = true;
    for (let i = 0; i < 200 && (G.mode !== 'field' || G.flow.busy); i++) await G.sim(0.1);
    G.draw();
  }, how);
  const on = await page.evaluate(() => G.zone.way.id);
  if (on !== road) throw new Error(`asked for the road "${road}" and got "${on}"`);
  return page;
}

/** Every frame of a run, from the tap to two seconds after it ends */
const measure = page =>
  page.evaluate(async () => {
    const z = G.zone,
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
    // what the chaser is doing that comes from the rules. The Warden has no dives, so his reach is known only by the call.
    let reached = -1e9;
    const { mother } = z,
      { reach } = mother,
      act = (R, D) => {
        if (R.held) return 'holds him';
        if (D?.grab) return 'snatch';
        if (D?.rows) return 'volley';
        if (D?.row) return 'swoop';
        if (D && !D.way) return 'reach';
        if (R.surge > 0) return 'lunge';
        if (rows.length - reached < 90) return 'reach';
        return R.near > 0 ? 'close behind' : '';
      };
    mother.reach = function (...a) {
      reached = rows.length;
      return reach.apply(this, a);
    };
    z.run.go();
    z.hud.go();
    for (let after = 0, made = 0; after < 120 && rows.length < 7200;) {
      const R = z.run;
      if (R.state === 'running') window.steer(R);
      else after++;
      was.copy(cam.quaternion);
      at.copy(cam.position);
      await G.sim(1 / 60, 60);
      G.gfx.render(1 / 60);
      const all = info.memory.geometries + info.memory.textures + info.programs.length;
      rows.push({
        state: R.state,
        d: R.d,
        turn: (was.angleTo(cam.quaternion) * 180) / Math.PI,
        went: at.distanceTo(cam.position) * 60,
        leo: seen(G.player.char.root),
        her: z.mother.root.visible ? seen(z.mother.root) : null,
        act: act(R, mother.dive),
        knocks: R.knocks,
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
  // half a turn in one frame is a cut, not a move
  const cut = i => rows[i].turn > 90 || (i > 0 && rows[i - 1].turn > 90);
  for (const [i, r] of rows.entries()) if (r.turn > 90) lines.push(`  a cut at ${s(i)}`);
  for (const [name, a, b] of [
    ['first second', 1, 60],
    ['run', 60, run],
    ['after the finish', run, rows.length],
  ]) {
    if (b <= a) continue;
    worst(`${name}, camera turn in one frame (degrees)`, a, b, i => (cut(i) ? 0 : rows[i].turn));
    worst(`${name}, change of that turn`, a, b, i => (cut(i) ? 0 : jolt(i)));
    worst(`${name}, change of camera speed (units a second)`, a, b, i => (cut(i) ? 0 : leap(i)));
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
  lines.push(`  knocks: ${rows.at(-1).knocks}`);
  lines.push(`  most draw calls: ${Math.max(...rows.slice(0, run).map(r => r.calls))}`);
  return lines.join('\n');
}

/** Pictures with the interface on them, laid out on one sheet */
async function film(page, start, step, most) {
  const shots = [];
  await page.evaluate(async seconds => {
    window.ahead = async frames => {
      for (let i = 0; i < frames; i++) {
        if (G.zone.run.state === 'running') window.steer(G.zone.run);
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
