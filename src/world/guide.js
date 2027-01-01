// The trail of warm light that leads to the next step, and the column of light that stands on it.
// It always shows for the first goals. After that it shows when a goal is new, and when the player has stopped getting nearer.
import * as THREE from 'three';
import { G, clamp, damp } from '../core/ctx.js';
import { goalPos } from '../data/quests.js';
import { network, route, along, lengthOf } from '../data/route.js';
import { shaft, haloTexture } from '../actors/field/parts.js';

const NOTES = 14,
  GAP = 1.5, // between two lights
  SPEED = 2.6,
  FRESH = 12, // seconds of play for which a goal is new
  LOST = 14; // seconds without getting nearer
const FIRST = new Set(['wake', 'gate']);
const DOWN = new THREE.Vector3(0, -1, 0);

export class Guide {
  constructor(zone, lines) {
    this.zone = zone;
    this.net = network(lines);
    this.amount = 0;
    this.flow = 0;
    this.wait = 0;
    this.lost = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NOTES * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NOTES * 3), 3));
    this.lights = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        map: haloTexture(),
        size: 1.5,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.lights.frustumCulled = false;
    this.lights.userData.noCollide = true;
    this.beam = shaft(0xffd884, { r0: 0.75, r1: 1.15, height: 13, amount: 0, rays: 3 });
    zone.root.add(this.lights, this.beam);
  }
  /** Is help wanted now? */
  #wanted(goal, dt) {
    if (G.state.settings.guide === false || G.mode !== 'field' || !goal) return false;
    const d = G.player.position.distanceTo(goal);
    if (goal.distanceToSquared((this.goal ??= new THREE.Vector3(1e9))) > 4) {
      this.goal.copy(goal);
      this.best = d;
      this.lost = 0;
      this.fresh = FRESH;
    }
    this.fresh -= dt;
    if (d < this.best - 3) {
      this.best = d;
      this.lost = 0;
    } else this.lost += dt;
    return FIRST.has(G.state.quest) || this.fresh > 0 || this.lost > LOST;
  }
  update(dt) {
    const goal = goalPos(),
      on = this.#wanted(goal, dt),
      p = G.player?.position;
    this.amount = damp(this.amount, on ? 1 : 0, 3, dt);
    this.lights.visible = this.amount > 0.02;
    if (!goal || !p || !this.lights.visible) {
      this.beam.amount = 0;
      return;
    }
    const near = clamp((p.distanceTo(goal) - 3) / 6);
    this.beam.position.copy(goal);
    this.beam.amount = this.amount * near * 1.1;
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.4;
      this.way = route(this.net, { x: p.x, y: p.y, z: p.z }, { x: goal.x, y: goal.y, z: goal.z });
      this.long = lengthOf(this.way);
    }
    this.flow = (this.flow + (dt * SPEED) / GAP) % 1;
    const { position, color } = this.lights.geometry.attributes,
      ray = new THREE.Vector3();
    for (let i = 0; i < NOTES; i++) {
      const d = 1.6 + (i + this.flow) * GAP,
        q = d < this.long - 0.8 ? along(this.way, d) : null;
      if (!q) {
        color.setXYZ(i, 0, 0, 0);
        continue;
      }
      const hit = this.zone.physics.raycast(ray.set(q.x, q.y + 2.2, q.z), DOWN, 6),
        t = (i + this.flow) / NOTES,
        k = this.amount * Math.min(1, t * 6) * (1 - t) ** 0.7;
      position.setXYZ(i, q.x, (hit ? hit.point.y : q.y) + 0.75 + Math.sin(G.time.now * 2.2 + d) * 0.09, q.z);
      color.setXYZ(i, k * 3.2, k * 2.1, k * 0.7); // bright enough to glow in daylight
    }
    position.needsUpdate = color.needsUpdate = true;
  }
}
