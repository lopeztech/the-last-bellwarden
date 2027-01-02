// Toast, a baby dragon the colour of toast, and its mother. Same shapes and gold horns, and each has wings of the other's colour,
// so that anyone can see whose child it is.
// baby_dragon:   .growth 0..1 (hatchling to half grown), .shell (the piece of egg it wears). Clips: Idle, Run, Jump, Fly, Roar, Fire, Sleep, Cheer, Ride (holding on to a shoulder).
// mother_dragon: clips Idle (standing), Fly, Glide, Roar, Fire. Her head alone is as big as Leo.
// Both face +z, have .mouth (an anchor to throw fire from) and .gaze(x, y) in -1..1.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, smooth } from '../core/ctx.js';
import {
  Creature,
  Eye,
  TAU,
  noise3,
  sculpt,
  paint,
  mix3,
  bodyMat,
  glowMat,
  mesh,
  tube,
  bump,
} from './creatures_lib.js';

const BABY = {
    skin: ['#a8501c', '#ec9a3c', '#ffd98a'],
    belly: '#fff0c8',
    horn: ['#c98a34', '#fff0b8'],
    fin: ['#6a35b0', '#b98af5'],
  },
  MOTHER = {
    skin: ['#1c1136', '#46307a', '#8f78c8'],
    belly: '#d99a86',
    horn: ['#8a5520', '#ffd98c'],
    fin: ['#a8324a', '#ff8a55'],
  };
const col = new THREE.Color();
const ramp = (c, [a, b, d], t) =>
  mix3(
    c,
    d
      ? [
          [0, a],
          [0.5, b],
          [1, d],
        ]
      : [
          [0, a],
          [1, b],
        ],
    t,
  );
/** Skin: dark under, light on top, with a paler belly where belly(p, n) says so */
const hide = (g, look, belly, f = 3) =>
  paint(g, (p, n, c) => {
    ramp(c, look.skin, 0.42 + n.y * 0.34 + noise3(p.x * f, p.y * f, p.z * f) * 0.16);
    const k = clamp(belly?.(p, n) ?? 0);
    if (k) c.lerp(col.set(look.belly), k);
  });
const plain = (g, pair, t) => paint(g, (p, n, c) => ramp(c, pair, t(p, n)));
/** A solid drawn through rings: [z, y, half width, height above, depth below] */
function loft(rings, seg = 20, steps = 6) {
  const at = t => {
    const i = Math.min(rings.length - 2, Math.floor(t)),
      k = t - i,
      P = j => rings[clamp(j, 0, rings.length - 1)];
    return rings[0].map((_, c) => {
      const [a, b, d, e] = [P(i - 1)[c], P(i)[c], P(i + 1)[c], P(i + 2)[c]];
      return 0.5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k ** 3);
    });
  };
  const n = (rings.length - 1) * steps,
    pos = [],
    idx = [];
  for (let i = 0; i <= n; i++) {
    const [z, y, w, up, dn] = at(i / steps);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU,
        s = Math.sin(a);
      pos.push(Math.cos(a) * Math.max(0, w), y + s * Math.max(0, s > 0 ? up : dn), z);
      if (i && j) {
        const k = i * (seg + 1) + j;
        idx.push(k, k - 1, k - seg - 2, k, k - seg - 2, k - seg - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return sculpt(g, () => {});
}
/** Hangs a shape on a row of bones along one axis, so that it bends smoothly */
function boned(geo, mat, count, length, axis) {
  const p = geo.attributes.position,
    step = length / count,
    si = [],
    sw = [];
  for (let i = 0; i < p.count; i++) {
    const f = clamp(Math.abs(axis === 'x' ? p.getX(i) : p.getZ(i)) / step - 0.5, 0, count - 1),
      a = Math.min(count - 1, Math.floor(f)),
      b = Math.min(count - 1, a + 1);
    si.push(a, b, 0, 0);
    sw.push(1 - (f - a), f - a, 0, 0);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return bones => {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), length * 1.3); // however it bends
    m.add(bones[0]);
    m.updateMatrixWorld(true);
    m.bind(new THREE.Skeleton(bones));
    return m;
  };
}
const boneRow = (count, x, z) =>
  Array.from({ length: count }, (_, i) => {
    const b = new THREE.Bone();
    if (i) b.position.set(x, 0, z);
    return b;
  }).map((b, i, all) => (i && all[i - 1].add(b), b));
/** A tail or neck from the origin along dir (+1 or -1) on z */
function limb(look, mat, { count, length, dir, radius, fins, belly = 0.5 }) {
  const g = new THREE.CylinderGeometry(1, 1, length, 14, count * 4, true);
  g.rotateX(dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  g.translate(0, 0, (dir * length) / 2);
  sculpt(g, p => {
    const r = radius(Math.abs(p.z) / length);
    p.x *= r;
    p.y *= r;
  });
  const parts = [hide(g, look, (p, n) => smooth(-belly, -0.95, n.y) * 0.9)];
  for (let i = 0; i < fins.count; i++) {
    const t = lerp(fins.from ?? 0.04, fins.to ?? 0.9, i / Math.max(1, fins.count - 1)),
      h = fins.size * (1 - 0.55 * Math.abs(t - 0.3)),
      c = new THREE.ConeGeometry(h * 0.42, h, 5);
    c.scale(0.45, 1, 1);
    c.rotateX(-dir * 0.5 * (dir > 0 ? 1 : -1) * dir);
    c.translate(0, radius(t) + h * 0.34, dir * t * length);
    parts.push(plain(c, look.fin, p => (p.y - radius(t)) / h));
  }
  const bones = boneRow(count, 0, (dir * length) / count),
    geo = mergeGeometries(parts.map(q => (q.index ? q.toNonIndexed() : q)).map(strip));
  return { mesh: boned(geo, mat, count, length, 'z')(bones), bones };
}
const strip = g => {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  // a corner squeezed to nothing has no direction of its own, and would shine white
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 0.5)) n.setXYZ(i, 0, 1, 0);
  return g;
};
/** The same flat shape for the other side, still facing the same way */
function mirror(g) {
  g.scale(-1, 1, 1);
  const i = g.index.array;
  for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
  g.computeVertexNormals();
}
/** A wing from the shoulder along side*x: skin between long fingers, on three bones */
function wing(look, mat, { side, span, chord, fingers, thick }) {
  const U = 30,
    Vn = 6,
    lead = u =>
      -chord * 0.32 * Math.sin(Math.min(1, u * 1.5) * Math.PI * 0.5) + chord * 0.62 * Math.max(0, u - 0.45) ** 1.5,
    trail = u => {
      const s = Math.abs(Math.sin(u * fingers * Math.PI)); // the skin is drawn in between two fingers
      return lerp(
        chord * (1 - 0.18 * u) * (0.84 - 0.2 * s),
        lead(1) + chord * 0.02,
        Math.max(0, (u - 0.55) / 0.45) ** 1.7,
      );
    },
    pos = [],
    idx = [];
  for (let i = 0; i <= U; i++)
    for (let j = 0; j <= Vn; j++) {
      const u = i / U,
        v = j / Vn;
      pos.push(side * u * span, Math.sin(v * Math.PI) * chord * 0.09 * (1 - u * 0.5), -lerp(lead(u), trail(u), v));
      if (i && j) {
        const k = i * (Vn + 1) + j,
          q = k - Vn - 1;
        if (side > 0) idx.push(k, q - 1, q, k, k - 1, q - 1);
        else idx.push(k, q, q - 1, k, q - 1, k - 1);
      }
    }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skin.setIndex(idx);
  skin.computeVertexNormals();
  const parts = [
    paint(skin, (p, n, c) => {
      const u = Math.abs(p.x) / span;
      ramp(c, look.fin, 0.12 + 0.75 * clamp(-p.z / chord) + noise3(p.x * 2, 0, p.z * 2) * 0.12);
      c.multiplyScalar(1 - 0.25 * (1 - u));
    }),
  ];
  const rib = (pts, r) =>
    parts.push(
      hide(
        tube(pts, t => r * (1 - 0.72 * t), { seg: 14, rad: 7 }),
        look,
      ),
    );
  const P = (u, v) => [
    side * u * span,
    0.02 + Math.sin(v * Math.PI) * chord * 0.09 * (1 - u * 0.5),
    -lerp(lead(u), trail(u), v),
  ];
  rib(
    [0, 0.2, 0.42, 0.7, 1].map(u => P(u, 0)),
    thick,
  );
  for (let f = 1; f < fingers; f++) {
    const u = f / fingers,
      a = P(Math.max(0.3, u * 0.72), 0),
      b = P(u, 1);
    rib([a, a.map((x, i) => lerp(x, b[i], 0.5) + (i === 1 ? chord * 0.06 : 0)), b], thick * 0.6);
  }
  const claw = new THREE.ConeGeometry(thick * 0.9, thick * 4, 6);
  claw.rotateX(0.9);
  claw.translate(...P(0.42, -0.03));
  parts.push(plain(claw, look.horn, p => p.y / thick));
  const bones = boneRow(3, (side * span) / 3, 0),
    geo = mergeGeometries(parts.map(q => strip(q.index ? q.toNonIndexed() : q)));
  return { mesh: boned(geo, mat, 3, span, 'x')(bones), bones, side };
}
const horn = (look, pts, r) =>
  plain(
    tube(pts, t => r * clamp(1 - t) ** 0.8 + 0.004, { seg: 14, rad: 8 }),
    look.horn,
    p => (p.y - pts[0][1]) / Math.max(0.1, pts.at(-1)[1] - pts[0][1]),
  );

class Dragon extends Creature {
  collect() {
    super.collect();
    // the eyes are small things, but a face without its pupils is worse than what dropping them saves
    this.root.traverse(o => {
      if (o.isMesh) o.userData.noDetail = true;
    });
  }
  clip(n) {
    return (
      {
        Running_A: 'Run',
        Running_B: 'Run',
        Walking_A: 'Run',
        Jump_Idle: 'Jump',
        Taunt: 'Roar',
        Cast: 'Fire',
        Attack: 'Fire',
      }[n] ?? (this.LOOPS.includes(n) || this.constructor.DUR[n] ? n : n.startsWith('Idle') ? 'Idle' : null)
    );
  }
  play(name, { loop = true, speed = 1, onEnd = null, at = 0 } = {}) {
    const n = this.clip(name) ?? 'Idle';
    loop = loop && this.LOOPS.includes(n);
    if (this.name === n && loop && this.loop) {
      this.speed = speed;
      return this;
    }
    Object.assign(this, { name: n, loop, speed, onEnd, ended: false, t: loop ? this.t : at });
    return this;
  }
  gaze(x, y) {
    this.want = [x, y];
  }
  /** up: how high the wings are held, -1..1. open: 0 folded, 1 spread */
  flap(up, lag, open) {
    for (const w of this.wings) {
      const s = w.side,
        [a, b, c] = w.bones;
      a.rotation.set(0, s * (1 - open) * 1.05, s * (up * 0.75 + 0.15 + (1 - open) * 0.5));
      b.rotation.set(0, s * (1 - open) * 0.75, s * (lag * 0.55 - (1 - open) * 0.4));
      c.rotation.set(0, s * (1 - open) * 0.5, s * lag * 0.45);
    }
  }
}

export class BabyDragon extends Dragon {
  static DUR = { ...Creature.DUR, Roar: 1.1, Fire: 1, Cheer: 1.2, Hit_A: 0.5 };
  LOOPS = ['Idle', 'Run', 'Jump', 'Fly', 'Sleep', 'Ride'];
  constructor(o = {}) {
    super('baby_dragon', { scale: 0.62, height: 1.55, radius: 0.6, ...o });
    const L = BABY,
      skin = bodyMat({ rough: 0.5, rim: 0xffe9b0, rimAmt: 0.4, rimPower: 2.6, id: 'dragon' }),
      thin = bodyMat({
        rough: 0.55,
        rim: 0xd8b8ff,
        rimAmt: 0.35,
        side: THREE.DoubleSide,
        emissive: 0x14062a,
        id: 'dragon',
      }),
      B = (this.body = new THREE.Group());
    this.base = this.model.scale.x;
    this.model.add(B);
    const tum = sculpt(new THREE.SphereGeometry(0.4, 22, 16), p => {
      const t = (p.y + 0.4) / 0.8;
      p.x *= 1.08 - 0.26 * t;
      p.z *= 1.06 - 0.3 * t;
      p.y *= 1.08;
    });
    B.add(
      mesh(
        hide(tum, L, (p, n) => smooth(0.25, 0.62, n.z - Math.abs(p.x) * 0.9) * 0.95),
        skin,
        { pos: [0, 0.5, 0] },
      ),
    );
    // head: half of what you look at
    const H = (this.headG = new THREE.Group());
    H.position.set(0, 0.86, 0.04);
    B.add(H);
    const skull = sculpt(new THREE.SphereGeometry(0.46, 32, 24), p => {
      const d = Math.exp(-((p.x / 0.25) ** 2) - ((p.y + 0.13) / 0.15) ** 2) * (p.z > 0 ? 1 : 0);
      p.z += d * 0.17;
      p.x *= 1.08 + 0.05 * Math.exp(-(((p.y + 0.12) / 0.16) ** 2));
      p.y *= 0.92;
      if (p.y > 0.2) p.z -= (p.y - 0.2) * 0.25;
    });
    hide(skull, L, (p, n) => smooth(-0.14, -0.3, p.y) * smooth(-0.1, 0.25, p.z) * 0.9);
    paint2(skull, (p, c) => {
      const m = Math.exp(-(((Math.abs(p.x) - 0.33) / 0.09) ** 2) - ((p.y + 0.1) / 0.07) ** 2) * (p.z > 0.1 ? 1 : 0);
      c.lerp(col.set('#ff6a50'), m * 0.7);
      const dot =
        Math.exp(-(((Math.abs(p.x) - 0.07) / 0.022) ** 2) - ((p.y + 0.06) / 0.018) ** 2) * (p.z > 0.4 ? 1 : 0);
      c.lerp(col.set('#5a2410'), dot);
    });
    H.add(mesh(skull, skin, { pos: [0, 0.3, 0.02] }));
    const Hm = new THREE.Group();
    Hm.position.set(0, 0.3, 0.02);
    H.add(Hm);
    // mouth: a smile that opens
    const M = (this.mouthG = new THREE.Group());
    M.position.set(0, -0.2, 0.545);
    M.rotation.x = 0.35;
    Hm.add(M);
    const gape = mesh(new THREE.SphereGeometry(0.13, 20, 14), glowMat(0x7a1838, 1), { shadow: false });
    gape.scale.set(1, 0.7, 0.4);
    const tongue = mesh(new THREE.SphereGeometry(0.08, 14, 10), glowMat(0xff7d8c, 1), {
      pos: [0, -0.045, 0.03],
      shadow: false,
    });
    tongue.scale.set(1, 0.5, 0.4);
    M.add(gape, tongue);
    this.smile = mesh(
      tube(
        [
          [-0.15, 0.035, -0.05],
          [-0.08, -0.02, 0.01],
          [0, -0.035, 0.022],
          [0.08, -0.02, 0.01],
          [0.15, 0.035, -0.05],
        ],
        t => 0.013 * Math.sin(Math.PI * (0.15 + 0.7 * t)) + 0.003,
        { seg: 20, rad: 6 },
      ),
      glowMat(0x5a2410, 1),
      { shadow: false },
    );
    M.add(this.smile);
    for (const s of [-1, 1]) {
      const f = mesh(
        plain(new THREE.ConeGeometry(0.022, 0.055, 6), ['#fff7e0', '#ffffff'], () => 0.5),
        skin,
        {
          pos: [s * 0.055, 0.025, 0.04],
          rot: [Math.PI, 0, 0],
          shadow: false,
        },
      );
      M.add(f);
      (this.fangs ??= []).push(f);
    }
    const lid = bodyMat({ color: 0xe08a34, rough: 0.5, vertexColors: false, rim: 0xffe9b0, rimAmt: 0.3, id: 'dragon' });
    this.eyeList = [-1, 1].map(s => {
      const e = new Eye({
        r: 0.145,
        lid,
        side: s,
        tall: 1.2,
        iris: 0x2a1438,
        white: 0xffffff,
        whiteI: 1,
        pupil: 0.7,
        depth: 0.5,
      });
      e.root.position.set(s * 0.215, 0.05, 0.385);
      e.root.rotation.set(-0.06, s * 0.42, 0);
      Hm.add(e.root);
      return e;
    });
    this.horns = [-1, 1].map(s => {
      const g = new THREE.Group();
      g.position.set(s * 0.2, 0.32, -0.04);
      g.add(
        mesh(
          horn(L, [[0, 0, 0], [s * 0.04, 0.12, -0.03], [s * 0.06, 0.2, -0.1]], 0.06), // prettier-ignore
          skin,
        ),
      );
      Hm.add(g);
      return g;
    });
    this.ears = [-1, 1].map(s => {
      const g = new THREE.Group(),
        sh = new THREE.Shape();
      sh.moveTo(0, -0.07);
      sh.quadraticCurveTo(0.2, -0.1, 0.34, 0.07);
      sh.quadraticCurveTo(0.22, 0.05, 0.23, 0.14);
      sh.quadraticCurveTo(0.1, 0.1, 0, 0.1);
      const q = new THREE.ShapeGeometry(sh, 8);
      if (s < 0) mirror(q);
      g.position.set(s * 0.43, 0.06, -0.06);
      g.rotation.y = s * 0.5;
      g.add(
        mesh(
          plain(q, L.fin, p => Math.abs(p.x) / 0.3),
          thin,
        ),
      );
      Hm.add(g);
      return g;
    });
    for (const [y, z, h] of [
      [0.43, -0.02, 0.15],
      [0.37, -0.22, 0.17],
      [0.2, -0.38, 0.15],
    ]) {
      const c = new THREE.ConeGeometry(h * 0.42, h, 5);
      c.scale(0.5, 1, 1);
      Hm.add(
        mesh(
          plain(c, L.fin, p => p.y / h + 0.5),
          skin,
          { pos: [0, y, z], rot: [-Math.atan2(-z, y + 0.1), 0, 0] },
        ),
      );
    }
    for (const [y, z, h] of [
      [0.78, -0.3, 0.13],
      [0.6, -0.4, 0.13],
    ]) {
      const c = new THREE.ConeGeometry(h * 0.42, h, 5);
      c.scale(0.5, 1, 1);
      B.add(
        mesh(
          plain(c, L.fin, p => p.y / h + 0.5),
          skin,
          { pos: [0, y, z], rot: [-1, 0, 0] },
        ),
      );
    }
    // the last piece of the egg, which it will not take off
    this.shellG = new THREE.Group();
    this.shellG.position.set(0.02, 0.2, 0.0);
    this.shellG.rotation.set(-0.08, 0, -0.16);
    this.shellG.add(
      mesh(
        eggPiece(0.5, 0.42),
        bodyMat({ rough: 0.5, side: THREE.DoubleSide, rim: 0xffffff, rimAmt: 0.25, id: 'dragon' }),
      ),
    );
    Hm.add(this.shellG);
    // limbs
    const foot = (r, l) => {
      const g = new THREE.SphereGeometry(r, 16, 12);
      g.scale(0.9, 0.72, 1.3);
      g.translate(0, -l, r * 0.35);
      const leg = new THREE.CapsuleGeometry(r * 0.72, l, 6, 12);
      leg.translate(0, -l * 0.45, 0);
      const parts = [hide(g, L), hide(leg, L)];
      for (const x of [-0.5, 0, 0.5]) {
        const c = new THREE.ConeGeometry(r * 0.2, r * 0.5, 6);
        c.rotateX(Math.PI / 2);
        c.translate(x * r, -l - r * 0.25, r * 1.6);
        parts.push(plain(c, L.horn, () => 0.9));
      }
      return mergeGeometries(parts.map(q => strip(q.toNonIndexed())));
    };
    this.legs = [-1, 1].map(s => {
      const g = new THREE.Group();
      g.position.set(s * 0.21, 0.31, 0);
      g.add(mesh(foot(0.14, 0.2), skin));
      B.add(g);
      return g;
    });
    this.arms = [-1, 1].map(s => {
      const g = new THREE.Group();
      g.position.set(s * 0.28, 0.66, 0.14);
      g.add(mesh(foot(0.075, 0.16), skin));
      B.add(g);
      return g;
    });
    const T = limb(L, skin, {
      count: 5,
      length: 0.85,
      dir: -1,
      radius: t => 0.21 * clamp(1 - t) ** 0.75 + 0.012,
      fins: { count: 4, size: 0.11, from: 0.12, to: 0.66 },
    });
    T.mesh.position.set(0, 0.36, -0.26);
    B.add(T.mesh);
    this.tail = T.bones;
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0.02);
    leaf.quadraticCurveTo(0.16, -0.04, 0.05, -0.28);
    leaf.lineTo(0, -0.34);
    leaf.lineTo(-0.05, -0.28);
    leaf.quadraticCurveTo(-0.16, -0.04, 0, 0.02);
    const lg = new THREE.ShapeGeometry(leaf, 6);
    lg.rotateX(Math.PI / 2);
    this.tail.at(-1).add(
      mesh(
        plain(lg, L.fin, p => -p.z * 3),
        thin,
        { pos: [0, 0, -0.14] },
      ),
    );
    this.wings = [-1, 1].map(s => {
      const w = wing(L, thin, { side: s, span: 0.72, chord: 0.5, fingers: 3, thick: 0.028 });
      w.mesh.position.set(s * 0.17, 0.74, -0.2);
      B.add(w.mesh);
      return w;
    });
    this.puff = mesh(new THREE.SphereGeometry(0.16, 16, 12), glowMat(0xff9a2e, 2, { opacity: 0.9, additive: true }), {
      shadow: false,
    });
    this.puff.visible = false;
    H.add(this.puff);
    this.anchor('mouth', Hm, [0, -0.16, 0.66]);
    this.anchor('head', Hm, [0, 0.3, 0]);
    this.anchor('chest', B, [0, 0.55, 0]);
    this.anchor('handR', B, [0.3, 0.5, 0.2]);
    this.anchor('handL', B, [-0.3, 0.5, 0.2]);
    this.collect();
    this.growth = o.growth ?? 0;
    this.s = { y: 0, lean: 0, up: 0, open: 0.35, gape: 0, lid: 1, yaw: 0, nod: 0, tail: 0 };
    this.name = 'Idle';
  }
  /** 0 just hatched, 1 as tall as Leo's shoulder: a longer body under a head that grows less, with proper wings and horns */
  set growth(g) {
    this._g = g = clamp(g);
    this.model.scale.setScalar(this.base * (1 + 0.75 * g));
    this.headG.scale.setScalar(1 - 0.2 * g);
    for (const w of this.wings) w.mesh.scale.setScalar(0.85 + 1.15 * g);
    for (const h of this.horns) h.scale.setScalar(0.75 + 1.1 * g);
    this.shellG.visible = this.shell ?? g < 0.25;
    this.height = 1.55 * this.base * (1 + 0.7 * g);
  }
  /** A hat, from actors/hats.js, or null. He takes the piece of egg off for it. */
  set hat(o) {
    this._hat?.removeFromParent();
    this._hat = o;
    if (o) this.shellG.parent.add(o);
    this.shell = o ? false : undefined;
    this.growth = this._g;
  }
  get growth() {
    return this._g;
  }
  pose(dt, n, t, k) {
    const S = this.s,
      T = this.time,
      w = { y: 0, lean: 0, open: 0.3, gape: 0, lid: 1, yaw: 0, nod: 0 };
    let up = Math.sin(T * 2) * 0.08,
      lag = 0,
      step = 0,
      sq = 1,
      fast = 12,
      wag = 0.35,
      rate = 3,
      arms = 0.35;
    if (n === 'Idle') {
      sq = 1 + 0.03 * Math.sin(T * 3.4);
      w.nod = Math.sin(T * 1.1) * 0.05;
      w.yaw = Math.sin(T * 0.6) * 0.3 * smooth(0.2, 0.7, Math.sin(T * 0.37));
      if (T % 5 < 0.5) up = Math.sin(T * 26) * 0.5; // a shiver of the wings
    } else if (n === 'Run') {
      step = t * 15;
      w.y = Math.abs(Math.sin(step)) * 0.12;
      w.lean = 0.3;
      w.nod = -0.22;
      w.open = 0.75;
      w.gape = 0.45;
      up = Math.sin(step) * 0.7;
      lag = Math.sin(step - 1) * 0.7;
      sq = 1 + 0.06 * Math.cos(step * 2);
      wag = 0.5;
      rate = 9;
      arms = 1.1;
    } else if (n === 'Jump' || n === 'Fly') {
      const f = t * (n === 'Jump' ? 24 : 17);
      up = Math.sin(f) * 0.95;
      lag = Math.sin(f - 0.9) * 0.9;
      w.y = n === 'Fly' ? 0.35 + Math.sin(f - 1.6) * 0.05 : 0.05;
      w.lean = n === 'Fly' ? 0.55 : -0.1;
      w.nod = n === 'Fly' ? -0.45 : 0;
      w.open = 1;
      w.gape = 0.35;
      arms = 1.3;
      rate = 6;
    } else if (n === 'Sleep') {
      w.lid = 0;
      w.lean = 0.25;
      w.nod = 0.55;
      w.open = 0.1;
      w.y = -0.13;
      sq = 0.94 + 0.045 * Math.sin(T * 1.6);
      wag = 0.1;
      rate = 1;
    } else if (n === 'Ride') {
      w.y = -0.1 + Math.abs(Math.sin(t * 7)) * 0.05;
      w.lean = 0.35;
      w.nod = -0.3 + Math.sin(t * 14) * 0.05;
      w.open = 0.45;
      w.gape = 0.3;
      up = 0.3 + Math.sin(t * 14) * 0.2;
      arms = 1.5;
      wag = 0.45;
      rate = 7;
    } else if (n === 'Cheer') {
      const h = (t * 2.4) % 1;
      w.y = Math.sin(h * Math.PI) * 0.34;
      sq = 1 + 0.14 * Math.cos(h * TAU);
      up = Math.sin(t * 24) * 0.9;
      lag = Math.sin(t * 24 - 1) * 0.8;
      w.open = 1;
      w.gape = 0.9;
      arms = 2.4;
      wag = 0.7;
      rate = 12;
    } else if (n === 'Roar' || n === 'Fire') {
      const a = bump(t, 0, 0.34, 0.5),
        b = bump(t, 0.34, 0.5, 0.98);
      w.lean = -0.3 * a + 0.3 * b;
      w.nod = -0.3 * a + 0.1 * b;
      w.gape = 1.15 * b;
      w.lid = 1 - 0.9 * a - 0.35 * b;
      sq = 1 + 0.12 * a - 0.1 * b;
      w.open = 0.9;
      up = 0.7 * a - 0.2 * b;
      fast = 24;
    } else if (n === 'Hit_A') {
      w.lid = 0.1;
      w.lean = -0.4 * (1 - k);
      w.gape = 0.6;
      w.open = 0.9;
      fast = 24;
    }
    for (const q in w) S[q] = damp(S[q], w[q], fast, dt);
    S.up = damp(S.up, up, 30, dt);
    S.lag = damp(S.lag ?? 0, lag, 30, dt);
    const s = this.spring(sq, dt, 240, 15),
      B = this.body;
    B.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    B.position.y = S.y;
    B.rotation.set(S.lean, 0, n === 'Run' ? Math.sin(step) * 0.07 : 0);
    this.headG.rotation.set(S.nod - S.lean * 0.55, S.yaw + (this.want?.[0] ?? 0) * 0.6, Math.sin(T * 0.9) * 0.05);
    this.flap(S.up, S.lag, S.open);
    this.legs.forEach((l, i) => {
      const a =
        n === 'Ride'
          ? -1.15
          : n === 'Run'
            ? Math.sin(step + i * Math.PI) * 1.05
            : n === 'Jump' || n === 'Fly'
              ? 0.7 + i * 0.25
              : 0;
      l.rotation.x = damp(l.rotation.x, a - S.lean * 0.8, 26, dt);
    });
    this.arms.forEach((a, i) => {
      const s2 = i ? 1 : -1;
      a.rotation.x = damp(
        a.rotation.x,
        -arms + (n === 'Run' ? Math.sin(step + i * Math.PI + Math.PI) * 0.5 : Math.sin(T * 2 + i) * 0.06),
        20,
        dt,
      );
      a.rotation.z = s2 * 0.35;
    });
    this.tail.forEach((b, i) => {
      b.rotation.y = Math.sin(T * rate - i * 0.75) * wag * 0.5;
      b.rotation.x = (i < 2 ? -0.05 : 0.2) + S.lean * (i ? 0.1 : 0.7) + Math.sin(T * 1.7 - i) * 0.04;
    });
    this.ears.forEach((e, i) => {
      const s2 = i ? 1 : -1;
      e.rotation.z = s2 * (0.18 + 0.1 * Math.sin(T * 2.2 + i) - S.lean * 0.5 - (n === 'Sleep' ? 0.5 : 0));
    });
    const o = clamp(S.gape);
    this.mouthG.children[0].scale.set(0.7 + 0.35 * o, 0.05 + 0.75 * o, 0.4);
    this.mouthG.children[0].visible = this.mouthG.children[1].visible = o > 0.06;
    this.mouthG.children[1].position.y = -0.055 * o;
    this.smile.visible = o <= 0.12;
    for (const f of this.fangs) f.visible = o > 0.2;
    const f = n === 'Fire' ? bump(t, 0.42, 0.56, 0.98) : 0;
    this.puff.visible = f > 0;
    if (f) {
      this.puff.position.set(0, 0.14, 0.72 + (t - 0.42) * 1.5);
      this.puff.scale.setScalar(0.3 + f * 1.3);
      this.puff.material.opacity = f;
    }
    this.look.x = damp(this.look.x, this.want?.[0] ?? Math.sin(T * 0.6) * 0.3, 6, dt);
    this.look.y = damp(this.look.y, this.want?.[1] ?? 0.1, 6, dt);
    this.eyes(dt, S.lid * 1.12, n === 'Roar' || n === 'Fire' ? 0.3 : -0.12);
  }
}
/** Recolour what is already painted */
function paint2(g, f) {
  const a = g.attributes.color,
    p = g.attributes.position,
    v = new THREE.Vector3(),
    c = new THREE.Color();
  for (let i = 0; i < a.count; i++) {
    c.fromBufferAttribute(a, i);
    f(v.fromBufferAttribute(p, i), c);
    a.setXYZ(i, c.r, c.g, c.b);
  }
}
const spots = (p, c) => {
  c.set('#fff3dc');
  c.lerp(col.set('#d8c7a6'), clamp(0.35 - p.y * 0.6));
  const n = noise3(p.x * 5.2 + 3, p.y * 5.2, p.z * 5.2);
  c.lerp(col.set('#ec9a3c'), smooth(0.28, 0.4, n));
  c.lerp(col.set('#9a68dc'), smooth(0.42, 0.5, noise3(p.x * 7 + 11, p.y * 7, p.z * 7)));
};
/** The top of an egg, broken off along a jagged edge. r: radius, cut: how far down it goes */
function eggPiece(r, cut, up = true) {
  const g = new THREE.SphereGeometry(r, 36, 14, 0, TAU, 0, Math.PI * cut);
  const row = 37;
  sculpt(g, (p, n, i) => {
    const edge = Math.floor(i / row) / 14;
    if (edge === 1) p.y += (i % 2 ? 1 : -1) * r * 0.11;
    p.y *= 1.12;
  });
  if (!up) g.rotateX(Math.PI);
  return paint(g, (p, n, c) => spots(p.clone().divideScalar(r * 2), c));
}
/** The egg itself, about as tall as Leo's knee. .open 0..1 lifts the top off; .rock sets it rocking */
export class Egg {
  constructor({ size = 0.42 } = {}) {
    const mat = bodyMat({ rough: 0.42, side: THREE.DoubleSide, rim: 0xffffff, rimAmt: 0.3, id: 'dragon' });
    this.root = new THREE.Group();
    this.root.name = 'egg';
    this.tilt = new THREE.Group();
    this.top = mesh(eggPiece(size, 0.5), mat);
    this.low = mesh(eggPiece(size * 0.995, 0.54, false), mat);
    this.top.scale.y = 1.25;
    this.tilt.position.y = size * 1.1;
    this.tilt.add(this.low, this.top);
    this.root.add(this.tilt);
    this.glow = mesh(new THREE.SphereGeometry(size * 0.9, 16, 12), glowMat(0xffd27a, 1.6), { shadow: false });
    this.glow.visible = false;
    this.tilt.add(this.glow);
    this.size = size;
    this.rock = this.open = this.t = 0;
    this.mat = mat;
  }
  update(dt) {
    this.t += dt;
    const r = this.rock * Math.max(0, Math.sin(this.t * 2.1)) ** 2;
    this.tilt.rotation.z = Math.sin(this.t * 23) * 0.16 * r;
    this.tilt.rotation.x = Math.sin(this.t * 19) * 0.1 * r;
    this.top.position.y =
      smooth(0, 1, this.open) * this.size * 0.9 + this.rock * 0.015 * (Math.sin(this.t * 23) > 0.6 ? 1 : 0);
    this.top.rotation.z = -this.open * 0.7;
    this.glow.visible = this.open > 0.02 && this.open < 0.98;
    this.glow.scale.setScalar(0.6 + 0.3 * this.open);
  }
  dispose() {
    this.root.removeFromParent();
    this.root.traverse(o => o.isMesh && o.geometry.dispose());
    this.mat.dispose();
    this.glow.material.dispose();
  }
}

export class MotherDragon extends Dragon {
  static DUR = { ...Creature.DUR, Roar: 2.6, Fire: 2.4, Hit_A: 0.6 };
  LOOPS = ['Idle', 'Fly', 'Glide'];
  grip = 0; // 1: her hind legs reach down and hold something
  /** @type {any[]} the soles of her hind feet */
  feet = [];
  constructor(o = {}) {
    super('mother_dragon', { height: 6, radius: 3, ...o });
    const L = MOTHER,
      skin = bodyMat({ rough: 0.52, metal: 0.08, rim: 0xff9a6a, rimAmt: 0.5, rimPower: 3, id: 'dragon' }),
      thin = bodyMat({
        rough: 0.6,
        rim: 0xffb27a,
        rimAmt: 0.3,
        side: THREE.DoubleSide,
        emissive: 0x1c0508,
        id: 'dragon',
      }),
      B = (this.body = new THREE.Group());
    B.position.y = 3;
    this.model.add(B);
    const trunk = loft(
      [
        [-3.4, 0.1, 0.55, 0.5, 0.5],
        [-2.2, 0.05, 0.95, 0.8, 0.9],
        [-0.6, 0, 1.15, 0.95, 1.1],
        [1.1, 0.05, 1.5, 1.15, 1.5],
        [2.5, 0.2, 1.15, 0.95, 1.15],
        [3.5, 0.4, 0.7, 0.66, 0.75],
      ],
      26,
      8,
    );
    B.add(
      mesh(
        hide(trunk, L, (p, n) => smooth(-0.35, -0.85, n.y) * 0.9, 1.6),
        skin,
      ),
    );
    for (let i = 0; i < 8; i++) {
      const t = i / 7,
        h = 0.55 + 0.35 * Math.sin(t * Math.PI),
        c = new THREE.ConeGeometry(h * 0.4, h, 5);
      c.scale(0.45, 1, 1);
      B.add(
        mesh(
          plain(c, L.fin, p => p.y / h + 0.5),
          skin,
          { pos: [0, 0.75 + 0.5 * Math.sin(t * Math.PI), lerp(3, -3, t)], rot: [-0.55, 0, 0] },
        ),
      );
    }
    const N = limb(L, skin, {
      count: 6,
      length: 4.4,
      dir: 1,
      radius: t => lerp(0.82, 0.56, smooth(0, 0.8, t)),
      fins: { count: 7, size: 0.62, from: 0.06, to: 0.94 },
    });
    N.mesh.position.set(0, 0.35, 3);
    B.add(N.mesh);
    this.neck = N.bones;
    const T = limb(L, skin, {
      count: 8,
      length: 8.5,
      dir: -1,
      radius: t => 0.72 * clamp(1 - t) ** 0.85 + 0.03,
      fins: { count: 11, size: 0.55, from: 0.03, to: 0.86 },
    });
    T.mesh.position.set(0, 0.1, -3);
    B.add(T.mesh);
    this.tail = T.bones;
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.1);
    sh.quadraticCurveTo(1, -0.1, 0.5, -1.5);
    sh.lineTo(0, -2.1);
    sh.lineTo(-0.5, -1.5);
    sh.quadraticCurveTo(-1, -0.1, 0, 0.1);
    const lf = new THREE.ShapeGeometry(sh, 8);
    lf.rotateX(Math.PI / 2);
    this.tail.at(-1).add(
      mesh(
        plain(lf, L.fin, p => -p.z / 2),
        thin,
        { pos: [0, 0, -0.8] },
      ),
    );
    // head
    const H = (this.headG = new THREE.Group());
    H.position.set(0, 0.05, 0.72);
    this.neck.at(-1).add(H);
    const skull = loft(
      [
        [-0.55, 0.1, 0.4, 0.4, 0.4],
        [0.05, 0.16, 0.72, 0.56, 0.42],
        [0.6, 0.16, 0.76, 0.52, 0.34],
        [1.15, 0.08, 0.55, 0.34, 0.26],
        [1.85, 0, 0.44, 0.26, 0.2],
        [2.35, -0.04, 0.34, 0.24, 0.16],
        [2.6, -0.06, 0.05, 0.05, 0.05],
      ],
      24,
      7,
    );
    hide(skull, L, null, 2.4);
    paint2(skull, (p, c) => {
      const d = Math.exp(-(((Math.abs(p.x) - 0.17) / 0.06) ** 2) - ((p.z - 2.3) / 0.09) ** 2) * (p.y > 0.04 ? 1 : 0);
      c.lerp(col.set('#0a0414'), d);
    });
    H.add(mesh(skull, skin));
    const J = (this.jaw = new THREE.Group());
    J.position.set(0, -0.12, 0.25);
    H.add(J);
    const jaw = loft(
      [
        [-0.3, 0, 0.3, 0.12, 0.2],
        [0.3, -0.06, 0.56, 0.1, 0.24],
        [1.1, -0.06, 0.4, 0.08, 0.18],
        [1.85, -0.02, 0.29, 0.08, 0.14],
        [2.12, 0, 0.04, 0.04, 0.04],
      ],
      20,
      6,
    );
    J.add(
      mesh(
        hide(jaw, L, (p, n) => smooth(-0.3, -0.9, n.y) * 0.8, 2.4),
        skin,
      ),
    );
    const maw = new THREE.SphereGeometry(0.5, 18, 12);
    maw.scale(0.82, 0.3, 1.7);
    this.maw = glowMat(0x5a1030, 1);
    J.add(mesh(maw, this.maw, { pos: [0, 0.02, 0.85], shadow: false }));
    const tongue = tube([[0, 0.1, 0.2], [0, 0.17, 0.9], [0, 0.13, 1.5]], t => 0.17 * (1 - t * 0.6), { seg: 10, rad: 8 }); // prettier-ignore
    tongue.scale(1.2, 0.6, 1);
    J.add(mesh(tongue, glowMat(0xe0566a, 1), { shadow: false }));
    const teeth = [],
      tooth = (x, y, z, h, down) => {
        const c = new THREE.ConeGeometry(h * 0.26, h, 6);
        if (down) c.rotateX(Math.PI);
        c.translate(x, y + (down ? -h : h) * 0.4, z);
        return plain(c, ['#e9d8b0', '#fffaf0'], () => 0.6);
      };
    for (const s of [-1, 1])
      for (const [z, w, h] of [
        [0.9, 0.52, 0.2],
        [1.25, 0.44, 0.17],
        [1.6, 0.4, 0.2],
        [1.95, 0.36, 0.18],
        [2.28, 0.24, 0.34],
      ]) {
        teeth.push(tooth(s * w, -0.13, z, h, true));
      }
    H.add(mesh(mergeGeometries(teeth.map(q => strip(q.toNonIndexed()))), skin));
    const low = [];
    for (const s of [-1, 1])
      for (const [z, w, h] of [
        [0.7, 0.42, 0.15],
        [1.05, 0.35, 0.15],
        [1.4, 0.3, 0.15],
        [1.75, 0.24, 0.26],
      ])
        low.push(tooth(s * w, 0.03, z, h, false));
    J.add(mesh(mergeGeometries(low.map(q => strip(q.toNonIndexed()))), skin));
    for (const s of [-1, 1]) {
      H.add(
        mesh(horn(L, [[s * 0.36, 0.5, 0], [s * 0.62, 0.95, -0.5], [s * 0.72, 1.25, -1.2], [s * 0.6, 1.75, -1.8]], 0.2), skin), // prettier-ignore
        mesh(horn(L, [[s * 0.62, 0.3, -0.05], [s * 0.98, 0.42, -0.45], [s * 1.12, 0.66, -0.95]], 0.12), skin), // prettier-ignore
      );
      const brow = tube([[s * 0.2, 0.56, 1.1], [s * 0.5, 0.66, 0.72], [s * 0.68, 0.58, 0.25]], t => 0.11 * Math.sin(Math.PI * (0.2 + 0.7 * t)), { seg: 12, rad: 8 }); // prettier-ignore
      H.add(mesh(hide(brow, L), skin));
      const e = new THREE.Shape();
      e.moveTo(0, -0.28);
      e.quadraticCurveTo(0.5, -0.32, 1.05, 0.1);
      e.quadraticCurveTo(0.66, 0.06, 0.72, 0.4);
      e.quadraticCurveTo(0.3, 0.2, 0, 0.24);
      const q = new THREE.ShapeGeometry(e, 8);
      if (s < 0) mirror(q);
      const ear = mesh(
        plain(q, L.fin, p => Math.abs(p.x)),
        thin,
        { pos: [s * 0.6, 0.02, -0.15], rot: [0, s * 0.85, 0] },
      );
      H.add(ear);
      (this.ears ??= []).push(ear);
    }
    const lid = bodyMat({ color: 0x3a2868, rough: 0.5, vertexColors: false, rim: 0xff9a6a, rimAmt: 0.3, id: 'dragon' });
    this.eyeList = [-1, 1].map(s => {
      const e = new Eye({
        r: 0.2,
        lid,
        side: s,
        tall: 0.95,
        slit: true,
        white: 0xffd23e,
        whiteI: 1.05,
        iris: 0x1a0610,
        pupil: 0.72,
      });
      e.root.position.set(s * 0.56, 0.38, 0.84);
      e.root.rotation.set(-0.15, s * 0.95, 0);
      H.add(e.root);
      return e;
    });
    // legs: tucked up in flight, standing otherwise
    const leg = (r, l, side) => {
      const parts = [
        tube([[0, 0, 0], [side * 0.15, -l * 0.5, r * 0.5], [side * 0.1, -l, -r * 0.3]], t => r * (1 - 0.5 * t), { seg: 10, rad: 10 }), // prettier-ignore
        new THREE.SphereGeometry(r * 0.72, 12, 10).scale(1, 0.6, 1.5).translate(side * 0.1, -l, r * 0.4),
      ].map(q => hide(q, L));
      for (const x of [-0.5, 0, 0.5]) {
        const c = new THREE.ConeGeometry(r * 0.18, r * 0.75, 6);
        c.rotateX(Math.PI / 2 + 0.3);
        c.translate(side * 0.1 + x * r, -l - r * 0.1, r * 1.6);
        parts.push(plain(c, L.horn, () => 0.8));
      }
      return mergeGeometries(parts.map(q => strip(q.toNonIndexed())));
    };
    this.legs = [
      [-1, 1.9, 0.5],
      [1, 1.9, 0.5],
      [-1, -2, 0.55],
      [1, -2, 0.55],
    ].map(([s, z, r]) => {
      const g = new THREE.Group();
      g.position.set(s * (z > 0 ? 1.05 : 0.8), -0.45, z);
      g.add(mesh(leg(r, 2.25, s), skin));
      B.add(g);
      if (z < 0) {
        const foot = new THREE.Object3D();
        foot.position.set(s * 0.1, -2.25, r * 0.5);
        g.add(foot);
        this.feet.push(foot);
      }
      return g;
    });
    this.wings = [-1, 1].map(s => {
      const w = wing(L, thin, { side: s, span: 9.5, chord: 5.2, fingers: 4, thick: 0.26 });
      w.mesh.position.set(s * 0.95, 0.75, 1.9);
      B.add(w.mesh);
      return w;
    });
    this.flame = new THREE.Group();
    for (const [c, r, l, a] of [
      [0xff5a1a, 0.85, 5.2, 0.5],
      [0xffb03a, 0.55, 4.2, 0.7],
      [0xfff0b0, 0.28, 3, 0.9],
    ]) {
      const g = new THREE.ConeGeometry(r, l, 18, 1, true);
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0, l / 2);
      this.flame.add(mesh(g, glowMat(c, 2, { opacity: a, additive: true, side: THREE.DoubleSide }), { shadow: false }));
    }
    this.flame.position.set(0, -0.15, 2.1);
    this.flame.visible = false;
    H.add(this.flame);
    this.anchor('mouth', H, [0, -0.2, 2.4]);
    this.anchor('head', H, [0, 0.8, 0.4]);
    this.anchor('chest', B, [0, 0, 1]);
    this.anchor('handR', B, [1, -1, 2]);
    this.anchor('handL', B, [-1, -1, 2]);
    this.collect();
    this.s = { y: 0, pitch: 0, open: 1, gape: 0.05, rear: 0, stand: 0, lift: 0, drop: 0 };
  }
  pose(dt, n, t) {
    const S = this.s,
      T = this.time,
      w = { y: 0, pitch: 0, open: 1, gape: 0.06, rear: 0, stand: 0, lift: 0.1, drop: 0 };
    let up = 0,
      lag = 0,
      fast = 5,
      angry = 0.45,
      fire = 0;
    if (n === 'Roar' || n === 'Fire') {
      const a = bump(t, 0, 0.55, 0.9),
        b = smooth(0.7, 0.95, t) * (1 - smooth(1.9, 2.35, t));
      w.rear = 0.55 * a;
      w.drop = 0.34 * b;
      w.gape = 0.12 * a + 0.92 * b * (1 + 0.06 * Math.sin(t * 34));
      w.stand = this.ground ? 1 : 0;
      fast = 11;
      angry = 0.9;
      fire = n === 'Fire' ? b : 0;
    }
    if (n === 'Idle' || this.ground) {
      w.stand = 1;
      w.open = n === 'Idle' ? 0.12 : 0.75;
      up = Math.sin(T * 1.3) * 0.06 + (n === 'Idle' ? 0 : 0.5);
      w.lift = 0.22 + Math.sin(T * 1.3) * 0.03;
      angry = n === 'Idle' ? 0.15 : angry;
    } else if (n === 'Glide') {
      up = 0.12 + Math.sin(T * 0.9) * 0.1;
      lag = 0.1 + Math.sin(T * 0.9 - 1) * 0.12;
    } else {
      const f = T * 4.4;
      up = Math.sin(f);
      lag = Math.sin(f - 1.1);
      w.y = -Math.sin(f - 0.35) * 0.35;
      w.pitch = Math.sin(f - 1) * 0.04;
    }
    if (n === 'Idle') this.ground = true;
    else if (n === 'Fly' || n === 'Glide') this.ground = false;
    for (const q in w) S[q] = damp(S[q], w[q], q === 'y' ? 14 : fast, dt);
    S.up = damp(S.up ?? 0, up, 16, dt);
    S.lag = damp(S.lag ?? 0, lag, 16, dt);
    this.body.position.y = 3 + S.y;
    this.body.rotation.x = S.pitch - S.rear * 0.12;
    this.flap(S.up, S.lag, S.open);
    const turn = (this.want?.[0] ?? Math.sin(T * 0.5) * 0.15) * 0.16,
      nod = -(this.want?.[1] ?? 0) * 0.1,
      c = S.lift + S.rear * 0.5;
    // an S: up out of the shoulders, over, and level again at the head
    this.neck.forEach((b, i) => {
      b.rotation.x =
        (i < 3 ? -c * 1.25 : c * 1.1) + Math.sin(T * 1.5 - i * 0.6) * 0.025 + S.drop * (i < 3 ? 0.16 : 0.03) + nod;
      b.rotation.y = turn;
    });
    this.headG.rotation.set(c * 0.45 - S.drop * 0.5 - S.gape * 0.22, turn, 0);
    this.jaw.rotation.x = S.gape * 0.72;
    this.maw.color.copy(this.maw.userData.base).lerp(col.setRGB(3, 1.1, 0.25), fire);
    this.tail.forEach((b, i) => {
      b.rotation.y = Math.sin(T * 1.5 - i * 0.6) * 0.13;
      b.rotation.x =
        Math.sin(T * 1.9 - i * 0.55) * 0.05 + S.stand * (i < 2 ? -0.16 : i < 5 ? 0.11 : 0) + (i > 5 ? 0.05 : 0);
    });
    this.legs.forEach((l, i) => {
      // grip: her hind legs reach down and close on what she carries
      const grip = i < 2 ? 0 : this.grip;
      l.rotation.x = lerp(lerp(i < 2 ? 1.15 : 1.35, 0, S.stand), 0.1, grip);
      l.rotation.z = (i % 2 ? -0.06 : 0.06) * grip;
      l.scale.y = 1 + 0.45 * grip;
    });
    this.ears.forEach((e, i) => {
      e.rotation.z = (i ? 1 : -1) * (0.12 + Math.sin(T * 1.8 + i) * 0.06 - S.gape * 0.35);
    });
    this.flame.visible = fire > 0.02;
    if (fire) {
      const f = 1 + 0.12 * Math.sin(T * 41) + 0.08 * Math.sin(T * 67);
      this.flame.scale.set(fire * (1.5 - 0.4 * f), fire * f, fire * f);
      this.flame.rotation.z = T * 3;
    }
    this.look.x = damp(this.look.x, this.want?.[0] ?? 0.2 * Math.sin(T * 0.5), 5, dt);
    this.look.y = damp(this.look.y, this.want?.[1] ?? -0.15, 5, dt);
    this.ang = damp(this.ang ?? 0.4, angry, 6, dt);
    this.eyes(dt, 0.95, this.ang);
  }
}
