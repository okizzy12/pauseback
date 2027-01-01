// Years of neglect, painted over the empty closet: peeling paint, damp, cracks,
// holes, and wood that has been knocked about. The same damage every time.
const TURN = Math.PI * 2;
export function dice(seed) { return () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 1831565813 | 0; let t = Math.imul(seed ^ (seed >>> 13), 3266489917); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; }; }
export const mix = (a, b, t) => a + (b - a) * t;

// A ragged outline round a middle point.
export function ragged(random, x, y, rx, ry, points = 26, rough = .34) {
  const wave = [random() * TURN, random() * TURN, random() * TURN];
  return Array.from({ length: points }, (_, i) => {
    const a = i / points * TURN, r = 1 + .2 * Math.sin(a * 2 + wave[0]) + .15 * Math.sin(a * 3 + wave[1]) + rough * (random() - .5);
    return [x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r];
  });
}
export function trace(c, points, closed = true) { c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (closed) c.closePath(); }

// Paint that has come off: what is under it, the thickness of its edge, and a
// few flakes still hanging on.
export function peel(c, random, points, k, under) {
  c.save();
  trace(c, points); c.save(); c.clip();
  under();
  c.restore();
  // The edge of the paint throws a shadow into the hole and catches light below.
  c.save(); trace(c, points); c.clip();
  c.shadowColor = '#060b1ce0'; c.shadowBlur = 7 * k; c.shadowOffsetX = 2 * k; c.shadowOffsetY = 4 * k; c.lineWidth = 3 * k; c.strokeStyle = '#2a3142'; trace(c, points); c.stroke();
  c.restore();
  c.lineWidth = 1.6 * k; c.strokeStyle = '#d3d9e266'; c.save(); c.translate(-.6 * k, 1.1 * k); trace(c, points); c.stroke(); c.restore();
  for (let i = 0; i < points.length; i++) if (random() < .3) {
    const [x, y] = points[i], [x2, y2] = points[(i + 1) % points.length], long = (7 + 15 * random()) * k, lean = (random() - .5) * 9 * k;
    c.save(); c.shadowColor = '#050a1ab0'; c.shadowBlur = 5 * k; c.shadowOffsetX = 2 * k; c.shadowOffsetY = 4 * k;
    c.fillStyle = random() < .5 ? '#a4abb8' : '#8f97a6'; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.quadraticCurveTo(x2 + lean, y2 + long * .7, (x + x2) / 2 + lean * 1.6, Math.max(y, y2) + long); c.closePath(); c.fill(); c.restore();
  }
  c.restore();
}
export function bricks(c, random, x0, y0, x1, y1, k) {
  c.fillStyle = '#343a49'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  const h = 15 * k, w = 40 * k;
  for (let y = y0, row = 0; y < y1; y += h, row++) for (let x = x0 - (row % 2 ? w / 2 : 0); x < x1; x += w) {
    const t = random(); c.fillStyle = `rgb(${mix(72, 100, t) | 0},${mix(76, 104, t) | 0},${mix(92, 120, t) | 0})`;
    c.beginPath(); c.roundRect(x + 1.4 * k, y + 1.4 * k, w - 2.8 * k, h - 2.8 * k, 2 * k); c.fill();
    c.fillStyle = '#c5cbd81c'; c.fillRect(x + 2 * k, y + 2 * k, w - 5 * k, 1.2 * k); c.fillStyle = '#060b1c3a'; c.fillRect(x + 2 * k, y + h - 3.4 * k, w - 5 * k, 1.8 * k);
  }
}
export function laths(c, random, x0, y0, x1, y1, k) { // Thin strips of wood behind fallen plaster.
  c.fillStyle = '#0d1120'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (let y = y0; y < y1; y += 13 * k) {
    const t = random(), tilt = (random() - .5) * 3 * k; if (random() < .12) continue;
    c.fillStyle = `rgb(${mix(74, 104, t) | 0},${mix(76, 106, t) | 0},${mix(88, 118, t) | 0})`;
    c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y + tilt); c.lineTo(x1, y + tilt + 9 * k); c.lineTo(x0, y + 9 * k); c.closePath(); c.fill();
    c.fillStyle = '#d6dbe52e'; c.fillRect(x0, y, x1 - x0, 1.1 * k);
  }
}
export function crack(c, random, x, y, angle, long, k, wide = 1.7) {
  const points = [[x, y]]; let gone = 0;
  while (gone < long) {
    const step = (5 + 12 * random()) * k, lean = angle + (random() - .5) * 1.5;
    x += Math.cos(lean) * step; y += Math.sin(lean) * step; gone += step; points.push([x, y]);
    if (wide > .8 && random() < .17) crack(c, random, x, y, angle + (random() < .5 ? -1 : 1) * (.5 + .6 * random()), (long - gone) * .5, k, wide * .6);
  }
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#ced4df55'; c.lineWidth = wide * k; c.save(); c.translate(1.1 * k, 1.2 * k); trace(c, points, false); c.stroke(); c.restore();
  c.strokeStyle = '#121828e0'; c.lineWidth = wide * k; trace(c, points, false); c.stroke();
}
// Damp spreads, dries and leaves a darker rim, again and again.
export function damp(c, random, x, y, rx, ry, k, dark = 1) {
  for (let ring = 0; ring < 3; ring++) {
    const s = 1 - ring * .25, points = ragged(random, x + (random() - .5) * rx * .3, y, rx * s, ry * s, 34, .12);
    c.fillStyle = `rgb(32 37 47 / ${.17 * dark})`; trace(c, points); c.fill();
    c.strokeStyle = `rgb(30 34 44 / ${.11 * dark})`; c.lineWidth = 4.5 * k; trace(c, points); c.stroke();
  }
}
export function trickle(c, random, x, y, long, k) { // A dirty trickle down the wall.
  const w = (3 + 7 * random()) * k, f = c.createLinearGradient(0, y, 0, y + long);
  f.addColorStop(0, '#1b202ea0'); f.addColorStop(.5, '#1b202e55'); f.addColorStop(1, '#1b202e00'); c.fillStyle = f;
  c.beginPath(); c.moveTo(x - w / 2, y); c.quadraticCurveTo(x - w * .2, y + long * .6, x, y + long); c.quadraticCurveTo(x + w * .5, y + long * .5, x + w / 2, y); c.closePath(); c.fill();
}
export const speck = (c, random, x0, y0, x1, y1, many, k, color) => { c.fillStyle = color; for (let i = 0; i < many; i++) { const r = (.5 + 1.7 * random() ** 3) * k; c.globalAlpha = .15 + .5 * random(); c.beginPath(); c.arc(mix(x0, x1, random()), mix(y0, y1, random()), r, 0, TURN); c.fill(); } c.globalAlpha = 1; };
export const mould = (c, random, x, y, r, k) => { for (let i = 0; i < 90; i++) { const a = random() * TURN, d = random() ** .6 * r, s = (1 + 5 * random() * (1 - d / r)) * k; c.globalAlpha = .1 + .26 * random(); c.fillStyle = '#161b26'; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * .8, s, 0, TURN); c.fill(); } c.globalAlpha = 1; };

// The walls, ceiling and floor. `room` has its corners and the perspective.
export function wearRoom(c, { X0, X1, C, F, px, py, u, tall }) {
  const random = dice(71), k = Math.max(u, .62), x0 = px(X0, 1), x1 = px(X1, 1), y0 = py(C, 1), y1 = py(F, 1), w = x1 - x0, h = y1 - y0;
  const inside = (points, draw) => { c.save(); trace(c, points); c.clip(); draw(); c.restore(); };
  const at = (x, y) => [x0 + w * x, y0 + h * y];
  inside([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], () => {
    // Uneven, dirty paint.
    for (let i = 0; i < 46; i++) { const [x, y] = at(random(), random()), r = (40 + 120 * random()) * k, f = c.createRadialGradient(x, y, 0, x, y, r), dark = random() < .68; f.addColorStop(0, dark ? '#2b324326' : '#c9cfd91c'); f.addColorStop(1, '#00000000'); c.fillStyle = f; c.fillRect(x - r, y - r, r * 2, r * 2); }
    const low = c.createLinearGradient(0, y1 - h * .42, 0, y1); low.addColorStop(0, '#1d233200'); low.addColorStop(1, '#1d2332a8'); c.fillStyle = low; c.fillRect(x0, y1 - h * .42, w, h * .42);
    const holes = tall ? [[.72, .3, .2, .1, 'brick'], [.3, .47, .17, .075, 'lath'], [.13, .88, .2, .09, 'brick'], [.62, .62, .1, .04, 'under']]
      : [[.47, .28, .085, .17, 'brick'], [.625, .53, .05, .11, 'lath'], [.06, .9, .13, .2, 'brick'], [.335, .7, .045, .1, 'under'], [.97, .2, .07, .2, 'brick'], [.37, .1, .05, .07, 'under'], [.82, .92, .1, .13, 'lath']];
    damp(c, random, ...at(tall ? .25 : .3, .02), w * .2, h * .22, k, 1.2); damp(c, random, ...at(tall ? .9 : .74, .05), w * .15, h * .3, k, 1.1); damp(c, random, ...at(.5, 1), w * .3, h * .17, k);
    for (let i = 0; i < 26; i++) { const t = random(); trickle(c, random, ...at(t, random() < .6 ? 0 : random() * .5), h * (.15 + .5 * random()), k); }
    for (const [x, y, rx, ry, what] of holes) {
      const [cx, cy] = at(x, y), p = ragged(random, cx, cy, rx * w, ry * h, 30);
      peel(c, random, p, k, () => {
        const box = [cx - rx * w * 1.7, cy - ry * h * 1.7, cx + rx * w * 1.7, cy + ry * h * 1.7];
        if (what === 'brick') bricks(c, random, ...box, k); else if (what === 'lath') laths(c, random, ...box, k); else { c.fillStyle = '#5b6375'; c.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); speck(c, random, ...box, 60, k, '#2c3344'); }
      });
      if (what !== 'under') for (let i = 0; i < 2; i++) { const a = random() * TURN; crack(c, random, cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * h, a, (50 + 120 * random()) * k, k); }
    }
    for (let i = 0; i < 30; i++) { const [x, y] = at(random(), random()); peel(c, random, ragged(random, x, y, (3 + 11 * random()) * k, (3 + 12 * random()) * k, 11, .6), k * .55, () => { c.fillStyle = '#596173'; c.fillRect(x - 40 * k, y - 40 * k, 80 * k, 80 * k); }); }
    crack(c, random, ...at(.56, 0), 1.35, h * .62, k, 2.4); crack(c, random, ...at(tall ? .05 : .28, .32), .5, w * .16, k, 1.8); crack(c, random, ...at(.9, 1), -1.9, h * .5, k, 2);
    mould(c, random, ...at(.01, .05), 95 * k, k); mould(c, random, ...at(.99, .97), 120 * k, k); mould(c, random, ...at(.44, .99), 90 * k, k);
    speck(c, random, x0, y0, x1, y1, 420, k, '#1a2030');
  });
  // Old pipe with a rag of tape round its leak.
  const pipe = tall ? .955 : .592, p0 = x0 + w * pipe, r = 6.5 * k, f = c.createLinearGradient(p0 - r, 0, p0 + r, 0);
  ['#31384a', '#a3abba', '#7b8495', '#2b3141'].forEach((s, i) => f.addColorStop([0, .32, .6, 1][i], s));
  c.fillStyle = '#070b1966'; c.fillRect(p0 - r + 6 * k, y0, r * 2, h); c.fillStyle = f; c.fillRect(p0 - r, y0, r * 2, h);
  for (const t of tall ? [.12, .5] : [.13, .64]) { c.fillStyle = f; c.beginPath(); c.roundRect(p0 - r * 1.6, y0 + h * t, r * 3.2, 15 * k, 3 * k); c.fill(); c.fillStyle = '#0c1120a0'; c.fillRect(p0 - r * 1.6, y0 + h * t + 14 * k, r * 3.2, 1.6 * k); trickle(c, random, p0 - 2 * k, y0 + h * t + 14 * k, h * .2, k); }
  speck(c, random, p0 - r, y0, p0 + r, y1, 70, k, '#1c2231');
  // Side walls and ceiling.
  for (const side of [0, 1]) {
    const X = side ? X1 : X0, e = z => px(X, z), q = [[e(0), py(C, 0)], [e(1), y0], [e(1), y1], [e(0), py(F, 0)]];
    inside(q, () => {
      const a = Math.min(e(0), e(1)), b = Math.max(e(0), e(1)), d = b - a;
      for (let i = 0; i < 12; i++) trickle(c, random, mix(a, b, random()), mix(y0, y1, random() * .5), h * (.2 + .5 * random()), k);
      for (let i = 0; i < 4; i++) { const x = mix(a, b, .15 + .7 * random()), y = mix(y0, y1, random()); peel(c, random, ragged(random, x, y, d * (.1 + .2 * random()), (25 + 55 * random()) * k, 20), k * .8, () => bricks(c, random, x - d, y - 120 * k, x + d, y + 120 * k, k * .8)); }
      crack(c, random, mix(a, b, .5), y0, 1.5, h * .8, k, 2); mould(c, random, mix(a, b, .5), y1, 100 * k, k); speck(c, random, a, y0, b, y1, 120, k, '#10162a');
    });
  }
  inside([[px(X0, 0), py(C, 0)], [px(X1, 0), py(C, 0)], [x1, y0], [x0, y0]], () => { for (const t of [.2, .48, .8]) damp(c, random, mix(x0, x1, t), y0 - 6 * k, w * .13, 30 * k, k, 1.6); crack(c, random, x0 + w * .56, y0, -1.7, 90 * k, k, 2.2); });
  // Floor: worn through, stained, one board gone, and crumbs of plaster all over it.
  inside([[x0, y1], [x1, y1], [px(X1, 0), py(F, 0)], [px(X0, 0), py(F, 0)]], () => {
    const fy = py(F, 0), deep = fy - y1;
    c.fillStyle = '#11172966'; c.fillRect(px(X0, 0), y1, px(X1, 0) - px(X0, 0), deep);
    for (let i = 0; i < 10; i++) { c.save(); c.translate(mix(x0, x1, random()), mix(y1, fy, random())); c.scale(1, .28); damp(c, random, 0, 0, (35 + 80 * random()) * k, (40 + 70 * random()) * k, k, 1.3); c.restore(); }
    const g0 = mix(X0, X1, tall ? .4 : .405), g1 = mix(X0, X1, tall ? .52 : .455), gap = [[px(g0, .78), py(F, .78)], [px(g0 + 9 * u, .6), py(F, .6)], [px(g0 - 4 * u, .44), py(F, .44)], [px(g0 + 14 * u, .2), py(F, .2)], [px(g1 - 9 * u, .24), py(F, .24)], [px(g1 + 3 * u, .48), py(F, .48)], [px(g1 - 7 * u, .7), py(F, .7)], [px(g1, .8), py(F, .8)]];
    c.fillStyle = '#04070f'; trace(c, gap); c.fill(); c.strokeStyle = '#a7aebd88'; c.lineWidth = 1.4 * k; c.beginPath(); gap.slice(0, 5).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
    for (let i = 0; i < 90; i++) {
      const x = mix(x0, x1, random()), y = mix(y1 + 2, fy, random() ** .8), s = (1.2 + 5 * random() ** 2.5) * k, p = ragged(random, x, y, s * 1.3, s * .7, 6, .8);
      c.fillStyle = '#05091a88'; c.save(); c.translate(1.5 * k, 2 * k); trace(c, p); c.fill(); c.restore(); c.fillStyle = ['#a9b0bd', '#8a92a1', '#6a7284'][random() * 3 | 0]; trace(c, p); c.fill();
    }
  });
}
// Anything made of painted wood: knocks along its edges, scratches and grime.
// `outline` is the face, and `top` its upper edge from left to right.
export function wearWood(c, outline, top, k, seed, heavy = 1, plain = false) {
  const random = dice(seed), xs = outline.map(p => p[0]), ys = outline.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), long = Math.max(x1 - x0, y1 - y0);
  c.save(); trace(c, outline); c.clip();
  c.fillStyle = `rgb(38 44 60 / ${.34 * heavy})`; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  // Long smears of dirt on a door frame, where hands and boxes went past.
  if (plain) for (let i = 0; i < 16; i++) { const x = mix(x0, x1, random()), y = mix(y0, y1, random()), r = (30 + 90 * random()) * k, f = c.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, '#2a31462e'); f.addColorStop(1, '#2a314600'); c.fillStyle = f; c.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < long / ((plain ? 46 : 15) * k) * heavy; i++) {
    const t = random(), [ax, ay] = [mix(top[0][0], top[1][0], t), mix(top[0][1], top[1][1], t)], s = (3 + 9 * random()) * k;
    const p = ragged(random, ax, ay, s * (x1 - x0 > y1 - y0 ? 1.6 : .7), s * (x1 - x0 > y1 - y0 ? .6 : 1.7), 9, .7);
    c.fillStyle = '#39415a'; trace(c, p); c.fill(); c.strokeStyle = '#e6eaf255'; c.lineWidth = 1; trace(c, p); c.stroke();
  }
  for (let i = 0; i < long / (34 * k) * heavy; i++) { const x = mix(x0, x1, random()), y = mix(y0, y1, random()); c.strokeStyle = random() < .5 ? '#1b2238a0' : '#eef1f655'; c.lineWidth = k; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (random() - .5) * 34 * k, y + (random() - .5) * 16 * k); c.stroke(); }
  if (!plain) speck(c, random, x0, y0, x1, y1, long / (5 * k), k, '#161d30');
  c.restore();
}
