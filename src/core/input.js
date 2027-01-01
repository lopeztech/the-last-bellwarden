// Actions, not keys. held(a), pressed(a) (true for one frame), move {x,y} in -1..1, look {x,y} radians this frame.
import { G } from './ctx.js';
const KEYS = {
  Space: 'jump',
  KeyJ: 'attack',
  KeyE: 'interact',
  KeyF: 'interact',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyC: 'pound',
  ControlLeft: 'pound',
  KeyQ: 'lock',
  Tab: 'menu',
  KeyM: 'menu',
  Escape: 'cancel',
  Backspace: 'cancel',
  KeyX: 'cancel',
  Enter: 'confirm',
  Comma: 'turnLeft',
  Period: 'turnRight',
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
};
const PAD = {
  0: ['jump', 'confirm'],
  1: ['pound', 'cancel'],
  2: ['attack'],
  3: ['interact'],
  4: ['prev'],
  5: ['next', 'dash'],
  7: ['dash'],
  9: ['menu'],
  10: ['dash'],
  11: ['lock'],
  12: ['up'],
  13: ['down'],
  14: ['left'],
  15: ['right'],
};
export class Input {
  /** @type {any} */
  lastTouch;
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.hit = new Set();
    this.queue = [];
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.acc = { x: 0, y: 0 };
    this.wheel = 0;
    this._w = 0;
    this.pad = new Set();
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
    this.touch = { move: null, look: null };
    this.virtual = new Set();
    this.sens = 1;
    this.invertY = false;
    this.dragging = false;
    addEventListener('keydown', e => {
      if (e.code === 'Digit0' && !e.repeat && !(e.target instanceof HTMLInputElement))
        G.ui?.setSetting('meter', !G.state.settings.meter);
      const a = KEYS[e.code];
      if (!a) return;
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
      this.device = 'keyboard';
      if (!e.repeat) this.press(a, e.code);
      if (e.code === 'Space') this.press('confirm', e.code, e.repeat);
      if (e.code === 'KeyE' && !e.repeat) this.press('confirm', e.code);
    });
    addEventListener('keyup', e => {
      const a = KEYS[e.code];
      if (a) this.release(a, e.code);
      if (e.code === 'Space' || e.code === 'KeyE') this.release('confirm', e.code);
    });
    addEventListener('blur', () => this.letGo());
    canvas.addEventListener('mousedown', e => {
      if (this.tapped) return;
      canvas.focus();
      this.device = 'keyboard';
      if (G.mode === 'field') {
        if (e.button === 0) {
          if (document.pointerLockElement === canvas) this.press('attack', 'm0');
          else this.lockPointer();
        }
        if (e.button === 2) this.press('lock', 'm2');
      }
      this.dragging = true;
    });
    addEventListener('mouseup', () => {
      this.dragging = false;
      this.release('attack', 'm0');
      this.release('lock', 'm2');
    });
    addEventListener('mousemove', e => {
      if (document.pointerLockElement === canvas || (this.dragging && G.mode === 'field' && !this.tapped)) {
        this.acc.x -= e.movementX * 0.0026;
        this.acc.y -= e.movementY * 0.0022;
      }
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      e => {
        this._w += Math.sign(e.deltaY);
        e.preventDefault();
      },
      { passive: false },
    );
  }
  /** Forget everything held down: the keys or fingers may be gone when the player comes back */
  letGo() {
    this.down.clear();
    this.virtual.clear();
    this.touch.move = null;
    this.touch.look = null;
  }
  /** A tap is followed by a pretend mouse click. True if that is what this is. */
  get tapped() {
    return performance.now() - (this.lastTouch ?? -1e4) < 900;
  }
  lockPointer() {
    try {
      const p = this.canvas.requestPointerLock?.();
      p?.catch?.(() => {});
    } catch {}
  } // refusal is fine: dragging also looks
  freePointer() {
    try {
      document.exitPointerLock?.();
    } catch {}
  }
  press(a, src = 'v', repeat) {
    if (!repeat) this.down.add(a + '|' + src);
    if (!repeat) this.queue.push(a);
  }
  release(a, src = 'v') {
    this.down.delete(a + '|' + src);
  }
  held(a) {
    for (const k of this.down) if (k.startsWith(a + '|')) return true;
    return this.pad.has(a);
  }
  pressed(a) {
    return this.hit.has(a);
  }
  /** swallow a press so no other system reacts to it this frame */
  consume(a) {
    const h = this.hit.has(a);
    this.hit.delete(a);
    return h;
  }
  update(dt) {
    this.hit = new Set(this.queue);
    this.queue.length = 0;
    let x = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0),
      y = (this.held('up') ? 1 : 0) - (this.held('down') ? 1 : 0);
    let lx = this.acc.x,
      ly = this.acc.y;
    this.acc.x = this.acc.y = 0;
    this.wheel = this._w;
    this._w = 0;
    const gp = navigator.getGamepads?.()?.[0] ?? [...(navigator.getGamepads?.() ?? [])].find(Boolean);
    if (gp) {
      const now = new Set();
      gp.buttons.forEach((b, i) => {
        if (b.pressed && PAD[i]) PAD[i].forEach(a => now.add(a));
      });
      const dz = v => (Math.abs(v) < 0.18 ? 0 : ((Math.abs(v) - 0.18) / 0.82) * Math.sign(v));
      const gx = dz(gp.axes[0] ?? 0),
        gy = -dz(gp.axes[1] ?? 0);
      if (Math.abs(gx) + Math.abs(gy) > 0.01) {
        x = gx;
        y = gy;
        this.device = 'gamepad';
      }
      for (const [a, on] of [
        ['up', gy > 0.6],
        ['down', gy < -0.6],
        ['left', gx < -0.6],
        ['right', gx > 0.6],
      ])
        if (on) (now.add('s' + a), this._stick?.has(a) || this.hit.add(a));
      this._stick = new Set(
        [
          ['up', gy > 0.6],
          ['down', gy < -0.6],
          ['left', gx < -0.6],
          ['right', gx > 0.6],
        ]
          .filter(v => v[1])
          .map(v => v[0]),
      );
      for (const a of now)
        if (!this.pad.has(a)) {
          this.hit.add(a);
          this.device = 'gamepad';
        }
      this.pad = now;
      lx -= dz(gp.axes[2] ?? 0) * 2.8 * dt;
      ly -= dz(gp.axes[3] ?? 0) * 2 * dt;
    }
    if (this.touch.move) {
      x = this.touch.move.x;
      y = this.touch.move.y;
    }
    lx += ((this.held('turnLeft') ? 1 : 0) - (this.held('turnRight') ? 1 : 0)) * 2.2 * dt;
    if (this.touch.look) {
      lx += this.touch.look.x;
      ly += this.touch.look.y;
      this.touch.look = null;
    }
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    this.move.x = x;
    this.move.y = y;
    this.look.x = lx * this.sens;
    this.look.y = ly * this.sens * (this.invertY ? -1 : 1);
  }
}
