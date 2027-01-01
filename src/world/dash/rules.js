// The rules of the Sky Run: lanes, jumping, rolling, knocks, the dragon behind and the strays ahead. Pure state, no drawing.
import { clamp, damp } from '../../core/ctx.js';
import { LANE, FINISH, START, GAPS, GIFTS, giftOf, pace } from './course.js';

const JUMP = 9.8,
  FALL = 30,
  DIVE = -24, // a swipe down in the air
  ROLL = 0.56,
  SLIDE = 15, // sideways, units a second
  BUFFER = 0.2, // a swipe made this long before it can count still does
  LOW = 0.72, // feet must be this high over a hurdle
  WIDE = 0.95; // how far from the middle of a lane its hurdle still touches
/** How far behind him her nose is: out of sight, and at his heels */
export const BEHIND = { far: 17, near: 3.2 };
const BREATH = 5;
const NEAR = 9; // seconds she stays close after a knock

/** What the player may choose after a run, and what each step of it does */
export const UPGRADES = {
  hands: { name: 'Long Tail', text: 'Toast reaches glints further away', most: 3 },
  ear: { name: 'Strong Wings', text: 'Toast flaps, and you pull ahead sooner', most: 3 },
  heart: { name: 'Tough Shell', text: 'Toast takes one more knock in every run', most: 3 },
  friends: { name: 'Quick Learner', text: "Toast's tricks last longer", most: 3 },
};

export class Dash {
  /** course from layOut, ranks {upgrade: steps}, learned {side, jump, roll} */
  constructor(course, ranks = {}, learned = {}) {
    Object.assign(this, { course, learned });
    this.ranks = { hands: 0, ear: 0, heart: 0, friends: 0, ...ranks };
    Object.assign(this, { state: 'ready', time: 0, d: START, lane: 1, off: 0, h: 0, vy: 0, roll: 0, slow: 0 });
    Object.assign(this, { near: 0, safe: 0, hearts: this.ranks.heart, ward: false, magnet: 0, ram: 0 });
    Object.assign(this, { glints: 0, knocks: 0, caught: [], lesson: null, wish: null, wishT: 0, behind: BEHIND.far });
    this.left = course.glints.map(g => ({ ...g, taken: false }));
    this.rows = course.rows.map(r => ({ ...r, broken: [false, false, false], met: false }));
    this.strays = course.strays.map(s => ({ ...s, state: 'waiting', off: (s.lane - 1) * LANE, hop: 0, turn: 0 }));
    this.news = [];
  }
  get speed() {
    return this.state === 'running'
      ? pace(this.d, this.course.run) * (this.slow > 0 ? 0.62 : 1) * (this.lesson ? 0.3 : 1)
      : 0;
  }
  get grounded() {
    return this.h <= 0 && this.vy <= 0 && !this.#gap();
  }
  #gap(d = this.d) {
    return GAPS.find(g => d > g.a && d < g.b);
  }
  go() {
    if (this.state === 'ready') this.state = 'running';
  }
  /** 'left' | 'right' | 'jump' | 'roll'. Returns whether it was taken at once. */
  act(a) {
    if (this.state !== 'running') return false;
    if (a === 'left' || a === 'right') {
      const to = clamp(this.lane + (a === 'left' ? -1 : 1), 0, 2);
      if (to === this.lane) return false;
      this.lane = to;
      this.#learn('side');
      this.#tell('side');
      return true;
    }
    if (a === 'jump' && (this.grounded || (this.h > -0.5 && this.h <= 0 && this.#gap()))) {
      this.vy = JUMP;
      this.h = Math.max(this.h, 0.01);
      this.roll = 0;
      this.#learn('jump');
      this.#tell('jump');
      return true;
    }
    if (a === 'roll') {
      this.#learn('roll');
      if (this.grounded) {
        this.roll = ROLL;
        this.#tell('roll');
        return true;
      }
      this.vy = DIVE;
    }
    this.wish = a;
    this.wishT = a === 'roll' ? 0.5 : BUFFER;
    return false;
  }
  #learn(what) {
    this.learned[what] = true;
    if (this.lesson === what) this.lesson = null;
  }
  #tell(what, more) {
    this.news.push({ what, ...more });
  }
  /** Moves everything on by dt seconds. Returns what happened. */
  step(dt) {
    // never so far in one go that something could be jumped over unseen
    for (let t = dt; t > 1e-6 && this.state === 'running'; t -= 1 / 60) this.#tick(Math.min(t, 1 / 60));
    return this.news.splice(0);
  }
  #tick(dt) {
    this.time += dt;
    for (const k of ['near', 'safe', 'slow', 'magnet', 'ram', 'roll', 'wishT']) this[k] = Math.max(0, this[k] - dt);
    this.d += this.speed * dt;
    const to = (this.lane - 1) * LANE,
      most = SLIDE * dt;
    this.off += clamp(to - this.off, -most, most);
    this.#air(this.lesson ? dt * 0.3 : dt);
    if (this.wish && this.wishT > 0 && this.grounded) {
      const w = this.wish;
      this.wish = null;
      this.act(w);
    }
    this.behind = damp(this.behind, this.near > 0 ? BEHIND.near : BEHIND.far, this.near > 0 ? 3.4 : 0.9, dt);
    this.#rows();
    if (this.state !== 'running') return;
    this.#pick();
    for (const s of this.strays) this.#stray(s, dt);
    if (this.d >= FINISH) {
      this.state = 'done';
      this.#tell('done');
    }
  }
  #air(dt) {
    const gap = this.#gap();
    if (this.h <= 0 && this.vy <= 0 && !gap) {
      if (this.h < 0) this.h = 0;
      this.vy = 0;
      return;
    }
    this.vy -= FALL * dt;
    this.h += this.vy * dt;
    if (gap) {
      if (this.h > -0.9) return;
      // lost his footing: the updraft throws him back, but she gains
      this.#knock('fall');
      if (this.state === 'running') {
        this.h = 0.02;
        this.vy = JUMP * 1.15;
        this.safe = 1.3;
      }
    } else if (this.h <= 0) {
      this.h = 0;
      this.vy = 0;
      this.#tell('land');
    }
  }
  #rows() {
    for (const r of this.rows) {
      const ahead = r.d - this.d;
      if (ahead > 14) break;
      if (r.teach && !this.learned[r.teach] && ahead > 0.9 && ahead < 4.6 && !this.lesson) {
        this.lesson = r.teach;
        this.#tell('lesson', { act: r.teach });
      }
      if (ahead < 0 && this.lesson === r.teach) this.lesson = null;
      // Toast's fire reaches a little way ahead
      if (ahead < -0.45 || ahead > (this.ram > 0 ? BREATH : 0.45)) continue;
      r.kinds.forEach((k, i) => {
        if (!k || r.broken[i] || Math.abs(this.off - (i - 1) * LANE) > WIDE) return;
        if (k === 'low' && this.h > LOW) return;
        if (k === 'bar' && this.roll > 0 && this.h < 0.4) return;
        if (this.safe > 0 && !this.ram) return;
        r.broken[i] = true;
        if (this.ram > 0) this.#tell('smash', { row: r, lane: i });
        else this.#knock('hit', { row: r, lane: i });
      });
    }
  }
  /** A hurdle or a fall. Friends and a stout heart take it; otherwise she comes close, and twice is too often. */
  #knock(what, more) {
    this.lesson = null;
    if (this.ward || this.hearts > 0) {
      if (this.ward) this.ward = false;
      else this.hearts--;
      this.safe = 1.2;
      this.#tell('saved', { ...more, by: what });
      return;
    }
    this.knocks++;
    if (this.near > 0) {
      this.state = 'caught';
      this.behind = 0;
      this.#tell('caught', more);
      return;
    }
    this.near = NEAR - 2 * this.ranks.ear;
    this.safe = 1.2;
    this.slow = 0.55;
    this.#tell(what, more);
  }
  #pick() {
    const pull = this.magnet > 0,
      reach = pull ? 9 : 0.95 + 0.55 * this.ranks.hands;
    for (const g of this.left) {
      const ahead = g.d - this.d;
      if (ahead > 9) break;
      if (g.taken || ahead < -1.2) continue;
      if (pull ? ahead < 2.4 : Math.abs(ahead) < 0.8 && Math.abs(g.off - this.off) < reach)
        if (pull || Math.abs(g.h - 0.9 - this.h) < 1.15) {
          g.taken = true;
          this.glints++;
          this.#tell('glint', { glint: g });
        }
    }
  }
  /** It scampers ahead, slower than Bram, and changes lane twice. Being in its lane when he reaches it is catching it. */
  #stray(s, dt) {
    if (s.state === 'waiting') {
      if (this.d < s.d - 6) return;
      s.state = 'running';
      s.d = this.d + 27;
      this.#tell('stray', { stray: s });
    }
    if (s.state !== 'running') return;
    s.d += this.speed * 0.38 * dt;
    const ahead = s.d - this.d;
    if (s.turn < 2 && ahead < (s.turn ? 11 : 19)) {
      const way = s.turns[s.turn++];
      s.lane = s.lane + way < 0 || s.lane + way > 2 ? s.lane - way : s.lane + way;
      s.hop = 0.34;
      this.#tell('strayhop', { stray: s });
    }
    s.hop = Math.max(0, s.hop - dt);
    const to = (s.lane - 1) * LANE;
    s.off += clamp(to - s.off, -8 * dt, 8 * dt);
    if (ahead < 0.9 && Math.abs(s.off - this.off) < 1.35) {
      s.state = 'caught';
      this.caught.push(s.id);
      const gift = giftOf(s.id),
        time = (GIFTS[gift].time ?? 0) + 2 * this.ranks.friends;
      if (gift === 'ward') this.ward = true;
      else this[gift] = time;
      this.#tell('catch', { stray: s, gift });
    } else if (ahead < -1) {
      s.state = 'gone';
      this.#tell('miss', { stray: s });
    }
  }
  /** What the run was worth, as a share of one step of growth */
  get growth() {
    return clamp((this.d - START) / (FINISH - START)) + this.glints / 250;
  }
}
