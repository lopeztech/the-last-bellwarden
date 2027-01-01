// The two pages of the Sky Run that are for between runs: the album of creatures, and the wardrobe where glints are spent.
import { G } from '../core/ctx.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { card, button } from './dash.js';
import { strayEl, thingEl } from './stage.js';
import { hat } from '../actors/hats.js';
import { STRAYS, strayName } from '../data/strays.js';
import { GIFTS, giftOf, homesOf } from '../world/dash/course.js';
import { FRIENDS, friendship, isOpen } from '../world/dash/growth.js';
import { SHELVES, purse, owns, worn, wear } from '../world/dash/wardrobe.js';

const times = n => (n === 1 ? 'once' : `${n} times`);

/** Everyone who can be caught, where they live, and how good a friend they are */
export const albumCard = ({ kept }) =>
  card(
    (box, end) => {
      const about = h('div.dabout'),
        ids = Object.keys(STRAYS).sort((a, b) => road(a) - road(b)),
        met = ids.filter(id => kept.strays[id]).length;
      const tell = id => {
        const n = kept.strays[id] ?? 0,
          next = FRIENDS[friendship(kept, id)],
          homes = homesOf(id),
          place = homes.find(r => isOpen(kept, r.id)) ?? homes[0];
        about.replaceChildren(
          h('b', n ? strayName(id) : 'Not met yet'),
          h('p', n ? `${GIFTS[giftOf(id)].name}: ${GIFTS[giftOf(id)].text.toLowerCase()}.` : `Seen on ${place.name}.`),
          h(
            'p',
            !n
              ? `Catch it for ${FRIENDS[0].glints} glints.`
              : next
                ? `Caught ${times(n)}. At ${next.at}, ${next.name.toLowerCase()}: a stronger trick and ${next.glints} glints.`
                : `Caught ${times(n)}. Best friends.`,
          ),
        );
        for (const b of box.querySelectorAll('.dcell')) b.classList.toggle('picked', b.dataset.id === id);
      };
      box.classList.add('dwide');
      box.append(
        h('h2', 'Creatures'),
        h('p', `${met} of ${ids.length} met`),
        h(
          'div.dcells',
          ...ids.map(id => {
            const n = friendship(kept, id);
            return h(
              'button.dcell' + (n ? '' : '.unmet'),
              {
                nav: true,
                'data-id': id,
                'aria-label': n ? strayName(id) : 'Not met yet',
                onclick: () => tell(id),
              },
              strayEl(id),
              h('span.dpips', ...FRIENDS.map((_, i) => h(i < n ? 'i.on' : 'i'))),
            );
          }),
        ),
        about,
        h(
          'div.cbs',
          button('Back', () => end(null)),
        ),
      );
      tell(ids.find(id => kept.strays[id]) ?? ids[0]);
    },
    { back: null },
  );
/** Where a stray comes in the order of the roads */
const road = id => homesOf(id)[0].seed;

/** Capes and hats. `show(shelf, id)` puts one on in the world behind the card, `look(shelf)` turns to where it is seen, and `save()` keeps what was bought. */
export const wardrobeCard = ({ kept, show, look, save }) =>
  card(
    (box, end, focus) => {
      const picked = { shelf: 'hat', id: worn(kept, 'hat') },
        count = h('b'),
        about = h('div.dabout'),
        foot = h('div.cbs');
      box.parentElement.classList.add('dlow');
      const cells = Object.entries(SHELVES).flatMap(([shelf, all]) =>
        Object.keys(all).map(id => {
          const sign =
            shelf === 'cape'
              ? h('i.dcape', { style: `background:${all[id].dot}` })
              : id
                ? thingEl(`hat:${id}`, () => hat(id), { fit: 0.72 })
                : h('i.dnone');
          const b = h(
            'button.dcell',
            { nav: true, 'aria-label': all[id].name, onclick: () => pick(shelf, id) },
            sign,
            h('small'),
          );
          return { shelf, id, b };
        }),
      );
      const draw = () => {
        const { shelf, id } = picked,
          thing = SHELVES[shelf][id],
          short = thing.price - purse(kept);
        count.textContent = purse(kept);
        for (const c of cells) {
          const on = worn(kept, c.shelf) === c.id,
            own = owns(kept, c.shelf, c.id);
          c.b.classList.toggle('picked', c.shelf === shelf && c.id === id);
          c.b.classList.toggle('worn', on);
          c.b.querySelector('small').textContent = on ? 'On' : own ? '' : SHELVES[c.shelf][c.id].price;
        }
        about.replaceChildren(h('b', thing.name), h('p', thing.text));
        const own = owns(kept, shelf, id),
          on = worn(kept, shelf) === id;
        foot.replaceChildren(
          on
            ? ''
            : !own && short > 0
              ? h('p.dshort', `${short} more glints to go`)
              : button(
                  own ? 'Wear it' : `Buy for ${thing.price}`,
                  () => {
                    if (wear(kept, shelf, id) === 'bought') G.audio.play('levelup');
                    else G.audio.play('ui_confirm');
                    save();
                    draw();
                    focus();
                  },
                  '.main',
                ),
          button('Back', () => end(null)),
        );
      };
      const pick = (shelf, id) => {
        // only one thing is tried on at a time; the other shelf goes back to what is his
        for (const s in SHELVES) show(s, s === shelf ? id : worn(kept, s));
        look(shelf);
        Object.assign(picked, { shelf, id });
        draw();
      };
      const row = shelf => h('div.dshelf', ...cells.filter(c => c.shelf === shelf).map(c => c.b));
      box.append(
        h('div.dpurse', h('h2', 'Wardrobe'), h('span', h('i', { html: icon('glint') }), count)),
        row('cape'),
        row('hat'),
        about,
        foot,
      );
      draw();
    },
    { back: null },
  );
