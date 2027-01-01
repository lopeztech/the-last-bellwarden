// The High Pass, the sixth road, for after the ending: a snowed-in ridge above the clouds. Twice it stops altogether, and Toast carries Leo over.
import * as THREE from 'three';
import { rng } from '../../core/ctx.js';
import { U } from '../../gfx/materials.js';
import { createTrees } from '../../gfx/foliage.js';
import { Batch, M4, at as move, merge, paint, tint } from '../overworld/util.js';
import { stoneBlock, bunting, C } from '../overworld/shapes.js';
import { placing, gates, sky, SHAPES, BALL } from './build.js';
import { ridge } from './meadow.js';
import { HALF, LANE, LENGTH, lift } from './course.js';

const loose = { collide: false },
  SNOW = {
    dirt: [0x86a8d4, 0x9dbbe0],
    mid: [0xe6eefc, 0xf6f9ff],
    grass: [0xdfe9fb, 0xf4f8ff],
    lip: [0xb8cbec, 0xd4e0f6],
    rock: [0x46527e, 0x8d9cc8],
  };

export function buildPass(zone, road) {
  const B = new Batch(zone, 70),
    lamps = [];
  for (const [i, [a, b]] of road.pieces.entries()) B.geo(ridge(road, a, b, i + 20, SNOW), M4(0, 0, 0), paint(), loose);
  gates(B, road, lamps);
  lips(B, road);
  ice(B, road);
  peaks(zone, B, road);
  for (const f of road.flights) takeOff(B, road, f, lamps);
  B.finish(zone.root);
  for (const f of road.flights) zone.root.add(rings(road, f));
  sky(zone, road, lamps);
  zone.root.add(snowfall());
}
/** A brass lip at every gap, as everywhere */
function lips(B, road) {
  const { stand } = placing(road);
  for (const g of road.gaps)
    for (const d of [g.a - 0.2, g.b + 0.2])
      B.geo(
        stoneBlock(LANE * 3 + 0.6, 0.18, 0.4, 0, 0.02, 0, 0, C.brass, C.brassHi, d, 0.04),
        stand(d),
        paint(),
        loose,
      );
}
/** Ice that has grown along both edges, and way marks between */
function ice(B, road) {
  const { stand } = placing(road),
    R = rng(611);
  for (let d = -28, i = 0; d < LENGTH - 6; d += 6.4, i++)
    for (const s of [-1, 1]) {
      if (!road.solid(d - 2) || !road.solid(d + 2) || R() < 0.25) continue;
      const gs = [];
      if (i % 4 === 1)
        // a red and white pole, so that the road is found in deep snow
        for (let k = 0; k < 5; k++)
          gs.push(
            stoneBlock(
              0.2,
              0.62,
              0.2,
              0,
              0.3 + k * 0.62,
              0,
              0,
              k % 2 ? 0xd8e0f0 : 0xa8342e,
              k % 2 ? 0xffffff : 0xe8604c,
              k,
              0.03,
            ),
          );
      else
        for (let k = 0; k < 4; k++) {
          const tall = R.range(0.9, 2.5),
            g = new THREE.ConeGeometry(R.range(0.22, 0.42), tall, 5);
          g.rotateZ(R.range(-0.3, 0.3)).rotateX(R.range(-0.25, 0.25));
          gs.push(
            tint(move(g, R.range(-0.5, 0.5), tall * 0.42, R.range(-1.1, 1.1)), 0x5f8fd8, 0xd8f2ff, { seed: i * 5 + k }),
          );
        }
      B.geo(merge(gs), stand(d, s * R.range(5.3, 5.9)), paint(), loose);
    }
}
/** Peaks with snow on them, close on both sides, and pines */
function peaks(zone, B, road) {
  const { spot } = placing(road),
    R = rng(733),
    trees = [];
  for (let d = -6, i = 0; d < LENGTH; d += 14, i++)
    for (const s of [-1, 1]) {
      const r = R.range(3.6, 6.2),
        p = spot(d + R.range(-4, 4), s * (HALF + 4 + r + R.range(1, 7)), R.range(-4, 0)),
        gs = [
          tint(move(new THREE.CylinderGeometry(r, r * 0.9, 1.3, 9), 0, -0.6, 0), 0xc4d4f0, 0xffffff, { seed: i }),
          tint(move(new THREE.CylinderGeometry(r * 0.9, r * 0.15, 11, 9), 0, -6.7, 0), 0x3c4670, 0x8796c4, {
            seed: i + 3,
            vary: 0.12,
          }),
        ];
      if (R() < 0.45) {
        const h = R.range(7, 15),
          w = r * 0.72;
        gs.push(
          tint(move(new THREE.ConeGeometry(w, h, 6), 0, h / 2 - 0.4, 0), 0x4a5688, 0x95a5d4, {
            seed: i + 7,
            vary: 0.14,
          }),
          tint(move(new THREE.ConeGeometry(w * 0.56, h * 0.53, 6), 0, h * 0.77 - 0.2, 0), 0xd4e0f8, 0xffffff, {
            seed: i + 9,
          }),
        );
      } else trees.push({ pos: p.clone().setY(p.y - 0.1), scale: R.range(0.8, 1.25), yaw: R() * 6 });
      B.geo(merge(gs), M4(p.x, p.y, p.z, R() * 6), paint(), { ...loose, shadow: false });
    }
  const grown = createTrees('pine', trees);
  zone.root.add(grown);
  zone.onUpdate(dt => grown.update?.(dt));
}
/** Two tall masts with flags where the road ends, to be seen from far away, and two where it goes on */
function takeOff(B, road, f, lamps) {
  const { spot, stand } = placing(road);
  for (const d of [f.a - 1.4, f.b + 1.4]) {
    const gs = [-1, 1].flatMap(s => [
      stoneBlock(0.5, 9.4, 0.5, s * (HALF + 1), 4.4, 0, 0, C.wood, C.woodHi, d + s, 0.06),
      stoneBlock(0.9, 0.5, 0.9, s * (HALF + 1), 9.3, 0, 0, C.brass, C.brassHi, d, 0.08),
    ]);
    gs.push(stoneBlock(LANE * 3 + 0.8, 0.22, 0.7, 0, 0.03, 0, 0, C.brass, C.brassHi, d, 0.05));
    B.geo(merge(gs), stand(d), paint(), loose);
    for (const s of [-1, 1]) lamps.push(spot(d, s * (HALF + 1), 9.9));
    const line = bunting(spot(d, -HALF - 1, 9), spot(d, HALF + 1, 9), 1, 3);
    B.geo(merge([line].flat().map(g => g.geo ?? g)), M4(0, 0, 0), paint(), loose);
  }
}
/** Hoops of light to fly through */
function rings(road, f) {
  const m = new THREE.InstancedMesh(
      new THREE.TorusGeometry(4.3, 0.13, 6, 40),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.5), transparent: true, opacity: 0.85 }),
      4,
    ),
    { stand } = placing(road);
  for (let i = 0; i < 4; i++) {
    const d = f.a + 6 + (i * (f.b - f.a - 12)) / 3;
    m.setMatrixAt(i, stand(d, 0, lift(f, d) + 0.9));
  }
  m.computeBoundingSphere();
  return m;
}
/** Flakes that fall round the camera wherever it goes: one draw call, moved on the GPU */
function snowfall(n = 520) {
  const R = rng(15),
    at = [];
  for (let i = 0; i < n; i++) at.push(R() * 26, R() * 26, R() * 26);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  const o = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime },
      vertexShader: `uniform float uTime; varying float vA;
        void main() {
          vec3 q = position + vec3(1.6, -2.6, .8) * uTime;
          q.x += sin(uTime * 1.3 + position.y) * .5;
          q = mod(q - cameraPosition, 26.) - 13.;
          float far = length(q);
          vA = smoothstep(13., 8., far) * smoothstep(1.2, 3., far);
          gl_Position = projectionMatrix * viewMatrix * vec4(q + cameraPosition, 1.);
          gl_PointSize = clamp(60. / gl_Position.w, 2., 11.);
        }`,
      fragmentShader: `varying float vA; void main() {
          float a = smoothstep(.5, .15, length(gl_PointCoord - .5)) * vA * .8;
          gl_FragColor = vec4(vec3(1.02, 1.03, 1.08), a); }`,
      transparent: true,
      depthWrite: false,
    }),
  );
  o.frustumCulled = false;
  o.userData.noCollide = true;
  o.renderOrder = 5;
  return o;
}

/** A snowball fills its lane and comes straight down it. It has picked up stones and a red fence on the way, so it stands out on the snow. */
export const PASS_SHAPES = {
  ...SHAPES,
  wall: () =>
    merge([
      stoneBlock(2.1, 1.15, 1.1, 0, 0.55, 0, 0.03, 0x2c3a68, 0x6478b4, 51, 0.14),
      stoneBlock(1.84, 0.95, 1.02, 0.06, 1.58, 0, -0.06, 0x8c2f2a, 0xe8604c, 52, 0.14),
      stoneBlock(1.3, 0.8, 0.9, -0.1, 2.48, 0, 0.14, 0xb8c8ec, 0xffffff, 53, 0.14),
    ]),
  ball: () => {
    const R = rng(4),
      gs = [tint(new THREE.IcosahedronGeometry(BALL, 2), 0x5878b8, 0xe4efff, { vary: 0.14, seed: 8 })];
    for (let i = 0; i < 9; i++) {
      const g = stoneBlock(
        0.34,
        0.16,
        i % 3 ? 0.34 : 0.95,
        0,
        BALL - 0.02,
        0,
        R() * 3,
        ...(i % 3 ? [0x2c3560, 0x56659c] : [0x8c2f2a, 0xf0604c]),
        i,
        0.04,
      );
      gs.push(g.rotateX(R() * 6.28).rotateZ(R() * 6.28));
    }
    return merge(gs);
  },
};
