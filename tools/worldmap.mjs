// Draws the world map of the Sky Run from the same stones, trees and light as its roads, and stores it in src/ui/worldpicture.js.
// One tall picture, drawn ahead, so that the map opens at once on a phone. Run it again if a place changes:  node tools/worldmap.mjs
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './check/serve.mjs';
import { SPOTS, WIDE, TALL, BOX, way } from '../src/ui/worldspots.js';

const site = await serve(),
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }),
  page = await browser.newPage();
page.on('pageerror', e => console.error(e.message));
await page.goto(site.url + '?q=light');
await page.waitForFunction(() => window.G?.ready, null, { timeout: 90000 });
const steps = Object.keys(SPOTS).map((id, i, all) => (i ? way(SPOTS[all[i - 1]], SPOTS[id], 11) : [])),
  { picture, chase, shapes } = await page.evaluate(
    async ({ SPOTS, WIDE, TALL, BOX, steps, sharp }) => {
      const { snap } = await import('/src/ui/stage.js'),
        { createActor } = await import('/src/actors/character.js'),
        { createTrees, createPlants } = await import('/src/gfx/foliage.js'),
        { createTerrainMaterial, createRockMaterial } = await import('/src/gfx/terrain.js'),
        { isletGeometry } = await import('/src/world/overworld/skystair.js'),
        { merge, paint, tint, at: move } = await import('/src/world/overworld/util.js'),
        { archPanel, stoneBlock, timber, voussoirs, bunting, C } = await import('/src/world/overworld/shapes.js'),
        { MEADOW_SHAPES } = await import('/src/world/dash/meadow.js'),
        { VAULT_SHAPES } = await import('/src/world/dash/vault.js'),
        { PASS_SHAPES } = await import('/src/world/dash/pass.js');
      const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
        PI = Math.PI,
        DOWN = 0.5, // how far the camera looks down
        R = 7.9,
        world = new THREE.Scene(),
        grass = createTerrainMaterial(),
        cliff = createRockMaterial();
      // a point of the picture, in its own units, at a depth of z
      const put = ([x, y], z = 0) =>
        V((x - WIDE / 2) / 10, ((TALL / 2 - y) / 10 + z * Math.sin(DOWN)) / Math.cos(DOWN), z);
      const mesh = (g, m = paint()) => {
        const o = new THREE.Mesh(Array.isArray(g) ? merge(g) : g, m);
        o.castShadow = o.receiveShadow = true;
        return o;
      };
      const shine = (g, r, gr, b) =>
        mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(r, gr, b) }));
      const lit = (x, y, z, r = 0.35) => tint(move(new THREE.OctahedronGeometry(r, 1), x, y, z), 0xffd98a, 0xfff2c8);
      /** An island to stand things on, its top at 0. ground: its own colours, if it has no grass */
      const isle = (seed, ground, stone) => {
        const g = new THREE.Group(),
          i = isletGeometry(R, seed, { depth: 9.5 }),
          top = i.buildTop(grass).geometry,
          under = i.buildUnder(cliff).geometry;
        g.add(ground ? mesh(tint(top, ...ground), paint()) : mesh(top, grass));
        g.add(stone ? mesh(tint(under, ...stone, { vary: 0.14 }), paint()) : mesh(under, cliff));
        return g;
      };
      const trees = (g, kind, ...list) =>
        g.add(
          createTrees(
            kind,
            list.map(([x, z, scale, yaw = x]) => ({ pos: V(x, -0.1, z), scale, yaw })),
          ),
        );
      const bushes = (g, kind, ...list) =>
        g.add(
          createPlants(
            kind,
            list.map(([x, z, scale = 1]) => ({ pos: V(x, 0, z), scale, yaw: x * 3 })),
          ),
        );
      /** Three lanes of slabs from left to right, as on the roads */
      const lanes = (x0, x1, y, z, { low, sides, middle }) => {
        const gs = [];
        for (let x = x0 + 0.75, i = 0; x < x1; x += 1.5, i++)
          for (const l of [-1, 0, 1])
            gs.push(
              stoneBlock(
                1.44,
                0.5,
                1.02,
                x,
                y,
                z + l * 1.06,
                0,
                low,
                l ? sides[i % 3 ? 0 : 1] : middle,
                i * 7 + l,
                0.06,
              ),
            );
        return gs;
      };
      const PALE = { low: 0x8a8090, sides: [0xcfb5a4, 0xdcc6b0], middle: 0xecdcc4 },
        COLD = { low: 0x3c4260, sides: [0x7f8aa8, 0x8a95b0], middle: 0xb4bed2 };
      const PLACES = {
        sunset() {
          const g = isle(5),
            gs = [...lanes(-10, 10.2, 3.4, 0.4, PALE)],
            hot = [];
          for (const x of [-6.6, 0, 6.6])
            gs.push(
              tint(move(archPanel(6.7, 4.4, 4.5, 1.2, 3), x, -1, 0.4), 0x5c5274, 0xd4bba8, { vary: 0.05, seed: x + 9 }),
              ...voussoirs(2.25, 0.3, 9, 0.5, 0x77708a, 0xf0dcc4, x + 20).map(v => move(v, x, 0.2, 2)),
            );
          for (const x of [-9.6, -3.3, 3.3, 9.6])
            for (const z of [-1.5, 2.3]) {
              gs.push(
                stoneBlock(0.75, 1.3, 0.75, x, 4.2, z, 0, 0x6a6480, 0xdcc8b4, x + z, 0.1),
                stoneBlock(0.95, 0.25, 0.95, x, 4.9, z, 0, C.brass, C.brassHi, x, 0.06),
              );
              hot.push(lit(x, 5.35, z));
            }
          // the arch that every road sets out from
          const gate = [
            ...[-1, 1].flatMap(s => [
              stoneBlock(0.8, 4.4, 0.8, 0, 5.4, 0.4 + s * 2.1, 0, 0x6a6480, 0xe8d6bc, s, 0.1),
              stoneBlock(1.1, 0.3, 1.1, 0, 7.5, 0.4 + s * 2.1, 0, C.brass, C.brassHi, s, 0.06),
            ]),
            ...voussoirs(1.95, 0.8, 9, 0.7, 0x77708a, 0xe8d6bc, 5).map(v => move(v.rotateY(PI / 2), 0, 7.5, 0.4)),
          ];
          for (const q of gate) gs.push(move(q, 3.3));
          // it runs a little towards whoever looks, so that the arch is seen as one
          const over = new THREE.Group();
          over.add(mesh(gs), shine(hot, 2.2, 1.7, 1));
          over.rotation.y = -0.42;
          g.add(over);
          trees(g, 'blossom', [-3.6, -4.6, 1.1], [0.6, -5.2, 1.1]);
          trees(g, 'birch', [4.6, -5.2, 0.9]);
          bushes(g, 'bush', [-5.4, 3, 1.3], [1.6, 6, 1.4]);
          bushes(g, 'flower', [-3.6, 4.6, 1.6], [-1.6, 5.2, 1.6], [-0.2, 6.2, 1.5], [-4.6, 4.8, 1.4]);
          return g;
        },
        meadow() {
          const g = isle(8),
            mill = G.assets.prop('m_building_windmill_blue', { scale: 5.6, pos: V(-1.6, 0, -2.6), yaw: 0.5 }),
            gs = [];
          g.add(mill);
          for (const [x, z, r] of [
            [-5.8, 3.4, 0.5],
            [-3.2, 4.9, 0.25],
            [-0.3, 5.7, 0.05],
          ])
            gs.push(
              ...[-1.2, 1.2].map(k => timber(0.26, 1.3, 0.26, x + k, 0.5, z - k * r, 0, 0, 0.05, k + x)),
              timber(0.16, 0.24, 2.7, x, 0.95, z, PI / 2 + r, 0, 0, x),
              timber(0.16, 0.24, 2.7, x, 0.5, z, PI / 2 + r, 0, 0, x + 1),
            );
          gs.push(move(MEADOW_SHAPES.wall(), 4.9, 0, 0.2, 0.3), move(MEADOW_SHAPES.log(), 3, 0.45, 4.2, 0.9));
          const wool = (x, y, z, r, i) =>
            tint(move(new THREE.IcosahedronGeometry(r, 1), x, y, z), 0xcfc8dc, 0xfffaf0, { seed: i, vary: 0.05 });
          for (const [x, z, a] of [
            [-3.7, 1.9, 0.7],
            [-1.2, 3, -0.8],
            [1.6, 1.7, 0.4],
          ])
            gs.push(
              move(
                merge([
                  wool(0, 0.62, 0, 0.52, 1),
                  wool(0.1, 0.7, 0.36, 0.42, 2),
                  wool(0, 0.7, -0.36, 0.42, 3),
                  tint(move(new THREE.IcosahedronGeometry(0.27, 1), 0, 0.86, 0.84), 0x3a3048, 0x5c4f6c),
                  ...[-0.26, 0.28].map(z => stoneBlock(0.5, 0.36, 0.12, 0, 0.18, z, 0, 0x3a3048, 0x5c4f6c, 1, 0.02)),
                ]),
                x,
                0,
                z,
                a,
              ),
            );
          g.add(mesh(gs));
          trees(g, 'oak', [4.6, -3.8, 1.15]);
          trees(g, 'blossom', [-5.9, -1.4, 0.85]);
          bushes(g, 'bush', [6.5, 2.2, 1.5], [-6.6, 1.2, 1.2]);
          bushes(g, 'flower', [0.4, 4, 1.6], [5.3, 3.6, 1.7], [1.8, 6.2, 1.6], [-5.2, 5, 1.5], [3.9, 2, 1.4]);
          return g;
        },
        vault() {
          const g = isle(11, [0x39456a, 0x8d9cc0], [0x1c2440, 0x66749a]),
            D = 0x3a4568,
            P = 0xa4b2d0,
            gs = [...lanes(-1.6, 1.6, 0.1, 0, COLD)].map(q => q.rotateY(PI / 2).translate(0, 0, 4.4)),
            hot = [];
          for (const [z, tall] of [
            [-3.6, 9.4],
            [0.6, 8.2],
          ]) {
            for (const s of [-1, 1]) {
              gs.push(
                stoneBlock(1.5, tall, 1.5, s * 4.3, tall / 2, z, 0, D, P, s + z, 0.16),
                stoneBlock(2, 0.8, 2, s * 4.3, 0.4, z, 0, D, P, s + z + 3, 0.12),
                stoneBlock(2, 0.6, 2, s * 4.3, tall, z, 0, C.brass, C.brassHi, z, 0.1),
              );
              if (z > 0) {
                gs.push(stoneBlock(0.6, 0.3, 0.6, s * 4.3, 4.2, z + 1, 0, C.brass, C.brassHi, 1, 0.05));
                hot.push(tint(move(new THREE.ConeGeometry(0.42, 1.3, 6), s * 4.3, 5, z + 1), 0xffe08a, 0xff8a20));
              } else
                gs.push(
                  stoneBlock(
                    1,
                    4,
                    0.14,
                    s * 4.3,
                    6.4,
                    z + 0.84,
                    0,
                    ...(s > 0 ? [0x5a2b66, 0xa868c0] : [0x1f4f78, 0x58a8e0]),
                    1,
                    0.03,
                  ),
                );
            }
            gs.push(...voussoirs(3.6, 1.3, 11, 1, D, P, z + 9).map(v => move(v, 0, tall, z)));
          }
          // the blade that swings across the way in, and the dark behind it
          gs.push(move(VAULT_SHAPES.blade().scale(1.15, 1, 1.4).rotateZ(-0.16), 0.1, 12.9, 0.7));
          gs.push(tint(move(archPanel(8, 12.6, 0.1, 0.1, 0.4), 0, 0, -4), 0x10162c, 0x26304e));
          for (const s of [-1, 1])
            gs.push(
              tint(move(archPanel(4.4, 6, 2, 2.6, 0.8).rotateY(PI / 2), s * 4.4, 0, -1.6), D, P, { seed: s + 2 }),
              stoneBlock(1.6, 1.2, 1.4, s * 6.4, 0.5, 3, s, D, P, s + 8, 0.16),
            );
          g.add(mesh(gs), shine(hot, 2.6, 1.5, 0.8));
          const light = new THREE.PointLight(0xff9a3c, 130, 13, 1.7);
          light.position.set(0, 4.6, 4);
          g.add(light);
          return g;
        },
        storm() {
          const g = isle(14, [0x35406a, 0x6f80b0], [0x161c38, 0x56639a]),
            gs = [...lanes(-9.6, -2.2, 2.6, 1, COLD), ...lanes(2.4, 9.8, 2.6, 1, COLD)],
            hot = [];
          for (const x of [-6, 6])
            gs.push(tint(move(archPanel(7, 3.6, 4.2, 1, 3), x, -1.1, 1), 0x2c3250, 0x8c98bc, { vary: 0.05, seed: x }));
          for (const [x, z, tall, lean] of [
            [-3.1, -0.9, 9.5, 0.06],
            [7.4, -0.9, 8, -0.07],
          ]) {
            const mast = merge([
              stoneBlock(0.9, 0.7, 0.9, 0, 0.3, 0, 0.3, 0x323852, 0x9aa6c8, 1, 0.1),
              stoneBlock(0.26, tall, 0.26, 0, tall / 2, 0, 0, 0x4a4e66, 0xa0a8c4, 2, 0.03),
              ...[1.9, 1.3, 1.7].map((l, k) =>
                stoneBlock(l * 1.2, 0.66, 0.1, l * 0.6 + 0.1, tall - 0.5 - k * 0.7, 0, 0, 0x6a3478, 0xb06ac8, k, 0.02),
              ),
              stoneBlock(0.6, 0.7, 0.6, -0.5, 3.2, 0, 0, C.brass, C.brassHi, 3, 0.08),
            ]);
            gs.push(move(mast, x, 2.7, z, 0, 0, lean));
            hot.push(lit(x - 0.7, 5.9, z + 0.3, 0.42));
          }
          const bolt = (pts, w) => {
            const s = new THREE.Shape(),
              b = [...pts].reverse();
            s.moveTo(pts[0][0] - w, pts[0][1]);
            for (const [i, [x, y]] of pts.entries()) s.lineTo(x - w * (1 - i / pts.length), y);
            for (const [i, [x, y]] of b.entries()) s.lineTo(x + (w * i) / pts.length, y);
            return tint(new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }), 0xffe060, 0xffffff);
          };
          const sparks = [
            move(
              bolt(
                [
                  [1.4, 14],
                  [-0.5, 10.6],
                  [1, 10],
                  [-0.7, 6.4],
                  [0.5, 5.9],
                  [-0.4, 1.4],
                ],
                0.5,
              ),
              0.4,
              0,
              1.4,
            ),
            move(
              bolt(
                [
                  [0, 12.4],
                  [1, 9.8],
                  [0, 9.3],
                  [1.3, 6],
                ],
                0.3,
              ),
              3,
              0,
              -3,
            ),
          ];
          // the cloud it comes out of
          for (const [x, y, z, r] of [
            [-3.6, 13.4, -1, 2],
            [-0.9, 14.5, -1, 2.7],
            [2.3, 14.2, -1, 2.3],
            [4.6, 13.2, -1, 1.7],
            [0.6, 13, 0.6, 2],
          ])
            gs.push(
              tint(move(new THREE.IcosahedronGeometry(r, 2).scale(1.15, 0.72, 1), x, y, z), 0x3a4478, 0xa8b6e8, {
                flat: false,
              }),
            );
          g.add(mesh(gs), shine(hot, 2.2, 1.6, 0.9), shine(sparks, 2.6, 2.2, 1.2));
          trees(g, 'pine', [-5.4, -3.2, 1.05], [4.6, -3.9, 1.2], [1.2, -5, 0.9]);
          const light = new THREE.PointLight(0xbfd0ff, 160, 15, 1.6);
          light.position.set(0.4, 5, 5);
          g.add(light);
          return g;
        },
        nest() {
          const g = isle(17, [0x3a2a30, 0x6e525a], [0x1c141c, 0x8a4434]),
            gs = [],
            hot = [];
          for (const [x, z, r, h, lean] of [
            [-4.6, -3.2, 2, 8.4, 0.14],
            [-1.5, -5, 2.4, 11.5, 0.04],
            [2.3, -4.6, 2.2, 9.6, -0.06],
            [5.3, -2.5, 1.8, 7, -0.16],
            [-6.4, 0.2, 1.2, 4.2, 0.2],
            [6.7, 0.6, 1, 3.4, -0.2],
          ]) {
            gs.push(
              move(
                tint(new THREE.ConeGeometry(r, h, 5, 2).translate(0, h / 2, 0), 0xa03c1c, 0x40303a, {
                  seed: x + 9,
                  vary: 0.14,
                }),
                x,
                -0.3,
                z,
                x,
                0,
                lean,
              ),
            );
            // fire runs down one edge of it: the strip is part of the same cone
            const run = new THREE.ConeGeometry(r * 1.05, h * 0.98, 2, 4, true, 0.1 - x - 0.16, 0.34).translate(
              0,
              h * 0.49,
              0,
            );
            hot.push(move(tint(run, 0xffc040, 0xd83408), x, -0.3, z, x, 0, lean));
          }
          // her nest, and what this is all about
          for (let k = 0; k < 26; k++) {
            const a = (k / 13) * PI * 2 + (k > 12 ? 0.24 : 0),
              y = k > 12 ? 1.15 : 0.4;
            gs.push(
              timber(0.42, 0.46, 2.5, Math.cos(a) * 3.1, y, 1.6 + Math.sin(a) * 2.7, -a + (k % 3) * 0.16, 0, 0, k),
            );
          }
          gs.push(
            tint(
              move(new THREE.IcosahedronGeometry(1.75, 3).scale(1, 1.32, 1), 0, 2.5, 1.5, 0, 0, 0.1),
              0xe8a860,
              0xfff6dc,
              { vary: 0.03 },
            ),
          );
          for (const [x, y, z] of [
            [-0.8, 3.1, 2.9],
            [0.7, 2.1, 3.15],
            [0.3, 4, 2.55],
            [-1.1, 1.8, 2.8],
            [1.35, 3.2, 2.5],
          ])
            gs.push(tint(move(new THREE.SphereGeometry(0.28, 8, 6).scale(1, 1, 0.5), x, y, z), 0xd8703a, 0xf0904a));
          // what is left of the first dragons
          for (const s of [-1, 1])
            for (let i = 0; i < 2; i++)
              gs.push(
                tint(
                  new THREE.TubeGeometry(
                    new THREE.CatmullRomCurve3([
                      V(s * 5.2, -0.5, 3.6 - i * 2),
                      V(s * 6.3, 2.6, 3.6 - i * 2),
                      V(s * 5, 4.8, 3.6 - i * 2),
                      V(s * 3.4, 5.5, 3.6 - i * 2),
                    ]),
                    10,
                    0.27,
                    6,
                  ),
                  0xd8c0a4,
                  0xfffff0,
                ),
              );
          const pools = new THREE.Mesh(
            new THREE.CircleGeometry(1, 9).rotateX(-PI / 2),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.8, 0.15) }),
          );
          for (const [x, z, s] of [
            [-4.6, 3.4, 0.8],
            [4, 4.6, 0.7],
            [0.2, 6, 0.6],
          ]) {
            const p = pools.clone();
            p.position.set(x, 0.12, z);
            p.scale.set(s * 1.5, 1, s);
            g.add(p);
          }
          g.add(mesh(gs), shine(hot, 2.1, 1.1, 0.7));
          const light = new THREE.PointLight(0xff7a2c, 190, 15, 1.6);
          light.position.set(0, 4, 6);
          g.add(light);
          return g;
        },
        pass() {
          const g = isle(20, [0xc4d4f0, 0xffffff], [0x3c4670, 0x8f9fd0]),
            gs = [];
          for (const [x, z, r, h] of [
            [-3.4, -3.4, 3.1, 10.5],
            [1, -4.4, 3.6, 13.4],
            [4.7, -2.9, 2.4, 8],
          ])
            gs.push(
              tint(move(new THREE.ConeGeometry(r, h, 6, 2), x, h / 2 - 0.4, z, x), 0x4a5688, 0xa4b4e0, {
                seed: x + 5,
                vary: 0.14,
              }),
              tint(move(new THREE.ConeGeometry(r * 0.58, h * 0.55, 6), x, h * 0.775 - 0.3, z, x), 0xd4e0f8, 0xffffff, {
                seed: x + 9,
              }),
            );
          const a = V(-4.9, 5.2, 3.4),
            b = V(4.9, 5.2, 3.4);
          for (const q of [a, b])
            gs.push(
              stoneBlock(0.4, 5.4, 0.4, q.x, 2.6, q.z, 0, C.wood, C.woodHi, 1, 0.05),
              stoneBlock(0.7, 0.3, 0.7, q.x, 5.4, q.z, 0, C.brass, C.brassHi, 2, 0.06),
            );
          gs.push(
            ...[bunting(a, b, 1, 3)].flat().map(q => q.geo ?? q),
            move(PASS_SHAPES.ball().scale(1.25, 1.25, 1.25), -2, 1.2, 2.6),
          );
          for (const [x, z, s] of [
            [2.6, 3.2, 1],
            [-6.2, 0.8, 1.2],
            [6.5, 0.9, 1.1],
          ])
            for (let k = 0; k < 4; k++)
              gs.push(
                tint(
                  move(
                    new THREE.ConeGeometry(0.36 * s, (1.4 + k * 0.5) * s, 5),
                    x + (k - 1.5) * 0.45,
                    0.7 * s,
                    z,
                    k,
                    0,
                    (1.5 - k) * 0.22,
                  ),
                  0x5f8fd8,
                  0xd8f2ff,
                  { seed: k },
                ),
              );
          g.add(mesh(gs));
          trees(g, 'pine', [-6, -1.4, 0.8], [3.5, 0.6, 0.75], [6.3, -0.8, 0.7]);
          return g;
        },
      };
      const isles = [];
      for (const [id, spot] of Object.entries(SPOTS)) {
        const g = PLACES[id]();
        isles.push(g);
        g.position.copy(put(spot));
        world.add(g);
      }
      // steps of stone from one island to the next: out from behind it, and in at the front of the one above
      const slabs = [];
      for (const [k, line] of steps.entries())
        for (const [i, p] of line.entries()) {
          const t = i / (line.length - 1);
          if (t < 0.2 || t > 0.86) continue;
          const at = put(p, -7 + 14 * t);
          slabs.push(
            stoneBlock(2.3, 0.5, 1.7, at.x, at.y, at.z, (i % 2 ? 0.1 : -0.12) + k, 0x6a6480, 0xecdcc4, i + k * 20, 0.1),
            stoneBlock(1.3, 0.7, 1, at.x, at.y - 0.55, at.z, k, 0x3d4058, 0x8a8090, i + k * 20, 0.16),
          );
        }
      world.add(mesh(slabs));
      // far islands, small and pale
      for (const [x, y, size, seed] of [
        [318, 1040, 0.16, 31],
        [40, 860, 0.2, 32],
        [322, 690, 0.18, 33],
        [34, 530, 0.17, 34],
        [326, 330, 0.16, 35],
        [44, 130, 0.22, 36],
        [20, 1100, 0.12, 37],
      ]) {
        const g = isle(seed);
        if (y > 400 && y < 1060) trees(g, seed % 2 ? 'oak' : 'blossom', [-2, 0, 1.5], [3, -1, 1.2]);
        else trees(g, 'pine', [-2, 0, 1.3], [2.6, 1, 1.1]);
        g.position.copy(put([x, y], -30));
        g.scale.setScalar(size);
        world.add(g);
      }
      const sun = new THREE.DirectionalLight(0xffe2b8, 2.9),
        rim = new THREE.DirectionalLight(0x8fb4ff, 1.5);
      sun.position.set(-26, 44, 40);
      rim.position.set(26, 20, -30);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 4096);
      Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 62, bottom: -62, near: -60, far: 160 });
      sun.shadow.bias = -0.0015;
      sun.shadow.normalBias = 0.06;
      world.add(sun, rim, new THREE.HemisphereLight(0xcfe0ff, 0x6a5470, 1.15));
      const cam = new THREE.OrthographicCamera(-WIDE / 20, WIDE / 20, TALL / 20, -TALL / 20, 1, 400);
      cam.position.set(0, Math.sin(DOWN) * 150, Math.cos(DOWN) * 150);
      cam.lookAt(0, 0, 0);
      world.updateMatrixWorld(true);
      const d = document.createElement('canvas'),
        c = document.createElement('canvas'),
        g = c.getContext('2d');
      d.width = c.width = WIDE * sharp;
      d.height = c.height = TALL * sharp;
      const maps = G.gfx.renderer.shadowMap;
      maps.enabled = true;
      maps.needsUpdate = true;
      snap(world, cam, d, 0);
      // the skies of the six places, one above the other
      const sky = g.createLinearGradient(0, 0, 0, c.height);
      for (const [y, color] of [
        [0, '#2a62b8'],
        [0.13, '#8fb6ea'],
        [0.21, '#d8a8b8'],
        [0.29, '#a8525a'],
        [0.38, '#4a2c5c'],
        [0.47, '#27346e'],
        [0.57, '#34508e'],
        [0.68, '#3d8fd8'],
        [0.78, '#a8d8f0'],
        [0.87, '#f0b8a8'],
        [1, '#9a78c8'],
      ])
        sky.addColorStop(y, color);
      g.fillStyle = sky;
      g.fillRect(0, 0, c.width, c.height);
      // soft clouds behind it all, lit from above as in the game
      const puff = (x, y, r, color, a) => {
        const f = g.createRadialGradient(x, y, 0, x, y, r);
        f.addColorStop(0, color + a);
        f.addColorStop(0.55, color + a);
        f.addColorStop(1, color + '00');
        g.fillStyle = f;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      };
      for (const [x, y, size, light, dark] of [
        [300, 1090, 1.2, '#ffe0c8', '#b083c8'],
        [60, 930, 1.3, '#ffe9dc', '#c89ac0'],
        [330, 950, 0.8, '#fff2e6', '#c8a8d0'],
        [70, 770, 1, '#ffffff', '#8fc4ec'],
        [330, 640, 0.9, '#9fb4e6', '#5a74b4'],
        [50, 560, 1.2, '#7488c4', '#3e5090'],
        [320, 400, 1.1, '#6a5490', '#402c5c'],
        [330, 262, 1, '#e0a0a0', '#8a4450'],
        [70, 170, 1.3, '#ffffff', '#b8c4ec'],
        [330, 50, 0.9, '#ffffff', '#7fa4e0'],
      ]) {
        const k = size * sharp,
          at = (dx, dy, r, c, a) => puff(x * sharp + dx * k, y * sharp + dy * k, r * k, c, a);
        for (let i = 0; i < 7; i++) at((i - 3) * 13, 5 + Math.abs(i - 3), 17 - Math.abs(i - 3) * 2, dark, '66');
        for (let i = 0; i < 6; i++) at((i - 2.5) * 13, -3 - (i % 2) * 7, 19 - Math.abs(i - 2.5) * 3.4, light, '77');
      }
      g.drawImage(d, 0, 0);
      // the outline of each island by itself, side by side: what the card puts to sleep while the island is shut
      const shapes = document.createElement('canvas'),
        o = shapes.getContext('2d'),
        one = document.createElement('canvas');
      one.width = BOX.wide;
      one.height = BOX.tall;
      shapes.width = BOX.wide * isles.length;
      shapes.height = BOX.tall;
      Object.assign(cam, { left: -BOX.wide / 20, right: BOX.wide / 20, top: BOX.tall / 20, bottom: -BOX.tall / 20 });
      cam.updateProjectionMatrix();
      for (const [i, g] of isles.entries()) {
        const alone = new THREE.Scene(),
          [x, y] = Object.values(SPOTS)[i],
          from = V(0, Math.sin(DOWN), Math.cos(DOWN)).multiplyScalar(150),
          mid = put([x, y - BOX.up]);
        alone.add(g);
        cam.position.copy(mid).add(from);
        alone.updateMatrixWorld(true);
        snap(alone, cam, one, 0);
        o.drawImage(one, i * BOX.wide, 0);
      }
      o.globalCompositeOperation = 'source-in';
      o.fillRect(0, 0, shapes.width, shapes.height);
      // and a small one for the Long Run: she comes at whoever looks
      const mother = createActor('mother_dragon'),
        lair = new THREE.Scene(),
        eye = new THREE.PerspectiveCamera(26, 1, 0.1, 80),
        face = document.createElement('canvas'),
        f = face.getContext('2d'),
        raw = document.createElement('canvas');
      raw.width = raw.height = face.width = face.height = 156;
      mother.play('Fly', { fade: 0 });
      for (let i = 0; i < 12; i++) mother.update(1 / 30);
      const torch = new THREE.DirectionalLight(0xffe2b8, 3);
      torch.position.set(-3, 4, 6);
      lair.add(mother.root, torch, new THREE.HemisphereLight(0xffd0a0, 0x6a3050, 1.6));
      lair.updateMatrixWorld(true);
      const ball = new THREE.Box3().setFromObject(mother.root).getBoundingSphere(new THREE.Sphere());
      eye.position.copy(ball.center).add(V(0.5, 0.15, 1).setLength(ball.radius * 2.5));
      eye.lookAt(ball.center);
      snap(lair, eye, raw);
      const dusk = f.createLinearGradient(0, 0, 0, 156);
      dusk.addColorStop(0, '#4a2c5c');
      dusk.addColorStop(1, '#e0784a');
      f.fillStyle = dusk;
      f.fillRect(0, 0, 156, 156);
      f.drawImage(raw, 0, 0);
      return {
        shapes: shapes.toDataURL('image/webp', 0.5),
        picture: c.toDataURL('image/webp', 0.8),
        chase: face.toDataURL('image/webp', 0.8),
      };
    },
    { SPOTS, WIDE, TALL, BOX, steps, sharp: 2.4 },
  );
await browser.close();
site.close();
writeFileSync(
  new URL('../src/ui/worldpicture.js', import.meta.url),
  `// Drawn by tools/worldmap.mjs from the game's own models. Not to be changed by hand.\nexport const WORLD_PICTURE =\n  '${picture}';\nexport const CHASE_PICTURE =\n  '${chase}';\nexport const SHAPES_PICTURE =\n  '${shapes}';\n`,
);
console.log(`${[picture, chase, shapes].map(p => Math.round(p.length / 1365)).join(' + ')} KB`);
