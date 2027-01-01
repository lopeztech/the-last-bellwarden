// One beat of story after each run, of three lines at most. It is on the card that is shown anyway, so it never holds the next run up.
// What chases Leo, and why, is still being chosen. Until it is, these lines name neither.
const BEATS = [
  ['Odile', 'You ran all that way? In armour?', 'Leo', 'It was gaining on me.'],
  ['Maren', 'The strays are following you, Leo. They never follow anyone.'],
  ['Odile', 'Who starts a chase like that?', 'Leo', '...No idea.'],
  ['Maren', 'Eat something before you go again.', 'Leo', 'No time.'],
];
const LATER = [
  ['Leo', 'Once more. I can hear it turning round.'],
  ['Odile', 'Left at the rocks, Leo. Left!'],
  ['Maren', 'You are faster than you were.'],
];
/** [who, what they say, ...] for the card after run number `run`, counted from 1 */
export const tale = run => BEATS[run - 1] ?? LATER[(run - 1 - BEATS.length) % LATER.length];
