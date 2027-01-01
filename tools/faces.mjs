// Draws the faces beside the story lines of the Sky Run from the real models and stores them in src/ui/faces.js.
// The release has no model but Leo's, so it cannot draw them itself. Run it again if one of them changes:  node tools/faces.mjs
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './check/serve.mjs';

const WHO = { Leo: 'bram', Toast: 'toast', Maren: 'maren', Odile: 'odile', Sable: 'sable', Pell: 'pell' };
const site = await serve(),
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }),
  page = await browser.newPage();
await page.goto(site.url + '?q=light');
await page.waitForFunction(() => window.G?.ready, null, { timeout: 90000 });
const faces = await page.evaluate(async who => {
  const { portrait } = await import('/src/ui/stage.js'),
    out = {};
  for (const name in who) {
    const c = document.createElement('canvas'),
      g = c.getContext('2d');
    c.width = c.height = 104;
    g.imageSmoothingQuality = 'high';
    g.drawImage(portrait(who[name]), 0, 0, 104, 104);
    out[name] = c.toDataURL('image/webp', 0.8);
  }
  return out;
}, WHO);
await browser.close();
site.close();
writeFileSync(
  new URL('../src/ui/faces.js', import.meta.url),
  `// Drawn by tools/faces.mjs from the models. Not to be changed by hand.\nexport const FACES = {\n${Object.entries(
    faces,
  )
    .map(([k, v]) => `  ${k}:\n    '${v}',`)
    .join('\n')}\n};\n`,
);
