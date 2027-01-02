// OWNER: UI/story team. Hand-drawn line and solid icons (24x24). icon('bell') -> svg string. Uses currentColor.
const S = (d, x = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round" stroke-linecap="round" ${x}>${d}</svg>`;
const F = 'fill="currentColor" stroke="none"';
export const ICONS = {
  glint: S(
    `<path d="M12 2.500l5.500 7L12 21.500 6.500 9.500z" ${F} opacity=".9"/><path d="M6.500 9.500h11M12 2.500l-2.200 7L12 21.500l2.200-12z" stroke="#0d1b2e" stroke-width="1" opacity=".55"/>`,
  ),
  bell: S(
    `<path d="M12 3.500c-3.700 0-5 3-5.200 6.500C6.500 14 5.500 15.500 4 17.500h16c-1.500-2-2.500-3.500-2.800-7.500C17 6.500 15.700 3.500 12 3.500z"/><path d="M10 20a2 2 0 0 0 4 0" /><path d="M12 3.500V2"/>`,
  ),
  left: S('<path d="M14.500 5.500L8 12l6.500 6.500" stroke-width="2.200"/>'),
  right: S('<path d="M9.500 5.500L16 12l-6.500 6.500" stroke-width="2.200"/>'),
  up: S('<path d="M5.500 14.500L12 8l6.500 6.500" stroke-width="2.200"/>'),
  down: S('<path d="M5.500 9.500L12 16l6.500-6.500" stroke-width="2.200"/>'),
  party: S(
    '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c.3-4 2.800-6 6.500-6s6.200 2 6.500 6"/><path d="M15.500 4.900a3.500 3.500 0 0 1 0 6.200M18 14.700c2 .9 3.300 2.700 3.500 5.300"/>',
  ),
  gear: S(
    '<path d="M12 2.500l8 2.700v6c0 5-3.300 8.300-8 10.300-4.700-2-8-5.300-8-10.300v-6z"/><path d="M12 7v9M8.500 10.500h7"/>',
  ),
  chime: S(
    '<path d="M12 2.500l6 5v9l-6 5-6-5v-9z"/><path d="M12 7.500l3 2.500v4l-3 2.500L9 14v-4z" fill="currentColor" stroke="none"/>',
  ),
  items: S(
    '<path d="M8 7c-3 2.500-4.500 5.500-4.500 8.500 0 3.500 2.500 5.500 8.500 5.500s8.500-2 8.500-5.500C20.500 12.500 19 9.500 16 7"/><path d="M8 7h8l1.500-3.500c-1.500 1-2.500-.5-5.500-.5s-4 1.500-5.500.5zM12 11v6M9.500 13.500h5"/>',
  ),
  quest: S(
    '<path d="M5 4.500h11.500a2.500 2.500 0 0 1 2.500 2.500v12.500H8a3 3 0 0 1-3-3z"/><path d="M5 16.500a2.500 2.500 0 0 1 2.700-2.300H19M8.500 8h7M8.500 11h4.500"/>',
  ),
  pack: S(
    '<path d="M6 20.500V11a6 6 0 0 1 12 0v9.500z"/><path d="M9.500 5.500V4a2.500 2.500 0 0 1 5 0v1.500M8.500 20.500V15h7v5.500M8.500 17.300h7M9.500 10.500h5"/>',
  ),
  map: S('<path d="M3 6l6-2.500 6 2.500 6-2.500v14.500L15 20.500 9 18l-6 2.500z"/><path d="M9 3.500V18M15 6v14.500"/>'),
  settings: S(
    '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h7M15 17h5"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="13" cy="17" r="2"/>',
  ),
  save: S(
    '<path d="M12 3.500c-3.200 0-4.400 2.600-4.600 5.600C7.200 12.500 6.300 13.800 5 15.500h14c-1.300-1.700-2.200-3-2.400-6.400-.2-3-1.400-5.600-4.600-5.600z"/><path d="M3 20h18M12 15.500V20"/>',
  ),
  heart: S(
    `<path d="M12 20.500C5 15.500 3 12 3 8.700 3 6 5 4 7.500 4c2 0 3.500 1 4.500 2.800C13 5 14.500 4 16.500 4 19 4 21 6 21 8.700c0 3.300-2 6.800-9 11.800z" ${F}/>`,
  ),
  drop: S(`<path d="M12 2.500c4 5 6.500 8.300 6.500 12a6.500 6.500 0 0 1-13 0c0-3.700 2.500-7 6.500-12z" ${F}/>`),
  feather: S(
    '<path d="M20 4C12 4 7 8 6.500 16.500L4 20"/><path d="M20 4c.5 7-3.500 12-13.500 12.500M9 13l6-1.500M11 9.500l6.500-1"/>',
  ),
  soup: S(
    '<path d="M3 11.500h18c0 5-3.500 8.500-9 8.500s-9-3.500-9-8.500z"/><path d="M8 8c-1-1.500 1-2.500 0-4.500M12 8c-1-1.500 1-2.500 0-4.500M16 8c-1-1.500 1-2.500 0-4.500"/>',
  ),
  check: S('<path d="M4.500 12.500l5 5 10-11" stroke-width="2.400"/>'),
  lock: S('<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V7a4 4 0 0 1 8 0v3.500"/>'),
  cross: S('<path d="M6 6l12 12M18 6L6 18" stroke-width="2.200"/>'),
  needle: S(`<path d="M12 2l5.500 18L12 16.500 6.500 20z" ${F}/>`),
  diamond: S(`<path d="M12 3l7 9-7 9-7-9z" ${F}/>`),
  sword: S('<path d="M19.500 3.500L9 14l-1.500 3 3-1.500L21 5z"/><path d="M5.500 12.500l6 6M8 16l-4.500 4.500"/>'),
  armor: S('<path d="M8 3L3.500 5.500 5 11l2-.5V20h10v-9.500l2 .5 1.500-5.500L16 3c-1 2-2.300 3-4 3S9 5 8 3z"/>'),
  charm: S('<circle cx="12" cy="15" r="5.500"/><path d="M12 9.500L8.500 3h7zM12 12.500v5M9.500 15h5"/>'),
  coin: S('<circle cx="12" cy="12" r="8.500"/><path d="M12 7l3 5-3 5-3-5z"/>'),
  run: S('<path d="M13 4l-3 6 4 3-2 7M10 10L5 9M14 13l5 1"/><circle cx="15" cy="3.500" r="1.500"/>'),
  fist: S('<path d="M12 3v11M7 9.500l5 5 5-5M5 20h14" stroke-width="2.200"/>'),
  jump: S('<path d="M12 17V5M7 9.500l5-5 5 5M5 21h14" stroke-width="2.200"/>'),
};
export const icon = k => ICONS[k] ?? ICONS.diamond;
// item, chime and gear pictures come from the battle team's set when it exists, so both teams show the same art
let ext = null;
import('../battle/icons.js').then(
  m => {
    ext = m.icon ?? null;
  },
  () => {},
);
const MAP = { weapon: 'sword', armor: 'armor', robe: 'armor', charm: 'charm', staff: 'sword', dagger: 'sword' };
export function art(key) {
  if (ext)
    try {
      const s = ext(key);
      if (s) return s;
    } catch {}
  return (
    ICONS[key] ??
    ICONS[MAP[key]] ??
    { potion: ICONS.items, hi_potion: ICONS.items, ether: ICONS.items, tonic: ICONS.items }[key] ??
    ICONS.chime
  );
}
