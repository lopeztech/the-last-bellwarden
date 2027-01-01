// The adventure: the village, the Undercroft, the chase level, party battles and every page that only they use.
// The first release is the running level alone, so the packer (tools/build.mjs) puts an empty copy of this file in its place. Nothing outside may import these parts directly.
import { Battle } from './battle/index.js';
import { Overworld } from './world/overworld.js';
import { Undercroft } from './world/dungeon.js';
import { TollingRoad } from './world/road.js';

export const ADVENTURE = true;
export const PLACES = { overworld: Overworld, undercroft: Undercroft, road: TollingRoad };
export const startBattles = () => new Battle();
/** Pages of the interface, loaded while the title shows */
export const PAGES = {
  menu: () => import('./ui/menu.js'),
  intro: () => import('./ui/intro.js'),
  ending: () => import('./ui/ending.js'),
  shop: () => import('./ui/shop.js'),
  item: () => import('./ui/itemget.js'),
};
