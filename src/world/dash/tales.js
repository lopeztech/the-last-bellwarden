// One beat of story after each run, of three lines at most. It is on the card that is shown anyway, so it never holds the next run up.
// The first on each road carries the story, because one finish opens the next road. The others are for whoever runs it again.
const BEATS = {
  sunset: [
    [
      'Toast',
      'Mama!',
      'Leo',
      "I'm not your mama. That's your mama.",
      'Maren',
      "And she let you go. Dragons don't let go, love.",
    ],
    ['Pell', "He's the colour of toast. He's called Toast.", 'Leo', "We're not keeping him."],
    ['Leo', 'She had us. Right there. And she let go.', 'Maren', "Dragons don't let go, love."],
    ['Odile', "One dragon's egg, stolen. You are holding the evidence.", 'Leo', "It's asleep."],
    ['Sable', "Who'd steal an egg? Terrible person, probably.", 'Odile', 'You have gone red.'],
  ],
  // why her fire misses comes out here, before anything is asked of the player's purse
  meadow: [
    [
      'Maren',
      'She is not hunting you, love. She is walking you home.',
      'Leo',
      'Past what?',
      'Odile',
      'Something with no shadow.',
    ],
    ['Odile', 'Something is following the dragon.', 'Leo', 'Another dragon?', 'Odile', 'No. Something with no shadow.'],
    ['Leo', "She could have caught us ten times. She isn't hunting us.", 'Maren', 'No, love. She is walking you home.'],
    ['Pell', 'Toast ate a scarecrow.', 'Leo', 'Was it on fire?', 'Pell', 'It is now.'],
    [
      'Sable',
      'If someone dropped an egg, hypothetically, would they be in trouble?',
      'Odile',
      'Hypothetically, hold out your hands.',
    ],
  ],
  vault: [
    [
      'Sable',
      'It was me. The Hollow Warden paid me to take the egg.',
      'Leo',
      'And her fire?',
      'Maren',
      'It keeps him away from you.',
    ],
    ['Toast', 'Dark man.', 'Leo', 'What dark man?', 'Maren', 'He has no shadow, and he wants yours, small one.'],
    ['Maren', 'Her fire kept him off the road. We ran indoors, where she cannot reach.', 'Leo', 'Ah.'],
    ['Pell', 'Who leaves axes swinging in a cellar?', 'Odile', 'Someone who has lost a key and his temper.'],
    ['Pell', 'She has torn the roof open.', 'Leo', 'For us?', 'Maren', 'For him.'],
  ],
  storm: [
    [
      'Maren',
      'The Warden ran out of fire. He wants Toast to light him again.',
      'Toast',
      'No.',
      'Leo',
      'She put her wing over us.',
    ],
    ['Odile', 'That was no weather. Somebody was throwing it.', 'Leo', 'Who throws weather?'],
    ['Leo', 'She put her wing over us. In the worst of it.', 'Toast', 'Mama.', 'Leo', 'Yes. That one is.'],
    ['Sable', 'He paid me for the egg. I am giving the money back.', 'Odile', 'To whom?', 'Sable', 'You are no help.'],
    ['Pell', 'The lightning was aiming at you.', 'Leo', 'I had noticed.'],
  ],
  // after the ending: what the two of them do next
  pass: [
    ['Toast', 'Toast fly!', 'Leo', 'You flew. I hung on.'],
    ['Maren', 'She is teaching him the wind. He will not go up without you.', 'Leo', 'I had noticed. Twice.'],
    ['Odile', 'There is a second egg up here.', 'Sable', 'Why is everyone looking at me?'],
    ['Toast', 'Egg! Mine! Baby!', 'Leo', 'Now you know how I felt.'],
    ['Pell', 'What will you call it?', 'Toast', 'Leo.', 'Leo', 'We are keeping this one.'],
  ],
  nest: [
    ['Toast', 'Mama!', 'Leo', 'Go on, then. Go to her.', 'Toast', 'Mama. Leo. Both.'],
    ['Maren', 'She walked you home, every step. Dragons do not miss, love.', 'Leo', 'I worked that out.'],
    ['Sable', 'I said sorry to her.', 'Pell', 'What did she say?', 'Sable', 'My hat is gone.'],
    ['Odile', 'One dragon\u2019s egg, returned. Slightly hatched.', 'Leo', 'Write that down.'],
    ['Pell', 'So is he still our dragon?', 'Leo', 'He has two homes now. Ours is the one with no curtains.'],
  ],
};
/** On the last road it is the Hollow Warden who catches them */
const COLD = [
  ['Leo', 'He had me. Then there was fire, and he let go.', 'Toast', 'Mama.'],
  ['Maren', 'His hands are cold, and that is all he has. Up you get.'],
  ['Toast', 'Dark man bad.', 'Leo', 'Dark man very bad.'],
  ['Odile', 'Next time you will reach the top.', 'Leo', 'You say that every time.'],
];
const LOST = [
  ['Leo', 'Ow.', 'Toast', 'Mama!', 'Leo', "Don't cheer for her."],
  ['Maren', 'Sit still. It is only your eyebrows.'],
  ['Leo', 'She had me. Then she put me down.', 'Pell', 'Maybe you taste bad.'],
  ['Odile', 'One singed cape. That is the third this week.'],
  ['Pell', 'You were winning until you were not.', 'Leo', 'Thank you, Pell.'],
  ['Maren', 'Not a scratch on you. Funny sort of hunt.'],
];
const LATER = [
  ['Toast', 'Mama?', 'Leo', 'Still no.'],
  ['Pell', 'He sneezed and the curtains are gone.', 'Leo', 'Which curtains?', 'Pell', 'All the curtains.'],
  ['Maren', 'She never singes the road, you know. Only the edges.'],
  ['Odile', 'I have listed him as luggage.', 'Toast', 'Mama!'],
];
const LONG = [
  ['Pell', 'Why did you keep running?', 'Leo', 'Nobody told me where to stop.'],
  ['Odile', 'You ran off the edge of my map.', 'Leo', 'Draw a bigger one.'],
  ['Toast', 'Again!', 'Leo', 'Breathe first.', 'Toast', 'Again!'],
  ['Maren', 'She enjoyed that, you know.', 'Leo', 'I am glad one of us did.'],
  ['Sable', 'I had a coin on you going further.', 'Leo', 'How much?', 'Sable', 'It was your coin.'],
];
/** For the card after the `n`th Long Run */
export const longTale = n => LONG[n % LONG.length];
/** Once he is home, nobody is hunted any more: it is a race */
const RACE = [
  ['Toast', 'Mama let us win.', 'Leo', 'She did not let us.', 'Toast', 'She did.'],
  ['Maren', 'She has nobody to hunt now. She just likes the run.', 'Leo', 'So does he.'],
  ['Pell', 'She waved! With a whole wing!', 'Odile', 'That was my roof.'],
  ['Sable', 'She still looks at my hats.', 'Leo', 'Everyone looks at your hats.'],
];
const BEATEN = [
  ['Leo', 'She won that one.', 'Toast', 'Mama fast!'],
  ['Maren', 'She set you down gently, I see.', 'Leo', 'On my head.'],
  ['Pell', 'Best of three?', 'Toast', 'Best of ten!'],
];
/** [who, what they say, ...] for the card after a run: the story goes on with the `n`th finish of a road, and a lost run, the `n`th try, has lines of its own.
 * past: a road further up has been finished, so the lines of this one would come too late. home: the story is over. */
export const tale = (road, n, won, { past, home } = /** @type {{ past?: boolean, home?: boolean }} */ ({})) =>
  home && (!['nest', 'pass'].includes(road) || n > 5 || (road === 'pass' && !won)) && !(road === 'nest' && !won)
    ? (won ? RACE : BEATEN)[n % (won ? RACE : BEATEN).length]
    : won
      ? ((past ? null : BEATS[road]?.[n - 1]) ?? LATER[n % LATER.length])
      : road === 'nest'
        ? COLD[n % COLD.length]
        : LOST[n % LOST.length];
