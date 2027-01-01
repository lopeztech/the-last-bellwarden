// The way from one place to another along the paths. Plain points {x, y, z}, so that tools/test/route.test.mjs can walk it without a world.
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** paths that end this near each other are taken to meet */
const MEET = 4.6;

/** lines: lists of [x, z, y]. Returns {nodes, next} where next[i] lists [node, length]. */
export function network(lines) {
  const nodes = [],
    next = [];
  const join = (a, b) => {
    const d = far(nodes[a], nodes[b]);
    next[a].push([b, d]);
    next[b].push([a, d]);
  };
  const ends = [];
  for (const line of lines) {
    line.forEach(([x, z, y], i) => {
      nodes.push({ x, y, z });
      next.push([]);
      if (i) join(nodes.length - 2, nodes.length - 1);
      if (!i || i === line.length - 1) ends.push([nodes.length - 1, nodes.length - 1 - i]);
    });
  }
  // an end joins the nearest point of every other path it touches
  for (const [e, start] of ends) {
    let at = 0;
    for (const line of lines) {
      if (at !== start) {
        let best = -1,
          bd = MEET;
        for (let i = at; i < at + line.length; i++) {
          const d = far(nodes[e], nodes[i]) + Math.abs(nodes[e].y - nodes[i].y);
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
        if (best >= 0) join(e, best);
      }
      at += line.length;
    }
  }
  return { nodes, next };
}

const nearest = (net, p) => {
  let best = 0,
    bd = Infinity;
  net.nodes.forEach((n, i) => {
    const d = far(n, p) + Math.abs(n.y - p.y) * 1.5;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
};

/** Points to follow from one place to another, both included. Straight across when the paths do not help. */
export function route(net, from, to) {
  const a = nearest(net, from),
    b = nearest(net, to),
    cost = net.nodes.map(() => Infinity),
    back = [],
    open = new Set([a]);
  cost[a] = 0;
  while (open.size) {
    let i = -1;
    for (const k of open) if (i < 0 || cost[k] < cost[i]) i = k;
    if (i === b) break;
    open.delete(i);
    for (const [j, d] of net.next[i])
      if (cost[i] + d < cost[j]) {
        cost[j] = cost[i] + d;
        back[j] = i;
        open.add(j);
      }
  }
  if (cost[b] === Infinity) return [from, to];
  const mid = [];
  for (let i = b; i !== undefined; i = back[i]) mid.unshift(net.nodes[i]);
  // do not walk back to the start of the path, or past the goal and back
  while (mid.length > 1 && far(from, mid[1]) < far(mid[0], mid[1])) mid.shift();
  while (mid.length > 1 && far(to, mid.at(-2)) < far(mid.at(-1), mid.at(-2))) mid.pop();
  // and do not touch the path at all when that is further than going straight there
  if (mid.length === 1 && far(from, to) <= Math.max(far(from, mid[0]), far(mid[0], to))) mid.pop();
  return [from, ...mid, to];
}

/** The place a given distance along a list of points, or null past its end */
export function along(points, d) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      l = far(a, b);
    if (d <= l) {
      const k = l ? d / l : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
    }
    d -= l;
  }
  return null;
}
export const lengthOf = points => points.reduce((s, p, i) => (i ? s + far(points[i - 1], p) : 0), 0);
