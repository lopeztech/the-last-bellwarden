// Checks the packed art against what the game asks for.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const problems = [],
  bad = m => problems.push(m);
const json = p => {
  try {
    return JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
  } catch (e) {
    bad(`${p}: ${e.message}`);
    return null;
  }
};

/** Reads the node, mesh and animation names out of a packed .glb */
function contents(path) {
  const buf = Buffer.from(json(path)?.glb ?? '', 'base64');
  if (buf.length < 20 || buf.toString('latin1', 0, 4) !== 'glTF') {
    bad(`${path}: not a packed glTF model`);
    return null;
  }
  if (buf.readUInt32LE(8) !== buf.length) {
    bad(`${path}: cut short (${buf.length} of ${buf.readUInt32LE(8)} bytes)`);
    return null;
  }
  return JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
}

const manifest = json('assets/manifest.json') ?? { kits: [], chars: {}, props: {} };
const props = new Set();
for (const k of manifest.kits) {
  const g = contents(`assets/kits/${k}.json`);
  if (!g) continue;
  for (const i of g.scenes[g.scene ?? 0].nodes) props.add(g.nodes[i].name);
}
for (const c of Object.keys(manifest.chars)) contents(`assets/chars/${c}.json`);
for (const a of ['hero', 'skel'])
  if (contents(`assets/chars/anims_${a}.json`)?.animations?.length === 0) bad(`anims_${a}.json has no animations`);
for (const id of Object.keys(manifest.props))
  if (!props.has(id)) bad(`manifest.json lists prop ${id}, but no kit holds it`);

// Every prop named in full in the code must exist. A name put together from pieces would be lost when the game is packed (tools/art.mjs).
let named = 0;
for (const f of readdirSync(join(ROOT, 'src'), { recursive: true })) {
  if (!f.endsWith('.js')) continue;
  const text = readFileSync(join(ROOT, 'src', f), 'utf8');
  for (const [piece] of text.matchAll(/(['"`])(?:[dmhw]|ws)_[\w-]*(?:\1\s*\+(?!\+)|\$\{)/g))
    if (!/_stray_/.test(piece)) bad(`src/${f}: write prop names in full, not as ${piece} …`);
  for (const [, id] of text.matchAll(/\b(?:prop|instances)\(\s*'([^']+)'\s*[,)]/g)) {
    named++;
    if (!props.has(id)) bad(`src/${f}: no prop called ${id}`);
  }
}

let total = 0;
for (const d of ['assets', 'src', 'vendor'])
  for (const f of readdirSync(join(ROOT, d), { recursive: true })) {
    const s = statSync(join(ROOT, d, f));
    if (s.isFile()) total += s.size;
  }
const mb = total / 1048576,
  LIMIT = 40;
if (mb > LIMIT)
  bad(
    `The game is ${mb.toFixed(1)} MB. The limit is ${LIMIT} MB, to keep loading quick. Raise LIMIT in tools/check/assets.mjs if the growth is intended.`,
  );

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(
  `Assets: ${props.size} props and ${Object.keys(manifest.chars).length} characters are intact, ${named} named uses resolve, ${mb.toFixed(1)} MB in all.`,
);
