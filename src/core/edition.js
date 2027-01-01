// What the player may enter. The first part of the game is free; one payment opens the rest, for good.
// An app's wrapper puts a small shop on window.bramShop. Where there is none, as on the web, everything is open.
// The app itself (APP) is never without one: if the shop is missing there, something broke, so the paid part stays shut unless it was paid for before.
//   price()   -> Promise of the price as the store writes it, such as "US$4.99"
//   owned()   -> Promise of true or false, straight from the store
//   buy()     -> Promise of 'bought', 'cancelled' or 'waiting' (a parent has been asked)
//   restore() -> Promise of true if an earlier payment was found
import { note } from './trouble.js';
import { APP } from '../version.js';

const KEY = 'bellfall.owned.v1'; // so the game opens without a network
const PAID = new Set([
  'undercroft', // and the ending that follows it
  'dash:storm',
  'dash:nest',
  'dash:pass',
  'dash:vault', // the roads of the Sky Run above the meadow
]);
/** Where someone wakes if their save is in a part they do not own, as after a refund */
export const FREE_SPOT = { zone: 'overworld', spawn: 'undercroft_door' };

const shop = () => globalThis.bramShop ?? null;
const remember = yes => {
  try {
    if (yes) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* storage may be blocked */
  }
  return yes;
};
const remembered = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
let paid = false;

/** Ask the store, at the start and again at the door. If it cannot be reached in time, what it said last time stands. */
export async function checkOwned(wait = 4000) {
  if (!sells()) return true;
  let late = false,
    timer;
  try {
    const answer = shop()
      .owned()
      .then(yes => {
        if (yes === true || !late) paid = remember(yes === true); // a late yes still opens the door
      });
    const slow = new Promise((_, no) => {
      timer = setTimeout(() => {
        late = true;
        no(new Error('the store did not answer in time'));
      }, wait);
    });
    await Promise.race([answer, slow]);
  } catch (e) {
    note(e, 'shop owned');
    paid = remembered();
  } finally {
    clearTimeout(timer);
  }
  return paid;
}
/** Is there anything to buy here at all? */
export const sells = () => APP || !!shop();
export const locked = place => sells() && !paid && PAID.has(place);

/** The price in the store's own words, or null if the store cannot be reached */
export async function price() {
  try {
    return (await shop().price()) || null;
  } catch (e) {
    note(e, 'shop price');
    return null;
  }
}

/** Returns 'bought', 'cancelled', 'waiting' or 'failed' */
export async function buy() {
  try {
    const r = await shop().buy();
    if (r === 'bought') paid = remember(true);
    return ['bought', 'waiting'].includes(r) ? r : 'cancelled';
  } catch (e) {
    note(e, 'shop buy');
    return 'failed';
  }
}
/** Returns 'bought', 'none' or 'failed' */
export async function restore() {
  try {
    if ((await shop().restore()) !== true) return 'none';
    paid = remember(true);
    return 'bought';
  } catch (e) {
    note(e, 'shop restore');
    return 'failed';
  }
}
