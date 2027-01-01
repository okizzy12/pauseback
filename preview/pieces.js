export function randomizer(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Split an outline into the areas closest to each point (a Voronoi diagram),
// which makes convincing broken pieces.
export function breakUp(outline, sites) {
  return sites.map((site, i) => {
    let area = outline;
    sites.forEach((other, j) => {
      if (i === j || area.length < 3) return;
      const nx = other[0] - site[0], ny = other[1] - site[1];
      const limit = (other[0] ** 2 + other[1] ** 2 - site[0] ** 2 - site[1] ** 2) / 2;
      const side = ([x, y]) => x * nx + y * ny - limit;
      const kept = [];
      area.forEach((point, k) => {
        const next = area[(k + 1) % area.length], a = side(point), b = side(next);
        if (a <= 0) kept.push(point);
        if (a * b < 0) kept.push([point[0] + (next[0] - point[0]) * a / (a - b), point[1] + (next[1] - point[1]) * a / (a - b)]);
      });
      area = kept;
    });
    return area;
  }).filter(area => area.length > 2);
}
