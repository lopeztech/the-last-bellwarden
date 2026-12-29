// Follows every import from index.html's entry point. Fails on a missing file, a missing export,
// or a package that the page's import map does not list. Nothing is written to disk.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, relative, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
const entry = html.match(/<script type="module" src="([^"]+)"/)[1];

const importMap = {
  name: 'page-import-map',
  setup(b) {
    b.onResolve({ filter: /^[^./]/ }, a => {
      if (a.kind === 'entry-point') return;
      const exact = imports[a.path];
      const prefix = Object.keys(imports).filter(k => k.endsWith('/') && a.path.startsWith(k)).sort((x, y) => y.length - x.length)[0];
      const target = exact ?? (prefix && imports[prefix] + a.path.slice(prefix.length));
      if (!target) return { errors: [{ text: `"${a.path}" is not in the import map in index.html` }] };
      return { path: resolve(ROOT, target) };
    });
    // The browser needs the exact file name, so do not let esbuild guess an extension.
    b.onResolve({ filter: /^\.{1,2}\// }, a => {
      const path = resolve(a.resolveDir, a.path);
      return existsSync(path) ? { path } : { errors: [{ text: `no file at ${relative(ROOT, path)}` }] };
    });
  },
};

const result = await build({
  entryPoints: [resolve(ROOT, entry)], bundle: true, write: false, metafile: true, format: 'esm', outdir: 'unused',
  absWorkingDir: ROOT, plugins: [importMap], logLevel: 'error',
  // esbuild only warns when `ns.name` is read from a module that does not export it
  logOverride: { 'import-is-undefined': 'error' },
}).catch(() => process.exit(1));

const used = new Set(Object.keys(result.metafile.inputs));
const unused = readdirSync(join(ROOT, 'src'), { recursive: true }).map(f => 'src/' + f.replaceAll('\\', '/')).filter(f => f.endsWith('.js') && !used.has(f));
if (unused.length) { console.error('These files are never loaded by the game:\n  ' + unused.join('\n  ')); process.exit(1); }
console.log(`Modules: ${used.size} files load and link.`);
