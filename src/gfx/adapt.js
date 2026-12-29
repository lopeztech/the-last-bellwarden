// OWNER: graphics. Chooses how hard to push the graphics card: a first guess from its name, then small steps by measured frame time.
// Nothing here touches three.js or the page, so tools/check/adapt.mjs can test it against pretend machines.

/** The tier to start on. gpu is the name the browser gives; some browsers hide it, so the core count is the fallback. */
export function guessTier(gpu = '', cores = 8) {
  const s = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(s)) return 'low';
  if (/\barc\b/.test(s)) return 'high';
  if (/intel/.test(s)) return 'light';                                      // HD, UHD and Iris: built into the processor, sharing its memory and heat
  if (/apple gpu/.test(s) || !s) return cores <= 4 ? 'light' : 'high';      // Safari says this on every Mac, old Intel ones included
  if (/mali|adreno|powervr|videocore/.test(s)) return 'light';
  return 'high';
}

export const LADDER = ['low', 'light', 'medium', 'high'], SCALES = [1, .88, .76, .66];
const WINDOW = 1.5, SETTLE = .6, SLOW = 19.5, POOR = 24, BAD = 30, SMOOTH = 17.6;
/** Feed it every frame's length. It lowers the resolution in small steps when frames run long, drops a tier if that is not enough
 *  (only when the player left Graphics on Auto), climbs back when there is room, and undoes steps that turn out not to help. */
export class Pacer {
  constructor(tier = 'high', auto = true) { this.set(tier, auto); }
  set(tier, auto = this.auto) { this.tier = tier; this.auto = auto; this.step = 0; this.wait = 12; this.fresh(); }
  /** a new place: forget what was learnt about what helps, keep the settings that worked */
  fresh() { this.stopped = false; this.trial = null; this.useless = 0; this.good = 0; this.raised = 0; this.pause(); }
  pause() { this.t = 0; this.n = 0; this.skip = SETTLE; }
  get scale() { return SCALES[this.step]; }
  /** sec: length of the last frame. Returns true when tier or scale changed. */
  frame(sec) {
    if (this.stopped) return false; if (sec > .5) { this.pause(); return false; }              // the tab was away, or something loaded
    if (this.skip > 0) { this.skip -= sec; return false; } this.t += Math.min(sec, .12); this.n++; if (this.t < WINDOW) return false;
    const ms = this.t / this.n * 1000; this.t = this.n = 0; const changed = this.#judge(ms); if (changed) this.pause(); return changed;
  }
  #judge(ms) {
    const T = this.trial; this.trial = null; if (T) { if (ms < T.ms * .95) this.useless = 0; else if (T.tier) { this.tier = T.tier; this.step = 0; this.stopped = true; return true; } else this.useless++; }
    if (ms <= SLOW) {
      this.useless = 0; if (this.raised > 0) this.raised--; if (ms > SMOOTH || !this.step) { this.good = 0; return false; }
      if ((this.good += WINDOW) < this.wait) return false; this.good = 0; this.step--; this.raised = 4; return true;
    }
    this.good = 0; if (this.raised > 0) { this.raised = 0; this.wait = Math.min(180, this.wait * 2.5); this.step++; return true; }      // climbed too far: step back and try again much later
    const at = LADDER.indexOf(this.tier), drop = () => { this.trial = { ms, tier: this.tier }; this.useless = 0; this.tier = LADDER[at - 1]; return true; };
    if (this.auto && ms > BAD && at > LADDER.indexOf('light')) return drop();                    // far off: the richer tiers are plainly wrong here, so do not creep
    if (this.useless < 2 && this.step < SCALES.length - 1) { this.trial = { ms }; this.step++; return true; }
    if (this.auto && at > 0 && ms > POOR) return drop();
    if (this.useless >= 2) { this.step = 0; this.stopped = true; return true; } return false;    // resolution is not what holds it back, so do not blur the picture for nothing
  }
}
