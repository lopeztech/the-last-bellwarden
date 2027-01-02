// Takes the pictures for the App Store and itch.io from the real game, so that they always show the newest version.
//   npm run shots                 all of them
//   npm run shots -- storm map    only these
// Writes check-results/store/: iphone-*.png, 1320 x 2868 with a line of words above, as the App Store asks for a 6.9 inch iPhone,
// and itch-*.png, the same moments without words. Look at every one before it goes anywhere.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const OUT = 'check-results/store';
/** In the order the store shows them. road and kind: the first `kind` past a quarter of that road. ahead: how far before it Leo is then. tap: a card instead of a run, and the buttons that lead to it. */
const SHOTS = [
  { id: 'swoop', road: 'sunset', kind: 'swoop', ahead: -4, words: 'Slide! She dives!' },
  { id: 'storm', road: 'storm', kind: 'strike', ahead: 0.6, words: 'Dodge the lightning' },
  { id: 'nest', road: 'nest', kind: 'wave', ahead: 6, words: 'Run from the fire' },
  { id: 'meadow', road: 'meadow', kind: 'log', ahead: 5, words: 'Play with one thumb' },
  { id: 'vault', road: 'vault', kind: 'blade', ahead: 7, words: 'Mind the blades' },
  { id: 'pass', road: 'pass', kind: 'ball', ahead: 9, words: 'Climb the High Pass' },
  { id: 'map', road: 'sunset', tap: ['.dmap'], words: 'A whole sky to cross' },
  { id: 'album', road: 'sunset', tap: ['.dpack', '.dalbum'], words: 'Catch a new friend' },
];
const asked = process.argv.slice(2),
  odd = asked.find(a => !SHOTS.some(s => s.id === a));
if (odd) throw new Error(`no picture is called "${odd}"`);

const server = await serve(),
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });

/** The game as it stands at that moment, with its interface on it */
async function moment({ road, kind, ahead, tap }) {
  const page = await browser.newPage({
    viewport: { width: 440, height: 956 },
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
  });
  const wrong = [];
  page.on('pageerror', e => wrong.push(e.message));
  await page.addInitScript(road => {
    const all = (names, n) => Object.fromEntries(names.split(' ').map(k => [k, n]));
    const roads = 'sunset meadow vault storm nest pass';
    localStorage.setItem(
      'bellfall.dash.v1',
      JSON.stringify({
        v: 1,
        runs: 30,
        road,
        glints: 640,
        tries: all(roads, 3),
        ends: all(roads, 2),
        medals: { sunset: 7, meadow: 7, vault: 5, storm: 3 },
        ranks: { magnet: 1, ward: 1, wings: 1 },
        strays: { murkling: 16, gloomwisp: 7, thornback: 5, mossback: 6, rimeling: 5, frostwick: 2, stormwick: 1 },
        learned: all('side jump roll log wave blade strike reach ball flame swoop', true),
      }),
    );
  }, road);
  await page.goto(`${server.url}?q=light&dev=1&zone=dash`);
  await page.waitForFunction(() => window.G?.ready, null, { timeout: 120000 });
  await page.evaluate(
    async ([kind, ahead]) => {
      await G.gfx.warming;
      const { helm } = await import('/tools/test/dashbot.mjs');
      G.manual = true;
      for (let i = 0; i < 200 && (G.mode !== 'field' || G.flow.busy); i++) await G.sim(0.1);
      if (!kind) return;
      const R = G.zone.run,
        next = () => R.rows.find(r => r.d > 190 && (r.mark === kind || r.kinds.includes(kind)));
      R.go();
      G.zone.hud.go();
      for (let r; R.state === 'running' && !((r = next()) && R.d >= r.d - ahead);) {
        // her dive is the picture, so nothing may stand between them
        if (r && r.d - R.d < 24) Object.assign(R, { ram: 0, near: 0 });
        helm(R);
        await G.sim(1 / 60, 60);
      }
      if (R.state !== 'running') throw new Error(`no ${kind} was met before the run was ${R.state}`);
    },
    [kind, ahead],
  );
  for (const button of tap ?? []) {
    await page.locator(button).tap();
    await page.evaluate(() => G.sim(1));
  }
  await page.evaluate(() => {
    // a button for trying the game out, which no release has
    for (const b of document.querySelectorAll('button')) if (/for testing/.test(b.textContent)) b.remove();
    G.gfx.render(1 / 60);
    G.gfx.render(1 / 60); // twice, because on some levels shadows take turns
    // what was drawn is gone by the time the screenshot is taken, so a copy is put in its place
    const c = document.createElement('canvas');
    c.width = G.canvas.width;
    c.height = G.canvas.height;
    c.getContext('2d').drawImage(G.canvas, 0, 0);
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0';
    G.canvas.after(c);
  });
  await page.waitForTimeout(700); // cards and pictures on them come in by themselves
  const png = await page.screenshot();
  await page.close();
  if (wrong.length) throw new Error(wrong.join('\n'));
  return png;
}

/** The same picture in a frame, under a line of words */
async function poster(png, words, path) {
  const page = await browser.newPage({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 });
  await page.goto(`${server.url}assets/manifest.json`); // any page of the same server, so that the typeface may load
  await page.setContent(`<style>
    @font-face { font-family: Title; font-weight: 700; src: url(${server.url}assets/fonts/grenze-gotisch-latin-700-normal.woff2) }
    body { margin: 0; height: 956px; overflow: hidden; text-align: center; background: linear-gradient(#33206b, #a5567c 60%, #f0a868) }
    h1 { margin: 0; height: 150px; display: grid; place-items: center; font: 700 47px/1 Title; color: #ffe9b0; text-shadow: 0 3px 0 #1a0f3a }
    img { width: 372px; border: 5px solid #ffdf94; border-radius: 34px; box-shadow: 0 12px 40px #1a0f3acc }
  </style><h1>${words}</h1><img src="data:image/png;base64,${png.toString('base64')}">`);
  await page.evaluate(() => document.fonts.load('700 47px Title').then(() => document.querySelector('img').decode()));
  await page.screenshot({ path });
  await page.close();
}

mkdirSync(OUT, { recursive: true });
try {
  for (const [i, s] of SHOTS.entries()) {
    if (asked.length && !asked.includes(s.id)) continue;
    const png = await moment(s),
      name = `${i + 1}-${s.id}.png`;
    writeFileSync(`${OUT}/itch-${name}`, png);
    await poster(png, s.words, `${OUT}/iphone-${name}`);
    console.log(`${s.id}: ${OUT}/iphone-${name}`);
  }
} finally {
  await browser.close();
  server.close();
}
