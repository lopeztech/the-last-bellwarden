// OWNER: battle team. Runs one fight from the shatter to the results screen. Rules live in core.js, bodies in stage.js, choreography in actions.js, interface in ui.js, cameras in director.js, places in arena.js.
import * as THREE from 'three';
import { G, clamp, ease, tween, wait } from '../core/ctx.js';
import { HEROES, ELEMENTS, gainXp, gainAp } from '../data/party.js';
import { ENCOUNTERS, ENEMIES } from '../data/encounters.js';
import { addGlints, addItem } from '../data/state.js';
import { CALL_TURNS, canBefriend, companion, meet, shareXp } from '../data/strays.js';
import { Combat } from './core.js';
import { atHour } from '../world/hours.js';
import { Unit } from './stage.js';
import { Director } from './director.js';
import { getArena, dropArenas, FORMATION } from './arena.js';
import { BattleUI } from './ui.js';
import * as Act from './actions.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  sfx = (id, o) => G.audio.play(id, o);
const FX_OF = { fire: 'ember', ice: 'frost', bolt: 'volt', earth: 'quake', murk: 'leech' };
export class Battle {
  constructor() {
    this.dir = new Director();
    this.dir.units = () => this.units?.values() ?? [];
    this.ui = new BattleUI();
    this.active = false;
    this.waiters = [];
    G.bus.on('zone', id => {
      if (!this.active) dropArenas(id === 'undercroft' ? ['undercroft', 'boss'] : ['meadow', 'sky']);
    });
  }
  /** encounterId from data/encounters.js. opts {advantage:'first'|'stomp'|'normal'|'ambush', arena:'meadow'|'sky'|'undercroft'|'boss', noFlee}. Resolves {result:'win'|'lose'|'flee', xp, glints, drops, levelUps} after the results screen, with the screen covered */
  async run(encounterId, opts = {}) {
    try {
      return await this.play(encounterId, opts);
    } catch (e) {
      try {
        this.end();
      } catch {
        /* half-built: what matters is that the game goes on */
      }
      throw e;
    }
  }
  async play(encounterId, opts) {
    if (!ENCOUNTERS[encounterId]) {
      console.error('no encounter', encounterId);
      encounterId = 'field_murk';
    }
    this.opts = opts;
    const enc = ENCOUNTERS[encounterId];
    this.enc = enc;
    const adv = opts.advantage === 'stomp' ? 'first' : (opts.advantage ?? 'normal');
    this.advantage = adv;
    if (!G.state.party.some(m => m.hp > 0)) for (const m of G.state.party) m.hp = 1;
    const arenaId = enc.final ? 'boss' : enc.boss ? enc.arena : (opts.arena ?? enc.arena);
    this.arena = getArena(arenaId);
    const c = (this.combat = new Combat({
      party: G.state.party.slice(0, 3),
      encounter: encounterId,
      advantage: adv,
      speed: this.speed(),
    }));
    if (opts.noFlee) c.enc = { ...enc, noFlee: true };
    this.friend = companion();
    this.charge = 1;
    for (const id of new Set(c.foes.map(f => f.id))) meet(id);
    const hs = FORMATION.hero[c.heroes.length - 1],
      fs = enc.final
        ? [V(6.6, 0, -1.2)]
        : enc.boss
          ? [V(3.7, 0, -3.3), V(5.9, 0, -0.1), V(3.8, 0, 3.3)]
          : FORMATION.foe[c.foes.length];
    this.spots = fs;
    this.units = new Map();
    this.deaths = [];
    this.seen = {};
    this.pending = null;
    this.fled = false;
    this.lost = false;
    this.heroes = c.heroes.map((f, i) => this.spawn(f, hs[i]));
    this.foes = [];
    c.foes.forEach((f, i) => this.spawn(f, fs[i]));
    for (const u of this.heroes)
      if (!u.f.alive) {
        u.play('Death_A', { at: 0.78 });
        u.dying = true;
      }
    this.dir.big = enc.final ? 2 : 1;
    this.dir.camera.aspect = innerWidth / innerHeight;
    this.ui.open(this);
    this.active = true;
    this.openShot();
    this.dir.update(0);
    for (const u of this.units.values()) u.update(0);
    G.gfx.focusTarget = V(0, 0, 0);
    G.gfx.setView(this.arena.scene, this.dir.camera, atHour(this.arena.preset));
    this.arena.live();
    let out;
    sfx('battle_start');
    await Promise.all([G.gfx.uncover('shatter', 0.7), this.intro()]);
    out = await this.loop();
    await G.gfx.cover('fade', 0.45);
    this.end();
    return out;
  }
  end() {
    this.active = false;
    this.slow(1);
    G.gfx.focusTarget = null;
    G.gfx.setDof(0);
    this.ui.close();
    this.shade(0);
    G.vfx.clear();
    for (const u of this.units.values()) u.dispose();
    this.units.clear();
    this.heroes = [];
    this.foes = [];
    this.deaths = [];
    this.waiters.length = 0;
    this.arena.reset();
    this.dir.shot = null;
    this.combat = null;
  }
  update(dt) {
    if (!this.active) return;
    for (const u of this.units.values()) u.update(dt);
    this.arena.update(dt);
    this.dir.update(dt);
    this.ui.update(dt);
    const w = this.waiters;
    this.waiters = [];
    for (const r of w) r();
  }
  /** resolves after the next battle update */
  frame() {
    return new Promise(r => this.waiters.push(r));
  }
  speed() {
    return clamp(G.state.settings.battleSpeed ?? 1, 0.5, 2);
  }
  // ---------------------------------------------------------------- helpers used by the choreography
  heroActor(id) {
    return HEROES[id].actor;
  }
  unit(f) {
    return this.units.get(f);
  }
  spawn(f, spot) {
    const u = new Unit(this, f, spot);
    this.units.set(f, u);
    if (f.side === 'foe') {
      this.foes?.push(u);
      if (this.active) this.ui.addPlate(u);
    }
    return u;
  }
  freeSpots(n) {
    const busy = this.foes.filter(u => u.f.alive && !u.gone).map(u => u.home);
    return this.spots.filter(s => !busy.some(b => b.distanceTo(s) < 1)).slice(0, n);
  }
  known(f) {
    return G.state.bestiary?.[f.id]?.weak ?? [];
  }
  learn(f, el) {
    const B = (G.state.bestiary ??= {}),
      e = (B[f.id] ??= { seen: 0, weak: [] });
    if (e.weak.includes(el)) return false;
    e.weak.push(el);
    return true;
  }
  dirTo(a, b) {
    return b.pos.clone().sub(a.pos).setY(0).normalize();
  }
  ring(t, lead, kind, size = 1) {
    const tall = t.boss && t.f.def_.final;
    const r = this.ui.ring(
      () => (this._rv ??= V()).copy(t.root.position).setY(t.root.position.y + (tall ? 3.1 : t.height * 0.52)),
      lead,
      kind,
      size,
    );
    if (this.enc.tutorial && !this.seen[kind]) {
      this.seen[kind] = true;
      this.slow(0.5);
      this.ui.tipShow(
        kind === 'atk'
          ? 'Press <span data-gl="confirm"></span> <em>as the ring closes</em> to hit harder.'
          : 'Press <span data-gl="confirm"></span> <em>as the ring closes</em> to soften the blow.',
      );
      this.glyphs();
      const s = r.settle;
      r.settle = async () => {
        const g = await s();
        this.slow(1);
        this.ui.tipShow(g === 'none' ? 'No press, no harm. Good timing is a bonus.' : 'That is the way.');
        wait(1.8).then(() => {
          if (!this.ui.finish) this.ui.tipShow(null);
        });
        return g;
      };
    }
    return r;
  }
  glyphs() {
    import('../ui/dom.js').then(m => m.refreshGlyphs?.(this.ui.el));
  }
  slow(k) {
    if (G.gfx._stop) G.gfx._stop.prev = k;
    else G.time.scale = k;
  }
  /** set piece on: bars in, panels out */
  stage(on) {
    this.ui.setChrome(!on);
    this.ui.el.classList.toggle('bars', on);
  }
  shade(a) {
    this.ui.shade.style.opacity = a;
  }
  showHeal(u, n) {
    this.ui.num(u.chest.add(V(0, 0.4, 0)), '+' + Math.round(n), { cls: 'heal' });
    if (u.hero) this.ui.bump(u.f, 'heal');
  }
  /** a hit of flat damage (bombs) */
  fixed(u, dmg, poise = 0) {
    const f = u.f;
    dmg = Math.min(dmg, f.boss && f.def_.phases ? Math.max(1, f.hp - 1) : dmg);
    return this.after(null, u, this.combat.flat(f, Math.round(dmg), poise), { heavy: true, sound: 'hit' });
  }
  /** Apply one contact: rules, then everything the player sees and hears */
  land(src, t, move, o = {}) {
    const r = this.combat.strike(src.f, t.f, move, { grade: o.grade ?? 'none', mult: o.mult ?? 1 });
    if (!r) return null;
    return this.after(src, t, r, o);
  }
  after(src, t, r, { heavy, big, sound = 'hit', stop, spell, multi } = {}) {
    const f = t.f,
      dir = src ? this.dirTo(src, t) : V(1, 0, 0),
      g = r.grade,
      pow = r.crit || heavy || r.broke;
    if (!Number.isFinite(dir.x) || dir.lengthSq() < 0.1) dir.set(t.hero ? -1 : 1, 0, 0);
    if (r.ko) t.f.alive = false;
    if (sound) sfx(r.crit ? 'crit' : sound, { pitch: 0.94 + Math.random() * 0.12 });
    if (r.crit) G.vfx.burst('crit', t.chest, { scale: clamp(t.height / 2.2, 0.9, 1.7) });
    else if (!spell && !multi) G.vfx.burst('hit', t.chest, { dir, color: r.weak ? ELEMENTS[r.weak].color : undefined });
    if (t.hero && (g !== 'none' || f.guard))
      G.vfx.burst('guard', t.chest, { dir: dir.clone().negate(), scale: g === 'perfect' ? 1.1 : 0.8 });
    t.hurt(dir, {
      heavy: pow,
      guard: f.guard || (t.hero && g !== 'none'),
      color: r.weak ? ELEMENTS[r.weak].color : t.hero ? 0xff8a78 : 0xffffff,
    });
    const s = stop ?? (big ? 0.16 : r.crit ? 0.11 : heavy ? 0.09 : g === 'perfect' ? 0.08 : 0.05);
    G.gfx.hitStop(s);
    if (!multi || r.crit) G.gfx.shake(big ? 0.9 : pow ? 0.38 : 0.16, pow ? 0.35 : 0.2);
    const top = t.chest.add(V(0, Math.min(1.2, t.height * 0.28), 0));
    const cls = [t.hero ? 'hero' : '', r.crit ? 'crit' : r.weak ? 'weak' : r.resist ? 'resist' : '', big ? 'big' : '']
      .filter(Boolean)
      .join(' ');
    const tag = r.weak
      ? `<span style="color:${ELEMENTS[r.weak].color}">Weak</span>`
      : r.resist
        ? 'Resists'
        : r.crit
          ? 'Critical'
          : '';
    this.ui.num(top, r.dmg, { cls, tag, color: r.weak && !r.crit ? '#fff' : undefined });
    if (t.hero) this.ui.bump(f, 'hurt');
    if (r.weak && !t.hero && this.learn(f, r.weak))
      this.ui.caption(`${f.baseName} is weak to ${ELEMENTS[r.weak].name.toLowerCase()}`, {
        art: FX_OF[r.weak] ?? 'light',
        sec: 1.6,
      });
    for (const k of r.statuses ?? [])
      this.ui.num(top.clone().add(V(0, -0.5, 0)), { burn: 'Burn', chill: 'Chill', stun: 'Stun' }[k], {
        cls: 'txt',
        color: { burn: '#ffb07a', chill: '#a8ecff', stun: '#ffec8a' }[k],
        dx: 40,
      });
    if (r.interrupted) this.interrupted(t);
    if (r.broke) this.broke(t);
    if (r.phase) this.pending = { t, phase: r.phase };
    if (r.ko) {
      const d = t.f.def_?.final ? null : t.die();
      if (d) this.deaths.push(d);
      if (t.hero) this.ui.num(top, 'Down', { cls: 'txt', color: '#ff8b78' });
    }
    return r;
  }
  broke(t) {
    sfx('stagger');
    G.vfx.burst('stagger', t.root.position, { scale: clamp(t.height / 2, 0.9, 2.4) });
    this.ui.bigText('Broken', 'brk', 0.8);
    wait(0.3).then(() => {
      if (t.f.alive) t.idle(0.15);
    });
    if (!this.seen.brk && this.enc.level < 4) {
      this.seen.brk = true;
      this.ui.caption('Broken foes take half again as much damage', { art: 'attack', sec: 2.2 });
    }
  }
  interrupted(t) {
    this.ui.setCount(null);
    this.ui.tipShow(null);
    t.actor.setToll?.(false);
    t.mark?.stop();
    t.mark = null;
    if (t.f.def_?.final) {
      sfx('bell_crack');
      G.gfx.flash(0x8ffaf6, 0.35, 0.6);
      this.ui.caption('The toll is broken', { sec: 2 });
    }
  }
  // ---------------------------------------------------------------- opening
  openShot() {
    const D = this.dir,
      b = D.big > 1;
    D.cut(
      b
        ? { pos: V(-9, 1.0, 8.5), look: V(3, 8.4, -2), fov: 54, low: true }
        : this.advantage === 'ambush'
          ? { pos: V(9.5, 2.0, 6.2), look: V(-2, 1.0, 0), fov: 44 }
          : { pos: V(-11, 6.8, 11.5), look: V(1.5, 0.6, 0), fov: 50, roll: 0.1 },
    );
    if (this.advantage === 'ambush')
      for (const u of this.heroes) {
        u.yaw = u.yawT = -Math.PI / 2;
      }
  }
  async intro() {
    const D = this.dir,
      enc = this.enc,
      boss = this.foes.find(u => u.boss);
    await wait(0.25);
    if (enc.final) {
      boss.play('Roar', { onEnd: () => boss.idle() });
      D.to({ pos: V(-3.4, 2.2, 10.2), look: V(4.2, 5.2, -1.2), fov: 50, low: true }, 1.7, ease.inOut);
      await wait(0.55);
      sfx('warden_roar');
      G.gfx.shake(0.8, 0.9);
      this.ui.bigText(boss.f.name, '', 1.9);
      await wait(1.9);
    } else if (boss) {
      D.cut({
        pos: V(boss.home.x - 4.6, 0.8, 4.6),
        look: V(boss.home.x, boss.height * 0.62, 0),
        fov: 42,
        push: 0.35,
        low: true,
      });
      boss.play('Taunt_Longer', { speed: 1.1, onEnd: () => boss.idle() });
      await wait(0.7);
      sfx('warden_roar', { pitch: 1.4, volume: 0.6 });
      G.gfx.shake(0.4, 0.5);
      this.ui.bigText(boss.f.name, '', 1.6);
      await wait(1.75);
    } else {
      for (const [i, u] of this.foes.entries())
        wait(0.12 * i).then(() => u.play('Taunt', { speed: 1.15, onEnd: () => u.idle() }));
      D.to(D.wide(), 1.35, ease.out);
      if (this.advantage === 'first') {
        this.ui.bigText('First strike', '', 0.95);
        sfx('perfect');
      } else if (this.advantage === 'ambush') {
        this.ui.bigText('Ambushed', 'bad', 0.95);
        sfx('enemy_alert');
        wait(0.45).then(() => {
          for (const u of this.heroes) u.faceHome();
        });
      }
      await wait(1.15);
    }
    if (this.opts.advantage === 'stomp') {
      const t = this.foes[0];
      sfx('enemy_stomp');
      t.play('Squash', { onEnd: () => t.idle() });
      this.fixed(t, Math.max(4, t.f.hpMax * 0.25), 8);
      await wait(0.5);
    }
    D.to(D.wide(), 0.7);
    this.ui.setChrome(true);
    if (enc.boss) await wait(0.2);
  }
  // ---------------------------------------------------------------- the fight
  async loop() {
    const c = this.combat,
      ev = e => this.onTick(e);
    while (true) {
      if (this.pending) await this.phase();
      const over = c.over;
      if (over) return over === 'win' ? this.win() : this.lose();
      if (this.fled) return this.flee();
      await this.frame();
      c.speed = this.speed();
      const f = c.tick(G.time.dt, ev);
      if (!f) continue;
      c.beginTurn(f);
      const u = this.unit(f);
      if (f.side === 'hero') {
        const a = await this.choose(u);
        if (a) await this.perform(u, a);
        if (!this.fled) c.endTurn(f);
        if (a?.type !== 'call') this.charge = Math.min(CALL_TURNS, this.charge + 1);
      } else {
        this.ui.active(null);
        await this.foeTurn(u);
      }
      this.ui.active(null);
      this.dir.to(this.dir.wide(), 0.55);
      if (!f.alive) continue;
      await wait(0.06);
    }
  }
  async foeTurn(u) {
    const f = u.f,
      c = this.combat;
    await Act.foeAct(this, u, c.think(f));
    c.endTurn(f);
  }
  onTick(e) {
    const u = this.unit(e.f);
    if (!u) return;
    if (e.type === 'burn') {
      this.ui.num(u.chest, e.dmg, { cls: u.hero ? 'hero' : '', color: '#ffb07a' });
      u.actor.flash(0xff8a3c, 0.7);
      if (u.hero) this.ui.bump(e.f, 'hurt');
      if (e.ko) this.deaths.push(u.die());
    } else if (e.type === 'recover') {
      u.idle();
      sfx('ui_close', { pitch: 0.8 });
      if (e.f.boss) this.ui.caption(`${e.f.name} steadies`, { kind: 'foe', sec: 1.2 });
    } else if (e.type === 'expire') {
      if (e.f.alive && !u.busy) u.idle();
    }
  }
  async choose(u) {
    const f = u.f,
      c = this.combat;
    u.idle();
    sfx('battle_ready');
    G.vfx.burst('sparkle', u.root.position, { color: 'gold', scale: 0.6 });
    this.dir.to(this.dir.command(u), 0.45, ease.out);
    if (this.enc.tutorial) this.coach(u);
    else this.hintBefriend();
    const wantWait = () => G.state.settings.battleWait !== false;
    let done = false,
      out = null;
    const p = this.ui.command(u).then(r => {
      out = r;
      done = true;
    });
    if (wantWait()) {
      await p;
      return out;
    }
    while (!done) {
      await this.frame();
      if (done) break;
      if (wantWait()) continue;
      c.speed = this.speed() * 0.75;
      const n = c.tick(
        G.time.dt,
        e => this.onTick(e),
        x => x.side === 'foe',
      );
      if (n && !done) {
        this.ui.suspend(true);
        const aim = this.ui.top?.target;
        c.beginTurn(n);
        await this.foeTurn(this.unit(n));
        if (this.pending) await this.phase();
        if (!f.alive || c.over) {
          this.ui.suspend(false);
          this.ui.finish?.(null);
          break;
        }
        if (aim && this.ui.aim?.some(x => !x.f.alive)) this.ui.cancelMenu();
        this.ui.suspend(false);
        this.ui.active(f);
        this.dir.to(this.dir.command(u), 0.4);
      }
    }
    await p;
    return out;
  }
  /** The first time a creature is worn down, say that it can be befriended */
  hintBefriend() {
    if (G.state.flags.knows_befriend || !this.combat.foes.some(f => canBefriend(f, this.enc) && f.hp < f.hpMax * 0.5))
      return;
    G.state.flags.knows_befriend = true;
    wait(0.1).then(() => {
      if (this.ui.finish)
        this.ui.tipShow(
          'That one is weary. Choose <em>Befriend</em> and keep time with its song, and it will come home with you.',
        );
    });
  }
  coach(u) {
    const n = (this.seen['turn' + u.f.id] = (this.seen['turn' + u.f.id] ?? 0) + 1);
    if (n > 1) return;
    const t =
      u.f.id === 'bram'
        ? 'The gauge is full, so Bram can act. Choose <em>Attack</em>, then a foe.'
        : `Murklings hate <em>fire</em>. Open <em>Chimes</em> and cast Ember.`;
    wait(0.1).then(() => {
      if (this.ui.finish) this.ui.tipShow(t);
    });
  }
  async perform(u, a) {
    const alive = a.targets.filter(f => f.side === 'hero' || f.alive);
    if (['attack', 'spell', 'signature'].includes(a.type) && !alive.length) {
      const l = this.combat.alive('foe');
      if (!l.length) return;
      a.targets = [l[0]];
    } else a.targets = alive.length ? alive : a.targets;
    if (a.type === 'attack') await Act.heroAttack(this, u, this.unit(a.targets[0]));
    else if (a.type === 'spell') await Act.heroSpell(this, u, a.spell, a.targets);
    else if (a.type === 'item') await Act.heroItem(this, u, a.item, a.targets);
    else if (a.type === 'befriend') await Act.befriend(this, u, this.unit(a.targets[0]));
    else if (a.type === 'call') await Act.callStray(this, u, a.targets);
    else if (a.type === 'guard') await Act.heroGuard(this, u);
    else if (a.type === 'signature') await Act.signature(this, u, a.targets);
    else if (a.type === 'flee') {
      const ok = this.combat.rand() < this.combat.fleeChance();
      this.ui.caption(ok ? 'Got away' : 'They cut off the path', { art: 'flee', kind: ok ? '' : 'foe' });
      if (ok) this.fled = true;
      else {
        sfx('ui_error');
        u.play('Dodge_Backward', { onEnd: () => u.idle() });
        await wait(0.8);
      }
    }
  }
  /** The Warden changes: floor, sky, voice */
  async phase() {
    const { t, phase } = this.pending;
    this.pending = null;
    if (!t.f.alive) return;
    const c = this.combat,
      D = this.dir,
      A = this.arena;
    this.ui.setCount(null);
    this.ui.tipShow(null);
    this.stage(true);
    D.cut({ pos: V(-1.5, 1.2, 9.4), look: V(5.0, 5.4, -1.4), fov: 50, low: true, push: 0.35 });
    c.setPhase(t.f, phase);
    t.actor.setToll?.(false);
    await wait(0.3);
    const lines = [
      null,
      ['I kept the bell.', 'You broke it. I can hear it on you.'],
      ['There is no one inside this armour.', 'There has not been for a very long time.'],
    ][phase];
    await this.ui.speak('The Hollow Warden', lines[0]);
    t.actor.setPhase?.(phase);
    t.play('PhaseShift', { onEnd: () => t.idle() });
    await wait(0.85);
    sfx('warden_roar', { pitch: phase === 2 ? 0.8 : 0.95 });
    sfx('quake');
    sfx('thunder');
    G.gfx.flash(0xff70e0, 0.5, 0.8);
    G.gfx.shake(1.2, 1.8);
    G.gfx.setPreset('boss', 1.6);
    A.storm = 1 + phase * 1.6;
    A.sway = 0.02 + phase * 0.05;
    D.cut({ pos: V(-8.5, 9, 14.5), look: V(1, 0.5, 0), fov: 50, push: 0.6 });
    const cr = A.crack?.(phase, 1.7);
    for (let i = 0; i < 5; i++) {
      G.vfx.burst('quake', V(Math.sin(i * 2.3) * 11, 0, Math.cos(i * 2.3) * 9), { scale: 1.3, color: 'murk' });
      await wait(0.22);
    }
    await cr;
    D.to({ pos: V(-2.8, 1.7, 8.6), look: V(4.6, 5.0, -1.2), fov: 48, low: true }, 0.8);
    await this.ui.speak('The Hollow Warden', lines[1]);
    for (const u of this.heroes) if (u.f.alive) u.idle();
    this.stage(false);
    D.to(D.wide(), 0.6);
  }
  async flee() {
    for (const u of this.heroes)
      if (u.f.alive) {
        u.clearEmit();
        u.run(u.pos.clone().add(V(-9, 0, 0)), 1.1, { speed: 1.6 });
      }
    sfx('flee');
    this.ui.setChrome(false);
    this.dir.cut({ pos: V(-1, 2.2, 7), look: V(-6, 1, 0), fov: 44 });
    await wait(0.75);
    this.combat.commit(true);
    return { result: 'flee', xp: 0, glints: 0, drops: [], levelUps: [] };
  }
  async lose() {
    this.ui.setChrome(false);
    this.ui.setCount(null);
    this.ui.tipShow(null);
    this.slow(0.6);
    this.dir.to({ pos: V(-1, 5.5, 8), look: V(-4.5, 0.3, 0), fov: 40, push: -0.3 }, 1.6);
    G.audio.music('gameover', { fade: 1.5 });
    await Promise.all(this.deaths);
    await wait(1.0);
    this.slow(1);
    this.combat.commit(false);
    return { result: 'lose', xp: 0, glints: 0, drops: [], levelUps: [] };
  }
  async wardenFalls(t) {
    const D = this.dir,
      a = t.actor;
    this.stage(true);
    this.ui.setCount(null);
    G.audio.music(null, { fade: 0.8 });
    this.slow(0.5);
    D.cut({ pos: V(-2, 1.2, 9), look: V(5.2, 5, -1.2), fov: 48, low: true });
    sfx('bell_crack');
    G.gfx.flash(0xffffff, 0.4, 0.8);
    await wait(0.7);
    this.slow(1);
    await this.ui.speak('The Hollow Warden', 'Ring it, then.', { sec: 2 });
    t.play('Death_A');
    sfx('warden_roar', { pitch: 0.7 });
    D.to({ pos: V(-4.5, 3.2, 12.5), look: V(5, 3.8, -1.2), fov: 50 }, 3.2);
    for (let i = 0; i < 6; i++) {
      G.vfx.burst(
        i % 2 ? 'death_murk' : 'shadow_bolt',
        V(6.2 + Math.sin(i * 2) * 1.6, 1 + i * 1.1, -0.6 + Math.cos(i * 3)),
        { scale: 1.8 },
      );
      G.gfx.shake(0.4 + i * 0.08, 0.5);
      sfx(i % 2 ? 'bell_crack' : 'enemy_die', { pitch: 0.8 });
      await wait(0.36);
    }
    G.gfx.flash(0xffe6ff, 0.9, 1);
    sfx('great_bell');
    G.vfx.burst('bellwave', V(6, 2, 0), { scale: 2, color: 'gold' });
    await tween(1.4, k => {
      a.dissolve = k;
    });
    t.root.visible = false;
    t.gone = true;
    await wait(0.6);
    this.stage(false);
    this.ui.setChrome(false);
  }
  async win() {
    const c = this.combat,
      w = this.foes.find(u => u.f.def_.final);
    this.ui.setChrome(false);
    this.ui.tipShow(null);
    this.ui.setCount(null);
    if (w) await this.wardenFalls(w);
    else {
      this.dir.to(this.dir.wide(), 0.6);
      await Promise.all(this.deaths);
      await wait(0.15);
    }
    c.commit(true);
    const r = c.rewards();
    const up = shareXp(r.xp);
    if (this.friend) {
      if (up)
        this.ui.caption(
          up.grew
            ? `${ENEMIES[this.friend.id].name} ${up.grew === 'elder' ? 'is an elder now' : 'has grown up'}!`
            : `${ENEMIES[this.friend.id].name} is now level ${up.level}`,
          { sec: 2.4 },
        );
    }
    const from = c.heroes.map(f => ({ level: f.member.level, xp: f.member.xp })),
      levelUps = [];
    const rows = c.heroes.map((f, i) => {
      const m = f.member,
        ko = !f.alive,
        ups = gainXp(m, r.xp),
        ranks = gainAp(m, r.ap);
      if (ups.length) levelUps.push({ id: m.id, level: m.level });
      return {
        m,
        from: from[i],
        ups,
        ranks,
        ko,
        onUp: () => {
          const u = this.unit(f);
          G.vfx.burst('levelup', u.root.position, {});
          if (!ko) u.play('Cheer', { onEnd: () => u.play('Cheer', { loop: true }) });
        },
      };
    });
    addGlints(r.glints);
    for (const d of r.drops) addItem(d.id, d.n);
    G.audio.music('victory', { fade: 0.2 });
    const live = this.heroes.filter(u => u.f.alive);
    live.forEach((u, i) => {
      u.clearEmit();
      u.f.status = {};
      u.pos.set(-3.4 + (i === 1 ? -1.1 : i === 2 ? -1.0 : 0), 0, i === 1 ? -1.9 : i === 2 ? 1.9 : 0);
      u.home.copy(u.pos);
      u.yawT = u.yaw = 0.95;
      u.play(u.f.id === 'sable' ? 'Interact' : 'Cheer', {
        onEnd: () =>
          u.actor.play(u.f.id === 'odile' ? 'Idle' : u.f.id === 'sable' ? 'Unarmed_Idle' : 'Cheer', { fade: 0.3 }),
      });
    });
    this.dir.cut({
      pos: v => {
        const T = this.dir.age ?? 0,
          a = 0.95 + Math.sin(T * 0.22) * 0.22,
          d = 6.4 - Math.min(1, T * 0.5) * 0.5;
        return v.set(-3.7 + Math.sin(a) * d, 1.5, Math.cos(a) * d);
      },
      look: v => v.set(-3.8, 0.55, 0),
      fov: 42,
      low: true,
    });
    await wait(0.5);
    await this.ui.results({ ...r, rows });
    return { result: 'win', ...r, levelUps };
  }
}
