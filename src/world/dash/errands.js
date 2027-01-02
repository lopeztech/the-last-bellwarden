// What the people of the islands ask of a runner: three things at a time, done along the way, and as soon as one is done the next is asked.
// Each is counted over as many runs as it takes, unless it says "in one run". Nothing here runs out of time.
const over = (kind, run) => run.did[kind] ?? 0,
  done = run => (run.state === 'done' ? 1 : 0),
  on = id => run => (run.course.road.id === id && !run.course.kind ? done(run) : 0),
  long = run => (run.course.kind === 'long' ? Math.floor(run.total) : 0),
  clean = run => (done(run) && !run.knocks && !run.saves ? 1 : 0),
  caught = id => run => run.caught.filter(c => c === id).length;
/** road: not asked before that road is theirs. one: in one run, so only the best counts */
const e = (id, who, text, need, count, more) => ({ id, who, text, need, count, ...more });
export const ERRANDS = [
  e('hops', 'Pell', 'Jump 20 times. I am counting.', 20, r => over('jump', r)),
  e('tiles', 'Odile', 'Bring 200 glints. For the roof.', 200, r => r.glints),
  e('hello', 'Maren', 'Catch 4 creatures, so that they know you.', 4, r => r.caught.length),
  e('rolls', 'Sable', 'Slide 20 times. It is good for the boots.', 20, r => over('roll', r)),
  e('claws', 'Maren', 'Step out from under her claws 3 times.', 3, r => over('reach', r)),
  e('purse', 'Odile', '90 glints in one run. The roof again.', 90, r => r.glints, { one: true }),
  e('windmill', 'Pell', 'Finish Morning Meadow twice. Wave at the windmill.', 2, on('meadow'), { road: 'meadow' }),
  e('tidy', 'Maren', 'Finish a road without one knock.', 1, clean, { one: true }),
  e('warm', 'Sable', 'Burn 6 hurdles with hot breath.', 6, r => over('smash', r)),
  e('thorn', 'Pell', 'Catch 3 Thornbacks. Gently.', 3, caught('thornback')),
  e('stroll', 'Odile', 'Run 2,000 in the Long Run. I need the map.', 2000, long, { road: 'meadow' }),
  e('bounce', 'Toast', 'Jump! Jump! 80 jump!', 80, r => over('jump', r)),

  e('guests', 'Maren', 'Catch all three in one run. I made soup.', 3, r => r.caught.length, { one: true }),
  e('axes', 'Odile', 'Finish The Old Vault twice. Count the axes.', 2, on('vault'), { road: 'vault' }),
  e('hum', 'Sable', 'Catch 4 Murklings. They hum.', 4, caught('murkling')),
  e('leap', 'Pell', 'Jump over 25 gaps.', 25, r => over('gap', r)),
  e('hoard', 'Odile', 'Bring 1,000 glints. It is a large roof.', 1000, r => r.glints),
  e('fuss', 'Maren', 'Get away 8 times. I worry.', 8, done),
  e('rain', 'Pell', 'Finish Night Storm twice. Bring me some.', 2, on('storm'), { road: 'storm' }),
  e('wisps', 'Sable', 'Catch 4 Gloomwisps. I owe them one.', 4, caught('gloomwisp')),
  e('nimble', 'Maren', 'Step out from under her claws 12 times.', 12, r => over('reach', r)),
  e('steady', 'Odile', 'Three roads without one knock.', 3, clean),
  e('soot', 'Sable', 'Burn 25 hurdles. Any colour.', 25, r => over('smash', r)),
  e('further', 'Odile', 'Run 2,500 in one Long Run. The map has a hole.', 2500, long, { one: true, road: 'meadow' }),

  e('visit', 'Toast', 'Mama! See Mama 3 times!', 3, on('nest'), { road: 'nest' }),
  e('crowd', 'Maren', 'Catch 40 creatures. There is always soup.', 40, r => r.caught.length),
  e('dive', 'Pell', 'Slide 120 times. Mind your trousers.', 120, r => over('roll', r)),
  e('gold', 'Sable', 'Catch 2 Gildlings. Not for selling.', 2, caught('gildling'), { road: 'nest' }),
  e('chimney', 'Odile', '150 glints in one run. Now the chimney.', 150, r => r.glints, { one: true }),
  e('today', 'Pell', "Finish Today's Road 3 times, on any days.", 3, r => (r.course.kind === 'day' ? done(r) : 0), { road: 'meadow' }),
  e('breeze', 'Maren', 'Ten roads without one knock. I may sleep.', 10, clean),
  e('dawn', 'Sable', 'Catch 4 Dawnwicks. They are up early.', 4, caught('dawnwick')),
  e('edge', 'Odile', 'Run 4,000 in one Long Run. Find the edge.', 4000, long, { one: true, road: 'meadow' }),
  e('sky', 'Toast', 'Jump 300! Then fly!', 300, r => over('jump', r)),
  e('legend', 'Pell', 'Get away 40 times. I am writing a song.', 40, done),
  e('thanks', 'Maren', 'Bring 4,000 glints. Then sit down, love.', 4000, r => r.glints),
]; // prettier-ignore
/** Glints for each */
export const THANKS = 60;
/** So many are asked at a time */
const ASKED = 3;
export const isDone = (s, e) => (s.jobs[e.id] ?? 0) >= e.need;
export const errandsDone = s => ERRANDS.filter(e => isDone(s, e)).length;
/** What is asked now. has(road): whether it is theirs to run */
export const asked = (s, has) => ERRANDS.filter(e => !isDone(s, e) && (!e.road || has(e.road))).slice(0, ASKED);
/** Counts a run towards what is asked, and returns what it finished */
export function tally(s, run, has) {
  const out = [];
  for (const e of asked(s, has)) {
    const was = s.jobs[e.id] ?? 0,
      n = e.count(run),
      now = Math.min(e.need, e.one ? Math.max(was, n) : was + n);
    if (now) s.jobs[e.id] = now;
    if (now >= e.need) out.push(e);
  }
  return out;
}
