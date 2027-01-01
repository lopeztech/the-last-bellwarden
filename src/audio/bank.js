// Renders instruments and effects once, off the main thread when the page allows it, and keeps them as AudioBuffers.
import { G } from '../core/ctx.js';
import * as DSP from './dsp.js';
import * as FX from './sfxdefs.js';

const strip = s => s.replace(/^import .*$/gm, '').replace(/^export /gm, '');
export class Bank {
  constructor() {
    this.bufs = new Map();
    this.waiting = new Map();
    this.queue = [];
    this.busy = null;
    this.worker = null;
    this.mode = 'starting';
    this.lean = (globalThis.navigator?.hardwareConcurrency ?? 8) <= 4;
    this.rest = 0;
    this.stats = { jobs: 0, ms: 0, bytes: 0 };
    this.#start();
  }
  async #start() {
    try {
      if (typeof Worker === 'undefined' || typeof Blob === 'undefined') throw 0;
      const [a, b] = await Promise.all(
        ['./dsp.js', './sfxdefs.js'].map(async f => {
          const r = await fetch(new URL(f, import.meta.url));
          if (!r.ok) throw 0;
          return r.text();
        }),
      );
      // the two files share a scope here; names declared in both would clash, so sfxdefs gets its own block
      const src = `${strip(a)}\nconst __fx=(()=>{${strip(b)}\nreturn {renderSfx};})();\nonmessage=e=>{const j=e.data,t=performance.now();let o=null;try{o=j.k==='note'?renderNote(j.id,j.key):j.k==='sfx'?__fx.renderSfx(j.id,j.key):j.k==='ir'?renderImpulse(j.o):{};}catch(x){o={err:String(x)};}o.n=j.n;o.ms=performance.now()-t;postMessage(o,(o.ch||[]).map(c=>c.buffer));};`;
      const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      await new Promise((ok, no) => {
        const t = setTimeout(no, 5000);
        w.onerror = e => {
          e.preventDefault?.();
          clearTimeout(t);
          no();
        };
        w.onmessage = () => {
          clearTimeout(t);
          ok();
        };
        w.postMessage({ k: 'ping' });
      });
      w.onmessage = e => this.#done(e.data);
      w.onerror = () => {
        this.worker = null;
        this.mode = 'main';
        const j = this.busy;
        this.busy = null;
        if (j) this.queue.unshift(j);
        this.#pump();
      };
      this.worker = w;
      this.mode = 'worker';
    } catch {
      this.mode = 'main';
    }
    this.#pump();
  }
  /** Ask for a buffer. kind note|sfx|ir. urgent jumps the queue */
  want(k, id, key, { urgent = false, o } = /** @type {any} */ ({})) {
    const n = `${k}:${id}:${key}`;
    if (this.bufs.has(n)) return Promise.resolve(this.bufs.get(n));
    let w = this.waiting.get(n);
    if (!w) {
      let ok;
      const p = new Promise(r => (ok = r));
      w = { p, ok };
      this.waiting.set(n, w);
      this.queue[urgent ? 'unshift' : 'push']({ k, id, key, n, o, now: urgent });
      this.#pump();
    } else if (urgent) {
      const i = this.queue.findIndex(j => j.n === n);
      if (i >= 0) {
        const j = this.queue.splice(i, 1)[0];
        j.now = true;
        this.queue.unshift(j);
        this.#pump();
      }
    }
    return w.p;
  }
  /** Let go of every note not in this set of names. They are made again when a score asks. */
  keepNotes(names) {
    for (const [n, v] of this.bufs) {
      if (!n.startsWith('note:') || names.has(n)) continue;
      this.bufs.delete(n);
      if (v) this.stats.bytes -= v.b.length * v.b.numberOfChannels * 4;
    }
  }
  get(k, id, key) {
    return this.bufs.get(`${k}:${id}:${key}`);
  }
  #pump() {
    if (this.busy || this.mode === 'starting' || !this.queue.length) return;
    const left = this.rest - performance.now();
    if (left > 0 && !this.queue[0].now) {
      clearTimeout(this.restT);
      this.restT = setTimeout(() => this.#pump(), left);
      return;
    }
    const j = (this.busy = this.queue.shift());
    if (this.worker) this.worker.postMessage(j);
    else
      setTimeout(() => {
        const t = performance.now();
        /** @type {any} */
        let o;
        try {
          o =
            j.k === 'note'
              ? DSP.renderNote(j.id, j.key)
              : j.k === 'sfx'
                ? FX.renderSfx(j.id, j.key)
                : DSP.renderImpulse(j.o);
        } catch (e) {
          o = { err: String(e) };
        }
        o.n = j.n;
        o.ms = performance.now() - t;
        this.#done(o);
      }, 30);
  }
  #done(o) {
    const w = this.waiting.get(o.n);
    this.busy = null;
    this.waiting.delete(o.n);
    this.stats.jobs++;
    this.stats.ms += o.ms || 0;
    if (this.lean && G.mode !== 'boot' && G.mode !== 'title')
      this.rest = performance.now() + Math.min(600, (o.ms || 0) * 4); // with few cores, leave most of the time to the game
    if (o.err) console.warn('audio: could not make', o.n, o.err);
    let v = null;
    if (o.ch)
      try {
        const b = new AudioBuffer({ numberOfChannels: o.ch.length, length: o.ch[0].length, sampleRate: o.sr });
        o.ch.forEach((c, i) => b.copyToChannel(c, i));
        v = { b, loop: o.loop };
        this.stats.bytes += b.length * b.numberOfChannels * 4;
      } catch {
        /* no WebAudio here: stay silent */
      }
    if (v) this.bufs.set(o.n, v);
    w?.ok(v);
    this.#pump();
  }
}
