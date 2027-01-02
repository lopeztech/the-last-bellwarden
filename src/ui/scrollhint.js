// A small arrow at the foot of any panel that has more below it. Phones hide scroll bars, so a cut-off list looks finished.
import { h } from './dom.js';

const EVERY = 0.25; // seconds between looks
const ENOUGH = 10; // pixels hidden before it is worth saying

const hasMore = e => e.scrollHeight - e.clientHeight - e.scrollTop > ENOUGH;
// the world map shows by itself that it goes on
const scrolls = e =>
  !e.classList.contains('dview') &&
  e.scrollHeight > e.clientHeight + ENOUGH &&
  /auto|scroll/.test(getComputedStyle(e).overflowY);

export class ScrollHint {
  constructor(root) {
    this.root = root;
    this.arrows = new Map(); // panel -> arrow
    this.wait = 0;
  }
  /** layer: the page on top, or nothing when no page is open */
  update(dt, layer) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = EVERY;
    const panels = layer ? [...layer.querySelectorAll('*')].filter(e => hasMore(e) && scrolls(e)) : [];
    for (const [panel, arrow] of this.arrows)
      if (!panels.includes(panel)) {
        arrow.remove();
        this.arrows.delete(panel);
      }
    for (const panel of panels) this.#place(panel);
  }
  #place(panel) {
    const box = panel.getBoundingClientRect();
    let arrow = this.arrows.get(panel);
    if (!arrow) {
      const down = () => panel.scrollBy({ top: panel.clientHeight * 0.7, behavior: 'smooth' });
      arrow = h('button.more', { 'aria-label': 'More below', onclick: down }, h('i'));
      this.arrows.set(panel, arrow);
      this.root.append(arrow);
    }
    arrow.style.left = `${box.left + box.width / 2}px`;
    arrow.style.top = `${Math.min(box.bottom, innerHeight)}px`;
  }
}
