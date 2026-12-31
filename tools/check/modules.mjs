// Follows every import from index.html's entry point. Fails on a missing file, a missing export,
// or a package that the page's import map does not list. Nothing is written to disk.
import { readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { build } from 'esbuild';
import { ROOT, entry, importMap } from '../page.mjs';

const result = await build({
  entryPoints: [resolve(ROOT, entry)],
  bundle: true,
  write: false,
  metafile: true,
  format: 'esm',
  outdir: 'unused',
  absWorkingDir: ROOT,
  plugins: [importMap],
  logLevel: 'error',
  // esbuild only warns when `ns.name` is read from a module that does not export it
  logOverride: { 'import-is-undefined': 'error' },
}).catch(() => process.exit(1));

const used = new Set(Object.keys(result.metafile.inputs));
const unused = readdirSync(join(ROOT, 'src'), { recursive: true })
  .map(f => 'src/' + f.replaceAll('\\', '/'))
  .filter(f => f.endsWith('.js') && !used.has(f));
if (unused.length) {
  console.error('These files are never loaded by the game:\n  ' + unused.join('\n  '));
  process.exit(1);
}
console.log(`Modules: ${used.size} files load and link.`);
