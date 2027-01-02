// The rules of the Sky Run: lanes, jumping, rolling, knocks, the dragon behind and the strays ahead. Pure state, no drawing.
import { clamp, damp } from '../../core/ctx.js';
import {
  LANE,
  FINISH,
  START,
  LENGTH,
  GIFTS,
  giftOf,
  offOf,
  pace,
  WARN,
  REACH,
  SWOOP,
  VOLLEY,
  GRAB,
  LUNGE,
  lift,
} from './course.js';
import { COMPANY } from './company.js';

const JUMP = 9.8,
  FALL = 30,
  DIVE = -24, // a swipe down in the air
  ROLL = 0.7,
  SLIDE = 15, // sideways, units a second
  BUFFER = 0.2, // a swipe made this long before it can count still does
  LOW = 0.72, // feet must be this high over a hurdle
  WIDE = 0.95; // how far from the middle of a lane its hurdle still touches
/** How far behind him her nose is: out of sight, and at his heels */
export const BEHIND = { far: 17, near: 3.2, lunge: 3.6 };
const BREATH = 5;
const NEAR = 9, // seconds she stays close after a knock
  MEND = [0, 40, 26, 16]; // seconds without a knock in which a broken shell grows back, for each step of Spare shell
const HEED = 4.6, // a lesson is given this far before what it is about, and the run stands still here until it is done
  HALT = 1.8;
/** What each kind of hurdle teaches */
const TEACHES = {
  wall: 'side',
  low: 'jump',
  bar: 'roll',
  log: 'log',
  blade: 'blade',
  strike: 'strike',
  wave: 'wave',
  reach: 'reach',
  ball: 'ball',
  swoop: 'swoop',
  flame: 'flame',
};
export const FALLS = 2.4; // lightning comes down when he is this near

/** What the player may choose after a run, and what each step of it does */
export const UPGRADES = {
  hands: { name: 'Longer reach', text: 'Toast grabs glints from further away', most: 3 },
  ear: { name: 'Faster getaway', text: 'After a knock, you shake her off sooner', most: 3 },
  heart: { name: 'Spare shell', text: 'Toast takes a knock for you, then his shell mends', most: 3 },
  friends: { name: 'Longer powers', text: 'Creature powers last 2 seconds more', most: 3 },
  eyes: { name: 'Richer glints', text: 'Every glint is worth 10% more', most: 5 },
  nose: { name: 'Easier catches', text: 'Catch creatures from a little further away', most: 3 },
};

export class Dash {
  state = 'ready';
  time = 0;
  d = START;
  lane = 1;
  off = 0; // to the side
  h = 0; // above the road
  vy = 0;
  roll = 0;
  slow = 0;
  near = 0;
  safe = 0;
  mend = 0;
  magnet = 0;
  glints = 0;
  knocks = 0;
  saves = 0; // knocks that Toast or a friend took
  /** @type {string[]} */
  caught = [];
  lesson = null;
  about = null;
  wish = null;
  wishT = 0;
  behind = BEHIND.far;
  before = 0; // how far he had come on the stretches before this one
  passed = false;
  coming = false; // whether she has set out to snatch him, which she does once
  grabbed = false;
  wriggles = 0; // how often he has swung about in her claws
  surge = 0; // seconds she still snaps at his heels
  singed = false; // whether Toast's fire is about to meet her there
  /** Is she carrying him? */
  get held() {
    return this.flying && !!this.flight && this.flight === this.grab;
  }
  did = { jump: 0, roll: 0, smash: 0, reach: 0, gap: 0, fly: 0 }; // for the errands
  news = [];
  /** course from layOut, ranks {upgrade: steps}, learned {side, jump, roll, log}. gift: knocks forgiven on top of those earned. bonds {stray: 0..3}: how good a friend each is. friend: the stray that runs along */
  constructor(course, ranks = {}, learned = {}, gift = 0, bonds = {}, friend = '') {
    const pal = COMPANY[friend] ?? {};
    this.course = course;
    this.grab = course.grab && { ...course.grab }; // it ends sooner for who gets free
    this.flights = this.grab ? [...course.road.flights, this.grab] : course.road.flights;
    this.lunges = [...(course.lunges ?? [])];
    this.learned = learned;
    this.bonds = bonds;
    this.friend = friend;
    this.pal = pal;
    this.rescue = pal.rescue ?? 0;
    this.shell = pal.shell ?? 0;
    this.ward = pal.ward ?? 0;
    this.ram = pal.ram ?? 0;
    this.ranks = { hands: 0, ear: 0, heart: 0, friends: 0, eyes: 0, nose: 0, ...ranks };
    this.hearts = Math.min(1, this.ranks.heart) + gift;
    this.left = course.glints.map(g => ({ ...g, taken: false }));
    this.rows = course.rows.map(r => ({ ...r, kinds: [...r.kinds], broken: [false, false, false], met: false }));
    this.strays = course.strays.map(s => ({ ...s, state: 'waiting', off: (s.lane - 1) * LANE, hop: 0, turn: 0 }));
  }
  get speed() {
    if (this.state !== 'running') return 0;
    if (this.d > LENGTH - 4) return 0;
    const v =
      pace(this.d, this.course.run, this.course.road, this.course.more) *
      (this.slow > 0 ? 0.62 : this.flight ? 0.82 : 1);
    if (!this.lesson) return v;
    return v * 0.3 * clamp((this.about.d - this.d - HALT) * 2);
  }
  get grounded() {
    return this.h <= 0 && this.vy <= 0 && !this.#gap() && !this.flight;
  }
  /** The flight he is on, or about to be lifted into */
  get flight() {
    return this.flights.find(f => this.d > f.a - 0.6 && this.d < f.b);
  }
  #gap(d = this.d) {
    return this.course.gaps.find(g => d > g.a && d < g.b);
  }
  go() {
    if (this.state === 'ready') this.state = 'running';
  }
  /** 'left' | 'right' | 'jump' | 'roll'. Returns whether it was taken at once. */
  act(a) {
    if (this.state !== 'running' || (this.lesson && !this.#heeds(a))) return false;
    const held = this.held;
    if (held) this.#wriggle();
    if (a === 'left' || a === 'right') {
      const to = clamp(this.lane + (a === 'left' ? -1 : 1), 0, 2);
      if (to === this.lane) return held;
      this.lane = to;
      this.#tell('side');
      return true;
    }
    if (held) return true;
    if (a === 'jump' && (this.grounded || (this.h > -0.5 && this.h <= 0 && this.#gap()))) {
      this.vy = JUMP;
      this.h = Math.max(this.h, 0.01);
      this.roll = 0;
      this.#tell('jump');
      return true;
    }
    if (a === 'roll') {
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
  /** Any swipe shakes her. The third gets him free, and then he comes down as soon as there is road under him. */
  #wriggle() {
    this.#tell('wriggle', { n: ++this.wriggles });
    const g = this.grab;
    if (this.wriggles !== GRAB.wriggles) return;
    let b = Math.max(g.a + 16, this.d + 0.75 * this.speed);
    const gap = this.course.gaps.find(q => b > q.a - GRAB.rest * this.speed && b < q.b + 2);
    if (gap) b = gap.b + 2;
    if (b > g.b - 3) return;
    this.loose = { a: this.d, b, h: this.h };
    g.b = b;
    // the glints that hang in the air sink with him
    for (const q of this.left) if (q.h > 1.5 && q.d > this.d && q.d < this.course.grab.b) q.h = this.#sink(q.d) + 0.9;
  }
  #sink(d) {
    const { a, b, h } = this.loose,
      k = clamp((d - a) / (b - a));
    return h * (1 - k * k * (3 - 2 * k));
  }
  /** She catches up with him for a moment, and snaps */
  #lunge() {
    if (this.near > 0 || this.held) return;
    this.surge = LUNGE.time;
    this.singed = this.ram > 0;
    this.#tell('lunge');
  }
  /** During a lesson only what it asks for counts. Returns whether that was it. */
  #heeds(a) {
    const r = this.about,
      to = this.lane + (a === 'left' ? -1 : a === 'right' ? 1 : 0);
    if (this.lesson !== 'side') {
      if (this.lesson === 'wave' && a === 'jump') {
        this.lesson = null;
        return true;
      }
      const step = to !== this.lane && to >= 0 && to < 3,
        also =
          (this.lesson === 'swoop' && a === 'roll') ||
          (this.lesson === 'log' && (step || a === 'jump')) ||
          (['blade', 'strike', 'reach', 'ball', 'flame'].includes(this.lesson) && step) ||
          (this.lesson === 'flame' && a === 'jump');
      if (a !== this.lesson && !also) return false;
    } else if (to === this.lane || to < 0 || to > 2) return false;
    else if (r.kinds[to] === 'wall') return Math.abs(r.lane - to) < Math.abs(r.lane - this.lane); // one lane nearer to the way through
    this.lesson = null;
    return true;
  }
  /** Lightning, or her claws, take aim at the lane he is in, and later in a run at one more, and always leaves the lane beside him free */
  #mark(r, ahead) {
    const claws = r.mark === 'reach',
      kind = claws ? 'reach' : r.mark === 'flame' ? 'flame' : 'strike';
    if (!r.aimed) {
      if (claws && ahead > this.speed * REACH.warn) return;
      // she does not reach into fire
      if (claws && (this.ram > 0 || this.lesson)) {
        r.aimed = r.struck = r.mark = null;
        if (this.ram > 0) this.#lunge();
        return;
      }
      r.aimed = true;
      const me = this.lane;
      r.lane = me === 1 ? 1 + r.way : 1;
      r.kinds.forEach((_, i) => {
        if (i === me || (r.mark === 'two' && i !== r.lane)) r.kinds[i] = kind;
      });
      this.#tell('mark', { row: r });
    }
    if (!r.struck && ahead < (claws ? 0.6 : FALLS)) {
      r.struck = true;
      this.#tell(kind, { row: r });
    }
  }
  /** She dives at the whole road. Once he is down he stays down until she is past, so going down early is never wrong. */
  #swoop(r, ahead) {
    if (!r.aimed) {
      if (ahead > this.speed * SWOOP.warn) return;
      // not into fire, and not while she is at his heels
      if (this.ram > 0 || this.near > 0 || this.lesson) {
        r.mark = null;
        if (this.ram > 0) this.#lunge();
        return;
      }
      r.aimed = true;
      r.kinds.fill('swoop');
      this.#tell('mark', { row: r });
    }
    if (ahead > -r.len - 0.45 && this.roll > 0) this.roll = Math.max(this.roll, 0.15);
  }
  /** Stops for whoever has yet to learn what the row ahead needs, and is not already doing it */
  #teach(r, ahead) {
    const what = TEACHES[r.kinds[this.lane]];
    if (this.lesson || !what || this.learned[what] || ahead < HALT - 0.1 || ahead > HEED) return;
    if (!this.grounded || this.roll > 0 || this.safe > 0 || this.ram > 0) return;
    this.lesson = what;
    this.about = r;
    this.#tell('lesson', { act: what, to: what === 'side' ? Math.sign(r.lane - this.lane) : 0 });
  }
  #tell(what, more) {
    if (what in this.did && what !== 'reach') this.did[what]++;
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
    for (const k of ['near', 'safe', 'slow', 'surge', 'roll', 'wishT']) this[k] = Math.max(0, this[k] - dt);
    // what a creature does for him is not used up while she has him
    if (!this.held) for (const k of ['magnet', 'ram']) this[k] = Math.max(0, this[k] - dt);
    this.d += this.speed * dt;
    const to = (this.lane - 1) * LANE,
      most = SLIDE * dt;
    this.off += clamp(to - this.off, -most, most);
    this.#air(dt);
    if (this.wish && this.wishT > 0 && this.grounded) {
      const w = this.wish;
      this.wish = null;
      this.act(w);
    }
    const close = this.near > 0 || this.surge > 0;
    this.behind = damp(
      this.behind,
      this.near > 0 ? BEHIND.near : close ? BEHIND.lunge + (this.course.road.home ? 1.9 : 0) : BEHIND.far,
      close ? 3.4 : 0.9,
      dt,
    );
    // one shell at a time: two knocks close together are always dangerous
    if (this.ranks.heart && !this.hearts && this.near <= 0 && (this.mend += dt) >= MEND[this.ranks.heart]) {
      this.hearts = 1;
      this.#tell('mended');
    }
    if (this.shell && this.d > FINISH / 2) {
      this.shell = 0;
      this.hearts++;
      this.#tell('mended');
    }
    const { big } = this.course;
    if (
      big &&
      !this.big &&
      !this.held &&
      this.d > big.d - 34 &&
      !this.rows.some(r => r.mark === 'swoop' && r.aimed && !r.met)
    ) {
      this.big = true;
      this.#tell('big', { say: big.say });
    }
    if (this.d > this.lunges[0]) {
      this.lunges.shift();
      this.#lunge();
    }
    // by now she is near enough to be seen
    if (this.singed && this.surge < LUNGE.time - 0.7) {
      this.singed = false;
      this.#tell('singed');
    }
    const { grab } = this;
    if (grab && !this.coming && this.d > grab.a - this.speed * GRAB.warn) {
      this.coming = this.grabbed = true;
      this.#tell('snatch', { a: grab.a, b: grab.b });
    }
    // she needs a moment to get ahead of him and turn round
    const duel = this.rows.find(r => r.first && !r.called);
    if (duel && duel.d - this.d < WARN + this.speed * VOLLEY.comes) {
      duel.called = true;
      this.#tell('volley', { rows: this.#volley(duel) });
    }
    this.#rows();
    if (this.state !== 'running') return;
    this.#pick();
    for (const s of this.strays) this.#stray(s, dt);
    if (this.d >= FINISH && this.course.kind === 'long') {
      if (!this.passed) this.#tell('through');
      this.passed = true;
    } else if (this.d >= FINISH) {
      this.state = 'done';
      this.#tell('done');
    }
  }
  #air(dt) {
    const f = this.flight;
    if (f) {
      if (!this.flying) this.#tell(f === this.grab ? 'grab' : 'fly');
      this.flying = true;
      this.h = this.loose && f === this.grab ? this.#sink(this.d) : lift(f, this.d);
      this.vy = this.roll = 0;
      return;
    }
    if (this.flying) {
      this.flying = false;
      this.h = 0;
      this.#tell('land');
      if (this.grabbed) {
        // who did not wriggle enough is set down with her right behind him
        const free = this.wriggles >= GRAB.wriggles;
        this.grabbed = false;
        if (!free) this.near = Math.max(this.near, 2.5);
        this.#tell('dropped', { free });
      }
    }
    const gap = this.#gap();
    if (this.over && !gap) this.did.gap++;
    this.over = gap;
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
      this.over = null;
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
  /** Every row of the volley that this row belongs to */
  #volley(row) {
    const i = this.rows.indexOf(row),
      a = this.rows.findLastIndex((r, j) => j <= i && r.first),
      z = this.rows.findIndex((r, j) => j >= i && r.last);
    return this.rows.slice(a, z + 1);
  }
  #rows() {
    for (const r of this.rows) {
      const ahead = r.d - this.d;
      if (ahead > WARN + 8) break;
      if (r.mark === 'swoop') this.#swoop(r, ahead);
      if (ahead > WARN) continue;
      if (r.mark && r.mark !== 'swoop') this.#mark(r, ahead);
      this.#teach(r, ahead);
      if (ahead < -0.45 - (r.len ?? 0) && !r.met) {
        r.met = true;
        if (r.mark === 'reach' && !r.broken.some(Boolean)) {
          this.did.reach++;
          this.magnet = Math.max(this.magnet, this.pal.claws ?? 0);
        }
        if (r.mark === 'swoop' && !r.broken.some(Boolean)) this.#tell('under');
        if (r.last && !this.#volley(r).some(q => q.broken.some(Boolean))) this.#tell('dodged');
        // getting past unhurt is what shows that it is understood
        const what =
          TEACHES[r.kinds[this.lane]] ??
          (r.kinds.includes('log')
            ? 'log'
            : r.kinds.includes('blade')
              ? 'blade'
              : r.kinds.includes('ball')
                ? 'ball'
                : r.mark
                  ? ['reach', 'flame'].includes(r.mark)
                    ? r.mark
                    : 'strike'
                  : r.kinds.includes('wall') && 'side');
        if (what && this.safe <= 0 && !r.broken.some(Boolean)) this.learned[what] = true;
      }
      // Toast's fire reaches a little way ahead
      if (ahead < -0.45 - (r.len ?? 0) || ahead > (this.ram > 0 ? BREATH : 0.45)) continue;
      r.kinds.forEach((k, i) => {
        if (!k || r.broken[i] || Math.abs(this.off - offOf(r, i, ahead)) > WIDE) return;
        if (['low', 'log', 'wave', 'flame'].includes(k) && this.h > LOW) return;
        if (['bar', 'swoop'].includes(k) && this.roll > 0 && this.h < 0.4) return;
        if (['reach', 'swoop'].includes(k) && this.ram > 0) return;
        if (this.safe > 0 && !this.ram) return;
        r.broken[i] = true;
        if (this.ram > 0 || k === this.pal.breaks) this.#tell('smash', { row: r, lane: i });
        else this.#knock('hit', { row: r, lane: i });
      });
    }
  }
  /** A hurdle or a fall. Friends and a stout heart take it; otherwise she comes close, and twice is too often. */
  #knock(what, more) {
    this.lesson = null;
    if (this.ward || this.hearts > 0) {
      this.mend = 0;
      if (this.ward) this.ward--;
      else this.hearts--;
      this.saves++;
      this.safe = 1.2;
      this.#tell('saved', { ...more, by: what });
      return;
    }
    this.knocks++;
    this.mend = 0;
    if (this.pal.angry) this.ram = Math.max(this.ram, this.pal.angry);
    if (this.near > 0 && this.rescue) {
      this.rescue--;
      this.near = 0;
      this.safe = 1.6;
      this.#tell('rescue', more);
      return;
    }
    if (this.near > 0) {
      this.state = 'caught';
      this.behind = 0;
      this.#tell('caught', more);
      return;
    }
    this.near = Math.max(2, NEAR - 1.3 * this.ranks.ear + (this.pal.close ?? 0));
    this.safe = 1.2;
    this.slow = 0.55;
    this.#tell(what, more);
  }
  #pick() {
    const pull = this.magnet > 0,
      reach = pull ? 9 : 0.95 + 0.55 * this.ranks.hands + (this.pal.reach ?? 0);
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
  /** It scampers ahead, slower than Leo, and changes lane twice. Being in its lane when he reaches it is catching it. */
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
    if (ahead < 0.9 && Math.abs(s.off - this.off) < 1.35 + 0.35 * this.ranks.nose) {
      s.state = 'caught';
      this.caught.push(s.id);
      const gift = giftOf(s.id),
        // a friend tries harder: a second and a half more for each step past the first, or a second knock
        bond = Math.max(0, (this.bonds[s.id] ?? 0) - 1),
        time = (GIFTS[gift].time ?? 0) + 2 * this.ranks.friends + 1.5 * bond + (this.pal.tricks ?? 0);
      if (gift === 'ward') this.ward = bond > 1 ? 2 : 1;
      else this[gift] = time;
      this.#tell('catch', { stray: s, gift });
    } else if (ahead < -1) {
      s.state = 'gone';
      this.#tell('miss', { stray: s });
    }
  }
  /** Goes on from another stretch of the same run, already running */
  follow(last) {
    for (const k of [
      'near',
      'hearts',
      'mend',
      'ward',
      'magnet',
      'ram',
      'glints',
      'knocks',
      'saves',
      'lane',
      'behind',
      'time',
      'rescue',
      'shell',
      'did',
    ])
      this[k] = last[k];
    this.off = (this.lane - 1) * LANE;
    this.caught = [...last.caught];
    this.before = last.before + FINISH - START;
    this.go();
    return this;
  }
  /** How far he has come in all */
  get total() {
    return this.before + clamp(this.d, START, FINISH) - START;
  }
  /** How many glints there are to collect. The extra ones on a braver way are not counted, so they can make up for some that were missed. */
  get there() {
    return this.left.filter(g => !g.bonus).length;
  }
  get share() {
    return Math.min(1, this.glints / Math.max(1, this.there));
  }
  /** What its glints count for once the run is over */
  get worth() {
    const each = (1 + 0.1 * this.ranks.eyes) * (this.course.more?.glints ?? 1) * (this.pal.glints ?? 1);
    return (
      Math.floor(this.glints * each + 1e-6) +
      this.caught.length * (this.pal.catch ?? 0) +
      this.did.gap * (this.pal.leap ?? 0)
    );
  }
  /** What the run was worth, as a share of one step of growth */
  get growth() {
    return this.total / (FINISH - START) + this.glints / 290;
  }
}
