// OWNER: UI/story team. Prologue: five painted, layered plates drawn in SVG, drifting in parallax under a few lines of narration.
import { G, rng } from '../core/ctx.js';
import { h, gl, Nav } from './dom.js';
const W = 1600,
  H = 900,
  n1 = v => v.toFixed(1);
const grad = (id, ...st) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${st.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
const rgrad = (id, ...st) =>
  `<radialGradient id="${id}">${st.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</radialGradient>`;
const stars = (seed, n, y1 = 520) => {
  const r = rng(seed);
  let s = '';
  for (let i = 0; i < n; i++) {
    const q = r();
    s += `<circle class="${q > 0.8 ? 'tw' : ''}" style="animation-delay:${n1(-r() * 5)}s" cx="${n1(r() * W)}" cy="${n1(r() ** 1.4 * y1)}" r="${n1(q > 0.9 ? 2.6 : 0.7 + q)}" fill="${q > 0.7 ? '#fff4dc' : '#a9c4ff'}" opacity="${n1(0.35 + q * 0.6)}"/>`;
  }
  return s;
};
/** billowing cloud bank with scalloped top */
const bank = (seed, y, amp, col, scale = 1) => {
  const r = rng(seed);
  let d = `M-200 ${H + 60}V${y}`,
    x = -200;
  while (x < W + 200) {
    const w = r.range(70, 190) * scale,
      u = r.range(0.3, 1) * amp;
    d += `q${n1(w * 0.08)} ${n1(-u)} ${n1(w * 0.5)} ${n1(-u)}t${n1(w * 0.5)} ${n1(u + r.range(-8, 8))}`;
    x += w;
  }
  return `<path d="${d}V${H + 60}Z" fill="${col}"/>`;
};
/** floating island: turf, rock keel with facets, houses and trees */
const isle = (
  seed,
  x,
  y,
  s,
  {
    rock = '#4c3a63',
    rock2 = '#31264a',
    turf = '#5b9a63',
    turf2 = '#9fd06a',
    lit = '#ffd98a',
    town = 0,
    trees = 4,
    tower = 0,
  } = {},
) => {
  const r = rng(seed),
    w = 170 * s,
    L = [],
    k = 13;
  for (let i = 1; i < k; i++) {
    const t = i / k,
      u = Math.abs(t - 0.47) * 2,
      dep = Math.max(0.1, 1 - u ** 1.15) * 215 * s * (i % 2 ? r.range(0.82, 1.12) : r.range(0.62, 0.84));
    L.push([-w + t * w * 2, dep]);
  }
  const pts = [[-w, 0], ...L, [w, 0]],
    d = 'M' + pts.map(q => n1(q[0]) + ' ' + n1(q[1])).join('L') + 'Z';
  let f = '';
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i],
      [x1, y1] = pts[i + 1];
    if (i % 2)
      f += `<path d="M${n1(x0)} ${n1(y0)}L${n1(x1)} ${n1(y1)}L${n1(x1 * 0.96)} ${n1(y1 * 0.3)}L${n1(x0 * 0.97)} ${n1(y0 * 0.16)}Z" fill="${rock2}" opacity=".8"/>`;
    else if (i > 1 && r() < 0.7)
      f += `<path d="M${n1(x0 * 0.97)} ${n1(y0 * 0.9)}L${n1(x0 * 0.95 - 7 * s)} ${n1(y0 * 0.3)}L${n1(x0 * 0.95 + 5 * s)} ${n1(y0 * 0.24)}Z" fill="#fff" opacity=".1"/>`;
  }
  let t = '';
  for (let i = 0; i < trees; i++) {
    const tx = r.range(-0.85, 0.85) * w,
      q = r.range(16, 30) * s;
    t += `<path d="M${n1(tx - 2 * s)} 0h${n1(4 * s)}v${n1(-q)}h${n1(-4 * s)}z" fill="${rock2}"/><path d="M${n1(tx)} ${n1(-q * 2.5)}q${n1(q * 0.9)} ${n1(q * 0.3)} ${n1(q * 0.7)} ${n1(q * 1.2)}q0 ${n1(q * 0.5)} ${n1(-q * 0.7)} ${n1(q * 0.5)}q${n1(-q * 0.7)} 0 ${n1(-q * 0.7)} ${n1(-q * 0.5)}q${n1(-q * 0.2)} ${n1(-q * 0.9)} ${n1(q * 0.7)} ${n1(-q * 1.2)}z" fill="${r() < 0.3 ? '#d985a8' : turf}"/>`;
  }
  let b = '';
  for (let i = 0; i < town; i++) {
    const bx = (-0.6 + (1.2 * (i + 0.5)) / town + r.range(-0.04, 0.04)) * w,
      bw = r.range(20, 30) * s,
      bh = r.range(20, 34) * s;
    b += `<path d="M${n1(bx - bw / 2)} 0v${n1(-bh)}h${n1(bw)}v${n1(bh)}z" fill="#e8d3b4"/><path d="M${n1(bx - bw * 0.68)} ${n1(-bh)}L${n1(bx)} ${n1(-bh - bw * 0.9)}L${n1(bx + bw * 0.68)} ${n1(-bh)}z" fill="#3f6f9e"/><rect class="tw" x="${n1(bx - bw * 0.16)}" y="${n1(-bh * 0.7)}" width="${n1(bw * 0.32)}" height="${n1(bh * 0.36)}" fill="${lit}"/>`;
  }
  if (tower)
    b += `<g transform="translate(${n1(w * 0.12)} 0) scale(${s * 1.1})"><path d="M-22 4L-17 -118H17L22 4Z" fill="#d8c4aa"/><path d="M4 4L6 -118H17L22 4Z" fill="#8d7a86"/><path d="M-22 -118h44v-8h-44zM-22 -178h44v-7h-44z" fill="#6d4a3a"/><path d="M-20 -126h5v-52h-5zM15 -126h5v-52h-5z" fill="#6d4a3a"/><path d="M-32 -185L0 -238L32 -185Z" fill="#3f6f9e"/><path d="M0 -172c-9 0-10 9-11 18-1 8-3 12-6 16h34c-3-4-5-8-6-16-1-9-2-18-11-18z" fill="#f2bd55"/><circle cx="0" cy="-134" r="4" fill="#c98a30"/></g>`;
  return `<g transform="translate(${n1(x)} ${n1(y)})"><g class="bob" style="animation-delay:${n1(-r() * 8)}s"><path d="${d}" fill="${rock}"/>${f}<path d="M${n1(-w * 1.03)} 3q${n1(w * 0.1)} ${n1(-16 * s)} ${n1(w * 0.5)} ${n1(-13 * s)}t${n1(w * 0.55)} 0t${n1(w)} ${n1(14 * s)}q${n1(-w * 0.3)} ${n1(15 * s)} ${n1(-w * 0.6)} ${n1(9 * s)}t${n1(-w * 0.6)} ${n1(4 * s)}t${n1(-w * 0.85)} ${n1(-13 * s)}z" fill="${turf}"/><path d="M${n1(-w * 1.0)} 0q${n1(w * 0.1)} ${n1(-12 * s)} ${n1(w * 0.5)} ${n1(-11 * s)}t${n1(w * 0.55)} 0t${n1(w * 0.92)} ${n1(11 * s)}q${n1(-w)} ${n1(-7 * s)} ${n1(-w * 1.97)} 0z" fill="${turf2}"/>${t}${b}</g></g>`;
};
const rings = (x, y, n, col, max, dur) =>
  Array.from(
    { length: n },
    (_, i) =>
      `<circle class="rg" cx="${x}" cy="${y}" r="${max}" fill="none" stroke="${col}" stroke-width="3" style="transform-origin:${x}px ${y}px;animation-duration:${dur}s;animation-delay:${n1((-i * dur) / n)}s"/>`,
  ).join('');
const bell = (x, y, s, f = '#f2bd55', d = '#b9782a', cls = '') =>
  `<g transform="translate(${x} ${y}) scale(${s})"><g class="${cls}"><path d="M0 0c-46 0-60 34-64 84C-68 146-84 176-106 206H106C84 176 68 146 64 84C60 34 46 0 0 0Z" fill="${f}"/><path d="M8 0c42 3 53 37 56 84C68 146 84 176 106 206H58C44 170 40 130 38 84C36 40 28 12 8 0Z" fill="${d}" opacity=".7"/><path d="M-44 42C-50 70-50 110-58 142" stroke="#fff2c8" stroke-width="9" fill="none" stroke-linecap="round" opacity=".75"/><path d="M-84 176H84M-62 66H62M-61 76H61" stroke="${d}" stroke-width="4"/><path d="M-14 0q0-22 14-22t14 22" fill="none" stroke="${d}" stroke-width="9"/></g></g>`;
/** a small warden from behind or the side. pose: 'stand' | 'pull' | 'sit' */
const warden = (
  x,
  y,
  s,
  pose,
  { c = '#2a3a5c', c2 = '#6b86b8', cape = '#8f3140', skin = '#e8b48c', hair = '#7a4a30' } = {},
) =>
  pose === 'sit'
    ? `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 0q-6-42 18-62q26-8 38 14q10 20 8 48z" fill="${cape}"/><path d="M-6 0q-2-34 16-46q16 4 18 22l30 6q12 4 10 18z" fill="${c}"/><path d="M52 -6h24q8 2 7 8H50z" fill="#5a3b2a"/><g class="nod" style="transform-origin:0px -60px"><circle cx="14" cy="-84" r="31" fill="${skin}"/><path d="M-19 -80q-6-40 34-40q36 2 32 34q-8-16-22-16q-8 20-30 14q-6 12-14 8z" fill="${hair}"/><path d="M28 -80q5 3 10 0" stroke="#5a3324" stroke-width="3" fill="none" stroke-linecap="round"/></g><path d="M8 -40q22 8 36 20" stroke="${c2}" stroke-width="12" stroke-linecap="round" fill="none"/></g>`
    : `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 0h12l1-34h-15zM4 0h12l2-34H3z" fill="#4a3226"/><path d="M-24 -26q0-50 25-52q25 2 25 52z" fill="${c}"/><path d="M-30 -14q-2-52 26-66q26 6 30 60q-28 12-56 6z" fill="${cape}"/>${pose === 'pull' ? `<path d="M-12 -66L-4 -128M14 -66L4 -120" stroke="${c2}" stroke-width="12" stroke-linecap="round"/>` : `<path d="M18 -64q14 14 16 32" stroke="${c2}" stroke-width="12" stroke-linecap="round" fill="none"/>`}<circle cx="0" cy="-100" r="30" fill="${skin}"/><path d="M-31 -96q-4-38 31-38t31 38q-6 22-31 24t-31-24z" fill="${hair}"/><path d="M-14 -128q-8 22-4 44M4 -132q4 24 0 50M18 -124q6 18 2 36" stroke="#000" stroke-opacity=".16" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M-6 -136q4-12 14-10q-6 4-4 12z" fill="${hair}"/><path d="M-26 -30q26 12 52 2" stroke="#000" stroke-opacity=".2" stroke-width="5" fill="none"/></g>`;
const beam = '#5a3a2c',
  beam2 = '#3a2430';
const loft = (win, extra = '') =>
  `<rect x="-100" y="900" width="1800" height="200" fill="${beam2}"/><rect x="-100" y="-60" width="1800" height="1040" fill="#1a1730"/><path d="M560 -60H1040V640H560Z" fill="url(#${win})"/>${extra}<path d="M-100 -60H590V700H-100ZM1010 -60H1700V700H1010Z" fill="#2b2240"/>${[0, 1, 2, 3, 4, 5, 6].map(i => `<path d="M-100 ${40 + i * 98}H590M1010 ${70 + i * 98}H1700" stroke="#201a34" stroke-width="7"/>`).join('')}<path d="M536 -60h64V720h-64zM1000 -60h64V720h-64z" fill="${beam}"/><path d="M584 -60h16V720h-16zM1000 -60h14V720h-14z" fill="#8a5a3c"/><path d="M-100 640H1700V960H-100Z" fill="${beam2}"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<path d="M${800 + (i - 4) * 150} 640L${800 + (i - 4) * 330} 960" stroke="#281826" stroke-width="7"/>`).join('')}<path d="M-100 628H1700v18H-100z" fill="#6b4634"/>`;
const defs = `<defs>${grad('sk1', [0, '#141b52'], [0.45, '#4b3f98'], [0.72, '#d9739a'], [0.9, '#ffc27a'])}${grad('sk2', [0, '#0a1238'], [0.6, '#24306e'], [1, '#5a4a9a'])}${grad('sk5', [0, '#080c22'], [0.5, '#1d1a4c'], [1, '#5b2f86'])}${rgrad('sun', [0, '#fff2c4', 1], [0.25, '#ffd48a', 0.8], [1, '#ff9a6a', 0])}${rgrad('moon', [0, '#dfe9ff', 0.9], [1, '#6f86ff', 0])}${rgrad('lamp', [0, '#ffd48a', 0.95], [0.35, '#ff9d4a', 0.42], [1, '#ff7a3c', 0])}${rgrad('cy', [0, '#c9fffb', 1], [0.3, '#5fe3e0', 0.7], [1, '#5fe3e0', 0])}${grad('mist', [0, '#7b4bd6', 0], [1, '#3d2388', 0.95])}</defs>`;
const lay = (d, s, extra = '') => `<g class="ly" style="--d:${d}">${s}</g>${extra}`;
const PLATES = [
  {
    art:
      `<rect x="-100" width="1800" height="${H}" fill="url(#sk1)"/><circle cx="1120" cy="640" r="420" fill="url(#sun)"/>` +
      lay(6, stars(3, 70, 320)) +
      lay(10, bank(4, 720, 60, '#8a5cae')) +
      lay(
        18,
        isle(5, 330, 430, 0.55, { rock: '#7a5a94', rock2: '#5c4580', turf: '#7f9a86', turf2: '#b9cf8a', town: 2 }) +
          isle(9, 1330, 340, 0.62, { rock: '#7a5a94', rock2: '#5c4580', turf: '#7f9a86', turf2: '#b9cf8a', town: 3 }) +
          isle(14, 1040, 520, 0.34, { rock: '#8f6a9c', rock2: '#74588e', turf: '#93a58c', turf2: '#c9d59a', trees: 2 }),
      ) +
      lay(34, rings(832, 254, 4, '#ffe6a8', 620, 6.4) + isle(21, 800, 510, 1.75, { town: 4, trees: 7, tower: 1 })) +
      lay(
        46,
        isle(31, 150, 650, 0.95, { rock: '#3c2f58', rock2: '#281f42', trees: 5 }) +
          isle(33, 1500, 640, 0.8, { rock: '#3c2f58', rock2: '#281f42', trees: 5 }),
      ) +
      lay(60, bank(8, 800, 80, '#4b3390')) +
      lay(84, bank(12, 862, 70, '#2f2068', 1.3)),
    text: 'People say the islands *float.* | They don\u2019t. They are *held up,* every night, by one long note.',
  },
  {
    up: 1,
    art:
      loft(
        'sk2',
        `<g class="ly" style="--d:8">${stars(5, 60, 520)}<circle cx="910" cy="190" r="190" fill="url(#moon)"/><circle cx="910" cy="190" r="42" fill="#eef3ff"/></g>`,
      ) +
      lay(
        16,
        `<path d="M-100 40H1700V-60H-100z" fill="#4a2f2a"/>` + bell(800, 150, 1.22, '#f2bd55', '#a9702c', 'toll'),
      ) +
      lay(
        30,
        `<circle cx="1010" cy="560" r="330" fill="url(#lamp)" class="fl"/><path d="M800 372V560" stroke="#d8c090" stroke-width="7"/>` +
          warden(800, 690, 1.45, 'pull', {}) +
          warden(1050, 700, 1.4, 'stand', { cape: '#3f6f5c', hair: '#d9d3c8', c2: '#9fb8a8' }) +
          `<g transform="translate(1108 640)"><path d="M-3 -40q-12 0-12 14v26h28v-26q0-14-13-14z" fill="#ffd98a"/><path d="M-18 0h34v8h-34zM-14 -30h26v-6h-26z" fill="#6b4634"/></g>`,
      ) +
      lay(
        70,
        `<path d="M-120 1100V700q90-60 150 20t140 40v200zM1720 1100V640q-90 0-130 90t-150 40v190z" fill="#120f22"/>`,
      ),
    text: 'So at midnight a warden strikes the Great Bell of Hearthmere. | And then hands over the rope, and hears the old words back:',
    quote: '\u201cI have it. Go and sleep.\u201d',
  },
  {
    up: 1,
    art:
      loft(
        'sk2',
        `<g class="ly" style="--d:8">${stars(15, 70, 520)}<circle cx="700" cy="150" r="150" fill="url(#moon)"/><path d="M700 112a38 38 0 1 0 26 66a30 30 0 1 1-26-66z" fill="#eef3ff"/></g>`,
      ) +
      lay(16, `<path d="M-100 40H1700V-60H-100z" fill="#4a2f2a"/>` + bell(800, 150, 1.22, '#cf9a48', '#7d5426')) +
      lay(
        22,
        `<g stroke="#8a78a8" stroke-width="6" stroke-linecap="round" opacity=".9">${Array.from(
          { length: 82 },
          (_, i) => {
            const c = Math.floor(i / 5) % 6,
              w = Math.floor(i / 30),
              k = i % 5,
              side = i < 60 ? 0 : 1,
              x = (side ? 1110 : 70) + c * 76,
              y = 120 + (w % 2) * 90 + (side ? 40 : 0);
            return k < 4
              ? `<path class="tal" style="animation-delay:${n1(0.4 + i * 0.035)}s" d="M${x + k * 11} ${y}v46"/>`
              : `<path class="tal" style="animation-delay:${n1(0.4 + i * 0.035)}s" d="M${x - 8} ${y + 36}L${x + 42} ${y + 8}"/>`;
          },
        ).join('')}</g>`,
      ) +
      lay(
        32,
        `<circle cx="800" cy="600" r="260" fill="url(#lamp)" class="fl" opacity=".8"/><path d="M800 372V560" stroke="#d8c090" stroke-width="7"/>` +
          warden(800, 690, 1.45, 'pull', {}),
      ) +
      lay(
        70,
        `<path d="M-120 1100V700q90-60 150 20t140 40v200zM1720 1100V640q-90 0-130 90t-150 40v190z" fill="#120f22"/>`,
      ),
    text: 'This warden has had nobody to hand it to. | Four hundred and eleven nights, and never missed one.',
  },
  {
    up: 1,
    art:
      loft(
        'sk2',
        `<g class="ly" style="--d:8">${stars(25, 60, 520)}<circle cx="640" cy="80" r="120" fill="url(#moon)"/></g>`,
      ) +
      lay(16, `<path d="M-100 40H1700V-60H-100z" fill="#4a2f2a"/>` + bell(800, 150, 1.22, '#8e7350', '#4f3b30')) +
      lay(
        32,
        `<path d="M800 372V600" stroke="#a89470" stroke-width="7"/><g class="gut"><circle cx="1010" cy="610" r="300" fill="url(#lamp)"/></g><path d="M1000 696v-44q10-8 22 0v44z" fill="#efe2c4"/><path d="M990 696h42v8h-42z" fill="#8a5a3c"/><path class="flm" d="M1011 648q-12-14 0-34q12 20 0 34z" fill="#ffd98a"/><path class="smk" d="M1011 640q-16-30 4-56t-4-60" stroke="#b9c4e6" stroke-width="4" fill="none" stroke-linecap="round"/>` +
          warden(740, 700, 1.75, 'sit', {}),
      ) +
      lay(
        70,
        `<path d="M-120 1100V700q90-60 150 20t140 40v200zM1720 1100V640q-90 0-130 90t-150 40v190z" fill="#0d0b1a"/>`,
      ),
    text: 'On the four hundred and twelfth, he sat down. | _Only for a moment._',
    cls: 'p4',
  },
  {
    art:
      `<rect x="-100" width="1800" height="${H}" fill="url(#sk5)"/>` +
      lay(6, stars(8, 90, 520)) +
      lay(12, bank(24, 660, 60, '#3d2a7c')) +
      lay(
        18,
        `<g class="sink s2">${isle(5, 330, 380, 0.55, { rock: '#3d3168', rock2: '#2c2352', turf: '#3f6070', turf2: '#5f8a86', town: 2, lit: '#6a6a90' }) + isle(9, 1330, 300, 0.62, { rock: '#3d3168', rock2: '#2c2352', turf: '#3f6070', turf2: '#5f8a86', town: 3, lit: '#6a6a90' })}</g>`,
      ) +
      lay(26, bank(28, 740, 80, '#4a2f94')) +
      lay(
        34,
        `<g class="sink">${isle(21, 800, 470, 1.75, { rock: '#352a56', rock2: '#241c40', turf: '#3a6060', turf2: '#5c8c78', town: 4, trees: 7, tower: 1, lit: '#ffcf86' })}<g transform="translate(832 214)"><circle r="150" fill="url(#cy)" class="brk"/><path d="M4 -54L-14 -28L10 -6L-16 22L8 50" stroke="#c9fffb" stroke-width="5" fill="none" class="crk"/></g></g>`,
      ) +
      `<g class="sh1"><circle cx="0" cy="0" r="54" fill="url(#cy)"/><path d="M-9 -12L8 -9L11 7L-3 15L-12 3Z" fill="#fff"/></g><g class="sh2"><circle cx="0" cy="0" r="54" fill="url(#cy)"/><path d="M-9 -12L8 -9L11 7L-3 15L-12 3Z" fill="#fff"/></g>` +
      lay(60, bank(32, 790, 90, '#5a34ae')) +
      lay(
        84,
        `<rect x="-100" y="560" width="1800" height="400" fill="url(#mist)"/>` + bank(36, 850, 80, '#2c1a66', 1.3),
      ),
    text: 'Midnight came, and nothing said so. | And in the quiet, very slowly, everything began to *fall.*',
    cls: 'p5',
  },
];
const mark = t =>
  t
    .split(' | ')
    .map(
      (p, i) =>
        `<span class="ip" style="--k:${i}">${p.replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/_(.+?)_/g, '<i>$1</i>')}</span>`,
    )
    .join(' ');
export function runIntro(ui) {
  return new Promise(done => {
    const stage = h('div.plates'),
      cap = h('div.icap'),
      pips = h('div.ipips', ...PLATES.map(() => h('u'))),
      el = h(
        'div.intro',
        stage,
        h('div.igrain'),
        cap,
        h(
          'div.ibar',
          pips,
          h('div.ihint', { html: `${gl('confirm')}` }),
          h('button.iskip', {
            onclick: e => {
              e.stopPropagation();
              end();
            },
            html: `Skip ${gl('cancel')}`,
          }),
        ),
      );
    {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const x = c.getContext('2d'),
        im = x.createImageData(128, 128),
        r = rng(4);
      for (let k = 0; k < im.data.length; k += 4) {
        const v = r() * 255;
        im.data[k] = im.data[k + 1] = im.data[k + 2] = v;
        im.data[k + 3] = 16;
      }
      x.putImageData(im, 0, 0);
      el.children[1].style.setProperty('--grain', `url(${c.toDataURL()})`);
    }
    let i = -1,
      t = 0,
      gone = false;
    const end = () => {
      if (gone) return;
      gone = true;
      G.audio.play('ui_confirm');
      el.classList.add('done');
      setTimeout(() => {
        ui.pop(L, { gone: 900 });
        done();
      }, 350);
    };
    const next = () => {
      if (gone) return;
      if (++i >= PLATES.length) return end();
      t = 0;
      const p = PLATES[i];
      const old = [...stage.children];
      old.forEach(o => {
        o.classList.add('off');
        setTimeout(() => o.remove(), 1500);
      });
      const e = h('div.plate' + (p.cls ? '.' + p.cls : ''), {
        html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${defs}${p.up ? `<g transform="translate(0 -104)">${p.art}</g>` : p.art}</svg>`,
      });
      stage.append(e);
      cap.innerHTML = `<p>${mark(p.text)}</p>${p.quote ? `<p class="iq"><span class="ip" style="--k:2">${p.quote}</span></p>` : ''}`;
      pips.childNodes.forEach((u, k) => u.classList.toggle('a', k <= i));
      if (i === 0) G.audio.play('bell_toll', { volume: 0.8 });
      if (i === 1) G.audio.play('bell_toll', { volume: 0.7, pitch: 0.9 });
      if (i === 4)
        setTimeout(() => {
          if (!gone) G.audio.play('bell_crack', { volume: 0.9 });
        }, 1400);
    };
    el.addEventListener('click', () => {
      if (t > 0.5) next();
    });
    const nav = new Nav(el, { onCancel: end, onMenu: end });
    nav.first = () => {
      if (t > 0.5) next();
    };
    const L = ui.push(el, { nav });
    L.tick = dt => {
      t += dt;
      if (t > (i === 4 ? 11 : 9.5)) next();
    };
    next();
  });
}
