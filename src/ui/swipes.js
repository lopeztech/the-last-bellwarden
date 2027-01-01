// One thumb: a swipe counts as soon as it is long enough, without waiting for the finger to lift, and one touch may hold several.
import { G } from '../core/ctx.js';

// Which way a finger went, in screen points with y down
export const FAR = 26;
/** 'left' | 'right' | 'jump' | 'roll', or null while the finger has not gone far enough to tell */
export function wayOf(x, y, far = FAR) {
  if (Math.hypot(x, y) < far) return null;
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'left' : 'right';
  return y < 0 ? 'jump' : 'roll';
}
export class Swipes {
  constructor(act) {
    const start = new Map(),
      onUi = e => e.target.closest?.('button, .layer'),
      at = e => ({ x: e.clientX, y: e.clientY });
    const down = e => {
      if (G.mode !== 'field' || onUi(e)) return;
      G.input.device = e.pointerType === 'mouse' ? 'keyboard' : 'touch';
      start.set(e.pointerId, { ...at(e), used: false });
    };
    const move = e => {
      const s = start.get(e.pointerId);
      if (!s) return;
      const a = wayOf(e.clientX - s.x, e.clientY - s.y);
      if (!a) return;
      start.set(e.pointerId, { ...at(e), used: true });
      act(a);
    };
    const up = e => {
      const s = start.get(e.pointerId);
      start.delete(e.pointerId);
      if (s && !s.used && e.type === 'pointerup') act('tap');
    };
    // a click must not catch the mouse pointer here, as it does in the adventure
    const still = e => {
      if (!onUi(e)) e.stopPropagation();
    };
    this.list = [
      ['pointerdown', down],
      ['pointermove', move],
      ['pointerup', up],
      ['pointercancel', up],
      ['mousedown', still],
    ];
    for (const [n, f] of this.list) addEventListener(n, f, true);
    this.start = start;
  }
  letGo() {
    this.start.clear();
  }
  dispose() {
    for (const [n, f] of this.list) removeEventListener(n, f, true);
  }
}
