// Leaves out of the packed game the props and animations it never uses. The repo keeps whole kits, so any prop can be used at any time.
// A prop or clip counts as used if the packed code holds its full name, so names must be written out, never put together from pieces ('d_' + kind).
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

/** The moves the release keeps. The knight's code also names those of the adventure, which nobody can make there.
 *  tools/test/clips.test.mjs fails if the run asks for one that is not here. */
export const RUN_CLIPS = [
  'Cheer',
  'Death_A',
  'Hit_A',
  'Idle',
  'Jump_Idle',
  'Jump_Land',
  'Jump_Start',
  'Running_A',
  'Sit_Floor_Idle',
  'Walking_A',
];

/** Disposes of whatever nothing points at any more: meshes first, then what they were made of */
function sweep(root) {
  const lists = ['listMeshes', 'listSkins', 'listMaterials', 'listTextures', 'listAccessors'];
  for (const l of lists) for (const x of root[l]()) if (x.listParents().every(p => p === root)) x.dispose();
}
function drop(node) {
  const all = [];
  node.traverse(n => all.push(n));
  for (const n of all) {
    for (const p of n.getMesh()?.listPrimitives() ?? []) if (n.getMesh().listParents().length <= 2) p.dispose();
    n.dispose();
  }
}

/** Rewrites the models in `assets` to hold only what `code` names. Returns what is left.
 *  cast: the only characters to keep, for a package where the code still names others. Skeletons take their moves and weapons with them. *  clips: the only moves to keep, in the same way. */
export async function trimArt(assets, code, { cast, clips } = {}) {
  const named = new Set([...code.matchAll(/(["'`])([\w-]+)\1/g)].map(m => m[2])),
    bare = new Set([...code.matchAll(/[{,]([A-Za-z_]\w*):/g)].map(m => m[1])), // a minified table writes its names without quotes
    bones = !cast || cast.some(c => c.startsWith('skel')),
    used = n => (named.has(n) || bare.has(n)) && (bones || !n.startsWith('ws_')),
    at = p => join(assets, p),
    manifest = JSON.parse(readFileSync(at('manifest.json'), 'utf8')),
    left = { props: 0, clips: 0 };
  const open = async p =>
    io.readBinary(new Uint8Array(Buffer.from(JSON.parse(readFileSync(at(p), 'utf8')).glb, 'base64')));
  const close = async (p, doc) => {
    sweep(doc.getRoot());
    // QUANTIZE packs the numbers as they are. The other method rounds them.
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    const glb = Buffer.from(await io.writeBinary(doc)).toString('base64');
    writeFileSync(at(p), JSON.stringify({ glb }));
  };
  for (const c of Object.keys(manifest.chars))
    if (cast && !cast.includes(c)) {
      rmSync(at(`chars/${c}.json`));
      delete manifest.chars[c];
    }
  if (!bones) {
    rmSync(at('chars/anims_skel.json'));
    delete manifest.anims_skel;
  }
  for (const kit of [...manifest.kits]) {
    const p = `kits/${kit}.json`,
      doc = await open(p),
      before = left.props;
    for (const n of doc.getRoot().listScenes()[0].listChildren())
      if (used(n.getName())) left.props++;
      else drop(n);
    if (left.props > before) await close(p, doc);
    else {
      rmSync(at(p));
      manifest.kits.splice(manifest.kits.indexOf(kit), 1);
    }
  }
  for (const rig of bones ? ['hero', 'skel'] : ['hero']) {
    const p = `chars/anims_${rig}.json`,
      doc = await open(p);
    for (const a of doc.getRoot().listAnimations()) {
      if (clips ? clips.includes(a.getName()) : used(a.getName())) {
        left.clips++;
        continue;
      }
      for (const x of [...a.listChannels(), ...a.listSamplers(), a]) x.dispose();
    }
    await close(p, doc);
  }
  for (const id of Object.keys(manifest.props)) if (!used(id)) delete manifest.props[id];
  writeFileSync(at('manifest.json'), JSON.stringify(manifest));
  return left;
}
