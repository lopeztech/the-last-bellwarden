// Runs the frame pacer against pretend machines. Each machine says how long a frame takes at a given tier and resolution.
import { Pacer, guessTier, holdFirst, LADDER } from '../../src/gfx/adapt.js';

const failed = [];
const is = (what, got, want) => {
  if (got !== want) failed.push(`${what}: got ${got}, expected ${want}`);
};
const guess = (gpu, cores, want) => is(`first guess for "${gpu}" with ${cores} cores`, guessTier(gpu, cores), want);
guess('ANGLE (Intel Inc., ANGLE Metal Renderer: Intel(R) UHD Graphics 617, Unspecified Version)', 4, 'light'); // Chrome on a 2018 MacBook Air
guess('Intel(R) HD Graphics 400', 4, 'light'); // how Firefox rounds it
guess('Apple GPU', 4, 'light');
guess('', 4, 'light'); // Safari hides the name
guess('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 8, 'high');
guess('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 12, 'high');
guess('ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11)', 16, 'high');

is('an iPhone starts on a tier that fits its memory', guessTier('Apple GPU', 6, true), 'light');

/** gpu: milliseconds at full resolution on each tier, low to high. fixed: the part that resolution does not change. The screen shows whole 60ths of a second. */
function play(start, auto, { gpu, fixed = 2, floor = 0 }, seconds = 90, held = false) {
  const p = new Pacer(start, auto, held);
  let changes = 0,
    owed = 0,
    uneven = 0,
    before = 0;
  for (let t = 0; t < seconds;) {
    const ms = Math.max(floor, fixed + gpu[LADDER.indexOf(p.tier)] * p.scale ** 2);
    owed += ms / (1000 / 60);
    const frames = p.held ? Math.max(2, Math.ceil(owed)) : Math.max(1, Math.floor(owed));
    owed = p.held ? 0 : Math.max(0, owed - frames);
    if (t > seconds / 3 && before && before !== frames) uneven++;
    before = frames;
    const sec = frames / 60;
    t += sec;
    if (p.frame(sec)) changes++;
  }
  return {
    tier: p.tier,
    scale: p.scale,
    held: p.held,
    uneven,
    changes,
    ms: Math.max(floor, fixed + gpu[LADDER.indexOf(p.tier)] * p.scale ** 2),
  };
}
const good = play('high', true, { gpu: [2, 4, 7, 11] });
is('a fast machine keeps its tier', good.tier, 'high');
is('a fast machine keeps its resolution', good.scale, 1);
is('a fast machine is left alone', good.changes, 0);
const mild = play('light', true, { gpu: [9, 18, 40, 70] });
is('a machine a little too slow keeps its tier', mild.tier, 'light');
is('a machine a little too slow gets smooth by resolution', mild.ms < 18 && mild.scale < 1, true);
is('it does not hunt up and down', mild.changes < 8, true);
const slow = play('high', true, { gpu: [8, 20, 60, 110] });
is('a slow machine that guessed too high ends smooth', slow.ms < 20, true);
is('it did so by dropping tiers', LADDER.indexOf(slow.tier) <= 1, true);
const mine = play('high', false, { gpu: [8, 20, 60, 110] });
is('a tier the player picked stays', mine.tier, 'high');
const cap = play('light', true, { gpu: [2, 4, 7, 11], floor: 33 });
is('a browser held at 30 frames keeps its tier', cap.tier, 'light');
is('a browser held at 30 frames keeps its resolution', cap.scale, 1);
is(
  'a 2018 MacBook Air starts at a steady 30',
  holdFirst('ANGLE (Intel Inc., ANGLE Metal Renderer: Intel(R) UHD Graphics 617, Unspecified Version)', 4),
  true,
);
is('an M1 does not', holdFirst('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 8), false);
const air = play('light', true, { gpu: [14, 26, 60, 110] }, 90, true);
is('a laptop that can only manage 30 holds it', air.held, true);
is('it keeps its tier and sharpness', `${air.tier} ${air.scale}`, 'light 1');
is('its frames are even, bar a rare test of 60', air.uneven < 30, true);
const hot = play('light', true, { gpu: [20, 50, 90, 150] }, 90, true);
is('a laptop too slow for 30 gets there', hot.ms < 34, true);
is('and is then held', hot.held, true);
const spry = play('light', true, { gpu: [3, 8, 20, 40] }, 90, true);
is('one that turns out fast is let go to 60', spry.held, false);
const bound = play('light', true, { gpu: [1, 2, 3, 4], fixed: 24 });
is('a slow processor is held, not blurred', `${bound.held} ${bound.scale}`, 'true 1');
{
  const p = new Pacer('light', true);
  let n = 0;
  for (let t = 0; t < 60; t += 1 / 60) {
    if (p.frame(1 / 60)) n++;
    if (Math.floor(t) % 10 === 9 && t % 1 < 1 / 60) p.frame(0.2);
  }
  is('an odd long frame changes nothing', n, 0);
}
{
  const p = new Pacer('light', true);
  p.saver = true;
  p.set('light', true);
  let shaken = 0;
  for (let t = 0; t < 120; t += 1 / 30) if (p.frame(1 / 30)) shaken++;
  is(
    'Save battery stays at a steady 30 and never tries 60',
    `${p.held} ${p.tier} ${p.scale} ${shaken}`,
    'true light 1 0',
  );
}

if (failed.length) {
  console.error(failed.join('\n'));
  process.exit(1);
}
console.log('The frame pacer behaves on every pretend machine.');
