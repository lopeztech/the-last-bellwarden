// What kind of machine this is, and what a phone needs that a computer does not.
import { G } from './ctx.js';
import { save } from '../data/state.js';

/** A small screen worked by fingers */
export const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 540;

const QUERY = matchMedia('(prefers-reduced-motion: reduce)');
/** Less movement on the screen, wished for in Settings or on the device itself */
export const calmMotion = () => QUERY.matches || G.state?.settings?.motion === 'calm';

const RESUME = 'bellfall.resume'; // session only: go straight back in after a forced reload
export const askResume = () => {
  try {
    sessionStorage.setItem(RESUME, '1');
  } catch {
    /* storage may be blocked */
  }
};
export const takeResume = () => {
  try {
    const v = sessionStorage.getItem(RESUME);
    sessionStorage.removeItem(RESUME);
    return !!v;
  } catch {
    return false;
  }
};

/** Safe to store the game this moment? Never half way through a fight, a scene or a trip. */
export const calm = () => !!G.zone && ['field', 'menu'].includes(G.mode) && !G.flow.busy;

/** Phones stop a game without warning, so keep it whenever the player looks away */
export function mindTheBackground() {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    G.input.letGo();
    if (calm()) save(true);
  });
  // iPhones zoom and scroll the page on a double tap or a pinch, whatever the page says
  for (const n of ['gesturestart', 'dblclick'])
    document.addEventListener(n, e => e.preventDefault(), { passive: false });
}
