// Draws the pictures on the choices after a run from the real models and stores them in src/ui/gifts.js, one for each key of UPGRADES.
// They are drawn ahead, so that the card opens at once. Run it again if a model changes:  node tools/gifts.mjs
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './check/serve.mjs';

const site = await serve(),
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }),
  page = await browser.newPage();
await page.goto(site.url + '?q=light');
await page.waitForFunction(() => window.G?.ready, null, { timeout: 90000 });
const gifts = await page.evaluate(async () => {
  const { snap } = await import('/src/ui/stage.js'),
    { createActor } = await import('/src/actors/character.js'),
    { glintLook } = await import('/src/actors/field/pickups.js'),
    { ENEMIES } = await import('/src/data/encounters.js'),
    { SHAPES } = await import('/src/world/dash/build.js'),
    W = 264,
    H = 216,
    out = {};
  const put = (o, x, y, z, size, turn = 0) => {
    const root = o.root ?? o,
      g = new THREE.Group();
    g.add(root);
    g.position.set(x, y, z);
    g.scale.setScalar(size);
    g.rotation.y = turn;
    return g;
  };
  const actor = (id, clip, t, opts = {}) => {
    const a = createActor(id, opts);
    a.play(clip, { fade: 0 });
    for (let i = 0; i < t * 30; i++) a.update(1 / 30);
    return a;
  };
  const toast = (clip, t, x, y, size, turn, growth = 0.45) =>
    put(actor('baby_dragon', clip, t, { growth }), x, y, 0, size, turn);
  const glint = (x, y, size, z = 0) => {
    const { geometry, material } = glintLook();
    return put(new THREE.Mesh(geometry, material), x, y, z, size, 0.5);
  };
  const stray = (id, x, y, size, turn) => {
    const d = ENEMIES[id],
      a = createActor(d.actor, { look: d.look });
    a.mood = 0;
    for (let i = 0; i < 12; i++) a.update(1 / 30);
    return put(a, x, y, 0, size, turn);
  };
  const wall = (x, y, size, turn) => {
    const m = new THREE.Mesh(SHAPES.wall(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
    return put(m, x, y, -0.3, size, turn);
  };
  // in a frame four units wide and about three high, from its middle
  const at = (x, y) => [W / 2 + (x * W) / 4, H / 2 - (y * W) / 4];
  const line = (g, pts, color, wide, dash = []) => {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.lineCap = 'round';
    g.setLineDash(dash);
    g.beginPath();
    const [a, b, c] = pts.map(p => at(...p));
    g.moveTo(...a);
    if (c) g.quadraticCurveTo(...b, ...c);
    else g.lineTo(...b);
    g.stroke();
    g.setLineDash([]);
  };
  const ring = (g, x, y, r, fill, edge, wide = 5, dash = []) => {
    g.beginPath();
    g.arc(...at(x, y), (r * W) / 4, 0, 7);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = wide;
    g.setLineDash(dash);
    g.stroke();
    g.setLineDash([]);
  };
  const star = (g, x, y, r, n, color) => {
    const [cx, cy] = at(x, y);
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / n) * Math.PI,
        q = ((i % 2 ? 0.48 : 1) * r * W) / 4;
      g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
    }
    g.fill();
  };
  const glow = (g, x, y, r, color) => {
    const [cx, cy] = at(x, y),
      q = (r * W) / 4,
      f = g.createRadialGradient(cx, cy, 0, cx, cy, q);
    f.addColorStop(0, color);
    f.addColorStop(1, color + '00');
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
  };
  const GLINTS = [
    [0.1, 0.75, 0.62],
    [0.72, 0.95, 0.72],
    [1.35, 0.72, 0.82],
    [0.45, -0.35, 0.62],
    [1.2, -0.6, 0.82],
  ];
  const scenes = {
    // glints come to him from all over
    hands: {
      sky: ['#3b2a78', '#c46a8e'],
      under: g =>
        GLINTS.forEach(([x, y]) =>
          line(
            g,
            [
              [x, y],
              [(x - 0.9) / 2, y * 1.1 + 0.1],
              [-0.75, 0.05],
            ],
            '#ffe08a99',
            5,
          ),
        ),
      all: () => [toast('Cheer', 0.5, -1.05, -1.3, 1.5, 0.55), ...GLINTS.map(p => glint(...p))],
    },
    // he flaps, and she is left behind
    ear: {
      sky: ['#1f4a86', '#8fd0ea'],
      under: g => {
        for (const [y, a, b] of [
          [1.1, -0.3, 0.5],
          [0.35, -0.75, 0.2],
          [-0.5, -0.9, 0.1],
          [-1.1, -0.4, 0.6],
        ])
          line(
            g,
            [
              [a, y],
              [b, y],
            ],
            '#ffffffaa',
            5,
          );
      },
      all: () => [
        put(actor('mother_dragon', 'Fly', 0.35), -1.42, 0.1, -2, 0.15, 0.9),
        toast('Fly', 0.45, 0.8, -1.0, 1.35, 0.6),
      ],
    },
    // a bubble round him, and the stones break on it
    heart: {
      sky: ['#244a5e', '#6fc7b4'],
      under: g => star(g, 0.72, 0.15, 0.75, 9, '#fff2b0'),
      all: () => [wall(1.42, -1.2, 0.78, -0.35), toast('Ride', 0.4, -0.55, -1.0, 1.35, 0.7)],
      over: g => {
        ring(g, -0.5, -0.08, 1.16, '#8ff2ff33', '#c9fbff', 6);
        g.globalAlpha = 0.8;
        line(
          g,
          [
            [-1.28, 0.35],
            [-1.1, 0.75],
            [-0.72, 0.84],
          ],
          '#ffffff',
          7,
        );
        g.globalAlpha = 1;
      },
    },
    // his fire, and a clock that has longer to run
    friends: {
      sky: ['#5a2352', '#ee8a4a'],
      under: g => {
        glow(g, 0.95, -0.1, 1.5, '#ffd36a');
        for (const [r, c] of [
          [0.74, '#ff6a1e'],
          [0.52, '#ffb02e'],
          [0.3, '#fff3b0'],
        ]) {
          const [x0, y0] = at(-0.25, -0.05),
            [x1, y1] = at(0.5 + r * 1.9, -0.1);
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(x0, y0);
          g.quadraticCurveTo((x0 + x1) / 2, y0 - r * 82, x1, y1);
          g.quadraticCurveTo((x0 + x1) / 2, y0 + r * 82, x0, y0);
          g.fill();
        }
      },
      all: () => [toast('Fire', 0.45, -1.05, -1.25, 1.5, 1.15)],
      over: g => {
        const [x, y] = at(1.35, 0.95),
          r = 29;
        g.fillStyle = '#16233a';
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
        g.fillStyle = '#7fe3d8';
        g.beginPath();
        g.moveTo(x, y);
        g.arc(x, y, r - 6, -Math.PI / 2, Math.PI * 1.05);
        g.fill();
        g.strokeStyle = '#ffffff';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.stroke();
      },
    },
    // the same glint, worth more
    eyes: {
      sky: ['#1d2c5e', '#6a5ac2'],
      under: g => {
        glow(g, 0.85, 0.05, 1.6, '#ffe48a');
        star(g, 0.85, 0.05, 1.15, 12, '#ffe9a055');
      },
      all: () => [toast('Cheer', 0.5, -1.15, -1.3, 1.4, 0.6), glint(0.85, 0.05, 2.5)],
      over: g => star(g, 1.5, 0.95, 0.2, 4, '#ffffff'),
    },
    // the ring in which a creature counts as caught, and a wider one
    nose: {
      sky: ['#1f5a4c', '#a6d67a'],
      under: g => {
        ring(g, 0.78, -0.22, 1.08, '#ffffff33', '#ffffff', 6, [14, 11]);
        ring(g, 0.78, -0.22, 0.72, '#ffffff33', '#ffffff99', 4);
      },
      all: () => [toast('Jump', 0.3, -1.15, -1.1, 1.35, 0.95), stray('murkling', 0.78, -0.72, 0.72, -0.4)],
    },
  };
  for (const k in scenes) {
    const { sky, under, all, over } = scenes[k],
      s = new THREE.Scene(),
      key = new THREE.DirectionalLight(0xfff0d8, 3.1),
      rim = new THREE.DirectionalLight(0x6fd0ff, 2.6),
      cam = new THREE.PerspectiveCamera(18, W / H, 0.1, 60);
    key.position.set(-2.5, 3.4, 4);
    rim.position.set(3, 2.2, -3.5);
    s.add(key, rim, new THREE.HemisphereLight(0xcfe4ff, 0x4a3a52, 1.7), ...all());
    s.updateMatrixWorld(true);
    const far = 2 / (Math.tan((9 * Math.PI) / 180) * (W / H));
    cam.position.set(0, 0, far);
    cam.lookAt(0, 0, 0);
    const d = document.createElement('canvas'),
      c = document.createElement('canvas'),
      g = c.getContext('2d');
    d.width = c.width = W;
    d.height = c.height = H;
    snap(s, cam, d);
    const f = g.createLinearGradient(0, 0, 0, H);
    f.addColorStop(0, sky[0]);
    f.addColorStop(1, sky[1]);
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
    under?.(g);
    g.drawImage(d, 0, 0);
    over?.(g);
    out[k] = c.toDataURL('image/webp', 0.82);
  }
  return out;
});
await browser.close();
site.close();
writeFileSync(
  new URL('../src/ui/gifts.js', import.meta.url),
  `// Drawn by tools/gifts.mjs from the models. Not to be changed by hand.\nexport const GIFT_PICTURES = {\n${Object.entries(
    gifts,
  )
    .map(([k, v]) => `  ${k}:\n    '${v}',`)
    .join('\n')}\n};\n`,
);
