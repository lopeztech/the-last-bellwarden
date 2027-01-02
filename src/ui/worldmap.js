// The world of the Sky Run as one tall picture that fills the screen: six islands made from the same models as the roads, lowest first.
// It shows where Leo is, what is done, and what the next island still asks for. A tap on an island goes there.
import * as THREE from 'three';
import { wait } from '../core/ctx.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { WORLD_PICTURE, CHASE_PICTURE, SHAPES_PICTURE } from './worldpicture.js';
import { SPOTS, WIDE, TALL, BOX, way } from './worldspots.js';
import { thingEl } from './stage.js';
import { createActor } from '../actors/character.js';
import { hat } from '../actors/hats.js';
import { locked } from '../core/edition.js';
import { ROADS, roadOf } from '../world/dash/course.js';
import { isOpen, bestStars } from '../world/dash/growth.js';
import { hasAll, sizeOf, worn, CAPES } from '../world/dash/wardrobe.js';
import { extrasOpen } from '../world/dash/extras.js';
import { card, button, stampsEl, far, STAR } from './dash.js';

const at = r => SPOTS[r.id],
  pct = (v, of) => `${(v / of) * 100}%`,
  put = (e, [x, y]) => {
    e.style.left = pct(x, WIDE);
    e.style.top = pct(y, TALL);
  };
/** A stretch of the picture, as a background: `wide` units of it across, with [x, y] in the middle */
const part = ([x, y], wide, tall = wide) => ({
  backgroundImage: `url(${WORLD_PICTURE})`,
  backgroundSize: `${pct(WIDE, wide)} ${pct(TALL, tall)}`,
  backgroundPosition: `${pct(x - wide / 2, WIDE - wide)} ${pct(y - tall / 2, TALL - tall)}`,
});
const shown = (e, look) => {
  Object.assign(e.style, look);
  return e;
};
/** Leo with Toast on his helmet, in what they are wearing */
export const leoEl = kept => {
  const size = sizeOf(kept.ranks),
    on = worn(kept, 'hat'),
    cape = worn(kept, 'cape');
  return thingEl(
    `leo:${size}:${on}:${cape}`,
    () => {
      const root = new THREE.Group(),
        leo = createActor('knight'),
        toast = createActor('baby_dragon', { growth: size });
      if (CAPES[cape]?.dye) leo.dress('Knight_Cape', { from: 0, width: 40, ...CAPES[cape].dye }, cape);
      if (on) toast.hat = hat(on);
      leo.play('Idle', { fade: 0 });
      toast.play('Ride', { fade: 0 });
      toast.root.scale.setScalar(0.7);
      root.add(leo.root, toast.root);
      return {
        root,
        update(dt) {
          leo.update(dt);
          leo.root.updateMatrixWorld(true);
          leo.head.localToWorld(toast.root.position.set(0, 0.86, -0.08));
          toast.update(dt);
        },
        dispose() {
          leo.dress('Knight_Cape', null);
          leo.dispose();
          toast.dispose();
        },
      };
    },
    { fit: 0.72 },
  );
};
/** The gold glints on the steps between the islands, as far as Leo may go */
const trail = kept =>
  ROADS.slice(1)
    .filter(r => isOpen(kept, r.id))
    .map(r => {
      const steps = way(at(ROADS[ROADS.indexOf(r) - 1]), at(r), 11).filter((_, i) => i > 3 && i < 10);
      return `<g class="dgold">${steps.map(([x, y]) => `<path d="M${x} ${y - 11}l3.6 5.4-3.6 5.4-3.6-5.4z"/>`).join('')}</g>`;
    })
    .join('');

const extraWay = (id, name, text, picture, end, more) =>
  h('button.dextra', { nav: true, onclick: () => end(id) }, picture, h('span', h('b', name), h('small', text), more));

/** Resolves to the id of the road picked, 'day' or 'long' for a run of another kind, or null. day: what today brings. fresh: the road that Leo sets out for. walk: he goes there by himself, and the card ends */
export const mapCard = ({ kept, here, day, fresh = null, openAll = false, walk = false }) => {
  const spots = new Map(),
    leo = h('span.dleo', { 'aria-hidden': 'true' }, leoEl(kept)),
    from = here ?? roadOf(kept.road),
    shade = [];
  const spot = (r, i) => {
    const open = isOpen(kept, r.id),
      buy = locked(`dash:${r.id}`),
      shut = !open || buy,
      best = bestStars(kept, r.id),
      all = hasAll(kept, r.id),
      done = (kept.ends[r.id] ?? 0) > 0,
      // only the first shut island says what it takes: the others come after it
      next = !open && isOpen(kept, ROADS[i - 1].id),
      text = buy
        ? 'In the full game'
        : open
          ? r === here
            ? 'You are here'
            : done
              ? all
                ? 'Mastered!'
                : ''
              : 'New!'
          : next
            ? `Finish ${ROADS[i - 1].name} first`
            : '';
    // the same picture once more, cut out along the island and without its colors
    if (shut) {
      const [x, y] = at(r),
        mid = /** @type {[number, number]} */ ([x, y - BOX.up]),
        cut = `url(${SHAPES_PICTURE}) ${pct(i, ROADS.length - 1)} 0 / ${ROADS.length * 100}% 100%`,
        e = shown(h('span.dshade'), {
          ...part(mid, BOX.wide, BOX.tall),
          width: pct(BOX.wide, WIDE),
          height: pct(BOX.tall, TALL),
          mask: cut,
          webkitMask: cut,
        });
      put(e, mid);
      shade.push(e);
    }
    const e = h(
      `button.droad.${r.id}` + (r === here ? '.here' : '') + (r === fresh ? '.fresh' : '') + (shut ? '.shut' : ''),
      { nav: open || buy, disabled: !open && !buy, onclick: () => pick(r.id) },
      h('span.disle', shut ? { html: icon('lock') } : {}),
      h(
        'span.dplate',
        h('b', r.name),
        text ? h('small', text) : '',
        shut
          ? ''
          : h(
              'span.dbest' + (all ? '.all' : ''),
              { role: 'img', 'aria-label': `${best} of 3 stars` },
              ...[0, 1, 2].map(n => h(n < best ? 'i.won' : 'i', { html: STAR })),
            ),
      ),
    );
    put(e, at(r));
    spots.set(r, e);
    return e;
  };
  let pick;
  const over = card(
    (box, end) => {
      pick = end;
      box.className = 'cbox dcard dworld' + (walk ? ' walking' : '');
      const isles = ROADS.map(spot),
        land = h(
          'div.dland',
          h('img.dsky', { src: WORLD_PICTURE, alt: '' }),
          ...shade,
          h('div', { html: `<svg class="dsky" viewBox="0 0 ${WIDE} ${TALL}" aria-hidden="true">${trail(kept)}</svg>` }),
          ...isles,
          leo,
        );
      land.style.aspectRatio = `${WIDE} / ${TALL}`;
      put(leo, at(from));
      box.append(
        h('div.dview', land),
        h(
          'div.dover',
          walk
            ? ''
            : h(
                'button.dback',
                { nav: true, 'aria-label': 'Back', onclick: () => end(null) },
                h('i', { html: icon('left') }),
              ),
          h('h2', walk ? `On to ${fresh.name}` : 'World map'),
        ),
        h(
          'div.dunder',
          openAll && !kept.all ? button('Open them all, for testing', () => end('all'), '.quiet') : '',
          extrasOpen(kept)
            ? h(
                'div.dextras',
                extraWay(
                  'day',
                  "Today's Road",
                  kept.day.date === day.date && kept.day.done ? 'Done. Another tomorrow' : day.road.name,
                  shown(h('i.dpic'), part(at(day.road), 150)),
                  end,
                  stampsEl(kept),
                ),
                extraWay(
                  'long',
                  'The Long Run',
                  kept.long.best ? `Furthest ${far(kept.long.best)}` : 'Until you are caught',
                  h('img.dpic', { src: CHASE_PICTURE, alt: '' }),
                  end,
                ),
              )
            : '',
        ),
      );
    },
    { back: null, first: `.droad.${(fresh ?? from).id}` },
  );
  const see = r => {
    const e = spots.get(r),
      view = e.closest('.dview');
    view.scrollTop = e.offsetTop - view.clientHeight * 0.5;
  };
  see(fresh ?? from);
  // he walks over to the island that has just opened
  if (fresh) requestAnimationFrame(() => requestAnimationFrame(() => put(leo, at(fresh))));
  if (walk) wait(2.9).then(() => pick(fresh.id));
  return over;
};
