// Packs the game: one script and one stylesheet in place of over a hundred files, only the art it uses, and nothing fetched from anywhere else.
//   node tools/build.mjs          the release, into dist/: the running level alone, all of it open, for itch.io and other web hosts
//   node tools/build.mjs --app    the same for a phone's store, into dist-app/: the paid roads stay shut until the store says otherwise
//   node tools/build.mjs --page   the web page, into dist-page/: the adventure too, and no content policy, because the host adds scripts of its own
// The source still runs as it is, without this step. Each version has a folder of its own, so a browser can never run an old copy after an update.
// Paths matter: the script sits two folders deep, as src/core/ does, so that ../../assets/fonts/ is right in both.
import { build, transform } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { RUN_CLIPS, trimArt } from './art.mjs';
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
      if (!app) return { contents: out, loader: 'js' };
      const shut = out.replace('APP = false', 'APP = true');
      if (shut === out) throw new Error('src/version.js has no APP to set');
      return { contents: shut, loader: 'js' };
    });
    // The art differs from version to version, because only what is used is packed. So it sits in the version's folder too, where a browser cannot mix it with an old copy.
    b.onLoad({ filter: /src[\\/]core[\\/]assets\.js$/ }, a => {
      const text = readFileSync(a.path, 'utf8'),
        out = text.replace("new URL('../../assets/'", "new URL('./art/'");
      if (out === text) throw new Error('src/core/assets.js does not say where the art is');
      return { contents: out, loader: 'js' };
    });
  },
};
// The release leaves the adventure out. This stands in for src/adventure.js and must export the same names.
const runOnly = {
  name: 'run-only',
  setup(b) {
    b.onLoad({ filter: /src[\\/]adventure\.js$/ }, () => ({
      contents: 'export const ADVENTURE = false, PLACES = {}, PAGES = {}, startBattles = () => null;',
      loader: 'js',
    }));
    // and its script, which the interface only reads from when somebody talks
    b.onLoad({ filter: /src[\\/]data[\\/]story\.js$/ }, () => ({
      contents:
        'export const CAST = {}, BANTER = [], BEAT_IDS = []; export const castId = who => who, parseLine = l => l, beat = async () => {};',
      loader: 'js',
    }));
  },
};
// Only one part is fetched apart from the rest: the soft shadows, which phones never draw. Every other import() is packed in place.
const inPlace = {
  name: 'in-place',
  setup(b) {
    b.onLoad({ filter: /src[\\/].*\.js$/ }, a => ({
      contents: readFileSync(a.path, 'utf8').replace(
        /\bimport\(('\.[^']+')\)/g,
        'Promise.resolve().then(() => require($1))',
      ),
      loader: 'js',
    }));
  },
};
/** The characters of the release. Everybody else in it is built by code. */
const CAST = ['knight'];
const page = process.argv.includes('--page'),
  app = process.argv.includes('--app'),
  OUT = join(ROOT, page ? 'dist-page' : app ? 'dist-app' : 'dist'),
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
const made = await build({
  ...common,
  entryPoints: [resolve(ROOT, entry)],
  outdir: APP,
  entryNames: 'game',
  chunkNames: '[name]-[hash]',
  splitting: true,
  format: 'esm',
  plugins: [importMap, release, ...(page ? [] : [runOnly]), inPlace],
  keepNames: false,
  metafile: true,
});
/** The scripts that game.js cannot start without */
const scripts = readdirSync(APP).filter(f => f.endsWith('.js')),
  first = Object.entries(made.metafile.outputs)
    .find(([f]) => f.endsWith('/game.js'))[1]
    .imports.filter(i => i.kind === 'import-statement')
    .map(i => basename(i.path)),
  code = scripts.map(f => readFileSync(join(APP, f), 'utf8')).join('\n');
if (scripts.length !== first.length + 2)
  throw new Error(`there should be one script to fetch later, and there are these: ${scripts.join(', ')}`);
if (!page) {
  // src/adventure.js names every part of the adventure. None of them may have come in by another way.
  const parts = [...readFileSync(at('src/adventure.js'), 'utf8').matchAll(/(?:from |import\()'\.\/([^']+)'/g)].map(
      m => `src/${m[1]}`,
    ),
    stray = parts.filter(f => made.metafile.inputs[f]);
  if (!parts.length || stray.length)
    throw new Error(`the release holds parts of the adventure: ${stray.join(', ') || 'src/adventure.js names none'}`);
}
if (!page) {
  // The run shares some code with the adventure. tools/lists/shared.json lists it, so that no more of it can slip into the release unseen.
  const shared = JSON.parse(readFileSync(at('tools/lists/shared.json'), 'utf8')),
    weigh = {};
  for (const o of Object.values(made.metafile.outputs))
    for (const [f, { bytesInOutput: n }] of Object.entries(o.inputs)) weigh[f] = (weigh[f] ?? 0) + n;
  const mixed = Object.keys(weigh).filter(
      f => weigh[f] > 0 && /^src\/(actors|battle|data|world\/(?!dash))/.test(f) && f !== 'src/world/dash.js',
    ),
    more = mixed.filter(f => !shared.includes(f)),
    gone = shared.filter(f => !mixed.includes(f));
  if (more.length)
    throw new Error(`the release now holds ${more.join(', ')}. If the run needs it, add it to tools/lists/shared.json`);
  if (gone.length)
    throw new Error(`the release no longer holds ${gone.join(', ')}. Take it out of tools/lists/shared.json`);
}
const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">\n/g)];
await build({
  ...common,
  stdin: { contents: sheets.map(m => `@import "${m[1]}";`).join('\n'), loader: 'css', resolveDir: ROOT },
  outfile: join(APP, 'game.css'),
  external: ['*.woff2'],
});

// Read by the running game: the battle stylesheet, and the two files the sound worker is made from
if (page)
  writeFileSync(
    join(APP, 'battle.css'),
    (await transform(readFileSync(at('src/battle/battle.css'), 'utf8'), { loader: 'css', minify: true })).code,
  );
for (const f of ['dsp.js', 'sfxdefs.js']) cpSync(at('src/audio', f), join(APP, f));
cpSync(at('assets/fonts'), join(OUT, 'assets/fonts'), { recursive: true });
for (const f of ['chars', 'kits', 'manifest.json']) cpSync(at('assets', f), join(APP, 'art', f), { recursive: true });
const left = await trimArt(join(APP, 'art'), code, page ? {} : { cast: CAST, clips: RUN_CLIPS });

const kept = JSON.parse(readFileSync(join(APP, 'art/manifest.json'), 'utf8')),
  art = [
    ...kept.kits.map(k => `kits/${k}.json`),
    'chars/anims_hero.json',
    page ? 'chars/anims_skel.json' : `chars/${CAST[0]}.json`,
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
  `<link rel="stylesheet" href="./${HOME}/game.css">\n${['game.js', ...first].map(f => `<link rel="modulepreload" href="./${HOME}/${f}">`).join('\n')}\n${art.map(f => `<link rel="preload" as="fetch" crossorigin href="./${HOME}/art/${f}">`).join('\n')}\n</head>`,
);
if (!page) out = out.replace(/<meta name="claude:search"[^>]*>\n/, ''); // it speaks of the adventure, and only the web page's host reads it
if (!page)
  out = out.replace(
    '<meta charset="utf-8">',
    `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${policy}">`,
  );
if (/src\/|vendor\/|https?:\/\/(?!www\.w3)/.test(out))
  throw new Error('the packed page still points outside the package');
writeFileSync(join(OUT, 'index.html'), out);

// a plain text, so the marks of the document go
writeFileSync(join(OUT, 'privacy.txt'), readFileSync(at('PRIVACY.md'), 'utf8').replace(/^#+ |\*\*/gm, ''));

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
  `Built ${VERSION}: ${files.length} files, ${mb(files.reduce((n, f) => n + size(f), 0))} MB, of which the script is ${mb(code.length)} MB. The art keeps ${left.props} props and ${left.clips} animations.`,
);
