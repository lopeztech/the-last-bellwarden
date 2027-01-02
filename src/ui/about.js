// About the game: version, privacy, licenses, and a report the player can copy when something went wrong. Nothing here is sent anywhere.
import { GAME, STUDIO, PAGE } from '../data/names.js';
import { G } from '../core/ctx.js';
import { h } from './dom.js';
import { report } from '../core/trouble.js';
import { daysPlayed } from '../core/days.js';
import { load } from '../world/dash/growth.js';
import { ROADS } from '../world/dash/course.js';
import { VERSION, APP } from '../version.js';
import { sells, restore } from '../core/edition.js';

const PRIVACY = `Your game and settings stay on this device. ${GAME} has no adverts, no accounts and no tracking, and it sends nothing to anyone.`;
const ART =
  'Models by Kay Lousberg (KayKit), given freely under CC0. Typefaces: Alegreya Sans and Grenze Gotisch. Built with three.js.';

/** Where a fault or a word about the game can go. A store's app may not send people to another shop, so it says less. */
const WHERE = APP
  ? 'Send it to whoever gave you the game.'
  : `Paste it into a comment under the game at ${PAGE}, or send it to whoever gave you the game.`;

const PAID = {
  bought: 'Found it. The whole game is open.',
  none: 'No earlier payment was found on this account.',
  failed: 'The store could not be reached. Try again in a while.',
};

/** The whole policy travels with the packed game too, as the App Store asks */
async function privacy() {
  try {
    const r = await fetch('./privacy.txt');
    if (r.ok) return await r.text();
  } catch {
    /* not packed */
  }
  return PRIVACY;
}
/** The licenses travel with the packed game. From source they are in vendor/licenses. */
async function licenses() {
  try {
    const r = await fetch('./licenses.txt');
    if (r.ok) return await r.text();
  } catch {
    /* not packed */
  }
  return `${ART}\n\nThe full license texts are in vendor/licenses.`;
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  } // some browsers refuse; the text is on the screen to select
}

/** What somebody trying the game out can send to whoever asked them to: whether they came back, and how far they came */
function progress() {
  const d = daysPlayed(),
    s = load(),
    far = ROADS.filter(r => s.tries[r.id]).pop();
  return [
    `${GAME} ${VERSION}`,
    `Days played: ${d.days}${d.days ? ` (first ${d.first}, last ${d.last})` : ''}`,
    `Runs: ${s.runs}, finished: ${s.finished}`,
    `Furthest road: ${far?.name ?? 'none yet'}`,
    `Days of Today's Road finished: ${s.stamps}`,
  ].join('\n');
}

export function aboutCard(ui) {
  return new Promise(done => {
    const text = h('pre.atext', { hidden: true }),
      said = h('p.cn', '');
    const show = t => {
      text.textContent = t;
      text.hidden = false;
      text.scrollTop = 0;
      el.classList.add('reading');
    };
    const share = async t => {
      show(t);
      said.textContent = (await copy(t)) ? `Copied. ${WHERE}` : `Select the text above to copy it. ${WHERE}`;
    };
    const button = (label, onclick, cls = '') => h('button.btn' + cls, { nav: true, onclick }, label);
    const el = h(
      'div.confirm',
      h(
        'div.cbox.metal.about',
        h('h2', GAME),
        h('p.cn', `By ${STUDIO}. Version ${VERSION}`),
        h('p', PRIVACY),
        h('p', ART),
        text,
        said,
        h(
          'div.cbs',
          button('Done', () => end(), '.main'),
          button('Copy my progress', () => share(progress())),
          button('Copy a problem report', () => share(report())),
          sells() &&
            button('I have paid before', async () => {
              said.textContent = 'Asking the store\u2026';
              said.textContent = PAID[await restore()];
            }),
          button('Privacy', async () => {
            said.textContent = '';
            show(await privacy());
          }),
          button('Licenses', async () => {
            said.textContent = '';
            show(await licenses());
          }),
        ),
      ),
    );
    const end = () => {
      G.audio.play('ui_cancel');
      ui.pop(L);
      done();
    };
    const L = ui.push(el, { onCancel: end });
    L.nav.first();
  });
}
