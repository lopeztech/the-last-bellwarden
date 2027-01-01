// The Old Vault, the third road: a causeway down the middle of a great drowned hall, by torchlight, with long blades swinging from the roof.
import * as THREE from 'three';
import { G } from '../../core/ctx.js';
import { createMurk } from '../../gfx/sky.js';
import { Batch, at as move, merge, paint, tint } from '../overworld/util.js';
import { archPanel, stoneBlock, voussoirs, C } from '../overworld/shapes.js';
import { glows, motes } from '../overworld/ambient.js';
import { placing, paving, piers, gates, SHAPES, HANG } from './build.js';
import { LENGTH } from './course.js';

const PI = Math.PI,
  BAY = 13, // from one pillar to the next
  SIDE = 9.2, // from the middle of the road to the pillars
  WATER = -10,
  loose = { collide: false, shadow: false };
const DARK = 0x2b3350,
  PALE = 0x8d9cb8;

export function buildVault(zone, road) {
  const B = new Batch(zone, 70),
    lamps = [];
  paving(B, road, { low: 0x4f5a72, sides: [0x8f9db4, 0x9aa8bd], middle: 0xc3cedb, kerb: [0x3d4660, 0x8291ab] });
  piers(B, road, { low: 0x1f2640, high: 0x66748f, deep: 14 });
  gates(B, road, lamps, { strings: false });
  hall(B, road, lamps);
  B.finish(zone.root);
  const water = createMurk({
      level: WATER,
      radius: 900,
      deep: 0x06121f,
      body: 0x0d2b3a,
      lit: 0x2f7f86,
      glow: 0x1f6f78,
      height: 1,
    }),
    dust = motes(120);
  zone.root.add(water, dust, glows(lamps.map(pos => ({ pos, color: 0xff9a3c, size: 4.2 }))));
  for (const o of [water, dust]) if (o.update) zone.onUpdate(dt => o.update(dt));
  G.gfx.setMurkLevel?.(WATER);
}
/** Pillars with torches, open arches between them, and the ribs of the roof */
function hall(B, road, lamps) {
  const { spot, stand } = placing(road);
  for (let d = -32, i = 0; d < LENGTH + 20; d += BAY, i++) {
    const at = Math.min(d, LENGTH - 2),
      torch = i % 2 === 0;
    if (d !== at) break;
    const gs = [];
    for (const s of [-1, 1]) {
      const x = s * SIDE;
      gs.push(
        stoneBlock(1.9, 24, 1.9, x, 1.5, 0, 0, DARK, PALE, i + s, 0.2),
        stoneBlock(2.5, 1, 2.5, x, 0.2, 0, 0, DARK, PALE, i + s + 3, 0.16),
        stoneBlock(2.6, 0.9, 2.6, x, 13.4, 0, 0, C.brass, C.brassHi, i, 0.14),
      );
      if (torch) {
        const t = x - s * 1.25;
        gs.push(
          stoneBlock(0.2, 1.1, 0.2, t, 4.6, 0, 0, C.wood, C.woodHi, i, 0.04),
          stoneBlock(0.5, 0.24, 0.5, t, 5.15, 0, 0, C.brass, C.brassHi, i, 0.05),
          tint(move(new THREE.OctahedronGeometry(0.34), t, 5.65, 0), 0xffd98a, 0xfff2c8),
        );
        lamps.push(spot(at, t, 5.7));
      } else
        gs.push(
          // a long banner on the pillars that have no torch
          stoneBlock(
            1.3,
            5.2,
            0.1,
            x - s * 0.1,
            8.6,
            -1.05,
            0,
            ...(i % 4 === 1 ? [0x5a2b66, 0x9a5ab0] : [0x1f4f78, 0x4f9ad0]),
            i,
            0.03,
          ),
          stoneBlock(1.6, 0.2, 0.2, x - s * 0.1, 11.2, -1.05, 0, C.brass, C.brassHi, i, 0.04),
        );
    }
    gs.push(...voussoirs(SIDE - 0.7, 1.5, 11, 1.2, DARK, PALE, i).map(g => move(g, 0, 13.4, 0)));
    B.geo(merge(gs), stand(at), paint(), loose);
    if (at + BAY > LENGTH) break;
    // the walls: arches onto the dark between the pillars, a lower row and a higher one
    const mid = at + BAY / 2;
    for (const s of [-1, 1]) {
      const wall = merge([
        tint(archPanel(BAY + 0.8, 16, 7.4, 6.5, 1.1), 0x1f2640, 0x5d6c8a, { vary: 0.05, seed: i }),
        move(tint(archPanel(BAY + 0.8, 11, 4.2, 4, 1.1), 0x232b46, 0x6b7a98, { vary: 0.05, seed: i + 1 }), 0, 16, 0),
      ]);
      B.geo(move(wall, s * (SIDE + 1), -10, 0, PI / 2), stand(mid), paint(), loose);
    }
  }
}

/** How a blade is drawn: it hangs from a pivot HANG above the road, and is turned about that */
export const VAULT_SHAPES = {
  ...SHAPES,
  wall: () =>
    merge([
      stoneBlock(2.1, 1.1, 1.1, 0, 0.55, 0, 0.03, 0x3a2b28, 0x8a6650, 21, 0.14),
      stoneBlock(1.9, 1, 1.02, 0.05, 1.6, 0, -0.06, 0x8c2f2a, 0xe8604c, 22, 0.14),
      stoneBlock(1.5, 0.9, 0.95, -0.05, 2.52, 0, 0.1, 0x3a2b28, 0x9a7458, 23, 0.14),
    ]),
  blade: () => {
    const s = new THREE.Shape();
    s.moveTo(-1.25, 1.1);
    s.quadraticCurveTo(-1.15, -0.55, 0, -0.75);
    s.quadraticCurveTo(1.15, -0.55, 1.25, 1.1);
    s.quadraticCurveTo(0.5, 0.35, 0.22, 1.3);
    s.lineTo(-0.22, 1.3);
    s.quadraticCurveTo(-0.5, 0.35, -1.25, 1.1);
    const blade = new THREE.ExtrudeGeometry(s, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.09,
      bevelSegments: 1,
      curveSegments: 7,
    });
    return merge([
      tint(move(blade, 0, -HANG + 1.15, -0.05), 0xc8d4e4, 0xffffff),
      stoneBlock(0.2, HANG - 2.2, 0.2, 0, -HANG / 2 + 0.95, 0, 0, 0x4a3a34, 0x8a7060, 3, 0.04),
      stoneBlock(0.62, 0.5, 0.5, 0, -HANG + 2.5, 0, 0, C.brass, C.brassHi, 4, 0.1),
      // red, as everything that hurts is
      stoneBlock(0.4, 0.9, 0.4, 0, -HANG + 3.3, 0, 0, 0x8c2f2a, 0xe8604c, 5, 0.06),
    ]);
  },
};
