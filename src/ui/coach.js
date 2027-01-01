// Teaching by doing. The first minute: one short line at a time saying how to walk, look, jump and run. Each goes as soon as the player has done it.
import { G } from '../core/ctx.js';
import { h, glyph, device } from './dom.js';
import { flag, setFlag } from '../data/state.js';

const PATIENCE = 16,
  PAUSE = 1.2,
  NEW_GAME = 600; // seconds: how long a line stays, the gap between two, and how old a game may be
export const LESSONS = [
  { touch: 'Slide your left thumb to walk', keys: 'Walk', action: 'move', done: s => s.walked > 4 },
  { touch: 'Drag on the right to look around', keys: 'Look around', action: 'look', done: s => s.turned > 0.6 },
  { touch: 'Jump, and again in the air', keys: 'Jump, and again in the air', action: 'jump', done: s => s.jumps > 1 },
  { touch: 'Push past the ring to run', keys: 'Dash', action: 'dash', done: s => s.ran > 0.4 },
];

/** Later lessons wait for a moment when the move is of use. near: {calm, winding, crate}, each how far off, or Infinity. */
export const MOMENTS = [
  {
    flag: 't_roll',
    when: n => n.winding < 10,
    text: 'Roll out of the way',
    action: 'pound',
    done: P => P.state === 'roll',
  },
  {
    flag: 't_strike',
    when: n => n.calm < 9,
    text: 'Strike it first for the advantage',
    action: 'attack',
    done: P => P.attacking,
  },
  {
    flag: 't_pound',
    when: n => n.crate < 5,
    text: 'In the air, pound down to smash things',
    action: 'pound',
    done: P => P.state === 'pound',
  },
];
export const momentFor = (near, known) => MOMENTS.find(m => !known(m.flag) && m.when(near)) ?? null;
/** How far off the nearest of each thing is */
export function around(list, at) {
  const near = { calm: Infinity, winding: Infinity, crate: Infinity };
  for (const e of list) {
    if (!e.pos || Math.abs(e.pos.y - at.y) > 3) continue;
    const k =
      e.kind === 'breakable'
        ? 'crate'
        : e.kind !== 'enemy'
          ? null
          : e.state === 'wind'
            ? 'winding'
            : /idle|roam/.test(e.state)
              ? 'calm'
              : null;
    if (k) near[k] = Math.min(near[k], Math.hypot(e.pos.x - at.x, e.pos.z - at.z));
  }
  return near;
}

/** Adds one frame to what the player has done since the line appeared */
export function watch(s, { speed, turn, jumped, running }, dt) {
  s.walked += speed * dt;
  s.turned += Math.abs(turn);
  if (jumped) s.jumps++;
  if (running) s.ran += dt;
  return s;
}
export const fresh = () => ({ walked: 0, turned: 0, jumps: 0, ran: 0, shown: 0 });

export class Coach {
  constructor(ui) {
    this.el = h('div.coach', { role: 'status' });
    ui.root.append(this.el);
    this.at = 0;
    this.rest = 0.6;
    this.seen = fresh();
    this.on = false;
    this.look = 0;
    this.moment = null;
  }
  #show(lesson) {
    const touch = device() === 'touch',
      hand = touch && (lesson.action === 'move' || lesson.action === 'look' || lesson.action === 'dash');
    this.el.innerHTML = `${hand ? '' : glyph(lesson.action)}<b>${touch ? lesson.touch : lesson.keys}</b>`;
    this.el.classList.add('on');
    this.on = true;
    this.seen = fresh();
  }
  #hide() {
    this.el.classList.remove('on');
    this.on = false;
  }
  /** One move at a time, when it is of use, and only until it has been done once */
  #moments(dt) {
    const P = G.player,
      m = this.moment;
    if (m) {
      const done = m.done(P);
      if (done) setFlag(m.flag);
      if (!done && (this.stay -= dt) > 0) return;
      this.moment = null;
      this.look = done ? 2 : 20; // not learned: ask again, but not at once
      this.#hide();
      return;
    }
    if ((this.look -= dt) > 0) return;
    this.look = 0.15;
    if (flag('finished')) return;
    this.moment = momentFor(around(G.zone.entities.list, P.position), flag);
    if (!this.moment) return;
    this.stay = 5;
    this.#show({ ...this.moment, touch: this.moment.text, keys: this.moment.text });
  }
  update(dt) {
    if (G.mode !== 'field' || !G.player?.control || (!this.over && G.zone?.id !== 'overworld')) {
      if (this.on) this.#hide();
      this.moment = null;
      return;
    }
    if (this.over) return this.#moments(dt);
    if (flag('taught') || G.state.playtime > NEW_GAME) {
      this.over = true;
      this.#hide();
      return;
    }
    const P = G.player,
      v = P.body.velocity,
      lesson = LESSONS[this.at],
      s = this.seen;
    if (!this.on) {
      if (G.ui.hud?.goalDue) return; // one thing at a time
      if ((this.rest -= dt) <= 0) this.#show(lesson);
      return;
    }
    watch(
      s,
      {
        speed: Math.hypot(v.x, v.z),
        turn: G.input.look.x,
        jumped: G.input.pressed('jump'),
        running: P.dashing || G.input.held('dash'),
      },
      dt,
    );
    s.shown += dt;
    if (!lesson.done(s) && s.shown < PATIENCE) return;
    this.#hide();
    this.rest = PAUSE;
    if (++this.at === LESSONS.length) {
      this.over = true;
      setFlag('taught');
    }
  }
}
