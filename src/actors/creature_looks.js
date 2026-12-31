// Dresses a creature as one of its kin: turns its colours round the wheel and gives it something of its own to wear, so each kind reads at a glance.
import * as THREE from 'three';
import { bodyMat, glowMat, mesh, tube, TAU } from './creatures_lib.js';

const hsl = { h: 0, s: 0, l: 0 };
function turn(c, { hue = 0, sat = 1, light = 1 }) {
  const top = Math.max(1, c.r, c.g, c.b); c.multiplyScalar(1 / top); c.getHSL(hsl);
  c.setHSL((hsl.h + hue + 2) % 1, Math.min(1, hsl.s * sat), Math.min(.94, hsl.l * light)); return c.multiplyScalar(top);
}
const flat = color => bodyMat({ color, vertexColors: false, rough: .4, rim: color, rimAmt: .4 });

/** each adds its parts to the anchor given; r is about half the width of the head there */
const DECKS = {
  flame(add, r) { const hot = glowMat(0xff8a2a, 1.7), core = glowMat(0xffe07a, 1.9); for (const [x, z, h] of [[0, 0, 1], [.5, .1, .62], [-.5, -.05, .7], [.1, -.5, .55]]) { add(new THREE.ConeGeometry(.24 * r, 1.1 * h * r, 9), hot, [x * r, .5 * h * r, z * r], [0, 0, -x * .5]); add(new THREE.ConeGeometry(.12 * r, .6 * h * r, 8), core, [x * r, .34 * h * r, (z + .13) * r], [0, 0, -x * .5]); } },
  icicles(add, r) { const ice = flat(0xc9f3ff); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3, h = .55 + .35 * (i % 2); add(new THREE.ConeGeometry(.13 * r, h * r, 5), ice, [Math.sin(a) * .55 * r, h * .4 * r, Math.cos(a) * .55 * r], [Math.cos(a) * .45, 0, -Math.sin(a) * .45]); } },
  crown(add, r) { const gold = flat(0xffc53d), gem = glowMat(0x5fe3e0, 1.6); add(new THREE.CylinderGeometry(.52 * r, .46 * r, .24 * r, 18, 1, true), Object.assign(gold, { side: THREE.DoubleSide }), [0, .12 * r, 0]); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; add(new THREE.ConeGeometry(.12 * r, .34 * r, 5), gold, [Math.sin(a) * .5 * r, .38 * r, Math.cos(a) * .5 * r]); } add(new THREE.OctahedronGeometry(.11 * r), gem, [0, .14 * r, .52 * r]); },
  horns(add, r) { const m = glowMat(0xffe45c, 1.35); for (const s of [-1, 1]) { const q = [[.35, 0], [.75, .4], [.5, .5], [.95, 1.05]]; for (let i = 1; i < q.length; i++) { const [a, b] = [q[i - 1], q[i]]; add(tube([[a[0] * s * r, a[1] * r, 0], [(a[0] + b[0]) / 2 * s * r, (a[1] + b[1]) / 2 * r, 0], [b[0] * s * r, b[1] * r, 0]], t => (.1 - i * .02 - t * .02) * r, { seg: 4, rad: 6 }), m, [0, 0, 0]); } } },
  halo(add, r) { const m = glowMat(0xffe9a8, 1.7); add(new THREE.TorusGeometry(.72 * r, .055 * r, 8, 36), m, [0, .5 * r, 0], [Math.PI / 2 - .15, 0, 0]); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; add(new THREE.ConeGeometry(.07 * r, .28 * r, 5), m, [Math.sin(a) * .92 * r, .5 * r, Math.cos(a) * .92 * r], [Math.PI / 2, 0, -a]); } },
  flowers(add, r) { const eye = flat(0xffd35c); for (const [x, z, c] of [[0, .25, 0xff9ac8], [.5, -.1, 0xfff3dc], [-.48, .02, 0xffb35c], [.1, -.5, 0xb7a6ff]]) { const m = flat(c); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; add(new THREE.SphereGeometry(.13 * r, 9, 6), m, [(x + Math.sin(a) * .15) * r, .16 * r, (z + Math.cos(a) * .15) * r]); } add(new THREE.SphereGeometry(.09 * r, 9, 6), eye, [x * r, .22 * r, z * r]); } },
};
const HEAD = { murkling: .62, gloomwisp: .62, thornback: .6 };

export function dress(c, look) {
  const seen = new Set(), rgb = new THREE.Color();
  c.root.traverse(o => {
    if (!o.isMesh) return;
    const col = o.geometry.attributes.color;
    if (col && !seen.has(o.geometry)) { seen.add(o.geometry); for (let i = 0; i < col.count; i++) { turn(rgb.fromBufferAttribute(col, i), look); col.setXYZ(i, rgb.r, rgb.g, rgb.b); } }
    for (const m of [].concat(o.material)) { if (seen.has(m)) continue; seen.add(m); const u = m.userData; if (u.base && c.id !== 'gloomwisp') continue;                       // mouths and eyes keep their own light; a lantern's flame does not
      if (!m.vertexColors) turn(m.color, look); if (u.base) turn(u.base, look); if (u.creature) { turn(u.creature.uRimC.value, look); turn(u.creature.uGlow.value, look); } }
  });
  const add = (geo, mat, pos, rot) => c.head.add(mesh(geo, mat, { pos, rot })); DECKS[look.deck]?.(add, HEAD[c.id] ?? .6);
  c.collect(); return c;
}
