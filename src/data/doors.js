// Who answers when Bram knocks. Every door says something, and while the story runs, something of use.
// say: by story step, falling back to the nearest earlier step, as the villagers' talk does.
export const DOORS = {
  home: {
    name: 'Bram\u2019s house',
    prompt: 'Try your own door',
    say: {
      wake: [
        'bram: My house. My bed\u2019s in there. | I didn\u2019t even make it to the bed.',
        'bram: Not now. Maren first. Up the steps, by the bell.',
      ],
      gate: ['bram: No going home until the bell\u2019s mended. | There might not be a home.'],
      done: ['bram: Later. | And I\u2019ll sleep the *whole night.*'],
    },
  },
  inn: {
    name: 'The inn',
    say: {
      wake: ['bram: Shut. Isolde\u2019s outside, looking over the edge like everyone else.'],
      done: ['bram: It\u2019s open. | It\u2019s only that I still owe her for the soup.'],
    },
  },
  weaver: {
    name: 'The weaver',
    say: {
      wake: [
        'neighbour: We\u2019re not coming out! Not till we stop going *down!*',
        'neighbour: If you want to be useful, go and see Maren. Up the big steps, by the bell.',
      ],
      gate: ['neighbour: Is it mended? | Then why are you *here?* The gate\u2019s east, past the market!'],
      skystair: [
        'neighbour: My shelf\u2019s fallen down. | Everything\u2019s fallen down. That\u2019s rather the problem.',
      ],
      ring: ['neighbour: You\u2019ve got both pieces? Then ring it! Ring it, and I\u2019ll open the door!'],
      done: ['neighbour: I said I\u2019d open the door, and I will. | Tomorrow. I\u2019m in my nightcap.'],
    },
  },
  baker: {
    name: 'The baker',
    say: {
      wake: [
        'neighbour: No bread! It won\u2019t rise. | *Nothing* will rise!',
        'neighbour: Elder Maren\u2019s asking for you, lad. By the tower.',
      ],
      gate: ['neighbour: Out of the gate and mind the mist. It bites.'],
      done: ['neighbour: It\u2019s rising! The bread, the village, *all* of it!'],
    },
  },
  granny: {
    name: 'Old Nell',
    say: {
      wake: [
        'neighbour: Is that the bell? | No. It\u2019s only you, knocking.',
        'neighbour: Ninety years I\u2019ve slept through that bell. First night I didn\u2019t hear it, I woke *right up.* Go and ask Maren, dear.',
      ],
      gate: ['neighbour: Wrap up warm, dear. It\u2019s always cold on the way to saving something.'],
      done: ['neighbour: _Snoring._'],
    },
  },
  fisher: {
    name: 'The sky-fisher',
    say: {
      wake: [
        'neighbour: I dropped a line over the side this morning. It used to take a minute to reach the cloud. | It took a *breath.*',
        'neighbour: Maren\u2019s at the tower. I\u2019d hurry.',
      ],
      gate: ['neighbour: One piece went up, one went down. I saw them both. | I thought they were fish.'],
      done: ['neighbour: Plenty of line again. Lovely.'],
    },
  },
  smith: {
    name: 'The smith',
    say: {
      wake: ['neighbour: I can\u2019t mend a bell with a piece missing! *Two* pieces! Ask Maren where they went!'],
      gate: ['neighbour: Bring me the pieces and I\u2019ll not even charge. | Much.'],
      ring: ['neighbour: They\u2019ll go in on their own, those shards. Bells *want* to be whole. Get up there!'],
      done: ['neighbour: Hear that? Not a rattle in it.'],
    },
  },
  miller: {
    name: 'The miller',
    say: {
      wake: ['neighbour: The wind\u2019s coming from *underneath!* The sails are going backwards!'],
      gate: [
        'neighbour: The gate\u2019s down the hill and to the east. Gruff\u2019s on it. Gruff\u2019s *always* on it.',
      ],
      done: ['neighbour: Wind\u2019s back where it belongs. Flour on Thursday.'],
    },
  },
  tower: {
    name: 'The bell tower',
    prompt: 'Try the tower door',
    say: {
      wake: ['bram: No use going up. You can\u2019t ring a bell with two pieces out of it.'],
      ring: ['bram: We ring it from down here now. All of us, on the long rope.'],
      done: ['bram: Somebody else\u2019s night. | I keep having to remind my hands.'],
    },
  },
};
/** The lines behind a door at this step of the story. order: the steps, first to last */
export function answer(id, stage, order) {
  const say = DOORS[id].say;
  for (let i = order.indexOf(stage); i >= 0; i--) if (say[order[i]]) return say[order[i]];
  return say.wake;
}
