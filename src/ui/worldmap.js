// The world of the Sky Run, drawn as one picture: six islands along a path, lowest first. It shows where Leo is, what is done, and what the next island still asks for.
import { h } from './dom.js';
import { icon } from './icons.js';
import { FACES } from './faces.js';
import { locked } from '../core/edition.js';
import { ROADS, roadOf } from '../world/dash/course.js';
import { isOpen, wanting, MEDALS, medalsOf, TO_OPEN } from '../world/dash/growth.js';
import { extrasOpen } from '../world/dash/extras.js';
import { card, button, stampsEl, far, times } from './dash.js';

const WIDE = 360,
  TALL = 1080;
/** Where each island floats, in the picture's own units, and what stands on it. Each drawing is 150 wide with the grass at y 62. */
const PLACES = {
  sunset: {
    at: [104, 965],
    top: '#e8a070',
    rock: '#7a4a6e',
    art: `<path d="M18 62V38h114v24h-16a16 20 0 0 0-32 0h-18a16 20 0 0 0-32 0z" fill="#e6cdb4"/><path d="M14 32h122v8H14z" fill="#fff0d8"/><path d="M26 32v-8h8v8m20 0v-8h8v8m26 0v-8h8v8m20 0v-8h8v8" fill="#c9a58c"/><circle cx="118" cy="10" r="10" fill="#ffd27a"/>`,
  },
  meadow: {
    at: [252, 800],
    top: '#7cc356',
    rock: '#7b5a44',
    art: `<path d="M58 62l6-38h20l6 38z" fill="#fff3dc"/><path d="M60 26l14-16 14 16z" fill="#d8573c"/><g stroke="#8a5a34" stroke-width="4" stroke-linecap="round"><path d="M74 28L52 8M74 28l22-20M74 28L54 50M74 28l20 22"/></g><circle cx="74" cy="28" r="4" fill="#5b3a22"/><circle cx="116" cy="50" r="13" fill="#4f9a3c"/><path d="M113 50h6v13h-6z" fill="#6b4630"/><rect x="18" y="47" width="28" height="15" rx="6" fill="#edc25a"/><path d="M28 47v15m9-15v15" stroke="#b8862c" stroke-width="2"/>`,
  },
  vault: {
    at: [104, 640],
    top: '#8f93a8',
    rock: '#3d4462',
    art: `<path d="M26 62V22l12-10h74l12 10v40z" fill="#697094"/><path d="M20 20h110v8H20z" fill="#99a1c4"/><path d="M54 62V44a21 21 0 0 1 42 0v18z" fill="#1a2038"/><path d="M75 24v16" stroke="#cfd6ea" stroke-width="3"/><path d="M60 40h30q-3 14-15 14T60 40z" fill="#e8eefc"/><path d="M38 38q-7 7 0 13 7-6 0-13zm74 0q-7 7 0 13 7-6 0-13z" fill="#ffb347"/>`,
  },
  storm: {
    at: [256, 480],
    top: '#4f5f9c',
    rock: '#262c55',
    art: `<path d="M62 62l4-26h16l4 26z" fill="#8c98cf"/><path d="M62 38l12-14 12 14z" fill="#39447e"/><path d="M30 26a14 14 0 0 1 14-15 20 20 0 0 1 36-4 15 15 0 0 1 26 8 11 11 0 0 1 4 21H38a10 10 0 0 1-8-10z" fill="#aab4e4"/><path d="M104 32L90 50h10l-6 14 20-20h-10l8-12z" fill="#ffe27a"/><path d="M40 36l-8 14h7l-5 12 14-17h-7l5-9z" fill="#ffe27a"/>`,
  },
  nest: {
    at: [106, 320],
    top: '#a8402a',
    rock: '#3a1a24',
    art: `<path d="M16 62l30-44 14 14 14-22 16 20 14-10 30 42z" fill="#5a2a30"/><path d="M62 26l12-16 14 18-7 8-6-7-7 9z" fill="#ff8a34"/><path d="M40 52h70q-4 16-35 16T40 52z" fill="#8b5a34"/><path d="M38 52l76-3M44 58l64-7M46 51l60 10" stroke="#c98c50" stroke-width="3" stroke-linecap="round"/><ellipse cx="75" cy="42" rx="11" ry="14" fill="#fff0c8"/><path d="M70 36l3 4m6-6l-2 5m2 8l-4 3" stroke="#e08a3c" stroke-width="3" stroke-linecap="round"/>`,
  },
  pass: {
    at: [248, 150],
    top: '#f2f7ff',
    rock: '#54699c',
    art: `<path d="M8 62L44 8l20 28L88 2l54 60z" fill="#7d94c8"/><path d="M44 8L28 32l9-3 7 7 7-8 7 1zM88 2L68 32l10-4 9 9 9-10 14 4z" fill="#fff"/><path d="M22 62l9-20 9 20zm82 0l8-18 8 18z" fill="#2f6a58"/><ellipse cx="74" cy="54" rx="9" ry="12" fill="#bfe6ff"/><path d="M70 50l3 3m5-5l-2 5" stroke="#5f9fd0" stroke-width="2.5" stroke-linecap="round"/>`,
  },
};
const at = r => PLACES[r.id].at;
/** From the middle of one island to the middle of the next, as a curve through the sky */
const curve = ([x, y], [u, v]) => `M${x} ${y} C${x} ${y - 78} ${u} ${v + 92} ${u} ${v}`;
const point = ([x, y], [u, v], t) => {
  const s = 1 - t,
    mix = (a, b, c, d) => s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
  return [mix(x, x, u, u), mix(y, y - 78, v + 92, v)];
};
const island = ({ top, rock, art }) =>
  `<svg viewBox="0 0 150 116" aria-hidden="true"><path d="M8 62q20 34 44 38l20 15 18-14q36-10 52-39z" fill="${rock}"/><path d="M40 78l14 20 8-24zm44 0l6 22 14-26z" fill="#0003"/>${art}<path d="M4 62q12-7 71-7t71 7q-8 15-25 11-11 9-25 1-12 10-27 1-12 8-25 0-36 5-44-13z" fill="${top}"/><path d="M12 61q20-5 63-5t63 5" stroke="#fff6" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>`;
const cloud = (x, y, s, o) =>
  `<path transform="translate(${x} ${y}) scale(${s})" opacity="${o}" d="M0 20a16 16 0 0 1 18-16 24 24 0 0 1 44-2 18 18 0 0 1 28 14 10 10 0 0 1-2 20H8A10 10 0 0 1 0 20z" fill="#fff"/>`;

/** The sky behind, and the path: gold as far as Leo has come */
function scene(kept) {
  let way = '',
    stars = '';
  for (let i = 1; i < 46; i++)
    stars += `<circle cx="${(i * 83) % WIDE}" cy="${(i * 47) % 480}" r="${0.7 + (i % 3) * 0.5}" opacity="${0.35 + (i % 4) * 0.15}"/>`;
  for (let i = 1; i < ROADS.length; i++) {
    const a = at(ROADS[i - 1]),
      b = at(ROADS[i]),
      done = Math.min(TO_OPEN, kept.ends[ROADS[i - 1].id] ?? 0),
      open = isOpen(kept, ROADS[i].id);
    way += `<path d="${curve(a, b)}" stroke="#0a142b" stroke-opacity=".55" stroke-width="13"/><path d="${curve(a, b)}" stroke="${open ? '#ffd27a' : '#aab8d8'}" stroke-width="5" ${open ? '' : 'stroke-dasharray="1 13" opacity=".8"'}/>`;
    // one stone for each finish that opens the next island
    for (let n = 0; n < TO_OPEN; n++) {
      const [x, y] = point(a, b, 0.36 + n * 0.1);
      way += `<circle class="dstone${n < done ? ' got' : ''}" cx="${x}" cy="${y}" r="8.5" fill="${n < done ? '#ffe9a8' : '#1b2a4c'}" stroke="${n < done ? '#a8701c' : '#aab8d8'}" stroke-width="3"/>`;
    }
  }
  return `<svg class="dsky" viewBox="0 0 ${WIDE} ${TALL}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="dskyfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16244d"/><stop offset=".32" stop-color="#43306b"/><stop offset=".55" stop-color="#2f4a8c"/><stop offset=".78" stop-color="#5b8fc4"/><stop offset="1" stop-color="#e79a6c"/></linearGradient></defs><rect width="${WIDE}" height="${TALL}" fill="url(#dskyfill)"/><g fill="#fff">${stars}</g>${cloud(222, 985, 1.3, 0.35)}${cloud(-30, 800, 1.2, 0.3)}${cloud(250, 650, 1, 0.16)}${cloud(-20, 490, 1.2, 0.14)}${cloud(240, 330, 1.1, 0.12)}<g fill="none" stroke-linecap="round">${way}</g></svg>`;
}
const pct = (v, of) => `${(v / of) * 100}%`;
const put = (e, [x, y]) => {
  e.style.left = pct(x, WIDE);
  e.style.top = pct(y, TALL);
};

const extraWay = (id, name, text, end, more) =>
  h('button.dextra', { nav: true, onclick: () => end(id) }, h('b', name), h('small', text), more);

/** Resolves to the id of the road picked, 'day' or 'long' for a run of another kind, or null. day: what today brings. fresh: a road that has only just opened */
export const mapCard = ({ kept, here, day, fresh = null, openAll = false }) => {
  const spots = new Map(),
    leo = h('span.dleo', { 'aria-hidden': 'true' }, h('img', { src: FACES.Leo, alt: '' })),
    from = here ?? roadOf(kept.road);
  const spot = (r, i) => {
    const open = isOpen(kept, r.id),
      buy = locked(`dash:${r.id}`),
      n = wanting(kept, r.id),
      medals = medalsOf(kept, r.id),
      done = (kept.ends[r.id] ?? 0) > 0,
      // only the first shut island says what it takes: the others come after it
      next = !open && isOpen(kept, ROADS[i - 1].id),
      text = buy
        ? 'In the full game'
        : open
          ? r === here
            ? 'You are here'
            : done
              ? 'Finished'
              : 'New'
          : next
            ? `Finish ${ROADS[i - 1].name} ${times(n)}`
            : '';
    const e = h(
      `button.droad.${r.id}` +
        (r === here ? '.here' : '') +
        (r === fresh ? '.fresh' : '') +
        (open && !buy ? '' : '.shut'),
      { nav: open || buy, disabled: !open && !buy, onclick: () => pick(r.id) },
      h('span.disle', { html: island(PLACES[r.id]) }),
      open && !buy ? h('span.dnum', i + 1) : h('span.dnum', { html: icon('lock') }),
      h('b', r.name),
      text ? h('small', text) : '',
      open && !buy
        ? h(
            'span.dpips',
            { 'aria-label': `${medals.length} of ${MEDALS.length} medals` },
            ...MEDALS.map(m => h(medals.includes(m) ? 'i.medal.on' : 'i.medal')),
          )
        : '',
    );
    put(e, at(r));
    spots.set(r, e);
    return e;
  };
  let pick;
  const shown = card(
    (box, end) => {
      pick = end;
      box.classList.add('dworld');
      const view = h('div.dview', h('div.dland', h('div', { html: scene(kept) }), ...ROADS.map(spot), leo));
      put(leo, at(from));
      box.append(
        h('h2', fresh ? 'A new road is open' : 'World map'),
        view,
        h(
          'div.dunder',
          extrasOpen(kept)
            ? h(
                'div.dextras',
                extraWay(
                  'day',
                  "Today's Road",
                  kept.day.date === day.date && kept.day.done ? 'Done. Another tomorrow' : day.road.name,
                  end,
                  stampsEl(kept),
                ),
                extraWay(
                  'long',
                  'The Long Run',
                  kept.long.best ? `Furthest ${far(kept.long.best)}` : 'Until you are caught',
                  end,
                ),
              )
            : '',
          h(
            'div.cbs',
            openAll && !kept.all ? button('Open them all, for testing', () => end('all')) : '',
            button('Back', () => end(null)),
          ),
        ),
      );
    },
    { back: null },
  );
  const see = r => {
    const e = spots.get(r),
      view = e.closest('.dview');
    view.scrollTop = e.offsetTop - view.clientHeight * 0.5;
  };
  see(fresh ?? from);
  // he walks over to the island that has just opened
  if (fresh) requestAnimationFrame(() => requestAnimationFrame(() => put(leo, at(fresh))));
  return shown;
};
