// OWNER: field team. Monsters that roam the field and start battles.
import * as THREE from 'three';
import { G, clamp, damp, dampAngle, wait, rng } from '../../core/ctx.js';
import { createActor } from '../character.js';
import { stamp, plate, ball } from './parts.js';
import { wayOf, ringYaw } from './ways.js';
import { V, sys, snd, fx, opened, markOpen, seedOf, flat } from './common.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
  DOWN = V(0, -1, 0),
  _p = V(),
  _d = V();
/** cannot be stomped: helmets, spikes, or simply too tall */
const ARMOURED = /warrior|thornback|warden|marshal/;
const CLIPS = {
  idle: ['Idle_Combat', 'Idle'],
  walk: ['Walking_D_Skeletons', 'Walking_A'],
  run: ['Running_C', 'Running_A'],
  alert: ['Taunt', 'Idle'],
  wind: ['Attack', '1H_Melee_Attack_Chop'],
  hurt: ['Hit_A'],
  squash: ['Squash', 'Hit_B', 'Hit_A'],
  dizzy: ['Hit_B', 'Idle'],
};
const alertMark = () =>
  stamp('alertMark', p =>
    p
      .add(
        plate(
          [
            [-0.13, 0.26],
            [0.13, 0.26],
            [0.24, 1.0],
            [-0.24, 1.0],
          ],
          0.2,
          0.04,
        ),
        { mat: 'glow', color: 0xffd25e, low: 0xff6b3d },
      )
      .add(ball(0.15, 10, 8), { mat: 'glow', color: 0xffa04a, low: 0xff6b3d }),
  );
/** Field monster. Sword it first, or stomp a soft one, for the advantage; let it catch you from behind and it gets the first move. */
export function enemy(zone, opts) {
  const {
    id,
    pos,
    encounter,
    actor = 'skel_minion',
    actorOpts,
    roam = 6,
    arena,
    respawn = true,
    stomp = !ARMOURED.test(actor),
    sight = 10,
    speed = 6.1,
    minutes = 2.5,
    noFlee,
  } = opts;
  if (!respawn && opened(id))
    return zone.entities.add({ id, kind: 'enemy', pos: pos.clone(), radius: 0, defeated: true });
  const s = sys(zone),
    a = createActor(actor, actorOpts),
    way = wayOf(actor),
    R = rng(seedOf(id ?? pos.x + ',' + pos.z)),
    home = pos.clone(),
    pick = k => CLIPS[k].find(c => a.has(c)) ?? 'Idle',
    holder = new THREE.Group();
  a.root.position.set(0, 0, 0);
  holder.add(a.root);
  holder.position.copy(pos);
  zone.root.add(holder);
  const blob = s.blobs.add({ pos: pos.clone(), r: 1.5 * a.radius + 0.15 }),
    mark = alertMark();
  mark.visible = false;
  mark.position.y = a.height + 0.5;
  holder.add(mark);
  let st = 'idle',
    t = R() * 2 + 0.5,
    yaw = R() * 6.28,
    goal = null,
    vy = 0,
    lost = 0,
    stuck = 0,
    sq = 0,
    sqv = 0,
    gy = pos.y,
    hop = 0,
    step = 0,
    engaged = false,
    vis = true,
    spd = 0,
    side = R() < 0.5 ? -1 : 1;
  const go = (n, d = 0) => {
      st = n;
      t = d;
    },
    anim = (k, o) => {
      const c = pick(k);
      if (a.currentName !== c || o?.restart) a.play(c, o);
    };
  /** the warning before it strikes */
  const gather = () => {
    go('wind', way.wind);
    stuck = 0;
    anim('wind', { loop: false, restart: true, speed: 0.49 / way.wind });
    snd('enemy_wind', e.pos);
    a.flash(0xff8a5a, 0.7);
  };
  const e = {
    id,
    kind: 'enemy',
    encounter,
    pos: pos.clone(),
    radius: a.radius + 0.1,
    height: a.height,
    root: holder,
    actor: a,
    lockable: true,
    lockY: a.height * 0.6,
    get state() {
      return st;
    },
    get engaged() {
      return engaged;
    },
    async start(advantage, extra = {}) {
      if (engaged || G.flow.busy || G.mode !== 'field') return;
      engaged = true;
      mark.visible = false;
      G.flow.opening = extra.opening ?? null;
      const res = await G.flow.battle(encounter, { advantage, arena, source: e, noFlee, ...extra });
      if (res?.result === 'busy') engaged = false;
      else if (!e.removed && res?.result !== 'win') {
        engaged = false;
        if (st !== 'stun') e.onFled();
      }
      return res;
    },
    onFled() {
      engaged = false;
      go('stun', 4.5);
      anim('dizzy', { loop: false });
    },
    onHit({ dir, kind } = {}) {
      if (engaged || G.mode !== 'field') return false;
      a.flash(0xffffff, 1);
      anim('hurt', { loop: false, restart: true, speed: 1.4 });
      if (dir) _d.copy(dir).setY(0).normalize();
      hop = 4;
      go('hit', 9);
      e.knock = dir ? _d.clone().multiplyScalar(5) : V();
      snd('enemy_hit', e.pos);
      fx('hit', V(e.pos.x, e.pos.y + a.height * 0.55, e.pos.z), { dir, color: 0xfff0c0 });
      wait(0.2).then(() => e.start('first', { opening: kind === 'pound' ? 'pound' : 'sword' }));
    },
    onStomp(P) {
      if (engaged || !stomp) return false;
      sq = -0.62;
      anim('squash', { loop: false, restart: true, speed: 1.2 });
      a.flash(0xffffff, 0.8);
      snd('stomp', e.pos);
      fx('stomp', V(e.pos.x, e.pos.y + a.height * 0.6, e.pos.z), { color: 0xffe9a0 });
      go('hit', 9);
      e.knock = V();
      wait(0.32).then(() => e.start('first', { opening: 'stomp' }));
      return true;
    },
    update(dt) {
      const P = G.player,
        pp = P.position,
        d = flat(pp, e.pos),
        dy = pp.y - e.pos.y;
      vis = d < 80;
      holder.visible = blob.visible = vis;
      if (!vis) return;
      const active = G.mode === 'field' && !G.flow.busy;
      t -= dt;
      let want = 0,
        face = null;
      const dirP = Math.atan2(pp.x - e.pos.x, pp.z - e.pos.z);
      if (active && !engaged) {
        const calm = st === 'idle' || st === 'roam' || st === 'home';
        if (calm && P.invuln <= 0 && Math.abs(dy) < 3.2) {
          const front = Math.abs(wrap(dirP - yaw)) < 1.05,
            heard = d < 4.2 && P.speed > 5;
          if (((d < sight && front) || heard || d < 2.4) && flat(pp, home) < roam + 14 && !blockedView(pp)) {
            go('alert', 0.62);
            snd('enemy_alert', e.pos);
            hop = 6;
            anim('alert', { loop: false, speed: 1.6 });
            mark.visible = true;
            mark.scale.setScalar(0.01);
          }
        }
        if (st === 'idle') {
          anim('idle');
          if (t <= 0) {
            const q = R() * 6.28,
              r = Math.sqrt(R()) * roam;
            goal = V(home.x + Math.cos(q) * r, 0, home.z + Math.sin(q) * r);
            go('roam', 6);
          }
        } else if (st === 'roam' || st === 'home') {
          if (st === 'home') goal = home;
          face = Math.atan2(goal.x - e.pos.x, goal.z - e.pos.z);
          want = st === 'home' ? 3.2 : 1.7;
          if (flat(goal, e.pos) < 0.5 || t <= 0) go('idle', 1 + R() * 2.6);
        } else if (st === 'alert') {
          face = dirP;
          if (t <= 0) {
            mark.visible = false;
            go('chase', 9);
            lost = stuck = 0;
          }
        } else if (st === 'chase') {
          face = dirP;
          want = speed;
          if (way.bounce && vy === 0 && e.pos.y <= gy + 0.02 && spd > 2) {
            hop = way.bounce;
            sqv = 2.5;
          }
          lost = d > sight * 1.5 || Math.abs(dy) > 3.4 ? lost + dt : 0;
          if (lost > 1.4 || stuck > 0.6 || flat(e.pos, home) > roam + 17) {
            go('home', 14);
            snd('enemy_lose', e.pos);
          } else if (d < way.reach && Math.abs(dy) < 2 && P.invuln <= 0) {
            if (way.ring) go('ring', way.ringT * (0.7 + R() * 0.6));
            else gather();
          }
        } else if (st === 'ring') {
          face = ringYaw(dirP, d, way.ring, side);
          want = 4.6;
          if (stuck > 0.1) {
            side = -side;
            stuck = 0;
          }
          if (d > way.reach + 3 || Math.abs(dy) > 3) go('chase', 9);
          else if (t <= 0 && P.invuln <= 0) {
            side = R() < 0.5 ? -1 : 1;
            gather();
          }
        } else if (st === 'wind') {
          face = dirP;
          sq = damp(sq, -0.2, 14, dt);
          if (t <= 0) {
            go('lunge', way.rushT);
            if (way.leap) hop = way.leap;
            snd('enemy_lunge', e.pos);
            fx('dust', e.pos, { count: 5 });
            sqv = 4;
          }
        } else if (st === 'lunge') {
          want = way.rush;
          if (stuck > 0 && way.crash) {
            stuck = 0;
            go('stun', way.crash);
            anim('dizzy', { loop: false });
            snd('enemy_hit', e.pos);
            fx('dust', e.pos, { count: 9 });
            sqv = -6;
          } else if (t <= 0) go('tired', way.rest);
        } else if (st === 'tired') {
          anim('idle');
          if (t <= 0) go(d < sight * 1.5 ? 'chase' : 'home', 9);
        } else if (st === 'stun') {
          if (t <= 0) go('home', 12);
        }
        if (
          (st === 'chase' || st === 'lunge' || (st === 'wind' && d < 1)) &&
          P.invuln <= 0 &&
          d < e.radius + 0.55 &&
          dy < a.height * 0.7 &&
          dy > -1.7 &&
          !(stomp && P.body.velocity.y < -1 && dy > a.height * 0.35)
        ) {
          const toE = Math.atan2(e.pos.x - pp.x, e.pos.z - pp.z),
            behind = Math.abs(wrap(toE - P.yaw)) > 1.9;
          snd('enemy_touch', e.pos);
          fx('hit', V((pp.x + e.pos.x) / 2, pp.y + 1.1, (pp.z + e.pos.z) / 2), { color: behind ? 0xff6b57 : 0xffffff });
          P.knock?.(e.pos);
          e.start(behind ? 'ambush' : 'normal');
        }
      } else if (!engaged && st !== 'hit') anim('idle');
      if (face !== null) yaw = dampAngle(yaw, face, st === 'lunge' ? way.turn : 8, dt);
      if (st === 'hit') {
        want = 0;
        e.pos.addScaledVector(e.knock, dt);
        e.knock.multiplyScalar(Math.exp(-7 * dt));
      }
      spd = damp(spd, want, want > spd ? 9 : 12, dt);
      if (spd > 0.05) {
        const nx = e.pos.x + Math.sin(yaw) * spd * dt,
          nz = e.pos.z + Math.cos(yaw) * spd * dt,
          ax = e.pos.x + Math.sin(yaw) * (0.7 + spd * dt),
          az = e.pos.z + Math.cos(yaw) * (0.7 + spd * dt),
          g = zone.physics.raycast(_p.set(ax, e.pos.y + 1.1, az), DOWN, 2.6),
          wall = zone.physics.raycast(
            _p.set(e.pos.x, e.pos.y + 0.8, e.pos.z),
            _d.set(Math.sin(yaw), 0, Math.cos(yaw)),
            a.radius + 0.35,
          );
        if (g && g.normal.y > 0.6 && !wall) {
          e.pos.x = nx;
          e.pos.z = nz;
          stuck = 0;
        } else {
          spd = 0;
          if (st === 'roam') go('idle', 0.6);
          else if ((st === 'chase' && d > 4) || st === 'ring' || st === 'lunge') stuck += dt;
        }
        anim(spd > 3.4 ? 'run' : 'walk', { speed: spd > 3.4 ? spd / 5.2 : 1.15 });
      }
      if ((step -= dt) <= 0) {
        step = d < 20 ? 0.05 : 0.2;
        const g = zone.physics.raycast(_p.set(e.pos.x, e.pos.y + 1.2, e.pos.z), DOWN, 30);
        if (g) gy = g.point.y;
      }
      if (hop) {
        vy = hop;
        hop = 0;
      }
      vy -= 26 * dt;
      e.pos.y += vy * dt;
      if (e.pos.y <= gy) {
        e.pos.y = damp(e.pos.y, gy, 30, dt);
        if (gy - e.pos.y < 0.3) e.pos.y = gy;
        vy = 0;
      }
      sqv += (-sq * 380 - sqv * 15) * dt;
      sq = clamp(sq + sqv * dt, -0.75, 0.35);
      holder.scale.set(1 - sq * 0.45, 1 + sq, 1 - sq * 0.45);
      holder.position.copy(e.pos);
      holder.rotation.y = yaw;
      blob.pos.set(e.pos.x, gy, e.pos.z);
      if (mark.visible) {
        mark.scale.setScalar(damp(mark.scale.x, 1, 16, dt));
        mark.rotation.y = -yaw + (G.player.camYaw ?? 0);
        mark.position.y = a.height + 0.35 + Math.sin(t * 18) * 0.06;
      }
      if (d < 45) a.update(dt);
    },
    dispose() {
      s.blobs.remove(blob);
      a.dispose();
      if (!zone.entities.list.includes(e)) {
        if (respawn) graves(zone).push({ opts, at: G.time.now + minutes * 60 });
        else markOpen(id);
        G.bus.emit('enemy_defeated', { id, encounter, pos: e.pos });
      }
    },
  };
  const blockedView = pp => {
    _p.set(e.pos.x, e.pos.y + 1.4, e.pos.z);
    _d.set(pp.x - _p.x, pp.y + 1.2 - _p.y, pp.z - _p.z);
    const l = _d.length();
    const h = zone.physics.raycast(_p, _d.divideScalar(l || 1), l);
    return !!h;
  };
  return zone.entities.add(e);
}
/** fallen monsters come back once a few minutes have passed and Bram is well away */
function graves(zone) {
  if (zone.field.graves) return zone.field.graves;
  const list = (zone.field.graves = []);
  let t = 0;
  zone.onUpdate(dt => {
    if ((t += dt) < 1) return;
    t = 0;
    for (let i = list.length - 1; i >= 0; i--)
      if (G.time.now > list[i].at && list[i].opts.pos.distanceTo(G.player.position) > 38)
        enemy(zone, list.splice(i, 1)[0].opts);
  });
  return list;
}
