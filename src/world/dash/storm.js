// The Night Storm, the fourth road: a broken causeway high in the clouds, in rain and wind, with lightning that looks for whoever runs on it.
import * as THREE from 'three';
import { rng } from '../../core/ctx.js';
import { U } from '../../gfx/materials.js';
import { Batch, at as move, merge, paint, tint } from '../overworld/util.js';
import { stoneBlock, C } from '../overworld/shapes.js';
import { placing, paving, viaduct, gates, islets, sky, SHAPES } from './build.js';
import { HALF, LENGTH } from './course.js';

const loose = { collide: false };

export function buildStorm(zone, road) {
  const B = new Batch(zone, 70),
    lamps = [];
  paving(B, road, { low: 0x3c4260, sides: [0x7f8aa8, 0x8a95b0], middle: 0xb4bed2, kerb: [0x323852, 0x6f7a98] });
  viaduct(B, road);
  gates(B, road, lamps, { strings: false });
  rods(B, road, lamps);
  islets(zone, B, road, { trees: () => ['pine', 'pine', 'birch'] });
  B.finish(zone.root);
  sky(zone, road, lamps);
  zone.root.add(rain());
}
/** Iron masts with a lamp, leaning in the wind, and torn banners on every other one */
function rods(B, road, lamps) {
  const { spot, stand } = placing(road),
    R = rng(88);
  for (let d = 18, i = 0; d < LENGTH - 20; d += 17, i++) {
    if (!road.solid(d - 1) || !road.solid(d + 1)) continue;
    const s = i % 2 ? 1 : -1,
      x = s * (HALF + 0.55),
      tall = R.range(8.5, 11),
      gs = [
        stoneBlock(0.9, 0.7, 0.9, x, 0.2, 0, R(), 0x323852, 0x7f8aa8, i, 0.1),
        stoneBlock(0.18, tall, 0.18, x, tall / 2, 0, 0, 0x2a2c3c, 0x6c7286, i, 0.03),
        tint(move(new THREE.ConeGeometry(0.16, 1.3, 5), x, tall + 0.6, 0), C.brass, C.brassHi),
        stoneBlock(0.5, 0.6, 0.5, x - s * 0.55, 3.4, 0, 0, C.brass, C.brassHi, i, 0.08),
        stoneBlock(0.36, 0.42, 0.36, x - s * 0.55, 3.4, 0.1, 0, 0xffd98a, 0xfff2c8, i, 0.05),
      ];
    lamps.push(spot(d, x - s * 0.55, 3.4));
    if (i % 2)
      for (const [k, l] of [
        [0, 1.9],
        [1, 1.3],
        [2, 1.6],
      ])
        gs.push(
          stoneBlock(
            l,
            0.62,
            0.06,
            x + s * (l / 2 + 0.1),
            tall - 0.6 - k * 0.64,
            0,
            0,
            0x5a2b66,
            0x9a5ab0,
            i + k,
            0.02,
          ),
        );
    B.geo(merge(gs), stand(d), paint(), loose);
  }
}
/** Streaks that fall round the camera wherever it goes: one draw call, moved on the GPU */
function rain(n = 420) {
  const R = rng(5),
    at = [],
    end = [];
  for (let i = 0; i < n; i++) {
    const p = [R() * 30, R() * 30, R() * 30];
    at.push(...p, ...p);
    end.push(0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aE', new THREE.Float32BufferAttribute(end, 1));
  const o = new THREE.LineSegments(
    g,
    new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime },
      vertexShader: `attribute float aE; uniform float uTime; varying float vA;
        void main() {
          vec3 wind = vec3(5., -26., 2.);
          vec3 q = mod(position + wind * uTime - cameraPosition, 30.) - 15. + wind * aE * .03;
          vA = (1. - aE * .8) * smoothstep(15., 10., length(q)) * smoothstep(1.5, 4., length(q));
          gl_Position = projectionMatrix * viewMatrix * vec4(q + cameraPosition, 1.);
        }`,
      fragmentShader: `varying float vA; void main() { gl_FragColor = vec4(vec3(.62, .74, 1.) * vA * .55, vA); }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  o.frustumCulled = false;
  o.userData.noCollide = true;
  o.renderOrder = 5;
  return o;
}

/** Where lightning is about to strike: rings and a column of light, drawn larger the nearer it is */
export const STORM_SHAPES = {
  ...SHAPES,
  wall: () =>
    merge([
      stoneBlock(2.1, 1.15, 1.1, 0, 0.55, 0, 0.03, 0x23263c, 0x565f80, 31, 0.14),
      stoneBlock(1.84, 0.95, 1.02, 0.06, 1.58, 0, -0.06, 0x8c2f2a, 0xe8604c, 32, 0.14),
      stoneBlock(1.3, 0.8, 0.9, -0.1, 2.48, 0, 0.14, 0x23263c, 0x667094, 33, 0.14),
    ]),
  strike: () => {
    const column = new THREE.CylinderGeometry(1, 1, 7, 18, 1, true);
    return merge([
      ...[1, 0.52].map(r =>
        tint(move(new THREE.TorusGeometry(r, 0.11, 4, 22).rotateX(Math.PI / 2), 0, 0.14, 0), 0xffffff),
      ),
      tint(move(new THREE.CylinderGeometry(1, 1, 0.05, 22), 0, 0.1, 0), 0x6a6a6a),
      tint(move(column, 0, 3.5, 0), 0x707070, 0x000000, { vary: 0 }),
    ]);
  },
};
export const STORM_PAINTS = {
  strike: () =>
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.4, 1.5, 0.14),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
};
