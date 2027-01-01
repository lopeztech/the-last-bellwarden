// OWNER: UI/story team. The game's logotype, drawn from scratch: flared, chiselled capitals, with the egg in the O and somebody looking out of it.
import { TITLE } from '../data/names.js';

const stem = (x, w = 17, a = 0, b = 100, f = 7) =>
  `M${x - f} ${a}H${x + w + f}Q${x + w} ${a + 7} ${x + w} ${a + 20}V${b - 20}Q${x + w} ${b - 7} ${x + w + f} ${b}H${x - f}Q${x} ${b - 7} ${x} ${b - 20}V${a + 20}Q${x} ${a + 7} ${x - f} ${a}Z`;
const spur = (x, y) => `M${x} ${y - 9}L${x + 8} ${y}L${x} ${y + 9}L${x - 8} ${y}Z`;
const B =
  stem(7) +
  'M20 0H40Q62 3 62 24Q62 41 47 47Q68 53 68 75Q68 97 42 100H20V88H37Q50 86 50 73Q50 56 34 54H20V42H33Q45 40 45 26Q45 13 34 12H20Z' +
  spur(5, 50);
const E =
  stem(7) +
  'M20 0H60L64 25Q55 14 44 13H20ZM20 43H40Q47 43 51 34V67Q47 57 40 57H20ZM20 100H62L67 72Q57 86 45 87H20Z' +
  spur(5, 50);
const M =
  'M-2 0H22L50 60L78 0H102Q95 6 95 20V80Q95 94 102 100H72Q79 94 79 80V34L54 88H46L20 34V80Q20 94 27 100H-2Q5 94 5 80V20Q5 6 -2 0Z';
const R =
  stem(7) +
  'M20 0H42Q66 3 66 28Q66 50 46 56L68 90Q73 98 82 100H54L30 58H20V46H34Q48 44 48 28Q48 14 35 12H20Z' +
  spur(5, 50);
const D = stem(7) + 'M20 0H38Q78 4 78 50Q78 96 38 100H20V87H34Q59 84 59 50Q59 16 34 13H20Z' + spur(5, 50);
const N = 'M0 0H26L70 72V20Q70 6 62 0H88Q80 6 80 20V104H76L16 24V80Q16 94 24 100H-1Q7 94 7 80V20Q7 6 0 0Z';
const T = stem(28) + 'M2 0H71L74 28Q66 14 54 13H19Q7 14 -1 28Z';
const H = stem(7) + stem(56) + 'M20 43H60V57H20Z';
const As = 'M34 -3H40L70 84Q74 96 82 100H46Q54 95 51 84L48 74H24L21 84Q18 95 26 100H-6Q4 96 8 84ZM28 62H44L36 36Z';
const Gg =
  'M93 4V37H87Q80 10 54 9C32 9 19 26 19 50S32 92 54 92Q66 92 74 87V64Q74 57 65 55V50H103V55Q95 57 95 64V93Q76 104 52 104C18 104 -2 80 -2 50S18 -4 52 -4Q69 -4 79 3Q85 7 88 0Z';
const S =
  'M61 2V33H55Q49 9 33 9Q21 9 21 20Q21 31 37 38Q67 51 67 75Q67 104 33 104Q20 104 12 98Q7 95 5 102H-1V69H5Q12 92 32 92Q47 92 47 80Q47 69 28 60Q1 48 1 23Q1 -4 32 -4Q44 -4 50 2Q54 5 56 0Z';
const Ap = 'M0 -4H24Q27 -4 26 3L13 38H6L9 18H0Z';
const Cc =
  'M91 2V35H85Q78 10 54 9C32 9 19 26 19 50S32 91 54 91Q74 91 86 68H92L88 96Q74 104 52 104C18 104 -2 80 -2 50S18 -4 52 -4Q69 -4 78 3Q83 6 86 -2Z';
const F = stem(7) + 'M20 0H60L64 25Q55 14 44 13H20ZM20 43H40Q47 43 51 34V67Q47 57 40 57H20Z' + spur(5, 50);
const J = 'M22 0H52Q46 7 46 20V76Q46 108 12 110Q-2 110 -6 102L2 94Q8 100 16 98Q28 95 28 78V20Q28 7 22 0Z';
const K = stem(7) + 'M20 46L46 14Q51 5 44 0H74Q62 5 55 15L37 38L62 84Q68 96 78 100H50L28 54L20 62Z' + spur(5, 50);
const L = stem(7) + 'M20 100H58L65 68Q55 85 42 86H20Z' + spur(5, 50);
const P = stem(7) + 'M20 0H42Q66 3 66 30Q66 58 38 59H20V47H34Q48 45 48 30Q48 14 35 12H20Z' + spur(5, 50);
const U =
  'M-2 0H30Q24 7 24 20V66Q24 90 44 90Q64 90 64 66V20Q64 7 58 0H86Q80 7 80 20V68Q80 104 43 104Q6 104 6 68V20Q6 7 -2 0Z';
const Vv = 'M-6 0H30Q24 5 27 16L46 72L64 16Q67 5 60 0H88Q80 5 76 16L46 104H38L6 16Q2 5 -6 0Z';
const W =
  'M-6 0H32Q26 5 28 16L44 68L57 26L53 14Q50 4 43 0H80Q74 5 76 16L91 68L104 20Q107 6 97 0H124Q116 6 112 20L87 104H82L63 44L42 104H37L10 16Q7 5 -6 0Z';
const X =
  'M-2 0H32Q27 5 32 14L42 32L54 14Q59 5 53 0H82Q74 4 67 14L51 44L72 84Q78 95 86 100H50Q56 95 52 86L40 62L26 86Q21 95 27 100H-4Q5 95 12 86L32 50L10 14Q4 4 -2 0Z';
const Y =
  'M-6 0H30Q24 5 29 14L43 42L56 14Q60 5 54 0H82Q74 4 68 14L49 54V80Q49 94 56 100H24Q31 94 31 80V56L8 14Q2 4 -6 0Z';
const Z = 'M4 0H72V6L24 87H50Q62 86 72 70L68 100H-2V94L46 13H24Q12 14 4 28Z';
// the letter the egg sits in
const O =
  'M52 -4C86 -4 106 20 106 50S86 104 52 104S-2 80 -2 50S18 -4 52 -4ZM52 10C31 10 19 27 19 50S31 90 52 90S85 73 85 50S73 10 52 10Z';
const egg = 'M52 17C68 17 79 42 79 58C79 75 67 85 52 85S25 75 25 58C25 42 36 17 52 17Z';
/** the hole in the shell, and the two eyes in it */
const hole = 'M29 48L37 42L43 49L51 40L58 48L66 41L75 47L76 62L68 69L60 63L52 71L44 64L36 69L28 61Z';
/** each letter and how far it is to the next one */
const LETTERS = {
  A: [As, 88], B: [B, 84], C: [Cc, 98], D: [D, 88], E: [E, 80], F: [F, 74], G: [Gg, 112], H: [H, 86], I: [stem(7), 42],
  J: [J, 60], K: [K, 84], L: [L, 72], M: [M, 108], N: [N, 98], O: [O, 116], P: [P, 74], R: [R, 92], S: [S, 76],
  T: [T, 86], U: [U, 92], V: [Vv, 84], W: [W, 124], X: [X, 88], Y: [Y, 78], Z: [Z, 80], '\u2019': [Ap, 30], ' ': ['', 38],
}; // prettier-ignore
const HOLED = new Set([As, O]);
/** Letters side by side: [path, x] for each, and how wide they are together */
function set(text) {
  let x = 0;
  const list = [...text].map(c => {
    const [d, step] = LETTERS[c];
    x += step;
    return [d, x - step];
  });
  return { list, width: x };
}
let uid = 0;
export function logo({ anim = true } = /** @type {any} */ ({})) {
  const k = 'bl' + uid++,
    small = 0.52,
    top = set(TITLE[0].toUpperCase()),
    big = set(TITLE[1].toUpperCase()),
    left = (big.width - top.width * small) / 2,
    right = left + top.width * small,
    draw = (/** @type {any[]} */ [d, x], place) =>
      d && `<path class="lt" fill-rule="${HOLED.has(d) ? 'evenodd' : 'nonzero'}" transform="${place(x)}" d="${d}"/>`;
  const glyphs =
    top.list.map(g => draw(g, x => `translate(${left + x * small} -92) scale(${small})`)).join('') +
    big.list.map(g => draw(g, x => `translate(${x} 0)`)).join('');
  return `<svg class="logo${anim ? ' in' : ''}" viewBox="-34 -112 1098 278" role="img" aria-label="${TITLE.join(' ')}">
<defs>
<linearGradient id="${k}g" x1="0" y1="-10" x2="0" y2="118" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fffbe6"/><stop offset=".22" stop-color="#ffe2a0"/><stop offset=".48" stop-color="#f0b84e"/><stop offset=".52" stop-color="#c47f25"/><stop offset=".8" stop-color="#ffcf73"/><stop offset="1" stop-color="#8a4c17"/></linearGradient>
<radialGradient id="${k}e" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#fffdf2"/><stop offset=".6" stop-color="#f6dfb4"/><stop offset="1" stop-color="#c98f58"/></radialGradient>
<linearGradient id="${k}d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b3152"/><stop offset="1" stop-color="#060d1a"/></linearGradient>
<filter id="${k}b" x="-5%" y="-20%" width="110%" height="150%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="1.500" result="b"/><feSpecularLighting in="b" surfaceScale="3.200" specularConstant=".95" specularExponent="22" lighting-color="#fff6d8" result="s"><feDistantLight azimuth="235" elevation="38"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s"/><feDiffuseLighting in="b" surfaceScale="2.600" diffuseConstant="1.080" lighting-color="#ffffff" result="df"><feDistantLight azimuth="245" elevation="52"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="df" operator="arithmetic" k1="1.150" k2=".1" result="m"/><feComposite in="m" in2="SourceAlpha" operator="in" result="m"/><feMerge><feMergeNode in="m"/><feMergeNode in="s"/></feMerge></filter>
<filter id="${k}o" x="-10%" y="-20%" width="120%" height="170%"><feMorphology in="SourceAlpha" operator="dilate" radius="5" result="a"/><feGaussianBlur in="a" stdDeviation="1.100" result="a"/><feComponentTransfer in="a" result="a"><feFuncA type="linear" slope="6" intercept="-1.500"/></feComponentTransfer><feFlood flood-color="#0b1628"/><feComposite in2="a" operator="in" result="ink"/><feOffset in="ink" dy="6" result="lo"/><feGaussianBlur in="a" stdDeviation="9" result="gl"/><feFlood flood-color="#050b16" flood-opacity=".75"/><feComposite in2="gl" operator="in" result="gl"/><feOffset in="gl" dy="10" result="gl"/><feMerge><feMergeNode in="gl"/><feMergeNode in="lo"/><feMergeNode in="ink"/></feMerge></filter>
<filter id="${k}c" x="-150%" y="-60%" width="400%" height="220%"><feGaussianBlur stdDeviation="5"/></filter></defs>
<g filter="url(#${k}o)">${glyphs}</g>
<g fill="url(#${k}g)" filter="url(#${k}b)">${glyphs}</g>
<g class="egg" transform="translate(${big.list.find(g => g[0] === O)[1]} 0)"><path d="${egg}" fill="#0b1628" stroke="#0b1628" stroke-width="7"/><path d="${egg}" fill="url(#${k}e)"/><g fill="#9a68dc" opacity=".8"><circle cx="45" cy="29" r="4"/><circle cx="64" cy="35" r="3"/><circle cx="41" cy="77" r="3.500"/><circle cx="64" cy="76" r="4.500"/></g><path d="${hole}" fill="#ff9a30" filter="url(#${k}c)" class="cg"/><path d="${hole}" fill="#2a1030"/><g class="eyes"><ellipse cx="43" cy="56" rx="6.500" ry="7.500" fill="#fff"/><ellipse cx="61" cy="56" rx="6.500" ry="7.500" fill="#fff"/><circle cx="44.500" cy="56" r="4.400" fill="#2a1438"/><circle cx="59.500" cy="56" r="4.400" fill="#2a1438"/><circle cx="43" cy="54" r="1.500" fill="#fff"/><circle cx="58" cy="54" r="1.500" fill="#fff"/></g></g>
<g class="rule" stroke="#e9b44c" stroke-width="1.600" fill="none"><path d="M6 128H1024M${left - 160} -63H${left - 22}M${right + 14} -63H${right + 152}" opacity=".85"/><path d="M50 134H980" opacity=".35"/></g></svg>`;
}
