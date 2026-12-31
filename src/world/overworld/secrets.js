// Off-path places: the Forgotten Isle (needs the Windbell), ledges under the meadow and the bridge, and the rooftop run.
import * as THREE from 'three';
import { rng } from '../../core/ctx.js';
import * as K from '../kinds.js';
import { Island } from './island.js';
import { HeightField } from './field.js';
import { noise2, fbm, M4, paint, merge, at, tint } from './util.js';
import * as S from './shapes.js';
import { TOWER } from './village.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function buildSecrets(zone, B) {
  const R = rng(4242),
    ph = zone.physics;
  // ---- Forgotten Isle
  const c = { x: 42, z: 76 },
    H = new HeightField((x, z) => 0.6 + fbm(x * 0.12, z * 0.12, 7) * 0.5).pad(c.x - 2.4, c.z + 2.2, 4, 1.9, 1.6);
  const isl = new Island({
    id: 'isle',
    cx: c.x,
    cz: c.z,
    R: a => 10.6 + noise2(Math.cos(a) * 2 + 1, Math.sin(a) * 2, 44) * 1.6,
    height: H.at,
    segs: 72,
    rings: 16,
    depth: 15,
    seed: 23,
    paved: [{ x: c.x - 2.4, z: c.z + 2.2, r: 3.6, k: 0.8 }],
  });
  const top = isl.buildTop(zone.terrainMat),
    un = isl.buildUnder(zone.rockMat);
  zone.root.add(top, un);
  ph.addStatic(top);
  (zone.extraIslands ??= []).push(isl);
  const y = (x, z) => isl.y(x, z) ?? 0;
  const ped = V(c.x - 2.4, y(c.x - 2.4, c.z + 2.2), c.z + 2.2);
  for (const [a, h] of [
    [0.3, 4.6],
    [1.35, 2.2],
    [2.4, 5.2],
    [3.45, 3],
    [4.5, 4.6],
    [5.55, 1.4],
  ]) {
    const x = ped.x + Math.cos(a) * 4,
      z = ped.z + Math.sin(a) * 4,
      gs = [S.stoneBlock(1.5, 0.5, 1.5, 0, 0.1, 0, 0, S.C.stoneLo, S.C.stoneHi, 1, 0.1)];
    for (let q = 0.35, i = 0; q < h; q += 1.1, i++)
      gs.push(
        tint(at(new THREE.CylinderGeometry(0.5, 0.53, 1.07, 9), 0, q + 0.55, 0, R()), 0x807f96, 0xe0d2c0, {
          seed: i,
          vary: 0.12,
        }),
      );
    B.geo(merge(gs), M4(x, y(x, z), z, a), paint());
    zone.keepOut.push([x, z, 1]);
  }
  B.geo(S.paving(0.6, 3.3, 8, 1.1), M4(ped.x, ped.y - 0.02, ped.z), paint(), { collide: false, shadow: false });
  zone.crystal(c.x + 5.6, y(c.x + 5.6, c.z - 4) - 0.1, c.z - 4, 1.2, 0xb07bff);
  zone.decor.trees.push(
    ...[
      [c.x + 4.4, c.z + 4.6, 1.2],
      [c.x - 7, c.z - 3.4, 0.95],
      [c.x + 1.2, c.z - 7, 0.9],
    ].map(([x, z, s]) => ({ kind: 'blossom', pos: V(x, y(x, z) - 0.1, z), scale: s, yaw: x })),
  );
  for (const t of zone.decor.trees) zone.keepOut.push([t.pos.x, t.pos.z, 0.8]);
  // ---- ledges below the meadow's north-west rim, and one under the bridge
  const L = [V(74.6, -4.2, -40.6), V(66.2, -6.6, -35.4)];
  zone.makeIslet(L[0], 3, 71);
  zone.makeIslet(L[1], 3.4, 72);
  const br = V(49.3, -6.4, 11.4);
  zone.makeIslet(br, 2.6, 73);
  zone.secretEntities = () => {
    const up = (v, d) => v.clone().add(V(0, d, 0)),
      my = (x, z) => zone.meadow.y(x, z),
      vy = (x, z) => zone.village.y(x, z);
    K.chest(zone, {
      id: 'ow_isle_big',
      pos: ped.clone(),
      yaw: 2.4,
      big: true,
      contents: [{ chime: 'quake' }, { glints: 120 }],
    });
    K.feather(zone, { id: 'ow_feather_isle', pos: V(c.x + 6.4, y(c.x + 6.4, c.z + 1) + 1.2, c.z + 1) });
    const uy = y(c.x + 1.5, c.z - 4.4);
    K.updraft(zone, { id: 'ud_isle', pos: V(c.x + 1.5, uy, c.z - 4.4), radius: 2, height: 24 });
    K.updraft(zone, { id: 'ud_mid', pos: V(60, -8, 57), radius: 3, height: 26 });
    K.sign(zone, {
      pos: V(c.x + 4.6, y(c.x + 4.6, c.z - 7), c.z - 7),
      yaw: 2.4,
      text: 'You flew here. Nobody has ever read this sign before. Hello.',
    });
    K.glintTrail(zone, { points: [V(70, 11.4, 42), V(60, 12, 57), V(48, 6, 70)], n: 9 });
    K.sign(zone, {
      pos: V(73.6, my(73.6, 41.2), 41.2),
      yaw: -2.2,
      text: 'The next island is a very long jump away. If you can fall slowly, try it from here.',
    });
    K.chest(zone, { id: 'ow_ledge', pos: up(L[1], 0), yaw: 2.4, contents: [{ chime: 'leech' }] });
    K.glintTrail(zone, { points: [V(80, (my(80, -31) ?? 3) + 0.8, -31.4), up(L[0], 1), up(L[1], 1)], n: 7 });
    K.spring(zone, { pos: L[1].clone().add(V(1.7, 0, 1.6)), power: 27, dir: V(0.42, 1, 0.3) });
    K.feather(zone, { id: 'ow_feather_bridge', pos: up(br, 1.2) });
    K.spring(zone, { pos: br.clone().add(V(-1.1, 0, 0.4)), power: 27, dir: V(-0.02, 1, -0.16) });
    K.glintTrail(zone, { points: [V(49.3, zone.bridgeY(49.3) + 1.9, 9), up(br, 1.8)], n: 4 });
    // ---- rooftop run: Bram's eave -> his ridge -> the blue house -> the tavern barrel
    const roof = (x, z, dy) => {
      const h = ph.raycast(V(x, 40, z), V(0, -1, 0), 60);
      return V(x, (h ? h.point.y : 8) + dy, z);
    };
    zone.lateBuild = () => {
      const a = roof(-10.8, 27.4, 0.9),
        b = roof(-22.4, 20.9, 0.9),
        c2 = roof(-12.6, 15.2, 0.9);
      K.glintTrail(zone, { points: [V(-8.4, 3.2, 23.4), roof(-9.6, 25.4, 1), a], n: 4 });
      K.glintTrail(zone, { points: [a, b], n: 5, arc: 2 });
      K.glintTrail(zone, { points: [b, c2], n: 5, arc: 1.6 });
      K.feather(zone, { id: 'ow_feather_ridge', pos: b.clone().add(V(0, 0.4, 0)) });
    };
    K.chest(zone, {
      id: 'ow_barrel',
      pos: V(-13.0, vy(-12.6, 15.2) - 0.1 + 1.365 * 7.2, 14.0),
      yaw: 0.35,
      contents: [{ glints: 50 }, { item: 'hi_potion', n: 1 }],
    });
    // ---- repair scaffold up the bell tower
    const st = zone.scaffold;
    K.glintTrail(zone, { points: st.map(p => up(p, 1)), n: st.length * 2 });
    K.feather(zone, { id: 'ow_feather_belfry', pos: V(TOWER.x + 3.2, zone.belfryY + 1.2, TOWER.z + 1.2) });
    K.chest(zone, {
      id: 'ow_belfry',
      pos: V(TOWER.x - 3.1, zone.belfryY, TOWER.z - 1),
      yaw: 1.2,
      contents: [{ chime: 'mend' }, { glints: 40 }],
    });
  };
}
