// Choreography: every action a fighter can take, from run-up to recovery. Damage lands through B.land() at the exact contact frame.
import * as THREE from 'three';
import { G, clamp, ease, lerp, tween, wait } from '../core/ctx.js';
import { ITEMS } from '../data/party.js';
import { glowMat, mesh } from '../actors/creatures_lib.js';
import { bellGeo } from './arena.js';
import { Unit } from './stage.js';
import { GROWN, STRAYS, beats, keepStray, strayFighter } from '../data/strays.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  sfx = (id, o) => G.audio.play(id, o);
const center = us => {
  const c = V();
  us.forEach(u => c.add(u.root.position));
  return c.divideScalar(Math.max(1, us.length));
};
export const SPELL_FX = {
  slagburst: ['ember', 'quake'],
  shatterglass: ['frost', 'volt'],
  scaldveil: ['ember', 'frost'],
  quickarc: ['volt'],
  gravequake: ['quake', 'leech'],
  kindred_tithe: ['leech'],
  hearthsong: ['mend', 'ward'],
  second_wind: ['mend', 'haste'],
  rimeguard: ['frost', 'ward'],
};

// ---------------------------------------------------------------- heroes
export async function heroAttack(B, u, t) {
  const c = B.combat,
    mv = c.attackMove(u.f);
  u.busy = true;
  if (u.f.id === 'odile') {
    B.dir.cut(B.dir.caster(u));
    u.faceTo(t.pos);
    const A = u.play('Spellcast_Shoot', { speed: 0.62 });
    sfx('attack_swing', { pitch: 1.3 });
    G.vfx.burst('sparkle', u.tt, { color: 'gold', scale: 0.7 });
    const fly = 0.42,
      lead = u.hitAt('Spellcast_Shoot', 0.62) + fly,
      ring = B.ring(t, lead, 'atk');
    await wait(lead - fly);
    if (A) A.timeScale = 1.1;
    B.dir.to(B.dir.impact([t]), 0.28, ease.out);
    G.vfx.projectile('volt', u.tt, t.chest, { color: 'gold', dur: fly, burst: false, scale: 0.8 });
    await wait(fly);
    const g = await ring.settle();
    G.vfx.burst('hit', t.chest, { color: 'gold', dir: B.dirTo(u, t) });
    B.land(u, t, mv, { grade: g, sound: 'hit' });
    await wait(0.55);
    u.busy = false;
    u.faceHome();
    u.idle();
    return;
  }
  const spot = u.reach(t),
    dist = spot.distanceTo(u.pos),
    run = clamp(dist / 15, 0.34, 0.62),
    sable = u.f.id === 'sable';
  B.dir.to(B.dir.chase(u, t), 0.22, ease.out);
  const clip = sable ? '1H_Melee_Attack_Slice_Horizontal' : '1H_Melee_Attack_Slice_Diagonal',
    sp = sable ? 0.85 : 0.8,
    wind = u.hitAt(clip, sp);
  sfx('dash', { volume: 0.5 });
  let ring = B.ring(t, run + wind, 'atk');
  await u.run(spot, run, { clip: sable ? 'Running_B' : 'Running_A', speed: 1.7 });
  u.faceTo(t.pos, true);
  u.play(clip, { speed: sp, fade: 0.06 });
  const tr = u.trail(sable ? 'gold' : 'steel');
  await wait(Math.max(0, wind - 0.1));
  sfx('attack_swing', { pitch: sable ? 1.25 : 1 });
  await wait(0.1);
  let g = await ring.settle();
  G.vfx.burst('slash', t.chest, {
    dir: B.dirTo(u, t),
    color: g === 'perfect' ? 'gold' : undefined,
    scale: clamp(t.height / 2, 0.8, 1.7),
  });
  B.land(u, t, mv, { grade: g });
  if (sable) {
    const c2 = '1H_Melee_Attack_Slice_Diagonal',
      s2 = 0.82,
      w2 = u.hitAt(c2, s2),
      alive = t.f.alive;
    await wait(0.1);
    if (alive) {
      ring = B.ring(t, w2 + 0.06, 'atk');
      await wait(0.06);
      u.play(c2, { speed: s2, fade: 0.08 });
      await wait(w2 - 0.08);
      sfx('attack_swing', { pitch: 1.4 });
      await wait(0.08);
      g = await ring.settle();
      G.vfx.burst('slash', t.chest, { dir: B.dirTo(u, t), color: g === 'perfect' ? 'gold' : undefined });
      B.land(u, t, mv, { grade: g });
    } else await wait(0.15);
  }
  await wait(0.3);
  tr.stop();
  await wait(t.f.alive ? 0.08 : 0.25);
  await u.back(0.4);
  u.busy = false;
}
export async function heroSpell(B, u, s, targets) {
  const c = B.combat;
  u.f.mp -= s.mp;
  u.busy = true;
  const ts = targets.map(f => B.unit(f)),
    ally = ts[0]?.hero,
    fx = SPELL_FX[s.fx] ?? [s.fx];
  B.ui.caption(s.name, { art: s.icon, kind: s.harmony ? 'harm' : '', sec: 1.7 });
  if (!ally) u.faceTo(center(ts));
  B.dir.cut(B.dir.caster(u));
  G.vfx.burst('resonance_charge', u.root.position, { color: s.color, scale: s.harmony ? 0.85 : 0.55 });
  u.play(s.harmony ? 'Spellcast_Raise' : 'Spellcast_Raise', { speed: 1.25 });
  sfx(s.harmony ? 'resonance_1' : 'chimes', { volume: 0.7 });
  await wait(s.harmony ? 0.95 : 0.68);
  u.play('Spellcast_Shoot', { speed: 1.05, fade: 0.1 });
  await wait(0.18);
  if (s.kind === 'heal' || s.kind === 'buff') {
    const T = ts.filter(x => x.f.alive);
    B.dir.cut(B.dir.ally(T));
    await wait(0.12);
    for (const [i, x] of T.entries()) {
      fx.forEach((n, k) =>
        wait(i * 0.1 + k * 0.28).then(() => {
          G.vfx.burst(n, x.root.position, {});
        }),
      );
    }
    sfx(fx[0]);
    if (fx[1]) wait(0.28).then(() => sfx(fx[1]));
    await wait(0.42);
    for (const x of T) {
      if (s.heal) {
        const n = c.heal(u.f, x.f, s.heal, s.mult);
        B.showHeal(x, n);
      }
      for (const k in s.buff ?? {}) {
        c.addStatus(x.f, k, s.buff[k]);
        if (!s.heal)
          B.ui.num(x.chest, k === 'ward' ? 'Ward' : 'Haste', {
            cls: 'txt',
            color: k === 'ward' ? '#a8ccff' : '#a5ffd8',
          });
      }
      x.idle();
    }
    await wait(0.75);
  } else {
    const F = B.foes.filter(x => x.f.alive && !x.gone),
      hits = s.hits ?? 1;
    const T = s.targeting === 'random' ? Array.from({ length: hits }, () => null) : ts.filter(x => x.f.alive);
    const main = s.targeting === 'random' ? F : T;
    B.dir.cut(B.dir.impact(main, { push: 0.35 }));
    const shot = !s.harmony && !s.peal && ['ember', 'frost', 'volt'].includes(s.fx) && main.length === 1;
    let drained = 0;
    if (shot) {
      await G.vfx.projectile(s.fx, u.tt ?? u.chest, main[0].chest, { dur: 0.34 });
      sfx(s.fx);
      B.land(u, main[0], s.move, { mult: s.mult, spell: true, sound: null });
    } else if (s.targeting === 'random') {
      for (let i = 0; i < hits; i++) {
        const L = B.foes.filter(x => x.f.alive);
        if (!L.length) break;
        const x = L[Math.floor(c.rand() * L.length)];
        G.vfx.burst('volt', x.root.position, { scale: 0.9 });
        sfx('volt', { pitch: 1 + i * 0.07 });
        await wait(0.07);
        B.land(u, x, s.move, { spell: true, sound: null });
        await wait(0.24);
      }
    } else {
      if (s.harmony) {
        G.gfx.flash(s.color, 0.3, 0.35);
        for (const x of T) G.vfx.burst(fx[0], x.root.position, { scale: 1.15 });
        sfx(fx[0]);
        await wait(0.42);
      }
      let i = 0;
      await Promise.all(
        T.map(async x => {
          await wait(i++ * 0.12);
          const n = fx[1] ?? fx[0];
          G.vfx.burst(n, x.root.position, { scale: s.harmony ? 1.3 : 1, target: n === 'leech' ? u.chest : undefined });
          if (i <= 1 || !s.harmony) sfx(n);
          await wait(n === 'leech' ? 0.3 : n === 'quake' ? 0.12 : 0.1);
          const r = B.land(u, x, s.move, { mult: s.mult, spell: true, sound: null, heavy: s.harmony });
          drained += r?.drained ?? 0;
        }),
      );
    }
    if (s.harmony) G.gfx.shake(0.45, 0.5);
    if (drained) {
      await wait(0.4);
      if (s.drainTo === 'party') {
        const L = B.heroes.filter(x => x.f.alive);
        for (const x of L) B.showHeal(x, c.restore(x.f, drained / L.length));
      } else B.showHeal(u, c.restore(u.f, drained));
    }
    for (const k in s.buff ?? {}) {
      c.addStatus(u.f, k, s.buff[k]);
    }
    await wait(0.72);
  }
  u.busy = false;
  u.faceHome();
  u.idle();
}
export async function heroItem(B, u, id, targets) {
  const it = ITEMS[id],
    c = B.combat,
    ts = targets.map(f => B.unit(f));
  G.state.items[id]--;
  G.bus.emit('item', { id, n: -1 });
  B.ui.caption(it.name, { art: it.icon });
  u.busy = true;
  if (id === 'bomb') {
    B.dir.cut(B.dir.caster(u));
    const T = B.foes.filter(x => x.f.alive);
    u.play('Throw', { speed: 1.25 });
    const mid = center(T);
    await wait(u.hitAt('Throw', 1.25));
    B.dir.cut(B.dir.impact(T));
    await G.vfx.projectile('bomb', u.handPos(), mid.setY(0.3), { dur: 0.5 });
    sfx('great_bell', { volume: 0.4, pitch: 2 });
    sfx('quake', { pitch: 1.4 });
    G.vfx.burst('bellwave', mid, { scale: 0.7 });
    G.gfx.shake(0.5, 0.4);
    for (const x of T) B.fixed(x, it.damage, it.stagger);
    await wait(0.9);
  } else {
    const x = ts[0];
    B.dir.cut(B.dir.ally([x]));
    u.play('Use_Item', { speed: 1.7 });
    if (x !== u) u.faceTo(x.pos);
    await wait(0.4);
    sfx(it.revive ? 'levelup' : 'mend');
    G.vfx.burst(it.mp ? 'sparkle' : 'mend', x.root.position, {
      color: it.mp ? 'ice' : it.revive ? 'gold' : undefined,
      scale: it.mp ? 1.6 : 1,
    });
    await wait(0.28);
    if (it.revive) {
      c.revive(x.f, it.revive);
      x.revive();
      B.showHeal(x, x.f.hp);
      await wait(0.7);
    } else if (it.hp) B.showHeal(x, c.restore(x.f, it.hp));
    else {
      x.f.mp = Math.min(x.f.mpMax, x.f.mp + it.mp);
      B.ui.num(x.chest, '+' + it.mp + ' MP', { cls: 'mp' });
      B.ui.bump(x.f, 'heal');
    }
    await wait(0.7);
  }
  u.busy = false;
  u.faceHome();
  u.idle();
}
export async function heroGuard(B, u) {
  u.f.guard = true;
  sfx('block', { pitch: 0.9 });
  G.vfx.burst('guard', u.chest, { dir: V(1, 0, 0), scale: 0.8 });
  B.combat.addRes(u.f, 6);
  u.idle(0.1);
  B.dir.to(B.dir.ally([u]), 0.3);
  await wait(0.55);
}

// ---------------------------------------------------------------- strays
/** Its song is a few evenly spaced rings. Match every one and it comes home; miss one and it is startled. */
export async function befriend(B, u, t) {
  const f = t.f,
    n = beats(f),
    name = f.baseName;
  u.busy = t.busy = true;
  u.faceTo(t.pos);
  B.dir.cut(B.dir.impact([t], { push: 0.3 }));
  B.ui.caption(`${name} is singing. Match ${n === 1 ? 'the beat' : `${n} beats`}`, { art: 'bell', sec: 1.8 });
  t.play('Taunt', { speed: 0.8 });
  await wait(0.9);
  let kept = true;
  for (let i = 0; i < n && kept; i++) {
    const ring = B.ring(t, i ? 0.62 : 0.8, 'atk'),
      g = await ring.settle();
    kept = g !== 'none';
    if (kept) {
      sfx('chimes', { pitch: 0.9 + i * 0.14, volume: 0.8 });
      G.vfx.burst('sparkle', t.chest, { color: 'gold', scale: 0.7 + i * 0.2 });
      t.actor.flash(0xffe9a8, 0.6);
      await wait(0.16);
    }
  }
  u.busy = t.busy = false;
  if (!kept) {
    sfx('miss');
    f.gauge = Math.min(0.95, f.gauge + 0.3);
    t.play('Hit_A', { onEnd: () => t.idle() });
    B.ui.caption(`${name} was startled. Wear it down for a shorter song`, { kind: 'foe', sec: 2 });
    await wait(1);
    u.faceHome();
    return;
  }
  f.alive = false;
  f.hp = 0;
  f.befriended = true;
  sfx('levelup');
  G.gfx.flash(0xffe9a8, 0.35, 0.5);
  G.vfx.burst('levelup', t.root.position, { scale: 0.8 });
  t.play('Taunt', { speed: 1.2 });
  const r = keepStray(f.id, f.level);
  B.ui.bigText(r.fresh ? 'Befriended' : 'An old friend', '', 1.3);
  await wait(0.8);
  B.ui.caption(r.fresh ? `${name} comes home with you` : `Your ${name} learnt from it`, { sec: 2 });
  const k0 = t.root.scale.x;
  await tween(0.45, k => t.root.scale.setScalar(k0 * Math.max(0.01, 1 - k)), ease.in);
  G.vfx.burst('sparkle', t.chest, { color: 'gold' });
  t.gone = true;
  t.clearEmit();
  t.root.visible = false;
  await wait(0.3);
  u.faceHome();
  u.idle();
}
/** The companion hops in, does its one thing and hops out */
export async function callStray(B, u, targets) {
  const c = B.combat,
    s = B.friend,
    gift = STRAYS[s.id].gift,
    f = strayFighter(s),
    grown = s.level >= GROWN;
  B.charge = 0;
  const x = new Unit(
    B,
    { ...f, side: 'foe', def_: { ...f.def_, scale: (f.def_.scale ?? 1) * (grown ? 0.95 : 0.72) } },
    V(-2.1, 0, u.home.z * 0.4 + 1.4),
  );
  x.f = f;
  x.hero = true;
  x.face0 = Math.PI / 2;
  x.faceHome(true);
  if (x.actor.mood !== undefined) x.actor.mood = 0;
  B.units.set(f, x);
  const seat = x.home.clone();
  x.pos.copy(seat).add(V(-5.5, 0, 1));
  x.busy = true;
  u.play('Cheer', { onEnd: () => u.idle() });
  sfx('chimes');
  B.ui.caption(`${f.name}: ${gift.name}`, { art: gift.fx, sec: 1.8 });
  B.dir.to(B.dir.ally([u]), 0.3);
  await x.hop(seat, 0.5, 1.6, { clip: 'Running_A' });
  G.vfx.burst('dust_land', x.root.position, { scale: 0.6 });
  const ts = targets.map(g => B.unit(g)).filter(t => t && t.f.alive && !t.gone);
  if (gift.kind === 'strike') x.faceTo(center(ts));
  B.dir.cut(B.dir.caster(x));
  x.play('Cast');
  await wait(x.hitAt('Cast'));
  if (gift.kind === 'strike') {
    B.dir.cut(B.dir.impact(ts, { push: 0.3 }));
    let drained = 0;
    sfx(gift.fx);
    for (const t of ts) {
      G.vfx.burst(gift.fx, t.root.position, {
        scale: grown ? 1.2 : 0.95,
        color: gift.color,
        target: gift.fx === 'leech' ? u.chest : undefined,
      });
      await wait(0.12);
      const r = B.land(x, t, gift, { spell: true, sound: null, mult: ts.length > 1 ? 0.8 : 1 });
      drained += r?.drained ?? 0;
    }
    if (drained) {
      await wait(0.3);
      B.showHeal(u, c.restore(u.f, drained));
    }
  } else {
    B.dir.cut(B.dir.ally(ts));
    sfx(gift.fx);
    for (const t of ts) {
      G.vfx.burst(gift.fx, t.root.position, {});
      if (gift.kind === 'heal') B.showHeal(t, c.heal(f, t.f, gift.magic));
      else {
        c.addStatus(t.f, 'ward');
        B.ui.num(t.chest, 'Ward', { cls: 'txt', color: '#a8ccff' });
      }
      if (gift.haste) c.addStatus(t.f, 'haste', gift.haste);
      await wait(0.1);
    }
  }
  await wait(0.75);
  await x.hop(seat.clone().add(V(-6, 0, 1)), 0.42, 1.4, { clip: 'Running_A' });
  B.units.delete(f);
  x.gone = true;
  x.dispose();
  u.idle();
}

// ---------------------------------------------------------------- signature moves
const spectral = (color, i) => {
  const m = glowMat(color, i, { additive: true, opacity: 0.0, side: THREE.DoubleSide });
  return m;
};
export async function signature(B, u, targets) {
  const c = B.combat,
    f = u.f,
    mv = c.signature(f),
    ts = targets.map(x => B.unit(x));
  f.res = 0;
  u.busy = true;
  B.stage(true);
  const S = B.arena.scene;
  G.audio.duck?.(true);
  try {
    await { bram: bellbreaker, odile: royalDecree, sable: lastRites }[f.id](B, u, ts, mv, S);
  } finally {
    G.audio.duck?.(false);
    u.root.visible = true;
    u.busy = false;
    u.faceHome();
    B.slow(1);
    B.stage(false);
  }
}
async function bellbreaker(B, u, [t], mv, S) {
  const p = u.root.position,
    D = B.dir;
  u.faceTo(t.pos);
  D.cut({ pos: V(p.x + 2.5, 1.0, p.z + 1.5), look: V(p.x, 1.45, p.z), fov: 34, push: 0.7, roll: -0.05 });
  G.vfx.burst('resonance_charge', p, { scale: 1.1 });
  sfx('resonance_1');
  u.play('Spellcast_Raise', { speed: 0.85 });
  B.ui.bigText('Bellbreaker', 'sig', 1.25);
  await wait(1.05);
  // the leap
  u.play('Jump_Start', { speed: 1.6 });
  D.cut({
    pos: V(p.x - 3.4, 0.5, p.z + 2.4),
    look: v => v.copy(u.root.position).add(V(0.6, 0.9, 0)),
    fov: 50,
    low: true,
  });
  await wait(0.16);
  G.vfx.burst('dust_land', p, { scale: 1.3 });
  sfx('jump', { pitch: 0.8 });
  sfx('dash');
  const from = u.pos.clone(),
    top = t.pos.clone().add(V(-0.6 - t.radius, 8.6 + t.height * 0.55, 0));
  const tr = u.trail('gold');
  const up = tween(
    0.5,
    k => {
      u.pos.lerpVectors(from, top, k);
      u.spin = 0;
    },
    ease.out,
  );
  u.play('Jump_Idle');
  await up;
  // a bell of light grows around the blade
  const bm = spectral(0xffd27a, 1.15),
    core = spectral(0x5fe3e0, 0.8),
    g = new THREE.Group(),
    b1 = mesh(bellGeo(1.5, 36), bm, { shadow: false }),
    b2 = mesh(bellGeo(1.38, 36), core, { shadow: false });
  g.add(b1, b2);
  S.add(g);

  B.slow(0.55);
  D.cut({
    pos: V(top.x - 3.2, top.y + 2.0, top.z + 4.4),
    look: v => v.set(top.x + 0.3, u.root.position.y + 0.9, top.z),
    fov: 44,
    roll: 0.12,
    push: 0.4,
  });
  u.play('1H_Melee_Attack_Jump_Chop', { speed: 0.55, at: 0.22 });
  sfx('great_bell', { pitch: 1.35, volume: 0.8 });
  sfx('resonance_2');
  G.vfx.burst('sparkle', top, { color: 'gold', scale: 2 });
  await tween(0.42, k => {
    bm.opacity = 0.55 * k;
    core.opacity = 0.35 * k;
    g.position.copy(u.pos).add(V(0.2, -0.5, 0));
    g.scale.setScalar(lerp(0.2, 1.25, ease.back(k)));
    g.rotation.y = k * 3;
  });
  B.slow(1);
  // the fall
  const land = t.pos
    .clone()
    .add(V(-t.radius - 0.7, 0, 0))
    .setY(0);
  D.cut({
    pos: V(t.pos.x - 5.6 - t.height * 0.7, 0.9, t.pos.z + 6.4 + t.height * 0.9),
    look: v => v.set(t.pos.x - 0.5, lerp(1.1, u.root.position.y, 0.35), t.pos.z),
    fov: 46,
    low: true,
  });
  sfx('fall', { pitch: 1.4 });
  await tween(
    0.2,
    k => {
      u.pos.lerpVectors(top, land, k);
      g.position.copy(u.pos).add(V(0.2 + t.radius * k, -0.5 + 0.5 * k, 0));
    },
    ease.in,
  );
  tr.stop();
  G.gfx.flash(0xfff2c8, 0.35, 0.85);
  G.gfx.shake(1, 0.8);
  G.vfx.burst('bellwave', land, { scale: 1.35 });
  G.vfx.burst('pound', land, { scale: 1.6 });
  G.vfx.burst('quake', t.root.position, { scale: 1.2 });
  sfx('great_bell');
  sfx('resonance_3');
  sfx('land_heavy');
  B.land(u, t, mv, { heavy: true, big: true, sound: null, stop: 0.2 });
  tween(
    0.7,
    k => {
      bm.opacity = 0.55 * (1 - k);
      core.opacity = 0.35 * (1 - k);
      g.scale.setScalar(1.25 + k * 2.2);
    },
    ease.out,
  ).then(() => {
    S.remove(g);
    b1.geometry.dispose();
    b2.geometry.dispose();
    bm.dispose();
    core.dispose();
  });
  await wait(1.05);
  u.idle();
  await wait(0.2);
  await u.back(0.45);
}
const SEAL = {};
function sealTexture(kind, color) {
  if (SEAL[kind]) return SEAL[kind];
  const N = 512,
    c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d');
  x.translate(N / 2, N / 2);
  x.strokeStyle = x.fillStyle = '#fff';
  x.lineCap = x.lineJoin = 'round';
  const circ = (r, w) => {
    x.lineWidth = w;
    x.beginPath();
    x.arc(0, 0, r, 0, 7);
    x.stroke();
  };
  circ(244, 9);
  circ(222, 3);
  circ(168, 5);
  circ(96, 4);
  for (let i = 0; i < 24; i++) {
    x.save();
    x.rotate((i / 24) * Math.PI * 2);
    x.lineWidth = 5;
    x.beginPath();
    if (i % 2) {
      x.moveTo(0, -214);
      x.lineTo(0, -178);
      x.moveTo(-9, -198);
      x.lineTo(9, -188);
    } else {
      x.moveTo(-10, -212);
      x.lineTo(0, -180);
      x.lineTo(10, -212);
    }
    x.stroke();
    x.restore();
  }
  for (const r of [0, Math.PI / 4]) {
    x.save();
    x.rotate(r);
    x.lineWidth = 4;
    x.strokeRect(-118, -118, 236, 236);
    x.restore();
  }
  x.save();
  const P = new Path2D(
    {
      fire: 'M0-62c8 30-34 42-34 78 0 11 5 18 9 22-15-3-27-15-27-15-5 34 20 56 50 56 32 0 52-22 52-49 0-37-35-48-50-92z',
      ice: 'M0-76V76M-66-38L66 38M66-38L-66 38M-22-62L0-42 22-62M-22 62L0 42 22 62M-66-8l28-10-6-30M66 8L38 18l6 30M66-8L38-18l6-30M-66 8l28 10-6 30',
      bolt: 'M14-78L-56 14h48l-15 64L56-20H8z',
    }[kind],
  );
  x.lineWidth = 13;
  kind === 'ice' ? x.stroke(P) : x.fill(P);
  x.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (SEAL[kind] = t);
}
async function royalDecree(B, u, ts, mv, S) {
  const p = u.root.position,
    D = B.dir,
    c0 = center(ts);
  u.faceTo(c0);
  D.cut({ pos: V(p.x + 2.1, 1.35, p.z + 1.7), look: V(p.x, 1.62, p.z), fov: 33, push: 0.6, roll: 0.06 });
  G.vfx.burst('resonance_charge', p, { color: '#ff7f8e', scale: 1.1 });
  sfx('resonance_1');
  u.play('Spellcast_Raise', { speed: 0.8 });
  B.ui.bigText('Royal Decree', 'sig', 1.25);
  await wait(1.15);
  const K = [
      ['fire', 0xff7a2a, 'ember', 6.6, 5.4],
      ['ice', 0x63d2ff, 'frost', 8.6, 6.4],
      ['bolt', 0xffe14d, 'volt', 10.6, 7.4],
    ],
    rad = Math.max(3, ...ts.map(t => t.root.position.distanceTo(c0) + t.radius + 1.1));
  const seals = K.map(([k, col, , y, r]) => {
    const m = new THREE.MeshBasicMaterial({
      map: sealTexture(k),
      color: new THREE.Color(col).multiplyScalar(1.7),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m);
    o.position.set(c0.x, y, c0.z);
    o.userData.r = (rad * r) / 6.4;
    S.add(o);
    return o;
  });
  D.cut({ pos: V(p.x - 2.6, 1.0, p.z + 4.6), look: V(c0.x - 1.5, 5.4, c0.z), fov: 56, low: true, push: 0.25 });
  let spin = true;
  (async () => {
    while (spin) {
      const dt = G.time.dt;
      seals.forEach((s, i) => {
        s.rotation.y += dt * (i % 2 ? -1.1 : 1.1);
      });
      await wait(0);
    }
  })();
  for (const [i, s] of seals.entries()) {
    sfx('chimes', { pitch: 1 + i * 0.2 });
    tween(0.4, k => {
      s.material.opacity = k;
      s.scale.setScalar(lerp(0.2, s.userData.r, ease.back(k)));
    });
    await wait(0.24);
  }
  sfx('resonance_2');
  await wait(0.45);
  u.play('Spellcast_Shoot', { speed: 0.8 });
  for (const [i, s] of seals.entries()) {
    const [k, col, fx] = K[i];
    const y0 = s.position.y;
    if (i === 0) D.cut(B.dir.impact(ts, { push: 0.2 }));
    else if (i === 1)
      D.cut({
        pos: V(c0.x + rad * 0.9 + 2.5, 1.4, c0.z + rad + 4.6),
        look: V(c0.x - 0.5, 1.5, c0.z),
        fov: 46,
        roll: -0.06,
      });
    else D.cut({ pos: V(c0.x - 1.5, 9.5, c0.z + rad + 6), look: V(c0.x, 0.6, c0.z), fov: 44, push: -0.4 });
    await tween(
      i ? 0.2 : 0.26,
      q => {
        s.position.y = lerp(y0, 0.15, q);
      },
      ease.in,
    );
    G.gfx.flash(col, 0.22, 0.5);
    G.gfx.shake(0.5 + i * 0.25, 0.4);
    sfx(fx);
    sfx('hit', { pitch: 0.7 });
    for (const t of ts)
      if (t.f.alive) {
        G.vfx.burst(fx, t.root.position, { scale: 1.25 });
        B.land(u, t, { ...mv, element: k }, { heavy: i === 2, sound: null, stop: 0.05, spell: true });
      }
    tween(
      0.45,
      q => {
        s.material.opacity = 1 - q;
        s.scale.setScalar(s.userData.r * (1 + q * 0.35));
      },
      ease.out,
    );
    await wait(i === 2 ? 0.3 : 0.42);
  }
  sfx('resonance_3');
  G.vfx.burst('bellwave', c0, { scale: 1.1, color: 'gold' });
  spin = false;
  await wait(0.35);
  D.cut({ pos: V(p.x + 2.3, 1.2, p.z + 2.1), look: V(p.x, 1.5, p.z), fov: 36, push: -0.2 });
  u.yawT = -0.35;
  u.idle();
  await wait(0.75);
  for (const s of seals) {
    S.remove(s);
    s.geometry.dispose();
    s.material.dispose();
  }
}
async function lastRites(B, u, [t], mv, S) {
  const p = u.root.position,
    D = B.dir;
  u.faceTo(t.pos);
  D.cut({ pos: V(p.x + 2.2, 1.0, p.z + 1.3), look: V(p.x, 1.35, p.z), fov: 32, push: 0.6, roll: 0.08 });
  G.vfx.burst('resonance_charge', p, { color: '#f2a65a', scale: 1 });
  sfx('resonance_1');
  u.play('Block', { speed: 0.8 });
  B.ui.bigText('Last Rites', 'sig', 1.2);
  await wait(1.0);
  G.vfx.burst('smoke', p, { scale: 1.3, color: 'murkDark' });
  sfx('dash', { pitch: 1.4 });
  u.root.visible = false;
  B.shade(0.62);
  await wait(0.28);
  const R = t.radius + 1.5,
    clips = [
      '1H_Melee_Attack_Slice_Horizontal',
      '1H_Melee_Attack_Slice_Diagonal',
      '1H_Melee_Attack_Stab',
      '1H_Melee_Attack_Chop',
    ],
    h = t.height,
    q = t.root.position;
  let drained = 0;
  sfx('resonance_2');
  for (let i = 0; i < mv.hits - 1; i++) {
    const a = i * 2.35 + 0.4,
      side = V(Math.sin(a) * R, i % 3 === 2 ? h * 0.55 : 0, Math.cos(a) * R);
    u.pos.copy(q).add(side);
    u.faceTo(q, true);
    u.root.position.copy(u.pos);
    u.root.visible = true;
    u.play(clips[i % 4], { speed: 1.5, fade: 0, at: 0.16 });
    const ca = a + 1.25 * (i % 2 ? 1 : -1),
      d = 4.2 + h * 1.0;
    D.cut({
      pos: V(q.x + Math.sin(ca) * d, 0.7 + (i % 3) * h * 0.35, q.z + Math.cos(ca) * d),
      look: V(q.x, h * 0.5, q.z),
      fov: 44,
      roll: (i % 2 ? -1 : 1) * 0.16,
      still: true,
      low: true,
    });
    await wait(0.075);
    sfx('sword_' + (1 + (i % 3)), { pitch: 1 + i * 0.06 });
    G.vfx.burst('slash', t.chest, {
      dir: V(-Math.sin(a), 0, -Math.cos(a)),
      color: i % 2 ? 'gold' : 'steel',
      scale: clamp(h / 2, 0.9, 1.8),
    });
    const r = B.land(u, t, mv, { sound: 'hit', stop: 0.03, multi: true });
    drained += r?.drained ?? 0;
    await wait(0.085);
    u.root.visible = false;
    if (!t.f.alive) break;
  }
  // she walks away before it finds out
  u.pos.copy(q).add(V(-R - 1.9, 0, 1.0));
  u.pos.y = 0;
  u.root.position.copy(u.pos);
  u.yawT = u.yaw = -Math.PI / 2 + 0.35;
  u.root.visible = true;
  D.cut({
    pos: V(u.pos.x - 3.0, 1.0, u.pos.z + 2.4),
    look: V(lerp(u.pos.x, q.x, 0.35), 1.15, u.pos.z - 0.4),
    fov: 38,
    push: -0.12,
    low: true,
  });
  u.actor.play('Walking_B', { speed: 0.8 });
  tween(0.95, k => {
    u.pos.x = q.x - R - 1.9 - k * 0.9;
  });
  await wait(0.55);
  sfx('ui_close', { pitch: 1.5 });
  await wait(0.4);
  u.idle(0.1);
  if (t.f.alive) {
    B.shade(0);
    G.gfx.flash(0xffffff, 0.2, 0.7);
    sfx('crit');
    sfx('resonance_3');
    G.vfx.burst('crit', t.chest, { scale: 1.4 });
    G.vfx.burst('slash_heavy', t.chest, { dir: V(1, 0, 0), scale: clamp(h / 2, 1, 1.9) });
    const r = B.land(
      u,
      t,
      { ...mv, power: mv.power * 2, crit: 1, stagger: 4 },
      { heavy: true, sound: null, stop: 0.16, big: true },
    );
    drained += r?.drained ?? 0;
  }
  B.shade(0);
  B.ui.speak('Sable', 'Sorry.', { sec: 0.9, color: '#ffc58a' });
  await wait(0.75);
  const L = B.heroes.filter(x => x.f.alive);
  for (const x of L) {
    const n = B.combat.restore(x.f, drained / L.length);
    if (n) B.showHeal(x, n);
  }
  await u.back(0.4);
}

// ---------------------------------------------------------------- foes
export async function foeAct(B, u, { move: m, targets, count }) {
  const c = B.combat,
    f = u.f,
    ts = targets.map(x => B.unit(x));
  u.busy = true;
  const caption = () => m.name && B.ui.caption(m.name, { kind: 'foe', sec: 1.5 });
  const swing = () => sfx('attack_swing', { pitch: u.boss ? 0.65 : 0.95 });
  try {
    if (f.def_.final) return await wardenAct(B, u, m, ts, count);
    switch (m.kind) {
      case 'melee': {
        const t = ts[0],
          clip = m.anim ?? 'Attack',
          sp = u.boss ? 0.7 : 0.82,
          wind = u.hitAt(clip, sp),
          spot = u.reach(t, u.boss ? 0.3 : 0),
          run = clamp(spot.distanceTo(u.pos) / 12.5, 0.4, 0.72);
        caption();
        B.dir.to(m.power > 1.2 || u.boss ? B.dir.threat(u, [t]) : B.dir.chase(u, t), 0.22, ease.out);
        let ring = B.ring(t, run + wind, 'def');
        await u.run(spot, run, { speed: 1.4 });
        u.faceTo(t.pos, true);
        u.play(clip, { speed: sp, fade: 0.08 });
        const tr = u.trail(u.boss ? 'fire' : 'steel');
        for (let i = 0; i < (m.hits ?? 1); i++) {
          if (i) {
            await wait(0.12);
            if (!t.f.alive) break;
            const c2 = '1H_Melee_Attack_Slice_Diagonal',
              w2 = u.hitAt(c2, 0.85);
            ring = B.ring(t, w2, 'def');
            u.play(c2, { speed: 0.85, fade: 0.08 });
            await wait(w2 - 0.09);
          } else await wait(Math.max(0, wind - 0.09));
          swing();
          await wait(0.09);
          const g = await ring.settle();
          G.vfx.burst(u.boss ? 'slash_heavy' : 'slash', t.chest, {
            dir: B.dirTo(u, t),
            color: u.boss ? 'fire' : 'leech',
          });
          B.land(u, t, m, { grade: g, heavy: u.boss || m.power > 1.2 });
        }
        await wait(0.3);
        tr.stop();
        await u.back(0.42);
        break;
      }
      case 'leap':
      case 'charge': {
        const t = ts[0],
          cr = u.actor.isCreature,
          big = m.heavy,
          clip = m.anim ?? (m.kind === 'charge' ? 'Running_A' : 'Attack_Heavy'),
          spot = u.reach(t, m.kind === 'charge' ? -0.35 : cr ? -0.2 : 0.3);
        caption();
        B.dir.to(B.dir.threat(u, [t]), 0.25, ease.out);
        if (cr) u.actor.play(m.kind === 'charge' ? 'Taunt' : 'Attack', { loop: false });
        else u.play('Taunt', { speed: 1.2 });
        const prep = cr ? 0.28 : 0.5,
          dur = big ? 0.7 : m.kind === 'charge' ? 0.46 : 0.44;
        if (m.kind === 'charge') {
          G.vfx.burst('dust_land', u.root.position, { scale: 1 });
          await tween(0.34, k => {
            u.pos.x = u.home.x + Math.sin((k * Math.PI) / 2) * 0.8;
          });
        }
        const ring = B.ring(t, (m.kind === 'charge' ? 0 : prep) + dur, 'def');
        if (m.kind !== 'charge') await wait(prep);
        sfx(m.kind === 'charge' ? 'dash' : 'jump', { pitch: 0.85 });
        if (m.kind === 'charge') await u.run(spot, dur, { e: ease.in, speed: 1.6 });
        else {
          if (!cr) u.play(clip, { speed: (u.hitAt(clip) / dur) * 0.98, fade: 0.05 });
          const tr = big ? u.trail('fire') : null;
          await u.hop(spot, dur, big ? 5 : 1.9, { clip: null, e: q => q });
          tr?.stop();
        }
        const g = await ring.settle();
        G.vfx.burst(big ? 'pound' : 'hit', big ? t.root.position : t.chest, {
          dir: B.dirTo(u, t),
          scale: big ? 1.7 : 1,
        });
        if (big) {
          sfx('land_heavy');
          sfx('quake');
          G.gfx.shake(0.9, 0.6);
        }
        B.land(u, t, m, { grade: g, heavy: big || m.kind === 'charge' });
        if (cr) u.play(m.kind === 'charge' ? 'Attack' : 'Hit_A', { at: m.kind === 'charge' ? 0.5 : 0.2 });
        await wait(0.34);
        await u.back(big ? 0.6 : 0.46);
        break;
      }
      case 'shot':
      case 'spell': {
        const t = ts[0],
          cr = u.actor.isCreature,
          clip = cr ? 'Cast' : 'Spellcast_Shoot',
          sp = cr ? 0.95 : 0.55,
          wind = u.hitAt(clip, sp),
          fly = m.kind === 'shot' ? 0.5 : 0.34;
        caption();
        u.faceTo(t.pos);
        B.dir.cut(B.dir.caster(u));
        const ring = B.ring(t, wind + fly, 'def');
        u.play(clip, { speed: sp });
        G.vfx.burst('sparkle', cr ? u.chest : (u.tt ?? u.chest), {
          color: m.element === 'ice' ? 'frost' : 'murk',
          scale: 0.9,
        });
        await wait(wind);
        B.dir.cut({ pos: V(t.pos.x + 3.6, 1.7, t.pos.z + 5.2), look: V(t.pos.x + 0.7, 1.1, t.pos.z), fov: 40 });
        sfx(m.fx === 'shadow_bolt' ? 'shadow' : m.fx, { volume: 0.7 });
        if (m.kind === 'shot')
          G.vfx.projectile(m.fx === 'quake' ? 'dagger' : m.fx, cr ? u.chest : (u.tt ?? u.chest), t.chest, {
            dur: fly,
            color: m.fx === 'quake' ? 'amber' : undefined,
          });
        await wait(fly);
        const g = await ring.settle();
        if (m.kind === 'spell') G.vfx.burst(m.fx, t.root.position, {});
        B.land(u, t, m, { grade: g, sound: m.phys ? 'hit' : null, spell: true });
        await wait(0.6);
        break;
      }
      case 'wave': {
        caption();
        const clip = m.anim ?? 'Attack_Heavy',
          c0 = center(ts),
          sp = 0.85,
          wind = u.hitAt(clip, sp),
          run = 0.5,
          spot = V(c0.x + 3.0, 0, c0.z);
        B.dir.to(B.dir.threat(u, ts), 0.3);
        const ring = B.ring(ts[Math.floor(ts.length / 2)], run + wind, 'def', 1.25);
        await u.run(spot, run);
        u.faceTo(c0, true);
        const tr = u.trail('fire');
        u.play(clip, { speed: sp });
        await wait(wind - 0.12);
        swing();
        await wait(0.12);
        const g = await ring.settle();
        G.vfx.burst('slash_heavy', c0.clone().setY(1.2), { dir: V(-1, 0, 0), scale: 1.7, color: 'fire' });
        G.gfx.shake(0.5, 0.4);
        for (const t of ts) if (t.f.alive) B.land(u, t, m, { grade: g, heavy: true, sound: 'hit' });
        await wait(0.45);
        tr.stop();
        await u.back(0.5);
        break;
      }
      case 'mend': {
        caption();
        const t = ts[0];
        B.dir.cut(B.dir.caster(u));
        u.play('Spellcast_Raise', { speed: 1.2 });
        await wait(0.65);
        B.dir.cut(B.dir.impact([t]));
        G.vfx.burst('mend', t.root.position, { color: 'murk' });
        sfx('mend', { pitch: 0.8 });
        await wait(0.3);
        B.showHeal(t, c.restore(t.f, t.f.hpMax * m.heal));
        await wait(0.7);
        break;
      }
      case 'summon': {
        caption();
        B.dir.cut(B.dir.caster(u));
        u.play('Spellcast_Raise', { speed: 1 });
        sfx('summon');
        await wait(0.7);
        const spots = B.freeSpots(m.max),
          born = [];
        B.dir.cut(B.dir.impact([u, u], { push: 0 }));
        B.dir.to(B.dir.wide(), 0.6);
        for (const s of spots) {
          const nf = c.addFoe(m.summon);
          nf.summoned = true;
          nf.gauge = 0.1;
          const n = B.spawn(nf, s);
          n.root.visible = false;
          born.push(n);
          G.vfx.burst('summon', s, {});
        }
        await wait(0.75);
        for (const n of born) {
          n.root.visible = true;
          n.play('Spawn_Ground', { speed: 1.2, onEnd: () => n.idle() });
        }
        await wait(1);
        break;
      }
      case 'windup': {
        const t = ts[0];
        B.ui.caption(`${f.name} raises his axe`, { kind: 'foe', sec: 2 });
        B.dir.cut(B.dir.caster(u));
        u.play('Taunt_Longer', { speed: 1.1 });
        sfx('warden_roar', { pitch: 1.5, volume: 0.5 });
        G.vfx.burst('resonance_charge', u.root.position, { color: 'fire', scale: 1.3 });
        await wait(1.0);
        u.mark ??= G.vfx.emitter('burn', u.weapon ?? u.root, { scale: 1.2 });
        B.ui.tipShow(`<em>Final Verdict</em> comes next, aimed at ${t.f.name}. Guard, or break his stagger.`);
        await wait(0.9);
        wait(2.4).then(() => {
          if (!B.ui.finish) B.ui.tipShow(null);
        });
        break;
      }
    }
  } finally {
    u.busy = false;
    if (!u.f.next && u.mark) {
      u.mark.stop();
      u.mark = null;
    }
    if (u.f.alive) {
      u.faceHome();
      u.idle();
    }
  }
}
async function wardenAct(B, u, m, ts, count) {
  const c = B.combat,
    a = u.actor,
    D = B.dir,
    name = () => B.ui.caption(m.name, { kind: 'foe', sec: 1.7 });
  const lead = (clip, sp = 1) => a.hitTime(clip) / sp;
  switch (m.kind) {
    case 'smash': {
      name();
      const t = ts[0],
        w = lead('Smash', 0.9);
      D.cut(D.threat(u, [t]));
      const ring = B.ring(t, w, 'def', 1.15);
      a.reachTo?.(t.root.position);
      u.play('Smash', { speed: 0.9 });
      sfx('groan', { pitch: 0.8 });
      await wait(w - 0.16);
      sfx('attack_swing', { pitch: 0.5 });
      await wait(0.16);
      const g = await ring.settle();
      G.vfx.burst('pound', t.root.position, { scale: 1.7 });
      sfx('land_heavy');
      sfx('hit', { pitch: 0.6 });
      G.gfx.shake(0.8, 0.5);
      B.land(u, t, m, { grade: g, heavy: true, sound: null });
      await wait(0.95);
      break;
    }
    case 'chains': {
      name();
      const w = lead('Chains'),
        mid = ts[Math.floor(ts.length / 2)];
      D.cut(D.threat(u, ts));
      const ring = B.ring(mid, w, 'def', 1.25);
      u.play('Chains');
      sfx('gate', { pitch: 1.3 });
      await wait(w - 0.15);
      sfx('attack_swing', { pitch: 0.6 });
      await wait(0.15);
      const g = await ring.settle();
      G.gfx.shake(0.55, 0.4);
      sfx('hit', { pitch: 0.7 });
      for (const t of ts)
        if (t.f.alive) {
          G.vfx.burst('slash_heavy', t.chest, { dir: V(0, 0, 1), color: 'murk', scale: 1 });
          B.land(u, t, m, { grade: g, heavy: true, sound: null });
        }
      await wait(0.9);
      break;
    }
    case 'breath': {
      name();
      const w = lead('Breath'),
        mid = ts[Math.floor(ts.length / 2)],
        mouth = a.mouthAnchor ?? a.chest;
      D.cut({ pos: V(-1.2, 1.4, 8.4), look: V(3.4, 3.9, -0.6), fov: 50, push: 0.3, low: true });
      const ring = B.ring(mid, w + 0.35, 'def', 1.25);
      u.play('Breath');
      sfx('warden_roar', { pitch: 1.1 });
      G.vfx.burst('resonance_charge', mouth, { color: 'murk', scale: 1.4 });
      await wait(w - 0.02);
      D.cut(D.threat(u, ts));
      sfx('shadow');
      for (let i = 0; i < 5; i++)
        wait(i * 0.06).then(() => {
          for (const t of ts)
            if (t.f.alive)
              G.vfx.projectile(
                'shadow_bolt',
                mouth,
                t.chest.add(V((i - 2) * 0.3, 0.2 * (i % 2), ((i % 3) - 1) * 0.3)),
                { dur: 0.33, scale: 1.2, color: 'murk', burst: i === 1 },
              );
        });
      await wait(0.35);
      const g = await ring.settle();
      G.gfx.flash(0xa04bff, 0.3, 0.4);
      G.gfx.shake(0.5, 0.6);
      for (const t of ts) if (t.f.alive) B.land(u, t, m, { grade: g, spell: true, sound: null });
      await wait(0.95);
      break;
    }
    case 'halo': {
      name();
      D.cut({ pos: V(0.6, 1.2, 9.2), look: V(4.4, 6.0, -0.8), fov: 50, low: true, push: 0.3 });
      u.play('Halo');
      sfx('chimes', { pitch: 0.6 });
      sfx('bell_crack', { volume: 0.6 });
      await wait(lead('Halo') - 0.25);
      D.to({ pos: V(1.8, 5.2, 9.8), look: V(-3.9, 0.8, 0), fov: 48 }, 0.35);
      for (let i = 0; i < ts.length; i++) {
        const t = ts[i];
        if (!t.f.alive) continue;
        const ring = B.ring(t, 0.56, 'def');
        a.dropClapper?.(i, t.root.position, 0.56, B.arena.scene);
        await wait(0.56);
        const g = await ring.settle();
        G.vfx.burst('pound', t.root.position, { scale: 0.95, color: 'murk' });
        sfx('bell_toll', { pitch: 2 + i * 0.15, volume: 0.6 });
        G.gfx.shake(0.35, 0.25);
        B.land(u, t, m, { grade: g, sound: 'hit' });
        await wait(0.2);
      }
      await wait(0.6);
      break;
    }
    case 'embrace': {
      name();
      const t = ts[0],
        w = lead('Embrace');
      D.cut(D.threat(u, [t]));
      const ring = B.ring(t, w, 'def', 1.2);
      a.reachTo?.(t.root.position);
      u.play('Embrace');
      sfx('murk');
      G.vfx.burst('summon', t.root.position, { scale: 1.2 });
      await wait(w);
      const g = await ring.settle();
      G.vfx.burst('leech', t.root.position, { target: a.chest, scale: 1.3 });
      sfx('leech');
      const r = B.land(u, t, m, { grade: g, spell: true, heavy: true, sound: null });
      await wait(0.5);
      if (r?.drained) B.showHeal(u, c.restore(u.f, r.drained));
      await wait(0.6);
      break;
    }
    case 'tollstart': {
      D.cut({ pos: V(-3.2, 1.0, 9.6), look: V(3.2, 6.2, -2.2), fov: 54, low: true, push: 0.35 });
      B.ui.caption('The Last Toll begins', { kind: 'foe', sec: 2.2 });
      a.setToll?.(true);
      u.play('TollStart');
      sfx('warden_roar');
      await wait(0.75);
      sfx('bell_toll');
      G.vfx.burst('bellwave', u.root.position.clone().add(V(-1, 0, 1)), { color: 'murk', scale: 1.4 });
      G.gfx.shake(0.8, 0.7);
      B.ui.setCount(count);
      if (!B.seenToll) {
        B.seenToll = true;
        B.ui.tipShow(
          'When the count ends, the toll hits everyone. <em>Fill the stagger bar</em> to stop it. Weaknesses fill it fastest.',
        );
        wait(5).then(() => B.ui.tipShow(null));
      }
      await wait(1.3);
      break;
    }
    case 'tollcount': {
      D.cut({ pos: V(-1.5, 2.0, 10.5), look: V(3.8, 5.2, -1.5), fov: 50, low: true, push: 0.3 });
      u.play('TollCount');
      await wait(0.4);
      sfx('bell_toll', { pitch: count === 1 ? 1.12 : 1 });
      B.ui.setCount(count);
      G.vfx.burst('bellwave', u.root.position.clone().add(V(-1, 0, 1)), { color: 'murk', scale: 0.9 });
      G.gfx.shake(0.45, 0.5);
      await wait(0.85);
      break;
    }
    case 'toll': {
      B.ui.setCount(null);
      B.ui.caption(m.name, { kind: 'foe', sec: 2 });
      B.stage(true);
      D.cut({ pos: V(-6.5, 1.0, 7.4), look: V(4.4, 5.8, -1.5), fov: 58, low: true, push: 0.5 });
      const w = lead('Toll'),
        mid = ts[Math.floor(ts.length / 2)],
        ring = B.ring(mid, w, 'def', 1.35);
      u.play('Toll');
      sfx('warden_roar', { pitch: 0.85 });
      await wait(w);
      const g = await ring.settle();
      a.setToll?.(false);
      G.gfx.flash(0xff70e0, 0.6, 0.95);
      G.gfx.shake(1.3, 1.2);
      sfx('great_bell', { pitch: 0.7 });
      sfx('quake');
      G.vfx.burst('bellwave', center(ts), { color: 'murk', scale: 1.7 });
      for (const t of ts)
        if (t.f.alive) {
          G.vfx.burst('shadow_bolt', t.root.position, { scale: 1.4 });
          B.land(u, t, m, { grade: g, spell: true, heavy: true, sound: null });
        }
      await wait(1.3);
      B.stage(false);
      break;
    }
  }
}
