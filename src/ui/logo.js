// OWNER: UI/story team. The Last Bellwarden logotype, drawn from scratch: flared, chiselled capitals; the A of WARDEN is the cracked bell.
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
const L = stem(7) + 'M20 100H58L65 68Q55 85 42 86H20Z' + spur(5, 50);
const W =
  'M-6 0H32Q26 5 28 16L44 68L57 26L53 14Q50 4 43 0H80Q74 5 76 16L91 68L104 20Q107 6 97 0H124Q116 6 112 20L87 104H82L63 44L42 104H37L10 16Q7 5 -6 0Z';
const R =
  stem(7) +
  'M20 0H42Q66 3 66 28Q66 50 46 56L68 90Q73 98 82 100H54L30 58H20V46H34Q48 44 48 28Q48 14 35 12H20Z' +
  spur(5, 50);
const D = stem(7) + 'M20 0H38Q78 4 78 50Q78 96 38 100H20V87H34Q59 84 59 50Q59 16 34 13H20Z' + spur(5, 50);
const N = 'M0 0H26L70 72V20Q70 6 62 0H88Q80 6 80 20V104H76L16 24V80Q16 94 24 100H-1Q7 94 7 80V20Q7 6 0 0Z';
const T = stem(28) + 'M2 0H71L74 28Q66 14 54 13H19Q7 14 -1 28Z';
const H = stem(7) + stem(56) + 'M20 43H60V57H20Z';
const As = 'M34 -3H40L70 84Q74 96 82 100H46Q54 95 51 84L48 74H24L21 84Q18 95 26 100H-6Q4 96 8 84ZM28 62H44L36 36Z';
const S =
  'M62 4V30H58Q50 12 36 11Q22 12 22 24Q23 34 40 41Q66 51 66 74Q65 101 36 103Q22 103 14 97L8 103H5V70H9Q18 91 36 91Q49 90 49 78Q48 67 30 59Q6 49 6 27Q8 0 35 -2Q48 -2 55 3L59 -2H62Z';
// the bell: crown loop, shoulders, waist, flared lip. evenodd leaves the inner arch open so it still reads as an A
const A =
  'M50 -9Q58 -9 58 -1Q58 4 55 6Q75 11 78 42Q80 68 90 82Q97 91 104 96V102H-4V96Q3 91 10 82Q20 68 22 42Q25 11 45 6Q42 4 42 -1Q42 -9 50 -9ZM50 -4.500Q46.500 -4.500 46.500 -1Q46.500 2 50 2Q53.500 2 53.500 -1Q53.500 -4.500 50 -4.500ZM33 88H67Q62 78 61 66H39Q38 78 33 88Z';
const crack = 'M60 6L52 22L62 33L49 47L58 58L51 66L54 66L64 57L55 46L69 33L59 22L66 8Z';
let uid = 0;
export function logo({ anim = true } = {}) {
  const k = 'bl' + uid++,
    L1 = [
      [B, 0],
      [E, 78],
      [L, 153],
      [L, 225],
      [W, 287],
      [R, 509],
      [D, 595],
      [E, 685],
      [N, 763],
    ],
    top = [
      [T, 0],
      [H, 94],
      [E, 198],
      [L, 322],
      [As, 408],
      [S, 504],
      [T, 588],
    ];
  const glyphs =
    top
      .map(
        ([d, x]) =>
          `<path class="lt" fill-rule="${d === As ? 'evenodd' : 'nonzero'}" transform="translate(${260 + x * 0.5} -88) scale(.5)" d="${d}"/>`,
      )
      .join('') + L1.map(([d, x]) => `<path class="lt" transform="translate(${x} 0)" d="${d}"/>`).join('');
  const bell = `<path class="lt bellA" transform="translate(387 4) rotate(-6 50 0) scale(1.08)" fill-rule="evenodd" d="${A}"/>`;
  return `<svg class="logo${anim ? ' in' : ''}" viewBox="-30 -112 911 278" role="img" aria-label="The Last Bellwarden">
<defs>
<linearGradient id="${k}g" x1="0" y1="-10" x2="0" y2="118" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fffbe6"/><stop offset=".22" stop-color="#ffe2a0"/><stop offset=".48" stop-color="#f0b84e"/><stop offset=".52" stop-color="#c47f25"/><stop offset=".8" stop-color="#ffcf73"/><stop offset="1" stop-color="#8a4c17"/></linearGradient>
<linearGradient id="${k}d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b3152"/><stop offset="1" stop-color="#060d1a"/></linearGradient>
<filter id="${k}b" x="-5%" y="-20%" width="110%" height="150%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="1.500" result="b"/><feSpecularLighting in="b" surfaceScale="3.200" specularConstant=".95" specularExponent="22" lighting-color="#fff6d8" result="s"><feDistantLight azimuth="235" elevation="38"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s"/><feDiffuseLighting in="b" surfaceScale="2.600" diffuseConstant="1.080" lighting-color="#ffffff" result="df"><feDistantLight azimuth="245" elevation="52"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="df" operator="arithmetic" k1="1.150" k2=".1" result="m"/><feComposite in="m" in2="SourceAlpha" operator="in" result="m"/><feMerge><feMergeNode in="m"/><feMergeNode in="s"/></feMerge></filter>
<filter id="${k}o" x="-10%" y="-20%" width="120%" height="170%"><feMorphology in="SourceAlpha" operator="dilate" radius="5" result="a"/><feGaussianBlur in="a" stdDeviation="1.100" result="a"/><feComponentTransfer in="a" result="a"><feFuncA type="linear" slope="6" intercept="-1.500"/></feComponentTransfer><feFlood flood-color="#0b1628"/><feComposite in2="a" operator="in" result="ink"/><feOffset in="ink" dy="6" result="lo"/><feGaussianBlur in="a" stdDeviation="9" result="gl"/><feFlood flood-color="#050b16" flood-opacity=".75"/><feComposite in2="gl" operator="in" result="gl"/><feOffset in="gl" dy="10" result="gl"/><feMerge><feMergeNode in="gl"/><feMergeNode in="lo"/><feMergeNode in="ink"/></feMerge></filter>
<filter id="${k}c" x="-150%" y="-60%" width="400%" height="220%"><feGaussianBlur stdDeviation="5"/></filter></defs>
<g filter="url(#${k}o)">${glyphs}${bell}</g>
<g fill="url(#${k}g)" filter="url(#${k}b)">${glyphs}${bell}</g>
<g transform="translate(387 4) rotate(-6 50 0) scale(1.08)" class="crack"><path d="${crack}" fill="#07121f"/><path d="${crack}" fill="#5fe3e0" filter="url(#${k}c)" class="cg"/><path d="M61 10L54.500 22L65 33L51.500 46.500L60.500 57.500L53 65" fill="none" stroke="#c9fffb" stroke-width="2.200" stroke-linejoin="miter"/></g>
<g class="clap" transform="translate(387 4) rotate(-6 50 0) scale(1.08)"><path d="M48.500 84h3l1.500 26h-6z" fill="#8a5a1e"/><circle cx="50" cy="114" r="8" fill="#0b1628"/><circle cx="50" cy="113" r="6.200" fill="url(#${k}g)"/></g>
<g class="rule" stroke="#e9b44c" stroke-width="1.600" fill="none"><path d="M6 128H393M489 128H845M60 -63H232M620 -63H792" opacity=".85"/><path d="M40 134H379M503 134H811" opacity=".35"/></g></svg>`;
}
