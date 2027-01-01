// Photographs the game at high quality and measures each picture. It cannot tell whether a view is beautiful.
// It can tell when one is blank, black, washed out or flat, and when one costs far more to draw than it should.
import { writeFileSync } from 'node:fs';

// Today's views run from 69 to 145 in brightness, 39 to 65 in contrast and 330 to 760 tones, with nothing crushed to black or white.
const PICTURE = { darkest: 35, brightest: 200, contrast: 20, tones: 120, black: 0.4, white: 0.15 };
/** Most a single view may draw. The heaviest today: 469 calls (the Warden's arena) and 1.30 M triangles (the ruin door).
 *  Raise a limit only when the extra is worth the frame rate. */
const BUDGET = { calls: 600, triangles: 1.7e6 };

/** name of the check: [zone, entry points]. Kept to four or so each, because drawing at high quality without a graphics card is slow. */
export const VIEWS = {
  village: ['overworld', ['village_start', 'village_gate', 'bell_tower', 'meadow_cross']],
  skystair: ['overworld', ['skystair_base', 'skystair_mid', 'skystair_top', 'undercroft_door']],
  undercroft: ['undercroft', ['entrance', 'hall', 'boss_door']],
  road: ['road', ['start', 'chase']],
};
/** The same places on the tier meant for graphics built into the processor, which has to stay much cheaper */
export const LIGHT_VIEWS = [
  'overworld-village_start',
  'overworld-meadow_cross',
  'overworld-skystair_base',
  'undercroft-hall',
  'road-start',
];
export const LIGHT_BUDGET = { calls: 400, triangles: 1.1e6 };
export const ARENAS = { meadow: 'field_mixed', sky: 'marshal', undercroft: 'crypt_mixed', boss: 'warden' };

/** Draws one frame and returns what it cost, how it measures and the picture itself */
export const photograph = page =>
  page.evaluate(async () => {
    await G.gfx.whole();
    // The first frame after a jump redraws everything, so it does not count. Light redraws shadows every second frame, so take the dearer of two.
    G.draw();
    let calls = 0,
      triangles = 0;
    for (let i = 0; i < 2; i++) {
      G.draw();
      calls = Math.max(calls, G.gfx.stats.calls);
      triangles = Math.max(triangles, G.gfx.stats.triangles);
    }
    const src = G.canvas,
      jpg = src.toDataURL('image/jpeg', 0.85);
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 54;
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0, 96, 54);
    const d = x.getImageData(0, 0, 96, 54).data,
      n = 96 * 54;
    let sum = 0,
      sq = 0,
      black = 0,
      white = 0;
    const tones = new Set();
    for (let i = 0; i < d.length; i += 4) {
      const l = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
      sum += l;
      sq += l * l;
      if (l < 6) black++;
      if (l > 249) white++;
      tones.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
    }
    const mean = sum / n;
    return {
      calls,
      triangles,
      mean,
      contrast: Math.sqrt(sq / n - mean * mean),
      black: black / n,
      white: white / n,
      tones: tones.size,
      jpg,
    };
  });

export function judge(name, p, dir, budget = BUDGET) {
  writeFileSync(`${dir}/look-${name}.jpg`, Buffer.from(p.jpg.split(',')[1], 'base64'));
  const line = `${name}: brightness ${p.mean.toFixed(0)}, contrast ${p.contrast.toFixed(0)}, ${p.tones} tones, ${(p.black * 100).toFixed(0)}% black, ${(p.white * 100).toFixed(0)}% white, ${p.calls} draw calls, ${(p.triangles / 1e6).toFixed(2)} M triangles`;
  if (process.env.VERBOSE) console.log('       ' + line);
  const wrong = [
    p.mean < PICTURE.darkest && 'too dark',
    p.mean > PICTURE.brightest && 'too bright',
    p.contrast < PICTURE.contrast && 'flat',
    p.tones < PICTURE.tones && 'too few colours',
    p.black > PICTURE.black && 'large black areas',
    p.white > PICTURE.white && 'large white areas',
    p.calls > budget.calls && `over the budget of ${budget.calls} draw calls`,
    p.triangles > budget.triangles && `over the budget of ${budget.triangles / 1e6} M triangles`,
  ].filter(Boolean);
  if (wrong.length) throw new Error(`the picture is wrong: ${wrong.join(', ')}. ${line}`);
}
