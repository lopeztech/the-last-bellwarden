// OWNER: dungeon. The thread that ties rooms together: the great bell lights as wings are finished, the Windbell wakes the air, keys open the last stretch.
import { G, wait } from '../../core/ctx.js';
import { beat } from '../../data/story.js';
import { flag, setFlag } from '../../data/state.js';
import { opened, sfx } from './mech.js';
export function progress(dg) {
  const has = {
      key: () => opened('uc_key_small'),
      song: () => opened('uc_gate_song') || opened('uc_gate_crypt'),
      wind: () => !!G.state.abilities.glide && opened('uc_windbell'),
      boss: () => opened('uc_key_boss'),
    },
    count = () => Object.values(has).filter(f => f()).length * 3;
  dg.bell.setLit(count(), true);
  let n = count(),
    t = 0,
    wind = has.wind(),
    boss = has.boss(),
    talking = false;
  const spoke = {};
  dg.onUpdate(dt => {
    if ((t -= dt) > 0 || G.mode !== 'field') return;
    t = 0.25;
    const c = count();
    if (c !== n) {
      n = c;
      dg.bell.setLit(c);
    }
    if (!wind && has.wind() && !talking) {
      wind = talking = true;
      (async () => {
        setFlag('windbell');
        await wait(0.5);
        await beat('windbell');
        dg.sanctumAir();
        sfx('updraft');
        dg.wakeAir(false);
        talking = false;
      })();
    }
    if (!boss && has.boss()) {
      boss = true;
      dg.keyTaken();
    }
  });
  void flag;
  void spoke;
}
