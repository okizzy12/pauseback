// After it has been broken, the page is put back together with tape: on the title,
// on the corners of the popups, and across the few cracks that are still there.
import { randomizer } from './pieces.js?v=658385de';

let stuck = [];

const inside = (x, y, c, gap = 0) => Math.abs(x - c.x) < c.rx + gap && Math.abs(y - c.y) < c.ry + gap;
// Everything to keep clear of, as boxes { x, y, rx, ry } measured from their centre.
function taken({ width, popups, reading }) {
  // On a phone the popups and their text slide sideways, so the whole row is taken.
  const row = width < 680 ? [{ x: width / 2, y: popups[0].y + 90, rx: width, ry: popups[0].ry + 100 }] : [];
  return [...popups, ...reading, ...row];
}

// The few cracks that did not close. Each comes out from under something that
// landed and follows the same lines as before, with a fine split or two.
export function scars(plan) {
  const { width, height, unit, cracks, popups, reading } = plan;
  const main = cracks.filter(({ wide }) => wide > .6), fine = cracks.filter(({ wide }) => wide < .6);
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < .5;
  const found = [];
  for (const first of main) {
    if (!popups.some(box => inside(first.points[0][0], first.points[0][1], box, 12 * unit))) continue;
    const points = [...first.points], used = new Set([first]);
    let gone = 0;
    while (points.length < 400) {
      const end = points.at(-1), before = points.at(-5) ?? points[0];
      const next = main.filter(crack => !used.has(crack) && same(crack.points[0], end)).map(crack => {
        const to = crack.points[Math.min(5, crack.points.length - 1)];
        return { crack, turn: Math.abs(Math.atan2(Math.sin(Math.atan2(to[1] - end[1], to[0] - end[0]) - Math.atan2(end[1] - before[1], end[0] - before[0])),
          Math.cos(Math.atan2(to[1] - end[1], to[0] - end[0]) - Math.atan2(end[1] - before[1], end[0] - before[0])))) };
      }).sort((a, b) => a.turn - b.turn)[0];
      if (!next) break;
      used.add(next.crack);
      points.push(...next.crack.points.slice(1));
    }
    const line = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i];
      gone += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
      if (gone > 300 * unit || x < 8 || y < 8 || x > width - 8 || y > height - 8 || (gone > 12 * unit && popups.some(box => inside(x, y, box))) || reading.some(box => inside(x, y, box, 8 * unit))) break;
      line.push(points[i]);
    }
    const long = Math.hypot(line.at(-1)[0] - line[0][0], line.at(-1)[1] - line[0][1]);
    if (long > 90 * unit) found.push({ line, long });
  }
  const kept = [];
  for (const scar of found.sort((a, b) => b.long - a.long)) {
    if (kept.length === (width < 680 ? 2 : 3)) break;
    if (kept.every(({ line }) => Math.hypot(line[0][0] - scar.line[0][0], line[0][1] - scar.line[0][1]) > width * .24)) kept.push(scar);
  }
  const open = ([x, y]) => [x, y, 0, 0];
  return kept.map(({ line }) => ({
    line, parts: [
      { points: line.map(open), wide: 1 },
      ...fine.filter(({ points }) => line.slice(6, -6).some(point => same(point, points[0]))).slice(0, 2).map(({ points }) => ({ points: points.map(open), wide: .5 }))
    ]
  }));
}

function acrossScars(plan) {
  const random = randomizer(33), { unit, width, height } = plan, boxes = taken(plan), placed = [];
  plan.scars.forEach(({ line }, n) => {
    const long = (92 + 22 * random()) * unit, half = long * .5;
    const clear = ([x, y]) => x > half * .6 && y > half * .6 && x < width - half * .6 && y < height - half * .6 && !boxes.some(box => inside(x, y, box, half * .8));
    const middle = Math.floor(line.length * .55);
    const at = line.map((point, i) => i).filter(i => i > 4 && i < line.length - 5 && clear(line[i])).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
    if (at === undefined) return;
    const [x, y] = line[at], [ax, ay] = line[at - 5], [bx, by] = line[at + 5];
    const turn = Math.atan2(by - ay, bx - ax) * 180 / Math.PI + 90 + (random() - .5) * 24;
    placed.push({ x, y, turn, long });
    // One strip was not enough for the worst one.
    if (!n) placed.push({ x: x + 4 * unit, y: y + 3 * unit, turn: turn + 74, long: long * .9 });
  });
  return placed;
}
// Two opposite corners, not very straight.
function onCorners({ rx, ry }, i, unit, random, { inset = 9, long = 84 } = {}) {
  return (i % 2 ? [[1, -1], [-1, 1]] : [[-1, -1], [1, 1]]).map(([sx, sy]) => ({
    x: rx + sx * (rx - inset * unit), y: ry + sy * (ry - inset * unit),
    turn: (sx * sy > 0 ? -45 : 45) + (random() - .5) * 16, long: (long + 18 * random()) * unit
  }));
}
// Torn off by hand: nearly straight, a little askew, with a few small nicks.
function torn(long, wide, random) {
  const end = (x, way) => {
    const skew = (random() - .5) * 5, count = 9;
    return Array.from({ length: count + 1 }, (_, i) => `${(x + way * (3 + skew * (i / count - .5) + 1.5 * random())).toFixed(1)}px ${(wide * i / count).toFixed(1)}px`);
  };
  return `polygon(${[...end(0, 1), ...end(long, -1).reverse()].join(',')})`;
}

export function stickTape({ slab, heading, steps }, plan, animate) {
  for (const element of stuck) element.remove();
  stuck = [];
  const random = randomizer(8), wide = 27 * plan.unit;
  const stick = (place, list) => {
    const holder = document.createElement('span');
    holder.className = 'tapes';
    holder.setAttribute('aria-hidden', 'true');
    for (const { x, y, turn, long } of list) {
      const strip = document.createElement('i');
      strip.style.cssText = `left:${x - long / 2}px;top:${y - wide / 2}px;width:${long}px;height:${wide}px;rotate:${turn.toFixed(1)}deg;clip-path:${torn(long, wide, random)}`;
      holder.append(strip);
    }
    place.append(holder);
    stuck.push(holder);
  };
  stick(heading, onCorners(plan.title, 0, plan.unit, random, { inset: -6, long: 66 }));
  // What is on a popup moves along with it.
  steps.forEach((step, i) => stick(step.querySelector('.shot'), onCorners(plan.popups[i], i, plan.unit, random)));
  stick(slab, acrossScars(plan));
  if (!animate) return Promise.resolve();
  // The ones on screen go on one after another, in a hurry.
  const shown = stuck.flatMap(holder => [...holder.children]).filter(strip => {
    const box = strip.getBoundingClientRect();
    return box.bottom > 0 && box.top < innerHeight && box.left < innerWidth;
  });
  return Promise.all(shown.map((strip, i) => strip.animate(
    [{ opacity: 0, scale: '1.5' }, { opacity: 1, scale: '.96', offset: .7 }, { opacity: 1, scale: '1' }],
    { duration: 190, delay: 90 * i, easing: 'cubic-bezier(.3, 0, .6, 1)', fill: 'backwards' }
  ).finished.catch(() => {})));
}
