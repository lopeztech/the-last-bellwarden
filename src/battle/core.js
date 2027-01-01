// Battle rules: no three.js, no DOM. The presentation (battle/index.js) and the bot that checks balance (tools/test/bot.mjs) both drive this.
import { HEROES, HARMONIES, ITEMS, memberStats, memberChimes, memberHarmonies } from '../data/party.js';
import { ENEMIES, ENCOUNTERS } from '../data/encounters.js';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const GAUGE_RATE = 1 / 32; // gauge per second per point of speed: spd 10 -> 3.2 s
export const BREAK_TIME = 4.2,
  BREAK_DMG = 1.5,
  WARD_CUT = 0.6,
  GUARD_CUT = 0.5;
export const TIMING = { none: { atk: 1, def: 1 }, good: { atk: 1.18, def: 0.72 }, perfect: { atk: 1.35, def: 0.5 } };
export const STATUS = {
  burn: { name: 'Burn', bad: true, t: 10 },
  chill: { name: 'Chill', bad: true, t: 9 },
  stun: { name: 'Stun', bad: true, t: 3 },
  haste: { name: 'Haste', t: 12 },
  ward: { name: 'Ward', t: 10 },
};

const scaleStat = (v, L, k = 0.135) => v * (1 + k * (L - 1));
export class Combat {
  constructor({ party, encounter, advantage = 'normal', rand = Math.random, speed = 1 }) {
    this.rand = rand;
    this.enc = ENCOUNTERS[encounter];
    this.id = encounter;
    this.speed = speed;
    this.clock = 0;
    this.advantage = advantage;
    this.seq = 0;
    this.turns = 0;
    this.heroes = party.map(m => this.#hero(m));
    this.foes = [];
    this.enc.foes.forEach(id => this.addFoe(id));
    for (const f of this.all) f.gauge = f.side === 'hero' ? 0.35 + this.rand() * 0.35 : this.rand() * 0.35;
    if (advantage === 'first') {
      this.heroes.forEach(h => (h.gauge = 0.85 + this.rand() * 0.14));
      this.foes.forEach(f => (f.gauge = 0));
    }
    if (advantage === 'ambush') {
      this.heroes.forEach(h => (h.gauge = 0));
      this.foes.forEach(f => (f.gauge = 0.7 + this.rand() * 0.28));
    }
  }
  get all() {
    return [...this.heroes, ...this.foes];
  }
  #hero(m) {
    const s = memberStats(m),
      H = HEROES[m.id];
    return {
      uid: 'h' + this.seq++,
      side: 'hero',
      id: m.id,
      name: m.name,
      member: m,
      level: m.level,
      hp: Math.max(0, m.hp),
      hpMax: s.hpMax,
      mp: m.mp,
      mpMax: s.mpMax,
      str: s.str,
      mag: s.mag,
      def: s.def,
      spr: s.spr,
      spd: s.spd,
      crit: s.crit,
      resGain: s.res,
      res: m.res ?? 0,
      gauge: 0,
      status: {},
      guard: false,
      broken: 0,
      weak: [],
      resist: [],
      alive: m.hp > 0,
      color: H.color,
      chimes: memberChimes(m),
      harmonies: memberHarmonies(m),
    };
  }
  addFoe(id, level = this.enc.level) {
    const d = ENEMIES[id],
      L = level,
      same = this.foes.filter(f => f.id === id).length;
    const grit = this.enc.grit ?? 1,
      hit = 1 + (grit - 1) * 0.6;
    const hp = Math.round(scaleStat(d.hp, L, 0.17) * grit);
    const f = {
      uid: 'f' + this.seq++,
      side: 'foe',
      id,
      def_: d,
      name: d.name,
      baseName: d.name,
      level: L,
      hp,
      hpMax: hp,
      mp: 0,
      mpMax: 0,
      str: scaleStat(d.str, L) * hit,
      mag: scaleStat(d.mag, L) * hit,
      def: scaleStat(d.def, L, 0.12),
      spr: scaleStat(d.spr, L, 0.12),
      spd: d.spd + (L - 1) * 0.28,
      crit: 0.04,
      gauge: 0,
      status: {},
      weak: [...d.weak],
      resist: [...(d.resist ?? [])],
      poise: 0,
      poiseMax: scaleStat(d.poise, L, 0.06),
      broken: 0,
      alive: true,
      boss: !!d.boss,
      phase: 0,
      used: {},
      toll: 0,
      next: null,
    };
    if (same) {
      this.foes
        .filter(x => x.id === id)
        .concat(f)
        .forEach((x, i) => {
          x.name = `${x.baseName} ${'ABCDEFG'[i]}`;
        });
    }
    this.foes.push(f);
    return f;
  }
  alive(side) {
    return (side === 'hero' ? this.heroes : this.foes).filter(f => f.alive);
  }
  get over() {
    return !this.alive('foe').length ? 'win' : !this.alive('hero').length ? 'lose' : null;
  }
  rate(f) {
    if (!f.alive || f.broken > 0 || f.status.stun) return 0;
    return f.spd * GAUGE_RATE * (f.status.haste ? 1.5 : 1) * (f.status.chill ? 0.6 : 1) * this.speed;
  }
  /** Advance gauges and timers. onEvent({type:'burn'|'expire'|'recover', f, dmg?, status?}). Returns the fighter whose turn it is, or null. */
  tick(dt, onEvent = () => {}, who = () => true) {
    const ready = this.all
      .filter(f => who(f) && f.alive && f.gauge >= 1 && !(f.broken > 0) && !f.status.stun)
      .sort((a, b) => b.gauge - a.gauge);
    if (ready.length) return ready[0];
    this.clock += dt;
    const sdt = dt * this.speed;
    for (const f of this.all) {
      if (!f.alive) continue;
      f.gauge = Math.min(1.02, f.gauge + this.rate(f) * dt);
      if (f.broken > 0) {
        f.broken -= sdt;
        if (f.broken <= 0) {
          f.broken = 0;
          f.poise = 0;
          f.poiseMax *= 1.12;
          onEvent({ type: 'recover', f });
        }
      }
      for (const k in f.status) {
        const s = f.status[k];
        s.t -= sdt;
        if (k === 'burn') {
          s.tick -= sdt;
          if (s.tick <= 0 && f.alive) {
            s.tick = 2.5;
            const dmg = Math.max(1, Math.round(Math.min(f.hpMax * (f.boss ? 0.012 : 0.055), 30)));
            this.#hurt(f, Math.min(dmg, f.hp - (f.side === 'hero' || f.boss ? 1 : 0)));
            onEvent({ type: 'burn', f, dmg, ko: !f.alive });
            if (!f.alive) break;
          }
        }
        if (s.t <= 0) {
          delete f.status[k];
          onEvent({ type: 'expire', f, status: k });
        }
      }
    }
    return null;
  }
  addStatus(f, k, t = STATUS[k].t) {
    if (!f.alive) return false;
    if (k === 'stun' && f.boss) {
      f.gauge *= 0.5;
      return false;
    }
    const s = (f.status[k] ??= { t: 0, tick: 2.5 });
    s.t = Math.max(s.t, t);
    if (k === 'chill') delete f.status.haste;
    if (k === 'haste') delete f.status.chill;
    return true;
  }
  #hurt(f, n) {
    f.hp = Math.max(0, f.hp - Math.max(0, n));
    if (f.hp <= 0) {
      f.alive = false;
      f.gauge = 0;
      f.status = {};
      f.guard = false;
      f.toll = 0;
      f.broken = 0;
    }
  }
  addRes(f, n) {
    if (f.side !== 'hero') return;
    f.res = clamp(f.res + n * f.resGain, 0, 100);
  }

  /** One hit of a move landing. move: {power?|magic?, phys?, element?, element2?, stagger?, status?, drain?, bonus?}. grade: 'none'|'good'|'perfect'.
   *  Returns {dmg, crit, weak, resist, broke, ko, statuses, drained, phase?, interrupted?} and applies everything. */
  strike(src, t, move, { grade = 'none', mult = 1 } = {}) {
    if (!t.alive) return null;
    const R = this.rand,
      foe = t.side === 'foe',
      phys = move.power != null && (move.phys || move.magic == null);
    const g = TIMING[grade] ?? TIMING.none;
    let raw;
    if (phys) {
      const a = src.id === 'odile' ? src.mag * 0.82 : src.str;
      raw = ((a * a) / (a + t.def)) * 1.55 * move.power;
    } else {
      const a = src.mag + move.magic;
      raw = ((a * a) / (a + t.spr * 1.6)) * 0.78;
    }
    const els = [move.element ?? (phys ? 'blade' : null), move.element2].filter(Boolean);
    const weak = els.find(e => t.weak.includes(e)) ?? null,
      resist = !weak && els.length > 0 && els.every(e => t.resist.includes(e));
    const crit = R() < (src.crit ?? 0) + (grade === 'perfect' && src.side === 'hero' ? 0.08 : 0) + (move.crit ?? 0);
    let d =
      raw *
      mult *
      (0.94 + R() * 0.12) *
      (weak ? 1.5 : resist ? 0.6 : 1) *
      (crit ? 1.5 : 1) *
      (t.broken > 0 ? BREAK_DMG : 1) *
      (src.side === 'hero' ? g.atk : g.def) *
      (t.guard ? GUARD_CUT : 1) *
      (t.status.ward ? WARD_CUT : 1);
    d = Math.max(1, Math.round(d));
    const out = { target: t, dmg: d, crit, weak, resist, broke: false, ko: false, statuses: [], drained: 0, grade };
    if (foe && t.def_.phases) {
      const nx = t.def_.phases[t.phase + 1];
      if (nx && t.hp - d <= t.hpMax * nx.at) {
        d = out.dmg = Math.max(1, t.hp - Math.floor(t.hpMax * nx.at));
        if (t.hp - d <= t.hpMax * nx.at) out.phase = t.phase + 1;
      }
    }
    this.#hurt(t, d);
    out.ko = !t.alive;
    if (move.drain) {
      out.drained = Math.round(d * move.drain);
    }
    if (t.alive) {
      if (foe && !(t.broken > 0)) {
        const p =
          (phys ? 8 : 9) *
          (move.stagger ?? 1) *
          (weak ? 2.3 : resist ? 0.5 : 1) *
          (grade === 'perfect' ? 1.35 : grade === 'good' ? 1.15 : 1) *
          (crit ? 1.3 : 1) *
          (t.toll > 0 ? 1.35 : 1) *
          (mult < 1 ? mult : 1);
        t.poise += p;
        if (t.poise >= t.poiseMax) this.#break(t, out);
      }
      for (const k in move.status ?? {})
        if (
          R() < move.status[k] * (t.boss ? 0.6 : 1) * (t.side === 'hero' && grade === 'perfect' ? 0 : 1) &&
          this.addStatus(t, k)
        )
          out.statuses.push(k);
    }
    if (src.side === 'hero') {
      this.addRes(
        src,
        (move.signature ? 0 : 5) + (weak ? 3 : 0) + (grade === 'perfect' ? 3 : grade === 'good' ? 1.5 : 0),
      );
      if (phys && !move.signature && grade !== 'none')
        src.mp = Math.min(src.mpMax, src.mp + (grade === 'perfect' ? 2 : 1));
    }
    if (t.side === 'hero' && t.alive) this.addRes(t, (34 * d) / t.hpMax + (grade === 'perfect' ? 5 : 0));
    return out;
  }
  /** flat damage that ignores stats (bombs, stomps). Same result shape as strike */
  flat(t, d, poise = 0) {
    const out = {
      target: t,
      dmg: d,
      crit: false,
      weak: null,
      resist: false,
      broke: false,
      ko: false,
      statuses: [],
      drained: 0,
      grade: 'none',
    };
    const nx = t.def_?.phases?.[t.phase + 1];
    if (nx && t.hp - d <= t.hpMax * nx.at) {
      out.dmg = d = Math.max(1, t.hp - Math.floor(t.hpMax * nx.at));
      out.phase = t.phase + 1;
    }
    this.#hurt(t, d);
    out.ko = !t.alive;
    if (t.alive && poise && !(t.broken > 0)) {
      t.poise += poise;
      if (t.poise >= t.poiseMax) this.#break(t, out);
    }
    return out;
  }
  #break(t, out) {
    t.poise = t.poiseMax;
    t.broken = BREAK_TIME * (t.toll > 0 ? 1.35 : 1);
    t.gauge = 0;
    out.broke = true;
    if (t.toll > 0) {
      t.toll = 0;
      t.poiseMax = t._poiseKeep ?? t.poiseMax;
      out.interrupted = true;
    }
    if (t.next) {
      t.next = null;
      out.interrupted = true;
    }
  }
  heal(src, t, power, mult = 1) {
    if (!t.alive) return 0;
    const n = Math.round((power + src.mag * 1.35) * mult * (0.96 + this.rand() * 0.08));
    return this.restore(t, n);
  }
  restore(t, n) {
    const b = t.hp;
    t.hp = Math.min(t.hpMax, t.hp + Math.round(n));
    return Math.round(n) && t.hp - b === 0 ? 0 : t.hp - b;
  }
  revive(t, frac) {
    t.alive = true;
    t.hp = Math.round(t.hpMax * frac);
    t.gauge = 0.3;
    t.status = {};
  }

  // ---- hero turns
  /** Every spell a hero can cast: [{key, name, mp, desc, color, icon, element, kind, targeting:'foe'|'foes'|'ally'|'allies'|'random', move, ok, harmony}] */
  spells(h) {
    const L = [];
    for (const c of h.chimes) {
      const d = c.def,
        r = c.rank - 1;
      const mv = {
        magic: d.power[r],
        element: d.element,
        status: d.status,
        stagger: d.stagger,
        drain: d.drain,
        power: undefined,
      };
      const base = {
        icon: d.icon,
        color: d.color,
        element: d.element,
        kind: d.kind,
        rank: c.rank,
        chime: c.id,
        fx: c.id,
        buff: d.buff && Object.fromEntries(Object.entries(d.buff).map(([k, v]) => [k, v[r]])),
        heal: d.kind === 'heal' ? d.power[r] : 0,
      };
      L.push({
        ...base,
        key: c.id + c.uid,
        name: d.spell + ['', ' II', ' III'][r],
        mp: d.mp[r],
        desc: d.desc,
        targeting: d.target,
        move: mv,
        mult: 1,
      });
      if (r >= 1)
        L.push({
          ...base,
          key: c.id + c.uid + 'p',
          name: d.peal,
          mp: Math.round(d.mp[r] * 1.9),
          desc: d.target === 'foe' ? 'Strikes every foe.' : 'Reaches the whole party.',
          targeting: d.target === 'foe' ? 'foes' : 'allies',
          move: mv,
          mult: 0.72,
          peal: true,
        });
    }
    for (const id of h.harmonies) {
      const d = HARMONIES[id];
      L.push({
        key: id,
        name: d.name,
        mp: d.mp,
        desc: d.desc,
        icon: d.icon,
        color: d.color,
        element: d.element,
        kind: d.kind,
        fx: id,
        harmony: true,
        of: d.of,
        targeting: d.target,
        hits: d.hits ?? 1,
        buff: d.buff,
        heal: d.kind === 'heal' ? d.power : 0,
        drainTo: d.drainTo,
        move: {
          magic: d.power,
          element: d.element,
          element2: d.element2,
          status: d.status,
          stagger: d.stagger,
          drain: d.drain,
        },
        mult: 1,
      });
    }
    for (const s of L) s.ok = h.mp >= s.mp;
    return L;
  }
  attackMove(h) {
    return h.id === 'bram'
      ? { power: 1.05, hits: 1, stagger: 1.2 }
      : h.id === 'sable'
        ? { power: 0.62, hits: 2, stagger: 0.75 }
        : { power: 0.95, hits: 1, element: 'light', stagger: 1 };
  }
  signature(h) {
    return {
      bram: { magic: null, power: 4.1, hits: 1, element: 'light', stagger: 6, signature: true, targeting: 'foe' },
      odile: {
        magic: 40,
        hits: 3,
        elements: ['fire', 'ice', 'bolt'],
        stagger: 1.5,
        signature: true,
        targeting: 'foes',
      },
      sable: { power: 0.74, hits: 7, stagger: 0.8, drain: 0.35, crit: 0.15, signature: true, targeting: 'foe' },
    }[h.id];
  }
  beginTurn(f) {
    f.guard = false;
    this.turns++;
  }
  endTurn(f) {
    f.gauge = f.guard ? 0.4 : 0;
  }
  fleeChance() {
    if (this.enc.noFlee) return 0;
    const s = a => a.reduce((x, f) => x + f.spd, 0) / Math.max(1, a.length);
    this.fleeTries = (this.fleeTries ?? 0) + 1;
    return clamp(0.45 + (s(this.alive('hero')) - s(this.alive('foe'))) * 0.04 + this.fleeTries * 0.2, 0.3, 1);
  }

  // ---- foe turns
  /** Picks {move, targets}. Bram guarding draws attention. */
  think(f) {
    const d = f.def_,
      H = this.alive('hero'),
      A = this.alive('foe');
    const get = id => [...d.moves, ...(d.hidden ?? [])].find(m => m.id === id);
    if (f.toll > 0) {
      f.toll--;
      return f.toll > 0
        ? { move: { kind: 'tollcount', name: 'The bell swings', id: 'count' }, targets: H, count: f.toll }
        : { move: get('toll'), targets: H };
    }
    if (f.wantToll) {
      f.wantToll = false;
      f.toll = 3;
      f._poiseKeep = f.poiseMax;
      f.poiseMax = f.phase >= 2 ? 88 : 80;
      f.poise = Math.min(f.poise, f.poiseMax * 0.15);
      f.tollCd = 5;
      return { move: { kind: 'tollstart', name: 'The Last Toll begins', id: 'tollstart' }, targets: H, count: 3 };
    }
    if (f.next) {
      const m = get(f.next),
        t = H.find(h => h.uid === f.nextTarget) ?? this.pick(H);
      f.next = null;
      return { move: m, targets: [t] };
    }
    if (d.phases?.[f.phase]?.toll && f.tollCd != null && --f.tollCd <= 0) {
      f.wantToll = true;
      return this.think(f);
    }
    const ok = d.moves.filter(
      m =>
        (m.phase ?? 0) <= f.phase &&
        (!m.limit || (f.used[m.id] ?? 0) < m.limit) &&
        (m.when !== 'alone' || A.length < 2) &&
        (m.when !== 'hurt' || f.hp < f.hpMax * 0.75) &&
        (m.when !== 'allyHurt' || A.some(a => a.hp < a.hpMax * 0.55)) &&
        !(m.id === f.last && d.moves.length > 2 && m.kind !== 'melee' && m.kind !== 'smash'),
    );
    let x = this.rand() * ok.reduce((a, m) => a + m.w, 0),
      mv = ok[0];
    for (const m of ok) {
      x -= m.w;
      if (x <= 0) {
        mv = m;
        break;
      }
    }
    f.used[mv.id] = (f.used[mv.id] ?? 0) + 1;
    f.last = mv.id;
    if (mv.kind === 'windup') {
      f.next = mv.then;
      const t = this.pick(H);
      f.nextTarget = t.uid;
      return { move: mv, targets: [t] };
    }
    if (mv.kind === 'mend')
      return { move: mv, targets: [A.slice().sort((a, b) => a.hp / a.hpMax - b.hp / b.hpMax)[0]] };
    if (mv.kind === 'summon') return { move: mv, targets: [] };
    if (['wave', 'chains', 'breath'].includes(mv.kind)) return { move: mv, targets: H };
    if (mv.kind === 'halo') return { move: mv, targets: Array.from({ length: mv.hits }, () => this.pick(H)) };
    return { move: mv, targets: [this.pick(H)] };
  }
  pick(H) {
    const w = H.map(h => (h.guard && h.id === 'bram' ? 4 : 1) * (h.hp / h.hpMax < 0.25 ? 0.6 : 1));
    let x = this.rand() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < H.length; i++) {
      x -= w[i];
      if (x <= 0) return H[i];
    }
    return H[0];
  }
  setPhase(f, p) {
    f.phase = p;
    const P = f.def_.phases[p];
    f.weak = [...P.weak];
    if (P.spd) f.spd *= P.spd;
    f.gauge = 0.5;
    f.poise = 0;
    f.broken = 0;
    f.status = {};
    f.toll = 0;
    if (P.toll) f.wantToll = true;
  }

  // ---- spoils
  rewards() {
    let xp = 0,
      ap = 0,
      glints = 0;
    const drops = {};
    const roll = L => {
      for (const [id, n, p] of L ?? []) if (this.rand() < p) drops[id] = (drops[id] ?? 0) + n;
    };
    for (const f of this.foes) {
      const d = f.def_,
        k = 1 + (f.level - 1) * 0.24;
      if (f.summoned) continue;
      xp += d.boss ? d.xp : d.xp * k;
      ap += d.ap;
      glints += d.boss ? d.glints : d.glints * k;
      roll(d.drops);
    }
    roll(this.enc.drops);
    return {
      xp: this.enc.xp ?? Math.round(xp),
      ap,
      glints: Math.round(glints),
      drops: Object.entries(drops).map(([id, n]) => ({ id, n })),
    };
  }
  /** Write HP/MP/Resonance back to the saved party. Fallen heroes wake with 1 HP after a win. */
  commit(won) {
    for (const h of this.heroes) {
      h.member.hp = won ? Math.max(Math.round(h.hpMax * 0.1), Math.round(h.hp)) : Math.max(0, Math.round(h.hp));
      h.member.mp = Math.round(h.mp);
      h.member.res = Math.round(h.res);
    }
  }
}
export { ITEMS };
