// What the Sky Run shows: glints, the way left and friends' gifts while running, lessons until they are learned, and the cards between runs.
import { G, wait } from '../core/ctx.js';
import { h, device } from './dom.js';
import { icon } from './icons.js';
import { strayEl, thingEl } from './stage.js';
import { locked } from '../core/edition.js';
import { FACES } from './faces.js';
import { createActor } from '../actors/character.js';
import { hat } from '../actors/hats.js';
import { strayName } from '../data/strays.js';
import { FINISH, START, GIFTS, ROADS, HOME } from '../world/dash/course.js';
import { GIFT_PICTURES } from './gifts.js';
import { UPGRADES } from '../world/dash/rules.js';
import { isOpen, wanting, cost, MEDALS, medalsOf, PAGE, starsOf } from '../world/dash/growth.js';
import { canBuy, gotHome, stageOf, sizeOf, worn, HATS, hatOf, hasAll } from '../world/dash/wardrobe.js';
import { extrasOpen, TWISTS, PRESENT } from '../world/dash/extras.js';
import { errandsDone, THANKS } from '../world/dash/errands.js';
import { comes } from '../world/dash/company.js';
import { tale, longTale } from '../world/dash/tales.js';

const LESSONS = {
  side: ['left right', 'Swipe left or right', 'Press ← or →'],
  jump: ['up', 'Swipe up to jump', 'Press ↑ to jump'],
  roll: ['down', 'Swipe down to slide', 'Press ↓ to slide'],
  log: ['left up right', 'Jump the log, or dodge it', 'Jump the log, or dodge it'],
  blade: ['left right', 'Step away from the blade', 'Step away from the blade'],
  ball: ['left right', 'Snowball! Get out of its way', 'Snowball! Get out of its way'],
  wave: ['up', 'Fire! Jump over it', 'Fire! Jump over it'],
  swoop: ['down', 'She dives! Swipe down and stay down', 'She dives! Press down and stay down'],
  flame: ['left right', 'Her fire! Change lanes', 'Her fire! Change lanes'],
  reach: ['left right', 'Out of the marked lane!', 'Out of the marked lane!'],
  strike: ['left right', 'Lightning! Leave the ring', 'Lightning! Leave the ring'],
};
export const times = n => (n === 1 ? 'once more' : `${n} more times`);
export const far = n => Math.floor(n).toLocaleString('en');
/** One line on what to run for: the next road, if there is one still shut */
const next = (kept, way, { kind, twist, date }) => {
  if (kind === 'long') return kept.long.best ? `Your furthest is ${far(kept.long.best)}` : 'Run until you are caught';
  if (kind) return kept.day.date === date && kept.day.done ? 'Done for today. Run it for fun' : TWISTS[twist].text;
  const to = ROADS[ROADS.indexOf(way) + 1],
    n = to && !isOpen(kept, to.id) ? wanting(kept, to.id) : 0,
    medal = (kept.ends[way.id] ?? 0) > 0 && MEDALS.find(m => !medalsOf(kept, way.id).includes(m));
  if (!n && medal) return `Still to get here: ${medal.name.toLowerCase()}`;
  return n ? `Reach the end to open ${to.name}` : `Run ${(kept.tries[way.id] ?? 0) + 1}`;
};
const hand = () => device() === 'touch';

export class DashHud {
  /** pages: what the ready screen leads to, {map, album, errands, wardrobe, day} */
  constructor({ way, onPause, pages }) {
    this.way = way;
    this.pages = pages;
    this.count = h('b', '0');
    this.most = h('em');
    this.fill = h('i');
    this.total = h('em.dfar');
    this.stars = way.meetings.map(() => h('u'));
    this.gifts = h('div.dgifts');
    this.line = h('div.dsay', { role: 'status' });
    this.teach = h('div.dteach', { role: 'status' });
    this.open = h('div.dopen');
    this.top = h(
      'div.dtop',
      h('div.dcount', h('span', { html: icon('glint') }), this.count, this.most),
      h('div.dway', this.fill, ...this.stars),
      // at the first touch: a click comes late, and a phone may swallow one that follows a swipe
      h('button.dpause', { 'aria-label': 'Pause', onpointerdown: onPause, onclick: onPause }, h('i')),
    );
    this.el = h('div.dash', h('div.dedge'), this.top, this.total, this.gifts, this.line, this.teach, this.open);
    G.ui.root.prepend(this.el);
    document.body.classList.add('dashing', 'upright');
  }
  /** day: what today brings, if this is not it */
  start(run, kept, day) {
    this.sayT = 0;
    this.was = {};
    this.el.classList.remove('near', 'running');
    this.line.classList.remove('on');
    this.teach.classList.remove('on');
    for (const [i, s] of this.stars.entries()) {
      s.className = '';
      s.style.left = `${(run.strays[i].d / FINISH) * 100}%`;
    }
    this.open.replaceChildren(
      kept.runs && !run.course.kind ? h('p.dwhich', `Road ${ROADS.indexOf(this.way) + 1} of ${ROADS.length}`) : '',
      h(
        'h2',
        { long: 'The Long Run', day: "Today's Road" }[run.course.kind] ?? (kept.runs ? this.way.name : 'Sky Run'),
      ),
      h(
        'p',
        kept.runs ? next(kept, this.way, run.course) : 'There is a baby dragon on your head. Here comes its mother.',
      ),
      comes(kept) ? h('p.dwith', `${strayName(comes(kept))} runs with you`) : '',
      h('b', hand() ? 'Tap to run' : 'Press Space to run'),
      day && extrasOpen(kept) && !(kept.day.date === day.date && kept.day.done)
        ? h(
            'button.dtoday',
            { onclick: this.pages.day },
            h('b', `Today: ${day.road.name}`),
            h('small', `${TWISTS[day.twist].text} ${PRESENT} glints and a stamp.`),
          )
        : '',
      kept.runs
        ? h(
            'div.dpages',
            this.#page('map', 'map', 'Map'),
            this.#page('album', 'feather', 'Creatures'),
            this.#page('errands', 'quest', 'Errands'),
            this.#page('wardrobe', 'armor', 'Wardrobe', canBuy(kept)),
          )
        : '',
    );
    this.open.classList.add('on');
    this.count.textContent = '0';
    this.most.textContent = run.course.kind === 'long' ? '' : `/${run.there}`;
  }
  #page(id, mark, name, fresh) {
    return h(
      `button.d${id}` + (fresh ? '.fresh' : ''),
      { onclick: this.pages[id] },
      h('span', { html: icon(mark) }),
      name,
    );
  }
  go() {
    this.open.classList.remove('on');
    this.el.classList.add('running');
  }
  /** to: the one side that is right, if only one is */
  lesson(act, to) {
    let [mark, touch, keys] = LESSONS[act];
    if (to) [mark, touch, keys] = to < 0 ? ['left', 'Swipe left', 'Press ←'] : ['right', 'Swipe right', 'Press →'];
    this.teach.replaceChildren(
      h('div.dhand.' + act, ...mark.split(' ').map(m => h('i', { html: icon(m) }))),
      h('b', hand() ? touch : keys),
    );
    this.teach.classList.add('on');
  }
  /** seconds: how long it stays, unless something else is said */
  say(text, seconds = 1.8) {
    this.line.textContent = text;
    this.line.classList.remove('on');
    void this.line.offsetWidth;
    this.line.classList.add('on');
    this.sayT = seconds;
  }
  caught(gift, text) {
    this.say(`Toast learned ${GIFTS[gift].name}! ${text}`);
    const i = [...this.stars].findIndex(s => !s.className);
    if (i >= 0) this.stars[i].className = 'got';
  }
  update(run, dt) {
    const w = this.was,
      set = (k, v, f) => {
        if (w[k] !== v) f((w[k] = v));
      };
    set('glints', run.glints, v => (this.count.textContent = v));
    set(
      'way',
      Math.round(Math.min(1, (run.d - START) / (FINISH - START)) * 200) / 2,
      v => (this.fill.style.width = `${v}%`),
    );
    if (run.course.kind === 'long') set('far', Math.floor(run.total / 10) * 10, v => (this.total.textContent = far(v)));
    set('near', run.near > 0, v => this.el.classList.toggle('near', v));
    set('over', run.state === 'done' || run.state === 'caught', v => v && this.el.classList.remove('running', 'near'));
    if (!run.lesson) this.teach.classList.remove('on');
    for (const [i, s] of run.strays.entries()) if (s.state === 'gone') this.stars[i].className = 'lost';
    const now = [
      run.magnet > 0 && ['glint', Math.ceil(run.magnet), GIFTS.magnet.name],
      run.ram > 0 && ['fist', Math.ceil(run.ram), GIFTS.ram.name],
      run.ward > 0 && ['diamond', run.ward > 1 ? run.ward : '', GIFTS.ward.name],
      run.hearts > 0 && ['heart', run.hearts, UPGRADES.heart.name],
    ].filter(Boolean);
    set('gifts', now.join(), () =>
      this.gifts.replaceChildren(
        ...now.map(([mark, n, name]) =>
          h('div', { 'aria-label': name }, h('span', { html: icon(mark) }), n ? h('b', n) : null),
        ),
      ),
    );
    if (this.sayT > 0 && (this.sayT -= dt) <= 0) this.line.classList.remove('on');
  }
  dispose() {
    this.el.remove();
    document.body.classList.remove('dashing', 'upright');
  }
}

/** Shows a card over the run and resolves to what was pressed */
export function card(build, { back } = /** @type {{ back?: string }} */ ({})) {
  return new Promise(done => {
    const was = G.mode;
    G.mode = 'menu';
    G.input.freePointer();
    let over = false,
      L = null; // a card may ask for the focus while it is still being built
    const end = v => {
      if (over) return;
      over = true;
      G.audio.play('ui_confirm');
      G.ui.pop(L);
      G.mode = was;
      done(v);
    };
    const box = h('div.cbox.metal.dcard'),
      el = h('div.confirm', box);
    build(box, end, () => L?.nav.first());
    L = G.ui.push(el, { onCancel: back !== undefined && (() => end(back)) });
    L.nav.first();
  });
}
export const button = (label, f, cls = '') => h('button.btn' + cls, { nav: true, onclick: f }, label);

export const pauseCard = () =>
  card(
    (box, end) =>
      box.append(
        h('h2', 'Paused'),
        h(
          'p',
          hand()
            ? 'Swipe left or right, up to jump, down to slide.'
            : 'Arrow keys: left, right, up to jump, down to slide.',
        ),
        h('p', 'If you leave, you keep what you have earned so far.'),
        h(
          'div.cbs',
          button('Keep running', () => end('on'), '.main'),
          button('Leave', () => end('leave')),
        ),
      ),
    { back: 'on' },
  );

export const STAR =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4l6.2 12.8 14 1.9-10.3 9.7 2.6 13.9L24 35.5l-12.5 6.8 2.6-13.9L3.8 18.7l14-1.9z" stroke-linejoin="round" stroke-width="3"/></svg>';
/** What is still to be collected on a road, and the hat that it brings. full: this run was the last of it */
const everything = (kept, road, full) => {
  const id = hatOf(road.id);
  if (!full && hasAll(kept, road.id)) return '';
  const left = MEDALS.filter(m => !medalsOf(kept, road.id).includes(m)).map(m => m.name.toLowerCase());
  return h(
    'div.dall' + (full ? '.won' : ''),
    thingEl(`hat:${id}`, () => hat(id), { fit: 0.72 }),
    h(
      'span',
      h('b', full ? 'Stage mastered!' : `Win the ${HATS[id].name}`),
      h(
        'small',
        full
          ? `Three stars and all three creatures. The ${HATS[id].name} is yours!`
          : `Still to get: ${left.join(', ')}`,
      ),
    ),
  );
};
/** After a run. First the upgrade to choose, if Toast has grown enough, and then how it went. One large button leads on, to the next road after a finish, and the other ways are small.
 * Resolves to 'next', 'again' or 'map'. */
export const resultCard = ({ run, kept, closer, further, given, full, page, errands, unsaved, offers, choose }) =>
  card((box, end, focus) => {
    box.classList.add('dresult');
    const won = run.state === 'done',
      { road, kind } = run.course,
      long = kind === 'long',
      home = road === HOME && !kind,
      race = gotHome(kept) && road !== HOME, // she only chases them for the fun of it now
      grown = h('i'),
      called = h('span'),
      stars = starsOf(run),
      to = won && !kind ? ROADS[ROADS.indexOf(road) + 1] : null,
      foot = h('div.dfoot');
    const seen = [...new Set(run.caught)].map(id =>
      h(
        'div.dpal',
        strayEl(id),
        h('span', strayName(id)),
        closer[id] ? h('em', closer[id].at === 1 ? 'New' : closer[id].name) : null,
      ),
    );
    const friends = Object.values(closer).reduce((n, f) => n + f.glints, 0),
      extra = friends + given + THANKS * errands.length;
    const lines = long
        ? longTale(kept.long.tries)
        : kind
          ? tale(won ? '' : road.id, kept.runs, won, { home: race }) // the story goes on along the roads alone
          : tale(road.id, won ? kept.ends[road.id] : kept.tries[road.id], won, {
              home: gotHome(kept),
              past: ROADS.slice(ROADS.indexOf(road) + 1).some(r => kept.ends[r.id]),
            }),
      said = [];
    for (let i = 0; i < lines.length; i += 2)
      said.push(h('p', h('img.pt', { src: FACES[lines[i]], alt: '' }), h('span', h('b', lines[i]), lines[i + 1])));
    const again = () => {
      box.classList.replace('choosing', 'chosen');
      const run = ['Run again', () => end('again')],
        map = ['Map', () => end('map')],
        ways = to ? [[`Next: ${to.name}`, () => end('next')], run, map] : kind === 'day' ? [map, run] : [run, map];
      foot.replaceChildren(
        h(
          'div.dlead',
          to && locked(`dash:${to.id}`) ? h('small', 'In the full game') : '',
          button(...ways[0], '.main'),
          h('div', ...ways.slice(1).map(w => button(...w, '.quiet'))),
        ),
      );
      focus();
    };
    box.append(
      h('h2', won ? (home ? 'Home' : race ? 'You won the race!' : 'You got away!') : race ? 'She won!' : 'Singed!'),
      won
        ? h(
            'div.dstars',
            { role: 'img', 'aria-label': `${stars.filter(t => t.won).length} of 3 stars` },
            ...stars.map(t => h('div' + (t.won ? '.won' : ''), h('i', { html: STAR }), h('span', t.name))),
          )
        : '',
      h('div.dtale', ...said),
      h(
        'div.dnums',
        won
          ? h('div', h('b', `${run.knocks + run.saves}`), h('span', run.knocks + run.saves === 1 ? 'Knock' : 'Knocks'))
          : h(
              'div',
              h('b', long ? far(run.total) : `${Math.round(Math.min(1, run.d / FINISH) * 100)}%`),
              h('span', further ? 'Furthest yet' : long ? `Furthest ${far(kept.long.best)}` : 'Of the way'),
            ),
        h(
          'div.dgot',
          h('b', `${run.glints}`, long ? '' : h('em', `/${run.there}`)),
          h('span', !long && run.glints >= run.there ? 'Every glint!' : 'Glints'),
        ),
        h('div', h('b', `${run.caught.length}`, long ? '' : h('em', '/3')), h('span', 'Creatures')),
      ),
      h('p.dearned', `${run.worth + extra} glints for the wardrobe${given && kind ? `, ${given} for today` : ''}`),
      won && !kind ? everything(kept, road, full) : '',
      kind === 'day' ? h('div.dstamps', stampsEl(kept, page), h('span', page ? 'A full page!' : 'Stamps')) : '',
      errands.length
        ? h(
            'div.ddone',
            ...errands.map(e => h('p', h('i', { html: icon('quest') }), h('span', h('b', e.who), ` ${e.text}`))),
          )
        : '',
      errands.length && errandsDone(kept) % 12 < errands.length && errandsDone(kept) > 11
        ? h('p', 'They sewed you a cape. It is in the wardrobe.')
        : '',
      home && kept.ends[road.id] === 1 ? h('p', 'The dawn cape is yours. It is in the wardrobe.') : '',
      seen.length ? h('div.dpals', ...seen) : '',
      h('div.dgrow', called, h('div', grown)),
      unsaved
        ? h('p.dwarn', 'This run could not be saved. The device may be full, or not letting the game keep anything.')
        : '',
      foot,
    );
    const show = () => {
      grown.style.width = `${Math.min(1, kept.growth / cost(kept)) * 100}%`;
      called.textContent = `Toast, ${stageOf(kept.ranks).name}`;
    };
    show();
    // the stars land one by one
    if (won)
      for (const [i, t] of stars.entries())
        if (t.won) wait(0.3 + i * 0.3).then(() => G.audio.play('glint', { pitch: 1 + i * 0.25 }));
    if (!offers.length) return again();
    box.classList.add('choosing');
    foot.append(
      h('h3', 'Toast has grown!'),
      h('p.dask', 'Pick what he learns. You keep it for every run.'),
      ...offers.map(k =>
        h(
          'button.dpick',
          {
            nav: true,
            onclick: () => {
              const was = stageOf(kept.ranks);
              choose(k);
              G.audio.play('levelup');
              show();
              again();
              if (stageOf(kept.ranks) !== was) box.querySelector('.dnums').before(...hail(kept));
              box.scrollTop = 0;
            },
          },
          h('img', { src: GIFT_PICTURES[k], alt: '' }),
          h(
            'span',
            h('b', UPGRADES[k].name),
            h('small', UPGRADES[k].text),
            h(
              'span.dpips',
              { role: 'img', 'aria-label': `Step ${(kept.ranks[k] ?? 0) + 1} of ${UPGRADES[k].most}` },
              // what he has, the one this would add, and what is still to come
              ...Array.from({ length: UPGRADES[k].most }, (_, i) =>
                h(i < (kept.ranks[k] ?? 0) ? 'i.on' : i === (kept.ranks[k] ?? 0) ? 'i.next' : 'i'),
              ),
            ),
          ),
        ),
      ),
    );
  });

/** The page of stamps for Today's Roads. full: it has just been filled, and a new one begins after this. */
export const stampsEl = (kept, full) =>
  h(
    'span.dpips',
    ...Array.from({ length: PAGE.stamps }, (_, i) => h(full || i < kept.stamps % PAGE.stamps ? 'i.on' : 'i')),
  );
/** Toast has become something new: a picture of him as he is now */
const hail = kept => {
  const now = stageOf(kept.ranks),
    size = sizeOf(kept.ranks),
    on = worn(kept, 'hat');
  return [
    h('h3', `Toast is a ${now.name} now!`),
    h(
      'div.dgrew',
      thingEl(
        `toast:${size}:${on}`,
        () => {
          const a = createActor('baby_dragon', { growth: size });
          if (on) a.hat = hat(on);
          a.play('Cheer');
          return a;
        },
        { fit: 0.62 },
      ),
    ),
  ];
};
