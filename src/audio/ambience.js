// Quiet beds and scattered little sounds for wherever the player is.
import { SPOTS } from './sfxdefs.js';
// place -> beds [id, level] and spots [id, min gap s, max gap s, level]
const PLACES = {
  title: { beds: [['wind', 0.7]], spots: [['chimes', 14, 30, 0.5]] },
  village: {
    beds: [
      ['wind', 0.4],
      ['leaves', 0.7],
      ['murmur', 0.8],
    ],
    spots: [
      ['bird_a', 4, 12, 0.9],
      ['bird_b', 6, 16, 0.8],
      ['hammer', 14, 34, 0.7],
      ['hen', 12, 30, 0.7],
      ['chimes', 20, 45, 0.5],
    ],
  },
  meadow: {
    beds: [
      ['wind', 0.7],
      ['leaves', 1],
    ],
    spots: [
      ['bird_a', 3, 9, 1],
      ['bird_b', 4, 12, 1],
      ['bird_c', 9, 24, 0.9],
    ],
  },
  skystair: {
    beds: [['highwind', 1]],
    spots: [
      ['bird_c', 10, 26, 0.7],
      ['chimes', 12, 30, 0.8],
    ],
  },
  dungeon: {
    beds: [['cavern', 1]],
    spots: [
      ['drip', 1.5, 6, 1],
      ['pebbles', 12, 30, 0.9],
      ['groan', 22, 50, 0.8],
    ],
  },
  // the roads of the Sky Run that are not under an open, friendly sky
  nightstorm: {
    beds: [
      ['rain', 1],
      ['highwind', 0.8],
    ],
    spots: [['thunder', 11, 26, 0.5]],
  },
  firesea: {
    beds: [
      ['blaze', 1],
      ['highwind', 0.35],
    ],
    spots: [
      ['groan', 14, 32, 0.7],
      ['pebbles', 8, 22, 0.6],
    ],
  },
  boss: {
    beds: [
      ['murk', 1],
      ['cavern', 0.5],
    ],
    spots: [['thunder', 9, 24, 1]],
  },
};
const ALSO = {
  crypt_warm: 'dungeon',
  vault: 'dungeon',
  battle_meadow: 'meadow',
  battle_sky: 'skystair',
  battle_undercroft: 'dungeon',
  battle_boss: 'boss',
  ending: 'meadow',
};
export class Ambience {
  /** @type {any} */
  ctx;
  /** @type {any} */
  bank;
  /** @type {any} */
  out;
  /** @type {any} */
  wet;
  constructor(ctx, bank, out, wet) {
    Object.assign(this, { ctx, bank, out, wet });
    this.place = null;
    this.live = [];
    this.next = [];
  }
  set(name) {
    const p = PLACES[name] ? name : (ALSO[name] ?? null);
    if (p === this.place) return;
    this.place = p;
    const t = this.ctx.currentTime;
    for (const b of this.live) {
      b.dead = true;
      b.g?.gain.setTargetAtTime(0, t, 0.8);
      b.src?.stop(t + 5);
    }
    this.live = [];
    this.next = [];
    if (!p) return;
    for (const [id, lv] of PLACES[p].beds) {
      const b = { dead: false };
      this.live.push(b);
      this.bank.want('sfx', id, 0).then(s => {
        if (!s || b.dead) return;
        const c = this.ctx,
          src = (b.src = c.createBufferSource()),
          g = (b.g = c.createGain());
        src.buffer = s.b;
        src.loop = true;
        g.gain.value = 0;
        g.gain.setTargetAtTime(lv, c.currentTime, 1.2);
        src.connect(g);
        g.connect(this.out);
        src.start(0, Math.random() * s.b.duration);
        src.onended = () => g.disconnect();
      });
    }
    for (const s of PLACES[p].spots) {
      this.next.push({ s, t: t + s[1] * 0.4 + Math.random() * s[2] * 0.5 });
      for (let v = 0; v < SPOTS[s[0]].vars; v++) this.bank.want('sfx', s[0], v);
    }
  }
  update() {
    const c = this.ctx,
      t = c.currentTime;
    for (const n of this.next) {
      if (t < n.t) continue;
      const [id, a, b, lv] = n.s;
      n.t = t + a + Math.random() * (b - a);
      const s = this.bank.get('sfx', id, Math.floor(Math.random() * SPOTS[id].vars));
      if (!s) continue;
      const src = c.createBufferSource(),
        g = c.createGain(),
        p = c.createStereoPanner(),
        w = c.createGain();
      src.buffer = s.b;
      src.playbackRate.value = 0.93 + Math.random() * 0.14;
      g.gain.value = lv * (0.45 + Math.random() * 0.55);
      p.pan.value = Math.random() * 1.5 - 0.75;
      w.gain.value = 0.35;
      src.connect(g);
      g.connect(p);
      p.connect(this.out);
      p.connect(w);
      w.connect(this.wet);
      src.start();
      src.onended = () => {
        p.disconnect();
        w.disconnect();
      };
    }
  }
}
export const isPlace = n => !!(PLACES[n] || ALSO[n]);
export const isCave = n => /dungeon|crypt|undercroft|boss|vault/.test(n ?? '');
