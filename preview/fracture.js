// How the floor comes apart. Real cracks are not loose lines: they meet in
// three-way junctions and join up into a net that cuts the floor into slabs,
// with a few main lines and finer ones that die out inside each slab.
//
// So the slabs come first, and the cracks are their edges. Nothing cracks unless
// something lands on it: each crack comes out from under the edge of one of the
// `bodies` and runs outwards along the net, further after every landing, until
// it meets another one. Heavier things crack the floor further. In the end it
// breaks along exactly these lines.
import { breakUp, randomizer } from './pieces.js?v=413d5d4d';

// How far cracks run from something as heavy as a popup, after each landing.
const REACH = [15, 125, 340, 1500];

// `bodies` are the boxes that land, each with a `weight`, and `reading` is text to
// keep clear of. Returns the slabs as outlines, and the cracks as { points, wide,
// source, lag }. Each point is [x, y, hit, when]: the landing that opens it, and
// how far into that landing's growth, from 0 to 1. `source` is the body it comes
// from, and `lag` the milliseconds it holds out against the blow.
export function fracture(width, height, bodies, reading, unit, seed) {
  const box = bodies[0];
  const random = randomizer(seed);
  const name = ([x, y]) => `${Math.round(x)},${Math.round(y)}`;
  const reach = Math.hypot(Math.max(box.x, width - box.x), Math.max(box.y, height - box.y));
  const sites = [], count = Math.round(Math.max(34, Math.min(56, width * height / 30000)));
  if (width < 680) {
    // On a phone the floor is a long strip: keep the slabs small all the way
    // down, so that several fit across the screen.
    const size = width / 3.1;
    for (let y = -.5; y * size < height + size; y++) {
      for (let x = -1; x * size < width + size; x++) {
        sites.push([(x + .5 * (Math.abs(y - .5) % 2) + .5 + .75 * (random() - .5)) * size, (y + .5 + .75 * (random() - .5)) * size]);
      }
    }
  } else {
    for (let i = 0; i < count; i++) {
      const r = reach * ((i + .6) / count) ** .8, angle = i * 2.39996 + .8 * (random() - .5);
      const x = box.x + Math.cos(angle) * r, y = box.y + Math.sin(angle) * r;
      if (x > -40 && y > -40 && x < width + 40 && y < height + 40) sites.push([x, y]);
    }
  }
  const areas = breakUp([[0, 0], [width, 0], [width, height], [0, height]], sites);

  // A rough path between two junctions: bent in the middle, then each half bent
  // again, down to a few pixels. Both slabs beside it share the same path.
  const paths = new Map(), junctions = new Map();
  function rough(a, b) {
    const flat = (a[0] < 1 && b[0] < 1) || (a[1] < 1 && b[1] < 1) || (a[0] > width - 1 && b[0] > width - 1) || (a[1] > height - 1 && b[1] > height - 1);
    const bend = (p, q, deep) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], length = Math.hypot(dx, dy);
      if (flat || length < 5 * unit) return [p];
      const push = (random() - .5) * (deep ? .34 : .24), at = .5 + (random() - .5) * .3;
      const middle = [p[0] + dx * at - dy * push, p[1] + dy * at + dx * push];
      return [...bend(p, middle, deep + 1), ...bend(middle, q, deep + 1)];
    };
    return { points: [...bend(a, b, 0), b], flat };
  }
  const slabs = areas.map(area => area.flatMap((a, i) => {
    const b = area[(i + 1) % area.length], from = name(a), to = name(b);
    if (from === to) return [];
    const key = from < to ? `${from}|${to}` : `${to}|${from}`;
    if (!paths.has(key)) {
      const path = from < to ? rough(a, b) : rough(b, a);
      Object.assign(path, { ends: key.split('|'), wide: random() < .45 ? 1.15 : .72 });
      paths.set(key, path);
      if (!path.flat) for (const end of path.ends) junctions.set(end, [...(junctions.get(end) ?? []), path]);
    }
    const { points } = paths.get(key);
    return (from < to ? points : [...points].reverse()).slice(0, -1);
  }));

  const cracks = [];
  let source = 0, lag = 0;
  function add(points, wide) {
    // No fine splits behind anything there is to read.
    if (wide < .6 && points.some(([x, y]) => reading.some(c => Math.abs(x - c.x) < c.rx + 6 && Math.abs(y - c.y) < c.ry + 4))) return;
    if (points.length > 1) cracks.push({ points, wide, source, lag });
  }
  // A fine crack that wanders off into a slab and crumbles away to nothing.
  function twig([x, y, hit, when], angle, length, wide) {
    let points = [[x, y, hit, when]], gone = 0;
    while (gone < length) {
      const step = (3 + 6 * random()) * unit;
      angle += (random() - .5) * .5;
      const lean = angle + (random() - .5) * 1.3;
      x += Math.cos(lean) * step;
      y += Math.sin(lean) * step;
      gone += step;
      const at = Math.min(1, when + (1 - when) * gone / length);
      points.push([x, y, hit, at]);
      if (gone > length * .66 && random() < .25) {
        add(points, wide);
        const gap = (2 + 3 * random()) * unit;
        x += Math.cos(angle) * gap;
        y += Math.sin(angle) * gap;
        points = [[x, y, hit, at]];
      } else if (length > 24 * unit && random() < .16) {
        twig([x, y, hit, at], angle + (random() < .5 ? -1 : 1) * (.5 + .5 * random()), (length - gone) * .62, wide * .72);
      }
    }
    add(points, wide);
  }

  // Every place where the net comes out from under a body is where it can crack.
  const under = ([x, y]) => bodies.findIndex(b => Math.abs(x - b.x) < b.rx && Math.abs(y - b.y) < b.ry);
  const fronts = [];
  for (const path of paths.values()) {
    if (path.flat) continue;
    path.taken = new Set();
    for (let i = 1; i < path.points.length; i++) {
      const before = under(path.points[i - 1]), after = under(path.points[i]);
      if (before === after) continue;
      const from = before < 0 ? after : before, luck = bodies[from].weight * (.65 + .7 * random()) * unit;
      // Some places hold out until the floor is nearly gone.
      const start = random() < .72 ? 0 : REACH[1 + Math.round(random())] * luck;
      const front = { path, at: before < 0 ? i - 1 : i, step: before < 0 ? -1 : 1, gone: start, from, luck, lag: 70 * random() };
      if (before < 0 || after < 0) fronts.push(front);
    }
  }
  // They all run at once. Whoever gets to a stretch of the net first has it.
  while (fronts.length) {
    fronts.sort((a, b) => b.gone / b.luck - a.gone / a.luck);
    const front = fronts.pop(), { path, step, from, luck } = front, { points, ends } = path;
    let { at, gone } = front;
    source = from;
    lag = front.lag;
    const drawn = [], edge = points[at - step];
    const mark = ([x, y]) => {
      let hit = 0;
      while (hit < 3 && gone > REACH[hit] * luck) hit++;
      const start = hit ? REACH[hit - 1] * luck : 0;
      // The last landing opens all that is left.
      drawn.push([x, y, hit, Math.min(1, (gone - start) / ((hit === 3 ? 420 : REACH[hit]) * luck - start * (hit === 3 ? 0 : 1)))]);
    };
    if (edge) mark(edge);
    let last = edge ?? points[at];
    for (; at >= 0 && at < points.length; at += step) {
      const point = points[at];
      if (path.taken.has(at) || under(point) >= 0) break;
      path.taken.add(at);
      gone += Math.hypot(point[0] - last[0], point[1] - last[1]);
      last = point;
      mark(point);
    }
    add(drawn, path.wide);
    // Finer cracks leave the main one at every landing but the first, leaning the
    // way it is heading.
    for (let i = 3; i < drawn.length - 2; i++) {
      if (drawn[i][2] === 0 || drawn[i][2] === 3 || random() > .1) continue;
      const angle = Math.atan2(drawn[i + 1][1] - drawn[i - 1][1], drawn[i + 1][0] - drawn[i - 1][0]);
      twig(drawn[i], angle + (random() < .5 ? -1 : 1) * (.55 + .55 * random()), (16 + 105 * random() ** 1.8) * unit, .5);
    }
    if (at >= 0 && at < points.length) continue;
    // Through the junction, and on along what lies beyond it.
    const end = ends[step > 0 ? 1 : 0];
    for (const next of junctions.get(end) ?? []) {
      if (next === path) continue;
      const first = next.ends[0] === end, wait = random() < .7 ? 0 : Math.max(0, REACH[2] * luck - gone) + 1;
      fronts.push({ path: next, at: first ? 0 : next.points.length - 1, step: first ? 1 : -1, gone: gone + wait, from, luck, lag: front.lag });
    }
  }
  return { slabs, cracks };
}
