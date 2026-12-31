// Illustrated inline SVG icons for Chimes, items, gear, statuses, commands and heroes. icon('ember') -> svg string (48x48, multi-colour). glyphs use currentColor.
const O = '#0a1626',
  W = '#fff4dc';
const svg = (d, v = 48) =>
  `<svg viewBox="0 0 ${v} ${v}" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16),
    f = c => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(c => f(c).toString(16).padStart(2, '0')).join('');
};
// element marks drawn in a 24 box
export const MARK = {
  ember:
    'M12.500 2.500c1 4-4.500 5.500-4.500 10.500 0 1.400.6 2.400 1.200 3-2-.4-3.700-2-3.700-2-.6 4.500 2.600 7.500 6.700 7.500 4.300 0 7-2.900 7-6.600 0-4.900-4.700-6.400-6.700-12.400z',
  frost:
    'M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M9 3.800L12 6.500l3-2.700M9 20.200l3-2.700 3 2.700M3 11l3.800-1.400L6 5.600M21 13l-3.800 1.400.8 4M21 11l-3.800-1.400.8-4M3 13l3.800 1.400-.8 4',
  volt: 'M14 1.500L4.500 13.500H11L9 22.500l10.500-13H13z',
  quake: 'M2.500 20.500L8 8l3 5 3.500-9 7 16.500zM9 20.500l2-4M15.500 13l1.500 4',
  mend: 'M12 21C5 16 3 12.500 3 8.800 3 6 5 4 7.500 4 9.500 4 11 5 12 6.800 13 5 14.500 4 16.500 4 19 4 21 6 21 8.800c0 3.700-2 7.200-9 12.200z',
  ward: 'M12 2l8.500 3v7c0 5-3.500 8-8.500 10-5-2-8.500-5-8.500-10V5z',
  haste: 'M3 5l8 7-8 7V5zM12 5l8.500 7-8.500 7V5z',
  leech:
    'M12 2c4.500 5.500 7 8.500 7 12.500a7 7 0 0 1-14 0C5 10.500 7.500 7.500 12 2zM8.700 14.500c0 2 1.300 3.300 3.300 3.300',
  light: 'M12 1.500l2.200 8.300 8.300 2.200-8.300 2.200L12 22.500l-2.200-8.300L1.500 12l8.300-2.200z',
  murk: 'M12 3a9 9 0 1 0 9 9c-2 3-7 3-8.500 0S13 5.500 17 5c-1.500-1.300-3-2-5-2z',
  blade: 'M20.500 3.500L9 13l-1.500 3.500L11 15 20.500 3.500zM5.500 12.500l6 6M8 16l-4.500 4.500',
};
const line = new Set(['frost', 'blade']);
/** flat mark in currentColor */
export const mark = k =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${MARK[k] ?? MARK.light}" ${line.has(k) ? 'fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"' : 'fill="currentColor" fill-rule="evenodd"'}/></svg>`;
const m24 = (k, x, y, s, c, sw = 2.4) =>
  `<g transform="translate(${x} ${y}) scale(${s / 24})"><path d="${MARK[k]}" ${line.has(k) ? `stroke="${c}" stroke-width="${sw}"` : `fill="${c}" fill-rule="evenodd"`}/></g>`;
// a Chime: a small hand bell cut from crystal, with its element inside
const chime = (k, c) =>
  svg(
    `<path d="M18 7a6 6 0 0 1 12 0" stroke="${O}" stroke-width="6"/><path d="M18 7a6 6 0 0 1 12 0" stroke="#e9b44c" stroke-width="2.600"/><path d="M24 7l10 5 4 17 5 8H5l5-8 4-17z" fill="${c}" stroke="${O}" stroke-width="3"/><path d="M24 7L14 12l-4 17-5 8h13l1-23z" fill="${shade(c, 0.42)}"/><path d="M24 7l-5 7-1 23h12l-1-23z" fill="${shade(c, 0.1)}"/><path d="M29 14l1 23h13l-5-8-4-17-10-5z" fill="${shade(c, -0.28)}"/><path d="M5 37h38" stroke="${shade(c, 0.7)}" stroke-width="2"/><path d="M19.500 40a4.500 4.500 0 0 0 9 0z" fill="#e9b44c" stroke="${O}" stroke-width="2"/>${m24(k, 14.5, 14.5, 19, O, 4.8)}${m24(k, 14.5, 14.5, 19, W, 2.3)}`,
  );
const harm = (a, b, ca, cb) =>
  svg(
    `<circle cx="18" cy="24" r="14" fill="${ca}" stroke="${O}" stroke-width="3"/><circle cx="30" cy="24" r="14" fill="${cb}" stroke="${O}" stroke-width="3"/><path d="M24 11.400a14 14 0 0 1 0 25.200 14 14 0 0 1 0-25.200z" fill="${W}" stroke="${O}" stroke-width="2"/>${m24(a, 6, 17.5, 12.5, O, 3)}${m24(b, 29.5, 17.5, 12.5, O, 3)}`,
  );
const flask = (c, big) =>
  svg(
    `<path d="M19 6h10v10l${big ? '10 13' : '8 13'}c3 6-1 13-7 13H18c-6 0-10-7-7-13l8-13z" fill="#dff3ff" stroke="${O}" stroke-width="3"/><path d="M12.500 27h23l2 3.500c2 5-1.500 9.500-6.500 9.500H17c-5 0-8.500-4.500-6.500-9.500z" fill="${c}"/><path d="M12.500 27c4-2.500 8 2 12 0s7-1.500 11 0" stroke="${shade(c, 0.55)}" stroke-width="2.500"/><path d="M17 20l-4.500 8" stroke="#fff" stroke-width="2.500" opacity=".9"/><rect x="17" y="3.500" width="14" height="6" rx="2" fill="#c98b4a" stroke="${O}" stroke-width="2.500"/>${big ? `<path d="M24 28l2 4 4 .5-3 3 .8 4L24 37.500 20.200 39.500l.8-4-3-3 4-.5z" fill="#fff4dc"/>` : `<circle cx="20" cy="34" r="2" fill="#fff" opacity=".7"/><circle cx="27" cy="32" r="1.400" fill="#fff" opacity=".6"/>`}`,
  );
const key = (c, boss) =>
  svg(
    `<path d="M25 23L7 41M12 36l5 5M18 30l4 4" stroke="${O}" stroke-width="9"/><path d="M25 23L7 41M12 36l5 5M18 30l4 4" stroke="${shade(c, -0.12)}" stroke-width="4.200"/><circle cx="31" cy="17" r="12" fill="${c}" stroke="${O}" stroke-width="3"/>${boss ? `<path d="M31 9c-4 0-5 3-5.200 6S25 19 23.500 21h15c-1.500-2-2-3-2.300-6S35 9 31 9z" fill="${O}"/><circle cx="31" cy="23" r="1.800" fill="${O}"/>` : `<circle cx="32.500" cy="15.500" r="4.500" fill="${O}"/>`}<path d="M22.500 13a10 10 0 0 1 6-5" stroke="#fff" stroke-width="2.200" opacity=".7"/>`,
  );
const metal = (a, b, d, extra = '') => svg(`<path d="${d}" fill="${a}" stroke="${O}" stroke-width="3"/>${extra}`);
const I = {
  potion: flask('#ff5e6c'),
  hi_potion: flask('#ff9d3c', true),
  ether: flask('#4aa8ff'),
  tonic: svg(
    `<path d="M24 5c-9 0-12 7-12.500 16C11 29 9 33 5 38h38c-4-5-6-9-6.500-17C36 12 33 5 24 5z" fill="#ffd257" stroke="${O}" stroke-width="3"/><path d="M19 9c-4 2.500-5 8-5.300 13-.3 6-1.300 9.500-3.200 13" stroke="#fff6cf" stroke-width="3"/><path d="M19 42a5 5 0 0 0 10 0z" fill="#e9b44c" stroke="${O}" stroke-width="2.500"/><path d="M24 14v14M17 21h14" stroke="${O}" stroke-width="7"/><path d="M24 14v14M17 21h14" stroke="#fff" stroke-width="3.500"/>`,
  ),
  bomb: svg(
    `<circle cx="22" cy="29" r="15" fill="#574a8c" stroke="${O}" stroke-width="3"/><path d="M12 24a11 11 0 0 1 8-6" stroke="#b9a6ff" stroke-width="3"/><path d="M29 15l4-4 5 5-4 4z" fill="#e9b44c" stroke="${O}" stroke-width="2.500"/><path d="M37 11c1-4 4-4 5-7" stroke="#d9c2a0" stroke-width="2.500"/><path d="M43 1l1 3 3 1-3 1.300-1 3-1.200-3-3-1.300 3-1z" fill="#ffd257"/><path d="M22 22c-3.500 0-4 3-4.200 6S17 33 15.500 35h13c-1.500-2-2-4-2.300-7S25.500 22 22 22z" fill="#c98bff"/>`,
  ),
  small_key: key('#cfd8e8'),
  boss_key: key('#ffc24a', true),
  sword: svg(
    `<path d="M41 4l3 .5.5 3L21 33l-6-6z" fill="#dfe9f7" stroke="${O}" stroke-width="3"/><path d="M42.500 5.500L18 30" stroke="#9db2cf" stroke-width="2.500"/><path d="M9 23l16 16" stroke="${O}" stroke-width="8"/><path d="M9 23l16 16" stroke="#e9b44c" stroke-width="3.600"/><path d="M15 33l-8 8" stroke="${O}" stroke-width="8"/><path d="M15 33l-8 8" stroke="#a3532c" stroke-width="3.600"/><circle cx="6.500" cy="41.500" r="3" fill="#e9b44c" stroke="${O}" stroke-width="2"/>`,
  ),
  staff: svg(
    `<path d="M7 43L29 19" stroke="${O}" stroke-width="8"/><path d="M7 43L29 19" stroke="#b5733c" stroke-width="3.800"/><path d="M25 16c-3-8 4-13 11-12M31 24c8 3 13-4 12-11" stroke="${O}" stroke-width="7"/><path d="M25 16c-3-8 4-13 11-12M31 24c8 3 13-4 12-11" stroke="#e9b44c" stroke-width="3"/><circle cx="34" cy="13.500" r="6.500" fill="#5fe3e0" stroke="${O}" stroke-width="2.500"/><path d="M31 12a4 4 0 0 1 3-2.500" stroke="#fff" stroke-width="2"/>`,
  ),
  dagger: svg(
    `<g id="d"><path d="M38 5l3 4-17 22-6-5z" fill="#dfe9f7" stroke="${O}" stroke-width="2.800"/><path d="M39 7L21 28.500" stroke="#9db2cf" stroke-width="2"/><path d="M14 22l12 10" stroke="${O}" stroke-width="7"/><path d="M14 22l12 10" stroke="#e9b44c" stroke-width="3"/><path d="M18 30l-6 8" stroke="${O}" stroke-width="7"/><path d="M18 30l-6 8" stroke="#8a3f5c" stroke-width="3.200"/></g><g transform="matrix(-1 0 0 1 48 4)"><path d="M38 5l3 4-17 22-6-5z" fill="#dfe9f7" stroke="${O}" stroke-width="2.800"/><path d="M14 22l12 10" stroke="${O}" stroke-width="7"/><path d="M14 22l12 10" stroke="#e9b44c" stroke-width="3"/><path d="M18 30l-6 8" stroke="${O}" stroke-width="7"/><path d="M18 30l-6 8" stroke="#8a3f5c" stroke-width="3.200"/></g>`,
  ),
  armor: metal(
    '#8fb0d8',
    '',
    'M15 6L4 12l4 12 5-1v19h22V23l5 1 4-12L33 6c-2 4-5 6-9 6s-7-2-9-6z',
    `<path d="M13 23V14L8 22zM35 23v-9l5 8z" fill="#5d7ba6"/><path d="M24 16v24M16 24c5 3 11 3 16 0" stroke="${O}" stroke-width="2.200"/><path d="M17 11c1 3 4 5 7 5s6-2 7-5" stroke="#e9b44c" stroke-width="2.800"/><path d="M13 36h22" stroke="#e9b44c" stroke-width="3"/>`,
  ),
  robe: metal(
    '#8a58d6',
    '',
    'M17 5L6 12l3 14 5-2-5 19h30l-5-19 5 2 3-14L31 5c-1 4-4 6-7 6s-6-2-7-6z',
    `<path d="M24 12v31" stroke="#e9b44c" stroke-width="3"/><path d="M18 8c1 4 3 6 6 6s5-2 6-6" stroke="#ffe3a6" stroke-width="2.500"/><path d="M12 38h24" stroke="#c9a2ff" stroke-width="2.500"/>`,
  ),
  ring: svg(
    `<circle cx="24" cy="29" r="13" stroke="${O}" stroke-width="10"/><circle cx="24" cy="29" r="13" stroke="#e08a4c" stroke-width="5"/><path d="M14 22a13 13 0 0 1 6-5" stroke="#ffd9a8" stroke-width="2"/><path d="M24 3l8 7-8 9-8-9z" fill="#5fe3e0" stroke="${O}" stroke-width="2.800"/><path d="M16 10h16" stroke="${O}" stroke-width="1.500"/>`,
  ),
  bell: svg(
    `<path d="M24 6c-9 0-11 7-11.500 14S11 30 7 36h34c-4-6-5-9-5.500-16S33 6 24 6z" fill="#ffc94f" stroke="${O}" stroke-width="3"/><path d="M19 11c-3 3-3 8-3.500 13" stroke="#fff3c4" stroke-width="3"/><path d="M19 40a5 5 0 0 0 10 0z" fill="#c9822e" stroke="${O}" stroke-width="2.500"/><circle cx="24" cy="5" r="3" fill="none" stroke="${O}" stroke-width="2.500"/><path d="M5 10c-2 3-2 7 0 10M43 10c2 3 2 7 0 10" stroke="#5fe3e0" stroke-width="2.500"/>`,
  ),
  locket: svg(
    `<path d="M10 4c0 9 6 11 14 14 8-3 14-5 14-14" stroke="${O}" stroke-width="5"/><path d="M10 4c0 9 6 11 14 14 8-3 14-5 14-14" stroke="#e9b44c" stroke-width="2.200"/><path d="M24 44c-12-8-15-13-15-19 0-5 4-8 8-8 3 0 6 2 7 5 1-3 4-5 7-5 4 0 8 3 8 8 0 6-3 11-15 19z" fill="#ff6b7d" stroke="${O}" stroke-width="3"/><path d="M14 23c1-2 2-3 4-3" stroke="#ffd4da" stroke-width="2.800"/>`,
  ),
  fork: svg(
    `<path d="M15 5v14c0 6 4 8 9 8s9-2 9-8V5M24 27v17" stroke="${O}" stroke-width="9"/><path d="M15 5v14c0 6 4 8 9 8s9-2 9-8V5M24 27v17" stroke="#dfe9f7" stroke-width="4.200"/><path d="M7 7c-2 3-2 7 0 10M41 7c2 3 2 7 0 10" stroke="#5fe3e0" stroke-width="2.600"/>`,
  ),
  tooth: svg(
    `<path d="M10 9c5-4 9 1 14 1s9-5 14-1c6 5 2 15-1 20-2 5-2 14-6 14s-3-12-7-12-3 12-7 12-4-9-6-14C8 24 4 14 10 9z" fill="#fff4dc" stroke="${O}" stroke-width="3"/><path d="M13 14c-2 3-1 7 0 10" stroke="#fff" stroke-width="3"/><path d="M36 12c2 4 0 9-2 14" stroke="#d9c5a0" stroke-width="3"/>`,
  ),
  attack: svg(
    `<path d="M42 5L22 30M37 4l7 6" stroke="none"/><path d="M41 4l3 .5.500 3L23 31l-6-6z" fill="${W}"/><path d="M11 22l15 15M17 31l-9 9" stroke="${W}" stroke-width="4.500"/><path d="M6 12c4-5 10-7 16-6" stroke="${W}" stroke-width="3" opacity=".6"/>`,
  ),
  chimes: svg(
    `<path d="M24 5c-7 0-9 6-9.500 12S13 27 9 32h30c-4-5-5-9-5.500-15S31 5 24 5z" fill="${W}"/><path d="M19 37a5 5 0 0 0 10 0z" fill="${W}"/><path d="M7 11c-2 4-2 8 0 12M41 11c2 4 2 8 0 12" stroke="${W}" stroke-width="3" opacity=".7"/>`,
  ),
  item: svg(
    `<path d="M17 12C9 18 7 25 7 31c0 8 6 12 17 12s17-4 17-12c0-6-2-13-10-19z" fill="${W}"/><path d="M15 5c3 2 6 0 9 0s6 2 9 0l-3 6H18z" fill="${W}"/><path d="M24 22v13M18 28h12" stroke="${O}" stroke-width="3.500"/>`,
  ),
  guard: svg(
    `<path d="M24 5l16 5v13c0 10-7 16-16 20C15 39 8 33 8 23V10z" fill="${W}"/><path d="M24 12v23M15 21h18" stroke="${O}" stroke-width="3.500"/>`,
  ),
  flee: svg(
    `<circle cx="30" cy="9" r="5" fill="${W}"/><path d="M28 17l-9 9 8 5-3 12M20 20l-8-2M28 27l9 2M19 30l-9 7" stroke="${W}" stroke-width="4.500"/><path d="M4 12h8M3 26h6" stroke="${W}" stroke-width="3" opacity=".5"/>`,
  ),
  resonance: svg(
    `<path d="M24 9c-6 0-7.500 5-8 10s-1 8-4 12h24c-3-4-3.500-7-4-12s-2-10-8-10z" fill="${W}"/><circle cx="24" cy="36" r="4" fill="${W}"/><path d="M8 8c-5 9-5 20 0 30M40 8c5 9 5 20 0 30" stroke="${W}" stroke-width="3.500"/>`,
  ),
  burn: null,
  chill: null,
  stun: null,
};
const C = {
  ember: '#ff7a33',
  frost: '#5fcfff',
  volt: '#ffd62e',
  quake: '#cf914e',
  mend: '#5fdc84',
  ward: '#6aa2ff',
  haste: '#ff86bd',
  leech: '#a55cff',
};
for (const k in C) I[k] = chime(k, C[k]);
for (const [id, a, b] of [
  ['hearthsong', 'mend', 'ward'],
  ['slagburst', 'ember', 'quake'],
  ['shatterglass', 'frost', 'volt'],
  ['scaldveil', 'ember', 'frost'],
  ['quickarc', 'volt', 'haste'],
  ['second_wind', 'mend', 'haste'],
  ['kindred_tithe', 'leech', 'mend'],
  ['gravequake', 'leech', 'quake'],
  ['rimeguard', 'frost', 'ward'],
])
  I[id] = harm(a, b, C[a], C[b]);
const seal = (c, d) =>
  svg(
    `<path d="M24 3l5 6 8-2 1 8 7 3-4 6 4 7-7 3-1 8-8-2-5 5-5-5-8 2-1-8-7-3 4-7-4-6 7-3 1-8 8 2z" fill="${c}" stroke="${O}" stroke-width="2.800"/>${d}`,
  );
I.bellbreaker = seal(
  '#5aa9ff',
  `<path d="M24 12c-5 0-6 4-6.500 9S16 28 14 31h20c-2-3-3-5-3.500-10S29 12 24 12z" fill="${W}"/><path d="M25 12l-3 7 4 3-3 9" stroke="${O}" stroke-width="2.200"/><path d="M21 34a3 3 0 0 0 6 0z" fill="${W}"/>`,
);
I.royal_decree = seal(
  '#ff7f8e',
  `<path d="M13 32l-1-15 7 6 5-9 5 9 7-6-1 15z" fill="${W}"/><path d="M14 35h20" stroke="${W}" stroke-width="3"/>`,
);
I.last_rites = seal(
  '#f2a65a',
  `<path d="M13 13l22 22M35 13L13 35" stroke="${O}" stroke-width="6"/><path d="M13 13l22 22M35 13L13 35" stroke="${W}" stroke-width="3"/>`,
);
const st = (c, k) =>
  svg(
    `<circle cx="24" cy="24" r="20" fill="${shade(c, -0.55)}" stroke="${c}" stroke-width="3.500"/>${m24(k, 12, 12, 24, shade(c, 0.45), 2.6)}`,
  );
I.burn = st('#ff7a33', 'ember');
I.chill = st('#5fcfff', 'frost');
I.stun = st('#ffd62e', 'volt');
I.st_haste = st('#ff86bd', 'haste');
I.st_ward = st('#6aa2ff', 'ward');
I.light = st('#ffe9a0', 'light');
I.murk = st('#a55cff', 'murk');
I.blade = st('#c6d4ea', 'blade');
// hero portraits
I.bram = svg(
  `<path d="M9 45c1-8 7-11 15-11s14 3 15 11z" fill="#3b6fb8" stroke="${O}" stroke-width="2.500"/><path d="M9 23C8 11 15 4 24 4s16 7 15 19l-2 11c-3 4-8 6-13 6s-10-2-13-6z" fill="#a9b6cc" stroke="${O}" stroke-width="2.500"/><path d="M14 19h20v11c-2 4-6 5-10 5s-8-1-10-5z" fill="#f4c39a"/><path d="M12 19c4-3 20-3 24 0l-1 3c-6-2-16-2-22 0z" fill="#6f7f9c" stroke="${O}" stroke-width="2"/><circle cx="19" cy="26" r="2" fill="${O}"/><circle cx="29" cy="26" r="2" fill="${O}"/><path d="M21 31c2 1.500 4 1.500 6 0" stroke="${O}" stroke-width="1.800"/><path d="M24 5v13" stroke="#dbe4f2" stroke-width="3"/>`,
);
I.odile = svg(
  `<path d="M9 45c1-8 7-11 15-11s14 3 15 11z" fill="#7b2f8a" stroke="${O}" stroke-width="2.500"/><path d="M11 24c0-8 5-13 13-13s13 5 13 13-4 15-13 15-13-7-13-15z" fill="#f6cda8" stroke="${O}" stroke-width="2.500"/><path d="M11 30c-2-9 1-14 5-16l16 0c4 2 7 7 5 16-2-3-3-7-4-9-5 1-13 0-16-3-1 5-4 7-6 12z" fill="#b9492f"/><path d="M3 18C12 12 14 6 25 1c0 5 3 9 20 17-9 4-33 4-42 0z" fill="#8a3fb0" stroke="${O}" stroke-width="2.500"/><path d="M12 15c7 2 17 2 24-.500" stroke="#e9b44c" stroke-width="3"/><circle cx="19" cy="28" r="1.900" fill="${O}"/><circle cx="29" cy="28" r="1.900" fill="${O}"/><path d="M16.500 24.500l4 1M31.500 24.500l-4 1" stroke="${O}" stroke-width="1.700"/><path d="M22 34l4-.8" stroke="${O}" stroke-width="1.800"/>`,
);
I.sable = svg(
  `<path d="M8 45c1-8 7-11 16-11s15 3 16 11z" fill="#7a4420" stroke="${O}" stroke-width="2.500"/><path d="M8 28C7 12 16 3 25 3c9 1 16 10 15 25-1 7-7 13-16 13S9 35 8 28z" fill="#c9752f" stroke="${O}" stroke-width="2.500"/><path d="M13 27c0-8 4-13 11-13s11 5 11 13-4 11-11 11-11-3-11-11z" fill="#f0bd93"/><path d="M13 25c2-8 7-11 12-11s9 4 10 10c-4 0-7-1-9-4-3 3-8 5-13 5z" fill="#4a2c22"/><circle cx="19.500" cy="28" r="1.900" fill="${O}"/><circle cx="29" cy="28" r="1.900" fill="${O}"/><path d="M21 33c2 1 5 .8 7-1" stroke="${O}" stroke-width="1.800"/><path d="M17 24l4 .8M31.500 24l-4 .8" stroke="${O}" stroke-width="1.500"/>`,
);
// foes, for the turn line and target plates
const sk = (extra, eye = '#7fe9ff') =>
  svg(
    `<path d="M24 7c-10 0-16 7-16 16 0 6 3 9 6 11v7h20v-7c3-2 6-5 6-11 0-9-6-16-16-16z" fill="#efe6d0" stroke="${O}" stroke-width="2.800"/><path d="M14 34v7h20v-7" fill="#d6c9ab"/><path d="M20 35v6M24 35v6M28 35v6" stroke="${O}" stroke-width="1.800"/><ellipse cx="17.500" cy="24" rx="4.600" ry="5" fill="${O}"/><ellipse cx="30.500" cy="24" rx="4.600" ry="5" fill="${O}"/><circle cx="17.500" cy="24.500" r="2" fill="${eye}"/><circle cx="30.500" cy="24.500" r="2" fill="${eye}"/><path d="M24 28l-2 4h4z" fill="${O}"/>${extra}`,
  );
I.foe_skel_minion = sk('');
I.foe_skel_rogue = sk(
  `<path d="M6 27C5 12 13 3 25 3s19 9 17 24c-3-9-8-13-18-13S9 18 6 27z" fill="#6b4a7a" stroke="${O}" stroke-width="2.800"/>`,
  '#ffd257',
);
I.foe_skel_mage = sk(
  `<path d="M3 20C12 15 13 8 22 1c3 5 8 11 23 19-9 3-33 3-42 0z" fill="#7b4bd6" stroke="${O}" stroke-width="2.800"/><path d="M12 17c7 2 17 2 24 0" stroke="#e9b44c" stroke-width="2.600"/>`,
  '#ff9af0',
);
I.foe_skel_warrior = sk(
  `<path d="M7 21C7 10 14 4 24 4s17 6 17 17H28l-4 5-4-5z" fill="#8494ad" stroke="${O}" stroke-width="2.800"/><path d="M24 4v14" stroke="#dbe4f2" stroke-width="2.500"/>`,
  '#ff8a5a',
);
I.foe_marshal = sk(
  `<path d="M11 14C3 13 2 6 3 1c3 4 6 5 9 6M37 14c8-1 9-8 8-13-3 4-6 5-9 6" stroke="${O}" stroke-width="7"/><path d="M11 14C3 13 2 6 3 1c3 4 6 5 9 6M37 14c8-1 9-8 8-13-3 4-6 5-9 6" stroke="#ffc94f" stroke-width="3"/><path d="M9 16c8-5 22-5 30 0" stroke="${O}" stroke-width="8"/><path d="M9 16c8-5 22-5 30 0" stroke="#ffc94f" stroke-width="4"/><path d="M24 8l3 5-3 5-3-5z" fill="#ff6b57" stroke="${O}" stroke-width="1.500"/>`,
  '#ff7a2a',
);
I.foe_murkling = svg(
  `<path d="M25 12c0-6 6-9 9-5" stroke="${O}" stroke-width="7"/><path d="M25 12c0-6 6-9 9-5" stroke="#c79bff" stroke-width="3"/><path d="M24 10c-9 0-10 9-12 17-1.500 6-5 7-8 12 8 5 32 5 40 0-3-5-6.500-6-8-12-2-8-3-17-12-17z" fill="#8a45e8" stroke="${O}" stroke-width="2.800"/><circle cx="18.500" cy="22" r="4.400" fill="${W}"/><circle cx="29.500" cy="22" r="4.400" fill="${W}"/><circle cx="19.300" cy="22.500" r="2" fill="${O}"/><circle cx="28.700" cy="22.500" r="2" fill="${O}"/><path d="M24 28c-3 0-3 4-6 7h12c-3-3-3-7-6-7z" fill="#ffc04a"/>`,
);
I.foe_gloomwisp = svg(
  `<path d="M15 32c-1 5-3 8-6 11 4 0 6-1 8-3 1 3 4 4 7 5 3-1 6-2 7-5 2 2 4 3 8 3-3-3-5-6-6-11z" fill="#4a48a8" stroke="${O}" stroke-width="2.500"/><circle cx="24" cy="5" r="3" stroke="#e9b44c" stroke-width="2.500"/><path d="M24 7l12 9H12z" fill="#32406b" stroke="${O}" stroke-width="2.500"/><path d="M14 16h20l1 15H13z" fill="#4fdcff" stroke="${O}" stroke-width="2.800"/><ellipse cx="20" cy="23" rx="2" ry="3.200" fill="${O}"/><ellipse cx="28" cy="23" rx="2" ry="3.200" fill="${O}"/><path d="M11 32h26" stroke="${O}" stroke-width="5"/><path d="M11 32h26" stroke="#5a6796" stroke-width="2.500"/>`,
);
I.foe_thornback = svg(
  `<path d="M5 30L2 21l7 2 0-9 7 5 3-10 5 8 6-7 2 9 8-3-1 8 7 0-5 7z" fill="#a8552a" stroke="${O}" stroke-width="2.500"/><path d="M6 34c0-11 8-17 18-17s18 6 18 17z" fill="#7fa03a" stroke="${O}" stroke-width="2.800"/><path d="M12 36c0-6 5-10 12-10s12 4 12 10-5 8-12 8-12-2-12-8z" fill="#d99a55" stroke="${O}" stroke-width="2.500"/><circle cx="19" cy="34" r="3" fill="#ffd76a"/><circle cx="29" cy="34" r="3" fill="#ffd76a"/><circle cx="19.500" cy="34" r="1.400" fill="${O}"/><circle cx="28.500" cy="34" r="1.400" fill="${O}"/><path d="M15 30l6 2M33 30l-6 2" stroke="${O}" stroke-width="2"/><path d="M18 40l1-3M30 40l-1-3" stroke="${W}" stroke-width="2.500"/>`,
);
I.foe_warden = svg(
  `<path d="M24 3v5M12 5l3 5M36 5l-3 5" stroke="#ff6fd8" stroke-width="3"/><path d="M24 9c-9 0-11 7-12 14S11 34 5 41h38c-6-7-6-11-7-18S33 9 24 9z" fill="#3a3550" stroke="${O}" stroke-width="2.800"/><path d="M26 10l-5 9 5 5-6 9 4 8" stroke="#ff8aff" stroke-width="3"/><path d="M16 21l5 2M32 21l-5 2" stroke="#ff8aff" stroke-width="3"/><path d="M9 37h30" stroke="#8a7ab0" stroke-width="2.500"/>`,
);
export const ICONS = I;
/** svg string or '' */
export const icon = k => I[k] ?? '';
export const statusIcon = k => I['st_' + k] ?? I[k] ?? '';
