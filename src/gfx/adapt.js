// OWNER: graphics. Chooses how hard to push the graphics card: a first guess from its name, then small steps by measured frame time.
// Nothing here touches three.js or the page, so tools/check/adapt.mjs can test it against pretend machines.

/** The tier to start on. gpu is the name the browser gives; some browsers hide it, so the core count is the fallback. */
export function guessTier(gpu = '', cores = 8, phone = false) {
  const s = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(s)) return 'low';
  if (phone) return 'light'; // fast chips, but little memory: a phone stops a page that takes too much
  if (/\barc\b/.test(s)) return 'high';
  if (/intel/.test(s)) return 'light'; // HD, UHD and Iris: built into the processor, sharing its memory and heat
  if (/apple gpu/.test(s) || !s) return cores <= 4 ? 'light' : 'high'; // Safari says this on every Mac, old Intel ones included
  if (/mali|adreno|powervr|videocore/.test(s)) return 'light';
  return 'high';
}

/** Built-in Intel graphics rarely keep a full 60. Those start at a steady 30, which looks far smoother than a rate that jumps between 30 and 60. */
export const holdFirst = (gpu = '', cores = 8) => {
  const s = gpu.toLowerCase();
  return (/intel/.test(s) && !/\barc\b/.test(s)) || ((/apple gpu/.test(s) || !s) && cores <= 4);
};

export const LADDER = ['low', 'light', 'medium', 'high'],
  SCALES = [1, 0.88, 0.76, 0.66];
const WINDOW = 1.5,
  SETTLE = 0.6,
  SLOW = 19.5,
  BAD = 30,
  SMOOTH = 17.6;
const LATE = 36,
  TRY = 25;
/** Feed it every frame's length. It aims for 60 frames a second by lowering the resolution in small steps, then the tier (only when the player left
 *  Graphics on Auto). If 60 stays out of reach it holds a steady 30 (held), and the loop in main.js draws every second screen refresh.
 *  While held it only acts on frames that miss 30, and now and then it tests whether 60 has become possible. */
export class Pacer {
  saver = false;
  constructor(tier = 'high', auto = true, held = false) {
    this.set(tier, auto, held);
  }
  set(tier, auto = this.auto, held = false) {
    this.tier = tier;
    this.auto = auto;
    this.held = held || !!this.saver;
    this.step = 0;
    this.wait = 12;
    this.retry = TRY;
    this.heldFor = 0;
    this.probe = false;
    this.fresh();
  }
  /** a new place: forget what was learnt about what helps, keep the settings that worked */
  fresh() {
    if (this.probe) {
      this.probe = false;
      this.held = true;
    }
    this.stopped = false;
    this.trial = null;
    this.useless = 0;
    this.good = 0;
    this.raised = 0;
    this.pause();
  }
  pause() {
    this.t = 0;
    this.n = 0;
    this.skip = SETTLE;
  }
  get scale() {
    return SCALES[this.step];
  }
  /** sec: length of the last frame. still: this is no moment to try for more, because every change costs a hitch. Returns true when tier or scale changed. */
  frame(sec, still = false) {
    this.still = still;
    if (this.stopped) return false;
    if (sec > 0.5) {
      this.pause();
      return false;
    } // the tab was away, or something loaded
    if (this.skip > 0) {
      this.skip -= sec;
      return false;
    }
    this.t += Math.min(sec, 0.12);
    this.n++;
    if (this.t < WINDOW) return false;
    const ms = (this.t / this.n) * 1000;
    this.t = this.n = 0;
    const changed = this.held ? this.#keep(ms) : this.#judge(ms);
    if (changed) this.pause();
    return changed;
  }
  /** settle for a steady 30, at the resolution that worked best */
  #hold(step = this.step) {
    const moved = step !== this.step;
    this.step = step;
    this.held = true;
    this.heldFor = 0;
    this.trial = null;
    this.useless = 0;
    this.good = 0;
    this.raised = 0;
    this.pause();
    return moved;
  }
  #drop(ms) {
    this.trial = { ms, tier: this.tier };
    this.useless = 0;
    this.tier = LADDER[LADDER.indexOf(this.tier) - 1];
    return true;
  }
  #keep(ms) {
    const T = this.trial;
    this.trial = null;
    if (T && ms > T.ms * 0.95) {
      if (T.tier) {
        this.tier = T.tier;
        this.step = 0;
        this.stopped = true;
        return true;
      }
      this.useless++;
    } else if (T) this.useless = 0;
    if (ms > LATE) {
      this.heldFor = 0;
      if (this.useless < 2 && this.step < SCALES.length - 1) {
        this.trial = { ms };
        this.step++;
        return true;
      }
      if (this.auto && LADDER.indexOf(this.tier) > 0) return this.#drop(ms);
      if (this.useless >= 2) {
        this.stopped = true;
        if (this.step) {
          this.step = 0;
          return true;
        }
      }
      return false;
    }
    this.useless = 0;
    if (this.saver) return false;
    if ((this.heldFor += WINDOW) >= this.retry && !this.still) {
      this.held = false;
      this.probe = true;
      this.pause();
    }
    return false;
  }
  #judge(ms) {
    if (this.probe) {
      this.probe = false;
      if (ms > SLOW) {
        this.retry = Math.min(900, this.retry * 3);
        return this.#hold();
      }
    }
    const T = this.trial;
    this.trial = null;
    if (T) {
      if (ms < T.ms * 0.95) this.useless = 0;
      else if (T.tier) {
        this.tier = T.tier;
        return this.#hold(0) || true;
      } else this.useless++;
    }
    if (ms <= SLOW) {
      this.useless = 0;
      if (this.raised > 0) this.raised--;
      if (ms > SMOOTH || !this.step) {
        this.good = 0;
        return false;
      }
      if ((this.good += WINDOW) < this.wait || this.still) return false;
      this.good = 0;
      this.step--;
      this.raised = 4;
      return true;
    }
    this.good = 0;
    if (this.raised > 0) {
      this.raised = 0;
      this.wait = Math.min(180, this.wait * 2.5);
      this.step++;
      return true;
    } // climbed too far: step back and try again much later
    if (this.auto && ms > BAD && LADDER.indexOf(this.tier) > LADDER.indexOf('light')) return this.#drop(ms); // far off: the richer tiers are plainly wrong here, so do not creep
    if (this.useless < 2 && this.step < SCALES.length - 1) {
      this.trial = { ms };
      this.step++;
      return true;
    }
    return this.#hold(this.useless >= 2 ? 0 : this.step); // if resolution is not what holds it back, do not blur the picture for nothing
  }
}
