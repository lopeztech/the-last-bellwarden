// Plays the Sky Run as a steady player would: it looks at the next thing ahead and does what that needs. Used by the plain tests and in the browser.
import { LANE } from '../../src/world/dash/course.js';
/** Call before every step. `skill` false: runs straight on and never acts. */
export function helm(run, { chase = true } = {}) {
  const v = Math.max(6, run.speed),
    next = run.rows.find(r => r.d + (r.len ?? 0) > run.d - 0.5),
    stray = run.strays.find(s => s.state === 'running' && s.d > run.d);
  let to = run.lane;
  // after a creature he takes a low hurdle in his stride
  if (stray && chase && (!next || next.soft || next.d - run.d >= v * 1.2)) to = stray.lane;
  else if (next && next.d - run.d < v * 1.2) to = next.lane;
  // with nothing to dodge he goes where the glints are
  else {
    const g = run.left.find(g => !g.taken && g.d > run.d + 2);
    if (g && g.d < run.d + v) to = Math.round(g.off / LANE) + 1;
  }
  if (run.lesson)
    return run.act(
      run.lesson === 'side'
        ? next.lane < run.lane
          ? 'left'
          : 'right'
        : ['log', 'wave'].includes(run.lesson)
          ? 'jump'
          : ['blade', 'strike', 'reach', 'ball', 'flame'].includes(run.lesson)
            ? next.lane < run.lane
              ? 'left'
              : 'right'
            : run.lesson === 'swoop'
              ? 'roll'
              : run.lesson,
    );
  if (to !== run.lane) run.act(to < run.lane ? 'left' : 'right');
  const gap = run.course.gaps.find(g => g.a > run.d - 0.1),
    there = Math.abs(run.off - (run.lane - 1) * LANE) < 0.9;
  if (gap && gap.a - run.d < 1.1 && run.grounded) run.act('jump');
  if (!next || !there || !run.grounded) return;
  const kind = next.kinds[run.lane],
    ahead = next.d - run.d;
  if (['low', 'wave'].includes(kind) && ahead < v * 0.28 && ahead > 0) run.act('jump');
  if (kind === 'bar' && ahead < v * 0.22 && run.roll < 0.1) run.act('roll');
  if (kind === 'swoop' && run.learned.swoop && ahead < v * 0.6 && run.roll <= 0) run.act('roll');
}
