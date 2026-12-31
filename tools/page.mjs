// What index.html says the game is made of: its entry point and import map, as a plugin that makes esbuild resolve names just as the browser does.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, relative, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
export const entry = html.match(/<script type="module" src="([^"]+)"/)[1];

export const importMap = {
  name: 'page-import-map',
  setup(b) {
    b.onResolve({ filter: /^[^./]/ }, a => {
      if (a.kind === 'entry-point') return;
      const exact = imports[a.path];
      const prefix = Object.keys(imports)
        .filter(k => k.endsWith('/') && a.path.startsWith(k))
        .sort((x, y) => y.length - x.length)[0];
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
