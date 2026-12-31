// The first minute: one short line at a time saying how to walk, look, jump and run. Each goes as soon as the player has done it.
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
    this.rest = 4;
    this.seen = fresh();
    this.on = false;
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
  update(dt) {
    if (this.over) return;
    if (G.mode !== 'field' || !G.player?.control || G.zone?.id !== 'overworld') {
      if (this.on) this.#hide();
      return;
    }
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
