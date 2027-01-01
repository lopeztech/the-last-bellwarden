// The way onto the Tolling Road: a founders' arch in the meadow with a small bell hung in it.
import * as THREE from 'three';
import { G } from '../../core/ctx.js';
import * as K from '../kinds.js';
import { M4, at, glow, merge, mesh, paint, tint } from './util.js';
import { voussoirs, stoneBlock, greatBell, C } from './shapes.js';
import { clock } from '../road/run.js';

const X = 80.5,
  Z = 9.6,
  YAW = Math.PI - 0.15;
export function buildRoadGate(zone, P) {
  const p = P(X, Z),
    gs = [...voussoirs(2.1, 1.1, 11, 0.8, 0x77708a, 0xe8d6bc, 4).map(g => at(g, 0, 3.1, 0))];
  for (const s of [-1, 1])
    gs.push(
      stoneBlock(1, 3.4, 1.3, s * 2.45, 1.5, 0, 0, 0x6a6480, 0xdcc8b4, s + 2, 0.12),
      stoneBlock(1.3, 0.35, 1.6, s * 2.45, 3.25, 0, 0, C.brass, C.brassHi, 3, 0.08),
    );
  gs.push(tint(at(new THREE.CylinderGeometry(3.1, 3.3, 0.3, 20), 0, 0.02, 0), 0x77708a, 0xd8c6b4));
  zone.batch.geo(merge(gs), M4(p.x, p.y, p.z, YAW), paint());
  const bell = greatBell(1.3),
    hung = new THREE.Group();
  hung.add(mesh(bell.bell), mesh(bell.crack, glow(0x5fe3e0, 2), false));
  hung.position.set(p.x, p.y + 4.75, p.z);
  hung.rotation.y = YAW;
  zone.root.add(hung);
  zone.onUpdate(() => {
    hung.rotation.z = Math.sin(G.time.now * 1.3) * 0.09;
  });
  zone.keepOut.push([p.x, p.z, 3.6]);
  const best = () => {
    const r = G.state.runs.road;
    return r ? ` (best ${clock(r.time)})` : '';
  };
  zone.entities.add({
    id: 'road_gate',
    kind: 'gate',
    pos: p.clone().setY(p.y + 0.5),
    radius: 1.6,
    prompt: () => `Run the Tolling Road${best()}`,
    interact: () => G.flow.goto('road', 'start'),
  });
  const f = [Math.sin(YAW), Math.cos(YAW)];
  zone.spawns.road_gate = { pos: P(X + f[0] * 4.2, Z + f[1] * 4.2, 0.1), yaw: YAW + 1.7 };
  K.sign(zone, {
    pos: P(X + f[0] * 2.4 + 3.6, Z + f[1] * 2.4 - 1.2),
    yaw: YAW,
    text: 'The Tolling Road. The founders rolled bells down it, to call the dragon home for supper. One of them never arrived. | It is still on its way.',
  });
}
