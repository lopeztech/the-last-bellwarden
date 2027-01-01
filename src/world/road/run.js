// The rules of one run down the Tolling Road: clock, checkpoints, falls, crates and what counts as a best. Pure state, no drawing.
import { START, FINISH, WAKE, CHECKPOINTS, CRATES, medalFor } from './course.js';

export class Run {
  constructor() {
    this.reset();
  }
  reset() {
    Object.assign(this, { state: 'ready', time: 0, falls: 0, crates: 0, checkpoint: 0, awake: false });
  }
  /** Call every frame with the runner's distance along the road. Returns what just happened. */
  update(dt, d) {
    const news = [];
    if (this.state === 'ready' && d > START) {
      this.state = 'running';
      news.push('start');
    }
    if (this.state !== 'running') return news;
    this.time += dt;
    const next = this.checkpoint + 1;
    if (next < CHECKPOINTS.length && d >= CHECKPOINTS[next]) {
      this.checkpoint = next;
      news.push('checkpoint');
    }
    if (!this.awake && d >= WAKE) {
      this.awake = true;
      this.checkpoint = CHECKPOINTS.findIndex(c => c >= WAKE);
      news.push('wake');
    } // from here on nobody is sent back past the bell
    if (d >= FINISH) {
      this.state = 'done';
      news.push('finish');
    }
    return news;
  }
  /** Where a fallen runner comes back, and where the bell waits for them (null while it still sleeps) */
  fall() {
    this.falls++;
    const at = CHECKPOINTS[this.checkpoint];
    return { at, bell: this.awake ? at - 15 : null };
  }
  result() {
    return {
      time: Math.round(this.time * 10) / 10,
      falls: this.falls,
      crates: this.crates,
      of: CRATES.length,
      medal: medalFor(this.time),
    };
  }
}

const RANK = { finished: 0, bronze: 1, silver: 2, gold: 3 };
/** Folds a finished run into the record kept in the save. Returns the new record and which firsts it earned. */
export function record(old, r) {
  const first = !old,
    was = old ?? { time: Infinity, medal: 'finished', crates: 0, runs: 0 };
  const best = {
    time: Math.min(was.time, r.time),
    medal: RANK[r.medal] > RANK[was.medal] ? r.medal : was.medal,
    crates: Math.max(was.crates, r.crates),
    runs: was.runs + 1,
  };
  const firsts = [
    first && 'finish',
    best.medal === 'gold' && was.medal !== 'gold' && 'gold',
    best.crates >= r.of && was.crates < r.of && 'crates',
  ].filter(Boolean);
  return { best, firsts, faster: r.time < was.time };
}

/** How fast the bell rolls, given how far ahead the runner is. It closes on a leader and never quite forgives a stop.
 *  In a surge it outruns a run (7.5) but only just a dash (10.5). */
export const bellSpeed = (lead, surge = false) =>
  surge ? Math.min(11.6, 9.4 + lead * 0.25) : Math.min(9.6, Math.max(5.9, 4.9 + lead * 0.3));
export const clock = s =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;
