// OWNER: UI/story team. The Bram and the Dragon's Egg logotype, drawn from scratch: flared, chiselled capitals, with the egg in the O and somebody looking out of it.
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
// the letter the egg sits in
const O =
  'M52 -4C86 -4 106 20 106 50S86 104 52 104S-2 80 -2 50S18 -4 52 -4ZM52 10C31 10 19 27 19 50S31 90 52 90S85 73 85 50S73 10 52 10Z';
const egg = 'M52 17C68 17 79 42 79 58C79 75 67 85 52 85S25 75 25 58C25 42 36 17 52 17Z';
/** the hole in the shell, and the two eyes in it */
const hole = 'M29 48L37 42L43 49L51 40L58 48L66 41L75 47L76 62L68 69L60 63L52 71L44 64L36 69L28 61Z';
let uid = 0;
export function logo({ anim = true } = {}) {
  const k = 'bl' + uid++,
    big = [
      [D, 0],
      [R, 88],
      [As, 180],
      [Gg, 268],
      [O, 380],
      [N, 496],
      [Ap, 590],
      [S, 620],
      [E, 722],
      [Gg, 802],
      [Gg, 914],
    ],
    top = [
      [B, 0],
      [R, 84],
      [As, 176],
      [M, 266],
      [As, 412],
      [N, 500],
      [D, 598],
      [T, 726],
      [H, 812],
      [E, 898],
    ];
  const glyphs =
    top
      .map(
        ([d, x]) =>
          `<path class="lt" fill-rule="${d === As ? 'evenodd' : 'nonzero'}" transform="translate(${252 + x * 0.52} -92) scale(.52)" d="${d}"/>`,
      )
      .join('') +
    big
      .map(
        ([d, x]) =>
          `<path class="lt" fill-rule="${d === O || d === As ? 'evenodd' : 'nonzero'}" transform="translate(${x} 0)" d="${d}"/>`,
      )
      .join('');
  return `<svg class="logo${anim ? ' in' : ''}" viewBox="-30 -112 1078 278" role="img" aria-label="Bram and the Dragon’s Egg">
<defs>
<linearGradient id="${k}g" x1="0" y1="-10" x2="0" y2="118" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fffbe6"/><stop offset=".22" stop-color="#ffe2a0"/><stop offset=".48" stop-color="#f0b84e"/><stop offset=".52" stop-color="#c47f25"/><stop offset=".8" stop-color="#ffcf73"/><stop offset="1" stop-color="#8a4c17"/></linearGradient>
<radialGradient id="${k}e" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#fffdf2"/><stop offset=".6" stop-color="#f6dfb4"/><stop offset="1" stop-color="#c98f58"/></radialGradient>
<linearGradient id="${k}d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b3152"/><stop offset="1" stop-color="#060d1a"/></linearGradient>
<filter id="${k}b" x="-5%" y="-20%" width="110%" height="150%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="1.500" result="b"/><feSpecularLighting in="b" surfaceScale="3.200" specularConstant=".95" specularExponent="22" lighting-color="#fff6d8" result="s"><feDistantLight azimuth="235" elevation="38"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s"/><feDiffuseLighting in="b" surfaceScale="2.600" diffuseConstant="1.080" lighting-color="#ffffff" result="df"><feDistantLight azimuth="245" elevation="52"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="df" operator="arithmetic" k1="1.150" k2=".1" result="m"/><feComposite in="m" in2="SourceAlpha" operator="in" result="m"/><feMerge><feMergeNode in="m"/><feMergeNode in="s"/></feMerge></filter>
<filter id="${k}o" x="-10%" y="-20%" width="120%" height="170%"><feMorphology in="SourceAlpha" operator="dilate" radius="5" result="a"/><feGaussianBlur in="a" stdDeviation="1.100" result="a"/><feComponentTransfer in="a" result="a"><feFuncA type="linear" slope="6" intercept="-1.500"/></feComponentTransfer><feFlood flood-color="#0b1628"/><feComposite in2="a" operator="in" result="ink"/><feOffset in="ink" dy="6" result="lo"/><feGaussianBlur in="a" stdDeviation="9" result="gl"/><feFlood flood-color="#050b16" flood-opacity=".75"/><feComposite in2="gl" operator="in" result="gl"/><feOffset in="gl" dy="10" result="gl"/><feMerge><feMergeNode in="gl"/><feMergeNode in="lo"/><feMergeNode in="ink"/></feMerge></filter>
<filter id="${k}c" x="-150%" y="-60%" width="400%" height="220%"><feGaussianBlur stdDeviation="5"/></filter></defs>
<g filter="url(#${k}o)">${glyphs}</g>
<g fill="url(#${k}g)" filter="url(#${k}b)">${glyphs}</g>
<g class="egg" transform="translate(380 0)"><path d="${egg}" fill="#0b1628" stroke="#0b1628" stroke-width="7"/><path d="${egg}" fill="url(#${k}e)"/><g fill="#9a68dc" opacity=".8"><circle cx="45" cy="29" r="4"/><circle cx="64" cy="35" r="3"/><circle cx="41" cy="77" r="3.500"/><circle cx="64" cy="76" r="4.500"/></g><path d="${hole}" fill="#ff9a30" filter="url(#${k}c)" class="cg"/><path d="${hole}" fill="#2a1030"/><g class="eyes"><ellipse cx="43" cy="56" rx="6.500" ry="7.500" fill="#fff"/><ellipse cx="61" cy="56" rx="6.500" ry="7.500" fill="#fff"/><circle cx="44.500" cy="56" r="4.400" fill="#2a1438"/><circle cx="59.500" cy="56" r="4.400" fill="#2a1438"/><circle cx="43" cy="54" r="1.500" fill="#fff"/><circle cx="58" cy="54" r="1.500" fill="#fff"/></g></g>
<g class="rule" stroke="#e9b44c" stroke-width="1.600" fill="none"><path d="M6 128H1012M90 -63H232M770 -63H912" opacity=".85"/><path d="M50 134H968" opacity=".35"/></g></svg>`;
}
