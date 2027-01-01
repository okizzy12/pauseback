// Cracks only move because something landed: each one bursts out when the thing it
// comes from hits the floor, and gives way a little more as that settles.
const BURST = 300, SETTLE = 800, AT_ONCE = .86;
export const GROWING = 1250;
function opened({ source, lag }, blows, now) {
  const t = now - blows[source].at - lag;
  if (t <= 0) return 0;
  return AT_ONCE * (1 - (1 - Math.min(1, t / BURST)) ** 2.4) + (1 - AT_ONCE) * Math.min(1, Math.max(0, t - BURST) / SETTLE);
}

// `blows` are the landings, the title first, as { at }: Infinity for anything
// still in the air. The cracks as they look at `now` after visit `hit` (0 to 3), as crisp
// hairlines that thin out towards their tips. Cracks get longer and join up as
// they spread, but never thicker. Without `blows`, all of it is open.
export function carve(cracks, hit, wide, blows, now) {
  const outlines = [];
  for (const crack of cracks) {
    const { points, wide: share } = crack;
    const grown = blows ? opened(crack, blows, now) : 1, shown = [];
    for (const point of points) {
      const [x, y, when, at] = point;
      if (when > hit) break;
      if (when < hit || at <= grown) { shown.push([x, y]); continue; }
      const before = points[points.indexOf(point) - 1];
      if (before) {
        const start = before[2] < hit ? 0 : before[3], t = (grown - start) / (at - start);
        if (t > 0) shown.push([before[0] + (x - before[0]) * t, before[1] + (y - before[1]) * t]);
      }
      break;
    }
    if (shown.length > 1) outlines.push(outline(shown, wide * share));
  }
  return outlines;
}
function outline(points, wide) {
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const left = [], right = [];
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(points.length - 1, i + 1)];
    const long = Math.hypot(bx - ax, by - ay) || 1;
    // Never quite even: it pinches and opens a little along the way.
    const half = wide / 2 * (.8 + .3 * Math.sin(x * .21 + y * .13) + .18 * Math.sin(y * .37 - x * .29)) * Math.min(1, .3 + (along.at(-1) - along[i]) / 26);
    left.push([x - (by - ay) / long * half, y + (bx - ax) / long * half]);
    right.push([x + (by - ay) / long * half, y - (bx - ax) / long * half]);
  });
  return [...left, ...right.reverse()];
}
