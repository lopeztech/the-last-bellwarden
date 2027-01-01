// Packs the game for release into dist/: one script and one stylesheet in place of over a hundred files, with nothing fetched from anywhere else.
//   node tools/build.mjs          for the apps and the desktop download
//   node tools/build.mjs --page   for a web page whose host adds scripts of its own, so without the content policy
// The source still runs as it is, without this step. Each version has a folder of its own, so a browser can never run an old copy after an update.
// Paths matter: the script sits two folders deep, as src/core/ does, so that ../../assets/ is right in both.
import { build, transform } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, entry, html, importMap } from './page.mjs';
import { VERSION } from '../src/version.js';

// The packed game knows it is a release: the links developers use to jump about are off
const release = {
  name: 'release',
  setup(b) {
    b.onLoad({ filter: /src[\\/]version\.js$/ }, a => {
      const text = readFileSync(a.path, 'utf8'),
        out = text.replace('RELEASE = false', 'RELEASE = true');
      if (out === text) throw new Error('src/version.js has no RELEASE to set');
      return { contents: out, loader: 'js' };
    });
  },
};
const page = process.argv.includes('--page'),
  OUT = join(ROOT, 'dist'),
  HOME = `app/${VERSION}`,
  APP = join(OUT, HOME),
  at = (...p) => join(ROOT, ...p);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(APP, { recursive: true });

const common = {
  bundle: true,
  minify: true,
  absWorkingDir: ROOT,
  logLevel: 'error',
  target: ['safari17', 'chrome115', 'firefox115'],
  legalComments: 'none',
};
await build({
  ...common,
  entryPoints: [resolve(ROOT, entry)],
  outfile: join(APP, 'game.js'),
  format: 'esm',
  plugins: [importMap, release],
  keepNames: false,
});
const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">\n/g)];
await build({
  ...common,
  stdin: { contents: sheets.map(m => `@import "${m[1]}";`).join('\n'), loader: 'css', resolveDir: ROOT },
  outfile: join(APP, 'game.css'),
  external: ['*.woff2'],
});

// Read by the running game: the battle stylesheet, and the two files the sound worker is made from
writeFileSync(
  join(APP, 'battle.css'),
  (await transform(readFileSync(at('src/battle/battle.css'), 'utf8'), { loader: 'css', minify: true })).code,
);
for (const f of ['dsp.js', 'sfxdefs.js']) cpSync(at('src/audio', f), join(APP, f));
cpSync(at('assets'), join(OUT, 'assets'), { recursive: true });

const art = [
  ...readdirSync(at('assets/kits')).map(f => 'kits/' + f),
  'chars/anims_hero.json',
  'chars/anims_skel.json',
  'manifest.json',
];
const policy =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'";
let out = html
  .replace(/<link rel="stylesheet"[^>]*>\n/g, '')
  .replace(/<script type="importmap">[\s\S]*?<\/script>\n/, '')
  .replace(/<script type="module" src="[^"]+">/, `<script type="module" src="./${HOME}/game.js">`);
out = out.replace(
  '</head>',
  `<link rel="stylesheet" href="./${HOME}/game.css">\n<link rel="modulepreload" href="./${HOME}/game.js">\n${art.map(f => `<link rel="preload" as="fetch" crossorigin href="./assets/${f}">`).join('\n')}\n</head>`,
);
if (!page)
  out = out.replace(
    '<meta charset="utf-8">',
    `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${policy}">`,
  );
if (/src\/|vendor\/|https?:\/\/(?!www\.w3)/.test(out))
  throw new Error('the packed page still points outside the package');
writeFileSync(join(OUT, 'index.html'), out);

const texts = readdirSync(at('vendor/licenses')).filter(f => f.endsWith('.txt'));
writeFileSync(
  join(OUT, 'licenses.txt'),
  [
    readFileSync(at('CREDITS.md'), 'utf8'),
    ...texts.map(f => `==== ${f.replace('.txt', '')} ====\n\n${readFileSync(at('vendor/licenses', f), 'utf8')}`),
  ].join('\n\n'),
);

const files = readdirSync(OUT, { recursive: true })
    .map(f => join(OUT, f))
    .filter(f => statSync(f).isFile()),
  size = f => statSync(f).size,
  mb = n => (n / 1048576).toFixed(1);
console.log(
  `Built ${VERSION}: ${files.length} files, ${mb(files.reduce((n, f) => n + size(f), 0))} MB, of which the script is ${mb(size(join(APP, 'game.js')))} MB.`,
);
