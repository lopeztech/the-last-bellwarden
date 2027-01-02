// The two pages of the Sky Run that are for between runs: the album of creatures, and the wardrobe where glints are spent.
import { G } from '../core/ctx.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { card, button } from './dash.js';
import { leoEl } from './worldmap.js';
import { strayEl, thingEl } from './stage.js';
import { hat } from '../actors/hats.js';
import { strayName } from '../data/strays.js';
import { GIFTS, giftOf, homesOf, roadOf, STRAY_KINDS } from '../world/dash/course.js';
import { FRIENDS, friendship, isOpen } from '../world/dash/growth.js';
import { asked, errandsDone, isDone, ERRANDS, THANKS } from '../world/dash/errands.js';
import { COMPANY, mayCome, comes, ask } from '../world/dash/company.js';
import { FACES } from './faces.js';
import { SHELVES, canBuy, purse, owns, worn, wear } from '../world/dash/wardrobe.js';

const times = n => (n === 1 ? 'once' : `${n} times`);

/** What Leo carries with him: a picture for each of the three pages, and what is new there. Resolves to 'album', 'errands', 'wardrobe', 'leave' or null. */
export const packCard = ({ kept, has }) =>
  card(
    (box, end) => {
      const met = STRAY_KINDS.filter(id => kept.strays[id]),
        friend = comes(kept),
        job = asked(kept, has)[0],
        page = (id, name, text, picture, fresh) =>
          h(
            `button.dpage.d${id}` + (fresh ? '.fresh' : ''),
            { nav: true, onclick: () => end(id) },
            picture,
            h('span', h('b', name), h('small', text)),
          );
      box.append(
        h('h2', 'Backpack'),
        page(
          'album',
          'Creatures',
          friend ? `${strayName(friend)} runs with you` : `${met.length} of ${STRAY_KINDS.length} met`,
          strayEl(friend || met[0] || STRAY_KINDS[0]),
        ),
        page(
          'errands',
          'Errands',
          job ? `${job.who}: ${job.text}` : 'All done for now',
          h('img.pt', { src: FACES[job?.who ?? 'Maren'], alt: '' }),
        ),
        page(
          'wardrobe',
          'Wardrobe',
          canBuy(kept) ? 'You can buy something new' : `${purse(kept)} glints`,
          leoEl(kept),
          canBuy(kept),
        ),
        h(
          'div.dlead',
          button('Back', () => end(null), '.main'),
          h(
            'div',
            button('Title screen', () => end('leave'), '.quiet'),
          ),
        ),
      );
    },
    { back: null },
  );

/** Everyone who can be caught, where they live, and how good a friend they are */
export const albumCard = ({ kept }) =>
  card(
    (box, end) => {
      const about = h('div.dabout.dfriend'),
        ids = [...STRAY_KINDS].sort((a, b) => road(a) - road(b)),
        met = ids.filter(id => kept.strays[id]).length;
      const tell = id => {
        const n = kept.strays[id] ?? 0,
          next = FRIENDS[friendship(kept, id)],
          homes = homesOf(id),
          place = homes.find(r => isOpen(kept, r.id)) ?? homes[0];
        about.replaceChildren(
          h('b', n ? strayName(id) : 'Not met yet'),
          mayCome(kept, id)
            ? h(
                'button.dalong' + (comes(kept) === id ? '.picked' : ''),
                {
                  nav: true,
                  onclick: () => {
                    ask(kept, id);
                    G.audio.play('ui_confirm');
                    tell(id);
                  },
                },
                comes(kept) === id ? 'Runs with you' : 'Take along',
              )
            : '',
          n ? h('p', mayCome(kept, id) ? '' : 'As a friend it can run along. ', COMPANY[id].text) : '',
          h('p', n ? `When caught: ${GIFTS[giftOf(id)].text.toLowerCase()}.` : `Seen on ${place.name}.`),
          h(
            'p',
            !n
              ? `Catch it for ${FRIENDS[0].glints} glints.`
              : next
                ? `Caught ${times(n)}. ${next.name} at ${next.at}, for ${next.glints} glints.`
                : `Caught ${times(n)}. Best friends.`,
          ),
        );
        for (const b of box.querySelectorAll('.dcell')) {
          b.classList.toggle('picked', b.dataset.id === id);
          b.classList.toggle('worn', b.dataset.id === comes(kept));
        }
      };
      box.classList.add('dwide');
      box.append(
        h('h2', 'Creatures'),
        h('p', `${met} of ${ids.length} met. One friend at a time can run along.`),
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
      tell(comes(kept) || (ids.find(id => mayCome(kept, id)) ?? ids.find(id => kept.strays[id]) ?? ids[0]));
    },
    { back: null },
  );
/** Where a stray comes in the order of the roads */
const road = id => homesOf(id)[0].seed;

/** What the people of the islands ask, three things at a time. has(road): whether it is theirs to run */
export const errandsCard = ({ kept, has }) =>
  card(
    (box, end) => {
      const now = asked(kept, has),
        n = errandsDone(kept);
      box.append(
        h('h2', 'Errands'),
        h('p', `${n} of ${ERRANDS.length} done. ${THANKS} glints for each.`),
        ...now.map(e => {
          const at = kept.jobs[e.id] ?? 0;
          return h(
            'div.derrand',
            h('img.pt', { src: FACES[e.who], alt: '' }),
            h(
              'div',
              h('p', h('b', e.who), ` ${e.text}`),
              h('div.dbar', h('i', { style: `width:${(at / e.need) * 100}%` })),
              h('small', e.one ? `Best ${at} of ${e.need}` : `${at} of ${e.need}`),
            ),
          );
        }),
        now.length
          ? ''
          : h(
              'p',
              ERRANDS.every(e => isDone(kept, e))
                ? 'Nothing left to do. They are all very proud.'
                : 'The rest are on other roads.',
            ),
        n < ERRANDS.length ? h('p.dshort', `At ${12 * Math.floor(n / 12) + 12} they sew you a cape.`) : '',
        h(
          'div.cbs',
          button('Back', () => end(null)),
        ),
      );
    },
    { back: null },
  );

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
          c.b.querySelector('small').textContent = on
            ? 'On'
            : own
              ? ''
              : SHELVES[c.shelf][c.id].errands || SHELVES[c.shelf][c.id].all
                ? 'Gift'
                : SHELVES[c.shelf][c.id].price;
        }
        about.replaceChildren(h('b', thing.name), h('p', thing.text));
        const own = owns(kept, shelf, id),
          on = worn(kept, shelf) === id;
        foot.replaceChildren(
          on
            ? ''
            : !own && thing.all
              ? h('p.dshort', `Win 3 stars and catch all 3 creatures on ${roadOf(thing.all).name}`)
              : !own && thing.errands
                ? h('p.dshort', `A gift, for ${thing.errands} errands`)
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
        cells.find(c => c.shelf === shelf && c.id === id).b.scrollIntoView({ block: 'nearest', inline: 'center' });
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
