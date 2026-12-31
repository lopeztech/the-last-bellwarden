// The Hollow Warden: a tower of black iron bell-armour with nobody inside, only violet Murk fire. The hands float; chains tie them to the shoulders.
// Extra clips: Roar, Smash, Chains, Breath, Halo, Embrace, TollStart, TollCount, Toll, PhaseShift. Extra methods: reachTo(world), setToll(on), setPhase(n), dropClapper(i, world, dur, scene).
import * as THREE from 'three';
import { G, clamp, damp, lerp, smooth } from '../core/ctx.js';
import { U } from '../gfx/materials.js';
import { Creature, TAU, noise3, sculpt, paint, mix3, bodyMat, glowMat, mesh, tube, bump } from './creatures_lib.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const IRON = ['#0d0c14', '#262437', '#5c5a80'],
  GOLD = ['#4a2a10', '#b87a2c', '#ffd98c'];
const tint = (g, S, k = 1, f = 2.2) =>
  paint(g, (p, n, c) => {
    const e = noise3(p.x * f, p.y * f, p.z * f) * 0.5 + 0.5,
      s = noise3(p.x * 9, p.y * 1.5, p.z * 9) * 0.5 + 0.5;
    mix3(
      c,
      [
        [0, S[0]],
        [0.5, S[1]],
        [1, S[2]],
      ],
      n.y * 0.28 + 0.34 + e * 0.26 + s * 0.16,
    );
    c.multiplyScalar(k);
  });
/** scrolling Murk fire for hollow places. mode 0: solid glow through a crack, 1: soft column */
function fireMat(mode, { add = mode === 1, gain = 1 } = {}) {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime: U.uTime, uK: { value: 1 }, uG: { value: gain }, uDis: { value: 0 } },
    vertexShader: `varying vec3 p; varying vec2 vu; varying float nv; void main(){ p = position; vu = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); nv = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uK, uG, uDis; varying vec3 p; varying vec2 vu; varying float nv; float h(vec3 a){ return fract(sin(dot(a, vec3(12.98, 78.23, 37.7))) * 43758.5); } float n(vec3 a){ vec3 i = floor(a), f = fract(a); f = f*f*(3.-2.*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+1.), f.x), f.y), f.z); }
    void main(){ vec3 q = p * 1.5; q.y -= uTime * 2.3; float f = n(q) * .62 + n(q * 2.3 + 7.) * .38; float hot = ${mode === 1 ? 'clamp(f * 1.5 - vu.y * .95 + .28 * uK, 0., 1.) * smoothstep(0., .55, nv)' : 'clamp(.42 + f * .75, 0., 1.)'}; vec3 c = mix(vec3(.30, .03, .85), vec3(1.15, .25, 1.6), smoothstep(.2, .62, hot)); c = mix(c, vec3(1.9, 1.25, 2.3), smoothstep(.66, .98, hot)); float a = ${mode === 1 ? 'smoothstep(.12, .5, hot) * .85' : '1.'} * (1. - uDis); gl_FragColor = vec4(c * uG * (.45 + .75 * uK), a); if (a < .01) discard;
      #include <colorspace_fragment>
    }`,
  });
  m.userData.fire = true;
  return m;
}
export class HollowWarden extends Creature {
  static DUR = {
    ...Creature.DUR,
    Roar: 2.1,
    Smash: 2.0,
    Chains: 1.9,
    Breath: 2.1,
    Halo: 1.9,
    Embrace: 2.0,
    TollStart: 2.1,
    TollCount: 1.3,
    Toll: 2.4,
    PhaseShift: 2.4,
    Hit_A: 0.5,
    Death_A: 3.6,
    Taunt: 2.1,
    Attack: 2.0,
    Attack_Heavy: 1.9,
    Cast: 2.1,
  };
  static HIT = {
    ...Creature.HIT,
    Smash: 1.02,
    Chains: 0.98,
    Breath: 1.0,
    Halo: 0.85,
    Embrace: 1.0,
    Toll: 1.1,
    Attack: 1.02,
    Attack_Heavy: 0.98,
    Cast: 1.0,
  };
  LOOPS = [];
  constructor(o = {}) {
    super('hollow_warden', { height: 8.6, radius: 2.3, ...o });
    const iron = (this.iron = bodyMat({
        rough: 0.46,
        metal: 0.22,
        rim: 0xc05bff,
        rimAmt: 0.85,
        rimPower: 2.8,
        id: 'warden',
      })),
      gold = (this.gold = bodyMat({ rough: 0.36, metal: 0.4, rim: 0xffc27a, rimAmt: 0.7, id: 'warden' })),
      hot = (this.hot = fireMat(0)),
      soft = (this.soft = fireMat(1));
    this.fires = [hot, soft];
    const M = this.model,
      iM = (g, k, o) => mesh(tint(g, IRON, k), iron, o),
      gM = (g, o) => mesh(tint(g, GOLD, 1, 4), gold, o);
    this.loose = [];
    const part = (name, parent, pos) => {
      const g = new THREE.Group();
      g.position.set(...pos);
      parent.add(g);
      this[name] = g;
      return g;
    };
    const T = part('torso', M, [0, 3.0, 0]);
    // ---- the bell he wears for a chest
    const R = (this.R = y => {
      const t = clamp(y / 3.3);
      return (
        2.12 * (1 - 0.44 * smooth(0, 0.42, t)) * (1 - 0.42 * smooth(0.72, 1.02, t)) +
        0.1 * Math.exp(-(((t - 0.02) / 0.06) ** 2))
      );
    });
    const B = part('bell', T, [0, 0, 0]);
    const pts = [];
    for (let i = 14; i >= 0; i--) pts.push(new THREE.Vector2(R((i / 14) * 3.1) - 0.16, (i / 14) * 3.1));
    for (let i = 0; i <= 40; i++) pts.push(new THREE.Vector2(R((i / 40) * 3.3), (i / 40) * 3.3));
    pts.push(new THREE.Vector2(0.7, 3.42), new THREE.Vector2(0.55, 3.34));
    const bg = sculpt(new THREE.LatheGeometry(pts, 72), p => {
      const r = Math.hypot(p.x, p.z),
        n = noise3(p.x * 1.3, p.y * 1.1, p.z * 1.3) * 0.05;
      const a = Math.atan2(p.x, p.z),
        chip = p.y < 0.35 ? Math.max(0, noise3(Math.sin(a) * 3 + 8, 0, Math.cos(a) * 3) - 0.15) * 0.55 : 0;
      if (r > 0.1) {
        p.x *= 1 + n / r;
        p.z *= 1 + n / r;
      }
      p.y += chip;
    });
    B.add(iM(bg, 1));
    for (const [y, w] of [
      [0.34, 0.1],
      [1.62, 0.07],
      [1.86, 0.07],
      [2.86, 0.08],
    ]) {
      const t = new THREE.TorusGeometry(R(y) + 0.02, w, 9, 72).rotateX(Math.PI / 2);
      const m = gM(t);
      m.position.y = y;
      m.scale.y = 1.1;
      B.add(m);
    }
    // runes hammered between the bands
    const rune = new THREE.BoxGeometry(0.09, 0.3, 0.05),
      rl = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      if (Math.abs(((a + Math.PI) % TAU) - Math.PI) < 0.42) continue;
      rl.push([a, 0.1 + (i % 3) * 0.12, ((i % 4) - 1.5) * 0.35]);
    }
    const ri = new THREE.InstancedMesh(tint(rune, GOLD), gold, rl.length);
    rl.forEach(([a, , t], i) => {
      const r = R(1.12) + 0.02;
      ri.setMatrixAt(
        i,
        new THREE.Matrix4().compose(
          V(Math.sin(a) * r, 1.05 + (i % 2) * 0.08, Math.cos(a) * r),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, a, t, 'YXZ')),
          V(1, 0.7 + (i % 3) * 0.3, 1),
        ),
      );
    });
    B.add(ri);
    // the crack: a jagged gash with fire behind it, dark torn lips around it
    const crack = (P, w, lift, mat, k = 1) => {
      const g = new THREE.BufferGeometry(),
        a = [],
        ix = [],
        uv = [];
      P.forEach(([x, y, s], i) => {
        for (const d of [-1, 1]) {
          const X = x + d * w * s * (i % 2 ? 0.72 : 1.15),
            r = R(y) + lift,
            an = X / R(y);
          a.push(Math.sin(an) * r, y + d * 0.03, Math.cos(an) * r);
          uv.push(d * 0.5 + 0.5, i / P.length);
        }
        if (i) {
          const q = i * 2;
          ix.push(q - 2, q - 1, q, q, q - 1, q + 1);
        }
      });
      g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(ix);
      g.computeVertexNormals();
      return mesh(g, mat, { shadow: false });
    };
    const main = [
        [0.42, 3.12, 0.15],
        [0.3, 2.78, 0.7],
        [0.46, 2.4, 1],
        [0.08, 2.05, 1.25],
        [0.3, 1.66, 1.5],
        [-0.16, 1.3, 1.7],
        [0.1, 0.92, 1.45],
        [-0.22, 0.55, 1.25],
        [-0.08, 0.16, 1.0],
        [-0.2, 0.0, 0.8],
      ],
      br1 = [
        [0.32, 1.62, 0.9],
        [0.62, 1.78, 0.6],
        [0.8, 1.62, 0.45],
        [1.12, 1.82, 0.12],
      ],
      br2 = [
        [-0.1, 1.28, 0.9],
        [-0.46, 1.1, 0.6],
        [-0.6, 0.82, 0.42],
        [-0.92, 0.74, 0.1],
      ],
      br3 = [
        [0.36, 2.42, 0.7],
        [0.7, 2.54, 0.4],
        [0.88, 2.46, 0.1],
      ];
    const lip = glowMat(0x07060c, 1);
    this.cracks = new THREE.Group();
    B.add(this.cracks);
    for (const [P, w] of [
      [main, 0.2],
      [br1, 0.11],
      [br2, 0.12],
      [br3, 0.09],
    ])
      this.cracks.add(crack(P, w * 1.75, 0.035, lip), crack(P, w, 0.06, hot));
    // hollow inside, seen from under the lip and through the neck
    this.core = mesh(new THREE.CylinderGeometry(0.75, 1.5, 3.6, 28, 8, true), soft, {
      pos: [0, 1.6, 0],
      shadow: false,
    });
    T.add(this.core);
    // clapper
    const cl = part('clapper', T, [0, 2.6, 0]);
    const cg = new THREE.LatheGeometry(
      [
        [0, -3.6],
        [0.26, -3.52],
        [0.42, -3.2],
        [0.36, -2.9],
        [0.14, -2.6],
        [0.09, 0],
        [0, 0],
      ].map(p => new THREE.Vector2(...p)),
      18,
    );
    cl.add(gM(cg));
    // ---- skirt of plates over a column of Murk
    this.col = mesh(new THREE.CylinderGeometry(1.35, 2.5, 3.6, 32, 10, true), soft, {
      pos: [0, 1.5, 0],
      shadow: false,
    });
    M.add(this.col);
    this.plates = [];
    for (let ring = 0; ring < 2; ring++)
      for (let i = 0; i < 9; i++) {
        const a = ((i + ring * 0.5) / 9) * TAU,
          s = new THREE.Shape();
        s.moveTo(-0.58, 0);
        s.quadraticCurveTo(0, 0.12, 0.58, 0);
        s.lineTo(0.74, -1.15);
        s.lineTo(0.4, -1.75 - ((i * 7) % 4) * 0.12);
        s.lineTo(0.12, -1.5);
        s.lineTo(-0.16, -2.0 - ((i * 5) % 3) * 0.16);
        s.lineTo(-0.7, -1.2);
        const g = new THREE.ExtrudeGeometry(s, {
          depth: 0.07,
          bevelEnabled: true,
          bevelSize: 0.05,
          bevelThickness: 0.05,
          bevelSegments: 2,
          curveSegments: 6,
        });
        sculpt(g, p => {
          p.z -= p.x * p.x * 0.35;
        });
        const h = new THREE.Group();
        h.position.set(Math.sin(a) * (1.62 - ring * 0.16), 0.2 - ring * 0.62, Math.cos(a) * (1.62 - ring * 0.16));
        h.rotation.set(-0.3 - ring * 0.05, a, 0, 'YXZ');
        const m = iM(g, ring ? 0.75 : 1);
        h.add(m);
        const e = gM(
          tube(
            [
              [-0.58, 0.02, 0.1],
              [0, 0.12, 0.16],
              [0.58, 0.02, 0.1],
            ],
            0.05,
            { seg: 8, rad: 6 },
          ),
        );
        h.add(e);
        h.userData = { rx: h.rotation.x, a, ring, p: i * 1.7 + ring };
        T.add(h);
        this.plates.push(h);
      }
    // ---- shoulders: two half bells and a headstock yoke
    const yk = part('yoke', T, [0, 3.3, 0]);
    yk.add(
      iM(
        tube(
          [
            [-2.15, 0.2, -0.1],
            [-1.3, 0.72, -0.2],
            [0, 0.4, -0.32],
            [1.3, 0.72, -0.2],
            [2.15, 0.2, -0.1],
          ],
          t => 0.3 - 0.1 * Math.abs(t - 0.5),
          { seg: 40, rad: 10 },
        ),
        1,
      ),
    );
    yk.add(
      gM(new THREE.TorusGeometry(0.92, 0.14, 10, 40).rotateX(Math.PI / 2 - 0.12), { pos: [0, 0.12, 0] }),
      iM(
        sculpt(new THREE.CylinderGeometry(1.0, 0.86, 0.6, 36, 3, true), p => {
          p.y += 0.12 * Math.cos(Math.atan2(p.x, p.z)) * -1;
        }),
        0.9,
        { pos: [0, 0.3, 0] },
      ),
    );
    this.pauld = [-1, 1].map(s => {
      const g = new THREE.Group();
      g.position.set(s * 2.05, 0.1, 0);
      g.rotation.z = s * -0.42;
      yk.add(g);
      const pg = new THREE.LatheGeometry(
        [
          [0.98, -0.55],
          [1.08, -0.5],
          [1.02, -0.36],
          [0.94, 0],
          [0.8, 0.42],
          [0.5, 0.74],
          [0.16, 0.86],
          [0, 0.88],
        ].map(p => new THREE.Vector2(...p)),
        36,
      );
      sculpt(pg, p => {
        p.x *= 1.12;
        const n = noise3(p.x * 2 + s * 5, p.y * 2, p.z * 2) * 0.04;
        p.x += n;
        p.y += n;
      });
      const m = iM(pg, 1.1);
      m.material.side = THREE.DoubleSide;
      g.add(m);
      for (const [r, y] of [
        [1.09, -0.46],
        [0.88, 0.26],
      ]) {
        const t = gM(new THREE.TorusGeometry(r, 0.065, 8, 40).rotateX(Math.PI / 2));
        t.position.y = y;
        t.scale.x = 1.12;
        g.add(t);
      }
      for (const [x, z, l, rz] of [
        [0.1, 0.1, 1.35, -0.05],
        [0.62, 0.28, 0.95, -0.45],
        [0.55, -0.4, 0.85, -0.42],
      ]) {
        const sp = iM(
          tube(
            [
              [0, 0, 0],
              [0.05, l * 0.5, 0],
              [0.22, l, -0.04],
            ],
            t => 0.17 * (1 - t) + 0.012,
            { seg: 12, rad: 8 },
          ),
          1.25,
          { pos: [s * x, 0.5 + (x < 0.3 ? 0.3 : 0), z], rot: [0, s > 0 ? 0 : Math.PI, 0] },
        );
        sp.rotation.z = s * rz;
        g.add(sp);
      }
      return g;
    });
    // ---- helm: a small bell with a tall visor, floating over the neck fire
    const H = part('helm', T, [0, 4.75, 0.12]);
    this.neck = mesh(new THREE.CylinderGeometry(0.34, 0.74, 1.9, 24, 8, true), soft, {
      pos: [0, 3.95, 0.05],
      shadow: false,
    });
    T.add(this.neck);
    const hr = y => {
      const t = clamp((y + 0.75) / 1.7);
      return (
        0.82 * (1 - 0.22 * smooth(0, 0.4, t)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2.4)) +
        0.07 * Math.exp(-((t / 0.07) ** 2))
      );
    };
    const hp = [];
    for (let i = 8; i >= 0; i--)
      hp.push(new THREE.Vector2(Math.max(0.05, hr(-0.75 + i * 0.17) - 0.1), -0.75 + i * 0.17));
    for (let i = 0; i <= 30; i++)
      hp.push(new THREE.Vector2(i === 30 ? 0 : hr(-0.75 + (i / 30) * 1.7), -0.75 + (i / 30) * 1.7));
    const hg = sculpt(new THREE.LatheGeometry(hp, 44), p => {
      if (p.z > 0) p.z *= 1.14;
      p.y -= p.z > 0.3 && p.y < -0.4 ? 0.22 * (p.z - 0.3) : 0;
      p.x += noise3(p.x * 3, p.y * 3, p.z * 3) * 0.015;
    });
    H.add(iM(hg, 1.05));
    this.face = new THREE.Group();
    H.add(this.face);
    const slit = (pts, mat, z) => {
      const s = new THREE.Shape();
      pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
      const g = new THREE.ShapeGeometry(s, 10);

      const g2 = g.toNonIndexed();
      const q = g2.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const x = q.getX(i),
          y = q.getY(i),
          r = hr(y) + z;
        q.setZ(i, Math.sqrt(Math.max(0.01, r * r - x * x)) * 1.14 - (y < -0.4 ? 0.0 : 0));
      }
      g2.computeVertexNormals();
      return mesh(g2, mat, { shadow: false });
    };
    const seg = (x0, y0, x1, y1, w0, w1) => {
      const n = 6,
        L = [],
        Rr = [],
        dx = x1 - x0,
        dy = y1 - y0,
        l = Math.hypot(dx, dy),
        nx = -dy / l,
        ny = dx / l;
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          w = lerp(w0, w1, t);
        L.push([x0 + dx * t + nx * w, y0 + dy * t + ny * w]);
        Rr.unshift([x0 + dx * t - nx * w, y0 + dy * t - ny * w]);
      }
      return [...L, ...Rr];
    };
    for (const [m, k, z] of [
      [lip, 1.7, 0.03],
      [hot, 1, 0.055],
    ])
      this.face.add(
        slit(seg(-0.5, 0.24, -0.07, 0.06, 0.015 * k + (k > 1 ? 0.035 : 0), 0.075 * k), m, z),
        slit(seg(0.5, 0.24, 0.07, 0.06, 0.015 * k + (k > 1 ? 0.035 : 0), 0.075 * k), m, z),
        slit(seg(0, -0.08, 0, -0.72, 0.05 * k, 0.03 * k), m, z),
      );
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        this.face.add(slit(seg(s * 0.2, -0.26 - i * 0.15, s * 0.42, -0.22 - i * 0.15, 0.022, 0.012), hot, 0.05));
    H.add(
      gM(
        tube(
          [
            [0, -0.66, 1.0],
            [0, -0.2, 0.98],
            [0, 0.3, 0.86],
            [0, 0.75, 0.5],
            [0, 0.97, 0],
            [0, 0.8, -0.5],
            [0, 0.2, -0.78],
          ].map(p => p),
          0.055,
          { seg: 30, rad: 7 },
        ),
        { pos: [0, 0.02, -0.02] },
      ),
      gM(new THREE.TorusGeometry(0.88, 0.06, 8, 44).rotateX(Math.PI / 2).scale(1, 1, 1.06), { pos: [0, -0.7, 0.03] }),
    );
    for (const s of [-1, 1])
      H.add(
        iM(
          tube(
            [
              [s * 0.62, 0.3, -0.05],
              [s * 1.0, 0.62, -0.15],
              [s * 1.12, 1.15, -0.05],
              [s * 0.86, 1.65, 0.15],
            ],
            t => 0.15 * (1 - t) + 0.015,
            { seg: 20, rad: 9 },
          ),
          1.35,
        ),
      );
    // ---- broken halo hung with clappers
    const Ha = part('halo', T, [0, 4.75, -0.95]);
    const arc = new THREE.TorusGeometry(2.15, 0.1, 9, 80, TAU * 0.82);
    Ha.add(gM(arc));
    const arc2 = new THREE.TorusGeometry(1.86, 0.05, 7, 70, TAU * 0.7);
    arc2.rotateZ(0.35);
    Ha.add(iM(arc2, 1.6));
    this.haloIn = new THREE.Group();
    Ha.add(this.haloIn);
    const clg = new THREE.LatheGeometry(
      [
        [0, -0.52],
        [0.13, -0.46],
        [0.19, -0.3],
        [0.14, -0.14],
        [0.05, 0.02],
        [0.045, 0.5],
        [0.1, 0.54],
        [0.1, 0.62],
        [0, 0.62],
      ].map(p => new THREE.Vector2(...p)),
      14,
    );
    tint(clg, GOLD, 1, 4);
    this.claps = Array.from({ length: 9 }, (_, i) => {
      const a = (0.05 + (i / 9) * 0.8) * TAU,
        g = new THREE.Group();
      g.position.set(Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0);
      g.rotation.z = a - Math.PI / 2 + Math.PI;
      const m = mesh(clg, gold);
      m.position.y = -0.62;
      g.add(m);
      g.userData = { away: 0, m };
      Ha.add(g);
      return g;
    });
    for (let i = 0; i < 11; i++) {
      const a = ((i / 11) * 0.8 + 0.02) * TAU,
        s = iM(new THREE.ConeGeometry(0.09, 0.5, 6), 1.5);
      s.position.set(Math.cos(a) * 2.42, Math.sin(a) * 2.42, 0);
      s.rotation.z = a - Math.PI / 2;
      Ha.add(s);
    }
    // ---- cloak: torn cloth, violet at the hem
    const cg2 = new THREE.PlaneGeometry(4.6, 6.6, 26, 24);
    cg2.translate(0, -3.3, 0);
    sculpt(cg2, p => {
      const u = p.x / 2.3,
        t = -p.y / 6.6;
      p.x *= 0.82 + 0.55 * t;
      p.z = -Math.cos(u * 1.35) * 0.75 - 0.55 * t;
      p.y += t > 0.72 ? (noise3(p.x * 2.1, 3, 1) * 0.8 + 0.15) * (t - 0.72) * 5 : 0;
    });
    paint(cg2, (p, n, c) =>
      mix3(
        c,
        [
          [0, '#0c0a16'],
          [0.55, '#241a44'],
          [0.85, '#4a2496'],
          [1, '#a050ff'],
        ],
        -p.y / 6.6 + noise3(p.x * 2, p.y, 0) * 0.06,
      ),
    );
    const cm = bodyMat({ rough: 0.9, rim: 0x9a4bff, rimAmt: 0.6, side: THREE.DoubleSide, id: 'cloak' });
    const pv = cm.onBeforeCompile;
    this.cu = { uT: U.uTime, uB: { value: 0 } };
    cm.onBeforeCompile = (s, r) => {
      pv.call(cm, s, r);
      Object.assign(s.uniforms, this.cu);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT, uB;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n{ float h = clamp(-transformed.y / 6.6, 0., 1.); transformed.z += h * (.35 * sin(uT * 1.7 + transformed.x * 1.4 - h * 4.) + .2 * sin(uT * 2.9 - transformed.x * 2.3)) - h * h * uB; transformed.x += h * h * .22 * sin(uT * 1.3 + h * 3.); }',
        );
    };
    const ck = cm.customProgramCacheKey;
    cm.customProgramCacheKey = () => ck() + 'wcloak';
    this.cape = mesh(cg2, cm, { pos: [0, 3.35, -0.75] });
    T.add(this.cape);
    // ---- hands
    const finger = (l, w) => {
      const g = new THREE.Group();
      let p = g;
      const J = [];
      for (let i = 0; i < 3; i++) {
        const j = new THREE.Group();
        if (i) j.position.z = l * (i === 1 ? 0.95 : 0.8);
        p.add(j);
        const L = l * (1 - i * 0.16),
          c = new THREE.CylinderGeometry(w * (0.78 - i * 0.2), w * (1 - i * 0.14), L, 9, 2);
        c.rotateX(Math.PI / 2).translate(0, 0, L / 2);
        if (i === 2)
          sculpt(c, q => {
            const t = q.z / L;
            q.x *= 1 - t * 0.85;
            q.y = q.y * (1 - t * 0.85) - t * t * 0.1;
          });
        j.add(iM(c, 1.35 - i * 0.1));
        const k = iM(new THREE.SphereGeometry(w * 0.92, 12, 9), 1.5);
        j.add(k);
        J.push(j);
        p = j;
      }
      g.userData.J = J;
      return g;
    };
    const hand = s => {
      const g = new THREE.Group();
      T.parent.add(g);
      const palm = sculpt(new THREE.BoxGeometry(1.25, 0.5, 1.15, 8, 4, 8), p => {
        const r = Math.hypot(p.x / 0.625, p.z / 0.575);
        const k = 1 - 0.16 * Math.max(0, r - 0.85);
        p.x *= k;
        p.z *= k;
        if (p.y > 0) p.y += 0.16 * (1 - r * 0.7);
      });
      g.add(iM(palm, 1.2));
      const cuff = new THREE.LatheGeometry(
        [
          [0.46, 0.1],
          [0.52, 0],
          [0.6, -0.2],
          [0.78, -0.8],
          [1.02, -1.45],
          [1.1, -1.5],
          [1.02, -1.56],
          [0.86, -1.45],
        ].map(p => new THREE.Vector2(...p)),
        26,
      );
      cuff.rotateX(Math.PI / 2);
      const cu = iM(cuff, 1.1, { pos: [0, 0.05, -0.45] });
      cu.material.side = THREE.DoubleSide;
      g.add(cu);
      for (const [r, z] of [
        [1.06, -1.94],
        [0.66, -0.9],
      ])
        g.add(gM(new THREE.TorusGeometry(r, 0.08, 8, 30), { pos: [0, 0.05, z] }));
      const kn = gM(new THREE.ConeGeometry(0.13, 0.42, 6));
      g.add(kn);
      kn.position.set(0, 0.5, 0.1);
      for (const x of [-0.36, 0.36]) {
        const k2 = kn.clone();
        k2.position.set(x, 0.42, 0.2);
        g.add(k2);
      }
      g.userData.F = [-0.45, -0.15, 0.15, 0.45].map((x, i) => {
        const f = finger(0.5 - Math.abs(i - 1.5) * 0.03, 0.17);
        f.position.set(x, 0, 0.55);
        f.rotation.y = x * 0.35;
        g.add(f);
        return f;
      });
      const th = finger(0.42, 0.18);
      th.position.set(-s * 0.62, -0.08, -0.05);
      th.rotation.y = -s * 0.85;
      g.add(th);
      g.userData.F.push(th);
      const pg = mesh(new THREE.SphereGeometry(0.5, 14, 10), soft, { pos: [0, 0.05, -1.6], shadow: false });
      g.add(pg);
      return g;
    };
    this.hR = hand(1);
    this.hL = hand(-1);
    this.hR.position.set(3.3, 3, 2);
    this.hL.position.set(-3.3, 3, 2);
    // chains: shoulder to wrist, and one long whip from the left hand
    const lk = new THREE.TorusGeometry(0.2, 0.062, 7, 12).scale(0.74, 1.2, 1);
    tint(lk, IRON, 1.6);
    this.nA = 11;
    this.nW = 40;
    this.links = new THREE.InstancedMesh(lk, iron, this.nA * 2 + this.nW);
    this.links.frustumCulled = false;
    this.links.castShadow = true;
    M.add(this.links);
    this.whip = 0;
    this.wa = 0;
    this.anchor('head', H, [0, 0.9, 0]);
    this.anchor('chest', T, [0, 1.4, 1.8]);
    this.anchor('mouthAnchor', H, [0, -0.1, 1.0]);
    this.anchor('neckA', T, [0, 3.4, 0]);
    this.anchor('coreA', T, [0, 0.2, 0.3]);
    this.handR = this.hR;
    this.handL = this.hL;
    this.collect();
    for (const m of [hot, soft]) {
      const i = this.glows.indexOf(m);
      if (i >= 0) this.glows.splice(i, 1);
    }
    this.P = {};
    this.fire = 1;
    this.toll = 0;
    this.phase = 0;
    this.reach = V(0, 0, 10.5);
    this.fly = [];
    this.spread = 0;
    this.tR = V();
    this.tL = V();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._a = V();
    this._b = V();
    this._s = V(1, 1, 1);
    this._e = new THREE.Euler();
    this.parts3 = [
      [this.bell, 1.0],
      [this.yoke, 0.55],
      [this.helm, 0.75],
      [this.halo, 1.1],
      ...this.plates.map((p, i) => [p, 0.1 + (i % 5) * 0.11]),
    ].map(([o, d]) => ({ o, d, p0: o.position.clone(), r0: o.rotation.clone() }));
  }
  clip(n) {
    const D = this.constructor.DUR;
    if (n === 'Idle' || D[n]) return n;
    return super.clip(n);
  }
  play(n, o = {}) {
    if (!['Idle', 'Stagger'].includes(this.clip(n))) o = { loop: false, ...o, restart: true };
    return super.play(n, o);
  }
  live() {
    if (this.em || !G.vfx) return;
    this.em = [
      G.vfx.emitter('warden_fire', this.neckA, { scale: 1.5 }),
      G.vfx.emitter('warden_fire', this.coreA, { scale: 1.2 }),
    ];
  }
  reachTo(w) {
    this.root.updateWorldMatrix(true, false);
    this.reach.copy(w).applyMatrix4(this._m.copy(this.root.matrixWorld).invert());
  }
  setToll(on) {
    this.tollOn = on;
  }
  setPhase(p) {
    this.phase = p;
  }
  dropClapper(i, target, dur, scene) {
    const c = this.claps.filter(c => !c.userData.away)[
      (i * 4) % Math.max(1, this.claps.filter(c => !c.userData.away).length)
    ];
    if (!c) return;
    const m = c.userData.m.clone();
    m.userData.sharedGeo = true;
    c.userData.m.getWorldPosition(this._a);
    m.position.copy(this._a);
    m.scale.setScalar(1.9);
    scene.add(m);
    c.userData.away = 4;
    c.userData.m.visible = false;
    this.fly.push({ m, a: this._a.clone(), b: target.clone().setY(0.55), t: 0, dur });
  }
  set dissolve(v) {
    super.dissolve = v;
    for (const m of this.fires) m.uniforms.uDis.value = smooth(0, 0.7, v);
  }
  get dissolve() {
    return this._dis ?? 0;
  }
  pose(dt, n, t, k) {
    if (!this.em) this.live();
    const T = this.time,
      P = this.P,
      br = Math.sin(T * 1.15),
      ph = this.phase;
    const s = {
      y: 0.1 * br,
      rx: 0.03 * br,
      ry: 0.05 * Math.sin(T * 0.6),
      rz: 0,
      z: 0,
      hx: 0,
      hy: 0.07 * Math.sin(T * 1.15 + 0.8),
      hz: 0,
      hrx: 0.12,
      hry: 0.12 * Math.sin(T * 0.5),
      hrz: 0.03 * Math.sin(T * 0.8),
      fire: 1 + 0.12 * ph,
      ha: 0.12 + 0.1 * ph,
      hay: 0,
      bell: 0,
      spread: 0.035 * ph,
      curl: 0.5,
      curlL: 0.5,
      sp: 5.5,
      whip: 0,
    };
    const R = this.tR.set(3.35 + 0.12 * br, 2.9 + 0.22 * Math.sin(T * 1.15 + 1), 2.1),
      L = this.tL.set(-3.35 - 0.12 * br, 2.75 + 0.22 * Math.sin(T * 1.15 + 1.9), 2.3);
    let rp = -0.25,
      lp = -0.25,
      ryw = -0.25,
      lyw = 0.25;
    const X = this.reach;
    if (n === 'Roar' || n === 'Taunt' || n === 'PhaseShift') {
      const w = bump(t, 0, 0.55, 2.0),
        sh = Math.sin(t * 55) * 0.05 * w;
      s.rx = -0.28 * w;
      s.hrx = -0.55 * w;
      s.hy = 0.35 * w;
      s.y = 0.35 * w;
      R.set(4.6 + sh, 5.4, 1.6).lerp(V(3.35, 2.9, 2.1), 1 - w);
      L.set(-4.6 + sh, 5.4, 1.6).lerp(V(-3.35, 2.75, 2.3), 1 - w);
      rp = -0.9 * w;
      lp = -0.9 * w;
      s.curl = s.curlL = 0.5 - 0.45 * w;
      s.fire = 1 + 1.5 * w;
      s.ha = 0.1 + 2.2 * w;
      s.rz = sh * 0.4;
      if (n === 'PhaseShift') {
        s.spread = 0.035 * ph + 1.0 * bump(t, 0.35, 0.95, 1.7);
        s.fire = 1 + 2.6 * bump(t, 0.3, 0.95, 2.2);
        s.y = 0.9 * w;
      }
      s.sp = 8;
    } else if (n === 'Smash' || n === 'Attack') {
      const w = smooth(0, 0.55, t) * (1 - smooth(0.84, 0.92, t)),
        h = smooth(0.84, 1.02, t),
        b = smooth(1.38, 1.9, t);
      s.ry = 0.3 * w - 0.42 * h * (1 - b);
      s.rx = -0.14 * w + 0.3 * h * (1 - b);
      s.y = 0.25 * w - 0.3 * h * (1 - b);
      s.curl = 0.5 + 0.5 * Math.max(w, h * (1 - b));
      if (t < 0.86) R.lerp(this._a.set(4.4, 8.4, -0.6), w);
      else
        R.lerpVectors(this._a.set(4.4, 8.4, -0.6), this._b.set(X.x + 0.2, 0.62, X.z - 0.9), h).lerp(
          this._a.set(3.35, 2.9, 2.1),
          b,
        );
      rp = lerp(-1.5 * w, 0.35 * h, h) * (1 - b) - 0.25 * b;
      ryw = -0.15;
      s.sp = t > 0.82 && t < 1.2 ? 60 : 9;
      s.fire = 1 + 0.5 * h;
    } else if (n === 'Chains' || n === 'Attack_Heavy') {
      const w = smooth(0, 0.6, t) * (1 - smooth(0.72, 0.8, t)),
        sw = smooth(0.74, 1.24, t),
        b = smooth(1.4, 1.85, t);
      this.wa = lerp(-1.55, 1.35, sw);
      s.whip = smooth(0.35, 0.8, t) * (1 - smooth(1.3, 1.6, t));
      s.ry = -0.5 * w + 0.75 * sw * (1 - b);
      s.rx = 0.14 * sw * (1 - b);
      const a = this.wa;
      if (t < 0.74) L.lerp(this._a.set(-5.6, 4.4, 0.2), w);
      else L.set(Math.sin(a) * 5.0, 2.7, 1.4 + Math.cos(a) * 3.6).lerp(this._a.set(-3.35, 2.75, 2.3), b);
      lyw = t > 0.74 ? a * (1 - b) + 0.25 * b : 0.25 - 0.9 * w;
      lp = 0;
      s.curlL = 0.95;
      s.sp = t > 0.72 && t < 1.35 ? 34 : 8;
    } else if (n === 'Breath' || n === 'Cast') {
      const w = smooth(0, 0.7, t) * (1 - smooth(0.82, 0.98, t)),
        f = smooth(0.84, 1.0, t) * (1 - smooth(1.55, 2.0, t));
      s.rx = -0.32 * w + 0.4 * f;
      s.hrx = -0.5 * w + 0.35 * f;
      s.hz = 0.55 * f;
      s.y = 0.4 * w - 0.1 * f;
      s.fire = 1 + 0.8 * w + 2.4 * f;
      R.lerp(this._a.set(4.2, 3.6, -0.4), Math.max(w, f));
      L.lerp(this._a.set(-4.2, 3.6, -0.4), Math.max(w, f));
      s.spread += 0.25 * f;
      s.sp = 10;
      s.ha = 0.3 + 3 * w;
    } else if (n === 'Halo') {
      const w = smooth(0, 0.6, t) * (1 - smooth(1.5, 1.9, t));
      s.ha = 0.2 + 7 * w;
      s.hay = 1.0 * w;
      s.hrx = -0.3 * w;
      R.lerp(this._a.set(3.6, 7.2, 0.8), w);
      L.lerp(this._a.set(-3.6, 7.2, 0.8), w);
      rp = -1.2 * w;
      lp = -1.2 * w;
      s.curl = s.curlL = 0.15;
      s.fire = 1 + 0.8 * w;
      s.sp = 7;
    } else if (n === 'Embrace') {
      const c = smooth(0.72, 1.0, t),
        b = smooth(1.5, 1.95, t);
      s.rx = 0.22 * c * (1 - b);
      s.y = -0.25 * c * (1 - b);
      const sep = lerp(4.2, 1.35, c);
      R.lerp(this._a.set(X.x + sep, 1.5, X.z - 0.7), smooth(0.25, 0.75, t)).lerp(this._b.set(3.35, 2.9, 2.1), b);
      L.lerp(this._a.set(X.x - sep, 1.5, X.z - 0.7), smooth(0.25, 0.75, t)).lerp(this._b.set(-3.35, 2.75, 2.3), b);
      ryw = -0.7 * c * (1 - b) - 0.25 * b;
      lyw = 0.7 * c * (1 - b) + 0.25 * b;
      rp = lp = 0;
      s.curl = s.curlL = 0.15 + 0.6 * c;
      s.fire = 1 + 1.4 * c * (1 - b);
      s.sp = 13;
    } else if (n === 'TollStart') {
      const w = smooth(0, 0.6, t);
      R.lerp(this._a.set(2.35, 4.0, 1.5), w);
      L.lerp(this._a.set(-2.35, 4.0, 1.5), w);
      ryw = -1.1 * w;
      lyw = 1.1 * w;
      s.bell = 0.55 * Math.sin((t - 0.6) * 4.2) * smooth(0.6, 0.9, t);
      s.rz = -s.bell * 0.35;
      s.fire = 1.6;
      s.hrx = 0.35 * w;
      s.curl = s.curlL = 0.7;
      s.sp = 9;
    } else if (n === 'TollCount') {
      R.set(2.35, 4.0, 1.5);
      L.set(-2.35, 4.0, 1.5);
      ryw = -1.1;
      lyw = 1.1;
      s.bell = 0.75 * Math.sin(t * 4.83) * (1 - 0.3 * k);
      s.rz = -s.bell * 0.4;
      s.fire = 1.9;
      s.curl = s.curlL = 0.7;
      s.sp = 12;
    } else if (n === 'Toll') {
      const w = smooth(0, 0.8, t) * (1 - smooth(0.95, 1.1, t)),
        f = smooth(0.95, 1.1, t) * (1 - smooth(1.7, 2.3, t));
      s.bell = -1.0 * w + 1.15 * f;
      s.y = 1.1 * w - 0.3 * f;
      s.rx = -0.3 * w + 0.3 * f;
      R.set(4.8, 6.6, 1.2).lerp(this._a.set(4.2, 2.0, 3.0), smooth(0.95, 1.1, t));
      L.set(-4.8, 6.6, 1.2).lerp(this._a.set(-4.2, 2.0, 3.0), smooth(0.95, 1.1, t));
      rp = lp = -1.0 * w;
      s.curl = s.curlL = 0.1;
      s.fire = 1 + 1.6 * w + 2.5 * f;
      s.ha = 6;
      s.spread += 0.5 * f;
      s.sp = 11;
    } else if (n === 'Hit_A') {
      const h = 1 - smooth(0, 0.5, t);
      s.rx = -0.16 * h;
      s.ry = 0.14 * h;
      s.hrx = -0.35 * h;
      s.hz = -0.3 * h;
      s.z = -0.35 * h;
      s.fire = 0.7 + 0.5 * k;
      s.sp = 16;
      s.rz = Math.sin(t * 40) * 0.02 * h;
    } else if (n === 'Stagger') {
      s.rx = 0.42 + 0.03 * Math.sin(T * 2.2);
      s.y = -1.0;
      s.hrx = 0.5 + 0.08 * Math.sin(T * 1.7);
      s.hrz = 0.22 * Math.sin(T * 1.4);
      s.hy = -0.32;
      s.hz = 0.25;
      R.set(2.9, 0.75, 3.9);
      L.set(-2.7, 0.7, 4.3);
      rp = lp = 0.1;
      s.curl = s.curlL = 0.3;
      s.fire = 0.32 + 0.1 * Math.sin(T * 13);
      s.ha = -0.05;
      s.hay = -0.55;
      s.bell = 0.1 * Math.sin(T * 2.6);
      s.sp = 7;
    } else if (n === 'Death_A') {
      const d = clamp((t - 0.9) / 2.2);
      s.rx = 0.2 * smooth(0, 0.6, t);
      s.fire = t < 0.9 ? 1 + 3 * smooth(0, 0.9, t) : Math.max(0, 4 * (1 - d * 1.4));
      s.hrx = -0.6 * smooth(0.1, 0.8, t);
      s.rz = Math.sin(t * 46) * 0.02 * (1 - k);
      s.spread = 0.5 * smooth(0.2, 0.9, t);
      R.set(4.3, lerp(4.4, 0.5, smooth(0.9, 1.4, t) ** 2), 2.4);
      L.set(-4.3, lerp(4.4, 0.5, smooth(1.05, 1.55, t) ** 2), 2.6);
      s.curl = s.curlL = 0.15;
      s.sp = 9;
    }
    if (this.tollOn && !/Toll|Death/.test(n)) {
      s.bell += 0.22 * Math.sin(T * 3.2);
      s.fire = Math.max(s.fire, 1.5);
    }
    for (const q in s)
      if (q !== 'sp') P[q] = q === 'ha' ? damp(P[q] ?? s[q], s[q], 4, dt) : damp(P[q] ?? s[q], s[q], s.sp, dt);
    const dead = n === 'Death_A';
    this.torso.position.set(0, 3.0 + P.y, P.z);
    this.torso.rotation.set(P.rx, P.ry, P.rz);
    this.bell.rotation.set(0, 0, P.bell * 0.42);
    this.clapper.rotation.set(0.06 * Math.sin(T * 1.6), 0, -P.bell * 0.9 + 0.05 * Math.sin(T * 1.9));
    this.clapper.visible = !dead || t < 1.4;
    for (const { o, d, p0, r0 } of this.parts3) {
      let f = 0;
      if (dead && t > d + 0.75) f = t - d - 0.75;
      const sp = P.spread,
        dirx = p0.x || (o === this.helm ? 0.2 : 0),
        l = Math.hypot(dirx, p0.z) || 1;
      o.position.set(
        p0.x + (dirx / l) * sp * 0.8,
        p0.y + (o === this.helm ? sp * 1.1 : o === this.halo ? sp * 1.4 : o === this.yoke ? sp * 0.55 : 0),
        p0.z + (p0.z / l) * sp * 0.8,
      );
      if (f > 0) {
        const floor = -3.0 - this.torso.position.y + 3.0 + 0.3 + (o === this.bell ? 0.1 : 0.25);
        o.position.y = Math.max(floor - (o === this.helm ? -0.4 : 0), o.position.y - 13 * f * f);
        o.position.x += Math.sin(p0.x * 9 + d * 20) * Math.min(f, 0.7) * 1.6;
        o.position.z += Math.cos(d * 31) * Math.min(f, 0.7) * 1.2 + (o === this.helm ? 1.6 * Math.min(f, 0.8) : 0);
        o.rotation.x = r0.x + Math.min(f, 0.7) * (1 + d);
        o.rotation.z = r0.z + Math.min(f, 0.7) * (d - 0.5) * 2.4;
      } else if (o !== this.bell && o !== this.helm && o !== this.halo) o.rotation.copy(r0);
    }
    if (!dead || t < 1.4) {
      this.helm.position.x += P.hx;
      this.helm.position.y += P.hy;
      this.helm.position.z += P.hz;
      this.helm.rotation.set(P.hrx, P.hry, P.hrz);
      this.halo.position.y += P.hay;
    }
    this.ang = (this.ang ?? 0) + dt * P.ha;
    if (!dead || t < 1.8) this.halo.rotation.set(0.1, 0, this.ang);
    this.plates.forEach(p => {
      if (!dead) p.rotation.x = p.userData.rx - 0.05 * Math.sin(T * 1.6 + p.userData.p) - P.spread * 0.5;
    });
    this.pauld.forEach((p, i) => {
      p.position.y = 0.1 + 0.05 * Math.sin(T * 1.15 + i) + P.spread * 0.4;
    });
    // hands glide to their marks and face forward
    const tx = this.torso.position;
    for (const [h, tg, p, yw, c, i] of [
      [this.hR, R, rp, ryw, P.curl, 0],
      [this.hL, L, lp, lyw, P.curlL, 1],
    ]) {
      h.position.x = damp(h.position.x, tg.x, s.sp, dt);
      h.position.y = damp(h.position.y, tg.y + P.y * 0.4, s.sp, dt);
      h.position.z = damp(h.position.z, tg.z, s.sp, dt);
      h.rotation.set(damp(h.rotation.x, p, s.sp, dt), damp(h.rotation.y, yw, s.sp, dt), (i ? 1 : -1) * 0.16, 'YXZ');
      h.userData.F.forEach((f, j) => {
        const w = c + 0.06 * Math.sin(T * 1.7 + j * 0.8 + i);
        for (const [q, J] of f.userData.J.entries()) J.rotation.x = w * (q ? 1.25 : 0.9);
      });
    }
    this.fire = P.fire;
    const fl = 1 + 0.1 * Math.sin(T * 9) + 0.06 * Math.sin(T * 21);
    this.hot.uniforms.uK.value = this.fire * fl;
    this.hot.uniforms.uG.value = 1 + 0.22 * this.phase + (this.tollOn ? 0.35 : 0);
    this.soft.uniforms.uK.value = Math.min(2.4, this.fire * fl);
    this.neck.scale.set(1, clamp(0.55 + this.fire * 0.45, 0.1, 2.1), 1);
    this.neck.position.y = 3.35 + 0.6 * this.neck.scale.y;
    this.core.visible = this.neck.visible = this.fire > 0.08;
    this.cracks.scale.set(1 + 0.0 * ph, 1, 1);
    this.cu.uB.value = damp(this.cu.uB.value, 0.3 + this.fire * 0.35, 4, dt);
    if (this.em) for (const e of this.em) e.rate = clamp(this.fire, 0, 2.5) * (this._dis > 0.1 ? 0 : 1);
    this.col.visible = !dead || t < 2.2;
    this.links.visible = !dead || t < 1.0;
    // chains
    let j = 0;
    const put = (a, b, i) => {
      this._b.copy(b).sub(a);
      const l = this._b.length() || 1e-3;
      this._q.setFromUnitVectors(UP, this._b.divideScalar(l));
      if (i % 2) this._q.multiply(QT);
      this._s.set(1, Math.max(0.6, l / 0.4), 1);
      this.links.setMatrixAt(j++, this._m.compose(a, this._q, this._s));
    };
    const p0 = P0,
      p1 = P1;
    for (const [h, sg] of [
      [this.hR, 1],
      [this.hL, -1],
    ]) {
      S0.set(sg * 2.3, 3.2, 0)
        .applyEuler(this.torso.rotation)
        .add(tx);
      E0.set(0, 0.05, -1.9).applyEuler(h.rotation).add(h.position);
      const sag = clamp(1.4 - S0.distanceTo(E0) * 0.12, 0.05, 1.4);
      for (let i = 0; i < this.nA; i++) {
        const at = (q, o) => {
          o.lerpVectors(S0, E0, q);
          o.y -= Math.sin(q * Math.PI) * sag;
        };
        at(i / this.nA, p0);
        at((i + 1) / this.nA, p1);
        put(p0, p1, i);
      }
    }
    const w = P.whip,
      h = this.hL,
      len = lerp(0.24, 0.36, w);
    E0.set(0.1, -0.35, 0.3).applyEuler(h.rotation).add(h.position);
    let a = this.wa;
    p0.copy(E0);
    for (let i = 0; i < this.nW; i++) {
      const q = i / this.nW,
        lag = a - w * q * 1.05 * (1 - smooth(0.95, 1.35, t));
      const hx = Math.sin(i * 0.5 + T * 0.8) * 0.07,
        hz = Math.cos(i * 0.43 + T * 0.7) * 0.07;
      p1.set(
        p0.x + lerp(hx, Math.sin(lag) * len, w),
        Math.max(0.12, p0.y - lerp(p0.y > 0.2 ? 0.24 : 0, 0.06 + 0.03 * Math.sin(i * 0.6 + t * 14), w)),
        p0.z + lerp(p0.y > 0.2 ? hz : 0.16 + hz, Math.cos(lag) * len, w),
      );
      if (w < 0.5 && p0.y <= 0.2) p1.x += i % 2 ? 0.1 : -0.06;
      put(p0, p1, i);
      p0.copy(p1);
    }
    this.links.instanceMatrix.needsUpdate = true;
    for (const c of this.claps)
      if (c.userData.away > 0) {
        c.userData.away -= dt;
        if (c.userData.away <= 0) {
          c.userData.away = 0;
          c.userData.m.visible = true;
        }
        if (c.userData.away < 0.4) {
          c.userData.m.visible = true;
          c.userData.m.scale.setScalar(1 - c.userData.away / 0.4);
        } else c.userData.m.scale.setScalar(1);
      }
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const f = this.fly[i];
      f.t += dt;
      const q = clamp(f.t / f.dur);
      f.m.position.lerpVectors(f.a, f.b, q * q);
      f.m.position.y = lerp(f.a.y + Math.sin(q * Math.PI) * 1.6, f.b.y, q * q * q);
      f.m.rotation.x += dt * 9 * (1 - q);
      if (q >= 1) {
        f.m.rotation.x = 0.2;
        f.out = (f.out ?? 0) + dt;
        f.m.scale.setScalar(1.9 * Math.max(0.01, 1 - f.out / 0.5));
        if (f.out > 0.5) {
          f.m.removeFromParent();
          this.fly.splice(i, 1);
        }
      }
    }
  }
  dispose() {
    this.em?.forEach(e => e.stop());
    this.fly.forEach(f => f.m.removeFromParent());
    this.fires.forEach(m => m.dispose());
    this.links.dispose();
    super.dispose();
  }
}
const UP = V(0, 1, 0),
  QT = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2),
  P0 = V(),
  P1 = V(),
  S0 = V(),
  E0 = V();
