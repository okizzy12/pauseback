// Floors: behind the page is another page, and another floor under that.
// Seen from straight above, like the page that broke. Every floor gives way
// in its own manner, and the last one throws the visitor back up through
// every hole they made.
const TEXT = [
  'Another page. Tap it until it breaks.', 'Tiles. Tap or swipe.', 'Glass. One tap.', 'Paper. Drag across it.',
  'Rubber. Press and hold.', 'A trapdoor. Open the bolt.', 'The bottom. Tap to bounce.'
];
const LAST = 6;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

let host, root, canvas, c, life, timers, still, seen, frame, last;
let W, H, ratio, fine, F, D, floors, pieces, dust, cam, camV, flight, cur, shakeBy, hold, dent, bolt, doors, gape, cracking, pad, target, aiming, busy, bounces;
let audio, out, noiseBuffer;
const $ = name => root.querySelector('.fl-' + name);
function later(ms, run) { const id = setTimeout(() => { timers.delete(id); run(); }, ms); timers.add(id); }

/* Sound */
function wake() {
  if (!audio) {
    audio = new AudioContext();
    out = audio.createGain();
    out.gain.value = .3;
    out.connect(audio.destination);
    noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  audio.resume().catch(() => {});
}
function tone(from, to, length, loud, type = 'sine', delay = 0) {
  if (!audio || !seen) return;
  const at = audio.currentTime + delay, osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(loud, at);
  gain.gain.exponentialRampToValueAtTime(.0001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length);
}
function hiss(freq, length, loud, delay = 0, q = 1) {
  if (!audio || !seen) return;
  const at = audio.currentTime + delay, src = audio.createBufferSource(), band = audio.createBiquadFilter(), gain = audio.createGain();
  src.buffer = noiseBuffer;
  band.type = 'bandpass';
  band.frequency.value = freq;
  band.Q.value = q;
  gain.gain.setValueAtTime(loud, at);
  gain.gain.exponentialRampToValueAtTime(.0001, at + length);
  src.connect(band).connect(gain).connect(out);
  src.start(at, Math.random() * .5, length);
}
const SOUND = {
  crack() { hiss(1800, .09, 1.2); tone(240, 70, .12, .8, 'triangle'); },
  smash() { hiss(900, .5, 1.5, 0, .5); tone(110, 38, .4, 1.1); for (let i = 0; i < 6; i++) hiss(2400 + i * 300, .06, .6, .05 + i * .05); },
  tile() { tone(rand(1500, 2300), 900, .12, .35, 'triangle'); hiss(3200, .05, .5); },
  chip() { tone(rand(3200, 4200), 2800, .1, .3); },
  glass() { hiss(5200, .5, .9, 0, .6); for (let i = 0; i < 16; i++) tone(rand(2200, 5200), rand(1800, 4000), rand(.08, .25), .16, 'sine', i * .035); },
  rip() { hiss(2600, .09, .7, 0, .8); },
  tear() { for (let i = 0; i < 9; i++) hiss(2000 + i * 160, .1, .8, i * .04, .8); },
  snap() { tone(520, 60, .28, 1, 'triangle'); hiss(700, .12, 1); },
  clank() { tone(170, 120, .22, .5, 'square'); hiss(1400, .07, .9); },
  doors() { tone(90, 48, .5, 1, 'triangle'); hiss(420, .4, .8); },
  land() { tone(95, 40, .28, 1); hiss(260, .22, .9); },
  boing(big) { tone(big ? 90 : 150, big ? 420 : 260, big ? .7 : .25, .7); tone(big ? 180 : 300, big ? 840 : 520, big ? .6 : .2, .16, 'triangle'); }
};

/* Drawing each floor once, centred on 0,0. */
function sheet(w, h) {
  const element = document.createElement('canvas');
  element.width = Math.ceil(w * fine);
  element.height = Math.ceil(h * fine);
  const g = element.getContext('2d');
  g.setTransform(fine, 0, 0, fine, w / 2 * fine, h / 2 * fine);
  return [element, g];
}
function round(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function slope(g, x0, y0, x1, y1, ...stops) {
  const fill = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((color, i) => fill.addColorStop(i / (stops.length - 1), color));
  return fill;
}
const PAINT = [
  g => { // the page again
    g.fillStyle = slope(g, -W / 2, -H / 2, W / 2, H / 2, '#fff', '#f0f5ff', '#dce8ff');
    g.fillRect(-W / 2, -H / 2, W, H);
    const slim = W < 700, size = slim ? W * .125 : Math.min(56, H * .075), w = slim ? W * .27 : Math.min(230, W * .19), h = w * 1.42, gap = slim ? W * .04 : W * .05, top = -h * .32;
    g.fillStyle = '#0b1b3f';
    g.textAlign = 'center';
    g.font = `740 ${size}px ui-rounded, system-ui, sans-serif`;
    g.fillText('How to use it', 0, top - size * 1.1);
    for (const i of [-1, 0, 1]) {
      const x = i * (w + gap) - w / 2;
      g.save();
      g.shadowColor = '#0a2c8a40'; g.shadowBlur = 30 * fine; g.shadowOffsetX = 8 * fine; g.shadowOffsetY = 16 * fine;
      g.fillStyle = '#fff'; round(g, x, top, w, h, w * .09); g.fill();
      g.restore();
      g.fillStyle = slope(g, x, top, x + w, top + w * .3, '#0b7dff', '#0a2cf0');
      round(g, x, top, w, w * .24, [w * .09, w * .09, 0, 0]); g.fill();
      g.fillStyle = '#dbe6fb';
      for (const [row, wide] of [.8, .62, .7].entries()) { round(g, x + w * .1, top + w * (.38 + row * .14), w * wide, w * .06, 9); g.fill(); }
      g.fillStyle = '#0a45f5'; round(g, x + w * .1, top + h - w * .36, w * .8, w * .2, w * .1); g.fill();
    }
  },
  g => { // tiles
    const { size } = floors[1].grid;
    g.fillStyle = '#071d7c';
    g.fillRect(-W / 2, -H / 2, W, H);
    for (const tile of floors[1].grid.tiles) {
      const { x, y, tint } = tile, p = size * .025;
      g.fillStyle = tint > .88 ? slope(g, x, y, x + size, y + size, '#fff', '#dce8ff', '#a9c5fb') : slope(g, x, y, x + size, y + size, '#4fa6ff', `hsl(${222 + tint * 6} 92% ${52 - tint * 6}%)`, '#0a30c8');
      round(g, x + p, y + p, size - 2 * p, size - 2 * p, size * .12); g.fill();
      g.strokeStyle = '#ffffff70'; g.lineWidth = size * .03; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + size * .16, y + size * .1); g.lineTo(x + size * .62, y + size * .1); g.stroke();
    }
  },
  g => { // glass
    g.fillStyle = '#a8d2ff4d';
    g.fillRect(-W / 2, -H / 2, W, H);
    for (const [at, wide, strong] of [[-.34, .17, .2], [-.11, .045, .26], [.24, .24, .13], [.5, .03, .22]]) {
      g.fillStyle = `rgb(255 255 255 / ${strong})`;
      g.beginPath(); g.moveTo(at * W, -H / 2); g.lineTo((at + wide) * W, -H / 2); g.lineTo((at + wide) * W - H * .45, H / 2); g.lineTo(at * W - H * .45, H / 2); g.fill();
    }
    g.strokeStyle = '#ffffffb0'; g.lineWidth = 6; g.strokeRect(-W / 2 + 3, -H / 2 + 3, W - 6, H - 6);
  },
  g => { // squared paper
    g.fillStyle = slope(g, -W / 2, -H / 2, W / 2, H / 2, '#fbfdff', '#e9f1ff', '#d3e2fe');
    g.fillRect(-W / 2, -H / 2, W, H);
    for (let i = -60; i <= 60; i++) {
      g.strokeStyle = i % 5 ? '#9fc0ff66' : '#6f9ffb99'; g.lineWidth = i % 5 ? 1 : 1.6;
      g.beginPath(); g.moveTo(i * 24, -H / 2); g.lineTo(i * 24, H / 2); g.moveTo(-W / 2, i * 24); g.lineTo(W / 2, i * 24); g.stroke();
    }
  },
  g => { // rubber
    g.fillStyle = slope(g, -W / 2, -H / 2, W / 2, H / 2, '#1d62ff', '#0d3fe0', '#0a2bb4');
    g.fillRect(-W / 2, -H / 2, W, H);
  },
  g => { // plate with a trapdoor
    g.fillStyle = slope(g, -W / 2, -H / 2, W / 2, H / 2, '#dfe9ff', '#a9c1f0', '#7c9ada');
    g.fillRect(-W / 2, -H / 2, W, H);
    // Raised treads.
    for (let y = -H / 2 + 20, row = 0; y < H / 2; y += 30, row++) for (let x = -W / 2 + 14 + row % 2 * 26; x < W / 2; x += 52) {
      g.save(); g.translate(x, y); g.rotate(row % 2 ? .7 : -.7);
      g.fillStyle = '#6786c680'; round(g, -9, -1.5, 20, 6, 3); g.fill(); g.fillStyle = '#eef4ff'; round(g, -10, -3, 20, 5, 3); g.fill();
      g.restore();
    }
    const { w, h } = hatch();
    g.fillStyle = '#5675b8'; round(g, -w / 2 - 15, -h / 2 - 15, w + 34, h + 34, 20); g.fill();
    g.fillStyle = slope(g, -w / 2, -h / 2, w / 2, h / 2, '#f4f8ff', '#c3d5f8'); round(g, -w / 2 - 18, -h / 2 - 18, w + 36, h + 36, 20); g.fill();
    g.fillStyle = '#33509a'; round(g, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 8); g.fill();
    for (const x of [-1, 1]) for (const y of [-1, 0, 1]) { g.fillStyle = '#6d8ccc'; g.beginPath(); g.arc(x * (w / 2 + 9) + 1.5, y * h * .44 + 1.5, 5, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x * (w / 2 + 9), y * h * .44, 4.4, 0, TAU); g.fill(); }
  },
  g => { // the bottom
    g.fillStyle = slope(g, -W / 2, -H / 2, W / 2, H / 2, '#1a3da8', '#0d2478', '#08174f');
    g.fillRect(-W / 2, -H / 2, W, H);
    g.fillStyle = '#04103f80'; g.beginPath(); g.ellipse(18, 26, pad.r * 1.14, pad.r * 1.14, 0, 0, TAU); g.fill();
  }
];
const hatch = () => ({ w: Math.min(W * .74, 760), h: Math.min(H * .6, 560) });

function build() {
  W = root.clientWidth; H = root.clientHeight;
  ratio = Math.min(2, devicePixelRatio || 1);
  fine = Math.min(1.5, ratio);
  canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
  F = Math.max(W, H) * .8;
  D = F * 1.35;
  pad = { r: Math.min(W, H) * .4, dip: 0, v: 0 };
  const across = Math.max(5, Math.round(W / 112)), size = W / across, down = Math.ceil(H / size), tiles = [];
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) tiles.push({ i, j, x: -W / 2 + i * size, y: -H / 2 + j * size - (down * size - H) / 2, tint: Math.random(), gone: false });
  floors = TEXT.map((_, i) => ({ i, z: i * D, open: false, ...(i === 1 && { grid: { size, tiles, across } }) }));
  pieces = []; dust = []; cracking = null; gape = null; flight = null; hold = null; shakeBy = 0; camV = 0;
  dent = { x: 0, y: 0, d: 0, v: 0 }; bolt = { at: 0, go: false }; doors = { angle: 0, v: 0, go: false };
  target = { x: 0, y: 0 };
}
function texture(floor) {
  if (floor.tex) return floor;
  [floor.tex, floor.g] = sheet(W, H);
  PAINT[floor.i](floor.g);
  // The same outline in navy, for shade and for the thickness of the floor.
  const small = fine;
  fine = .5;
  [floor.dark, floor.dg] = sheet(W, H);
  floor.dg.fillStyle = '#04103f';
  floor.dg.fillRect(-W / 2, -H / 2, W, H);
  fine = small;
  return floor;
}
function trace(g, poly) { g.beginPath(); poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
// Lift a piece out of a floor: it becomes a loose thing, and leaves a hole.
function cut(floor, poly, motion = {}) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  const x0 = Math.max(-W / 2, Math.min(...xs)), x1 = Math.min(W / 2, Math.max(...xs)), y0 = Math.max(-H / 2, Math.min(...ys)), y1 = Math.min(H / 2, Math.max(...ys));
  const w = x1 - x0, h = y1 - y0;
  if (w < 2 || h < 2) return;
  const x = x0 + w / 2, y = y0 + h / 2;
  if (!still) {
    const element = document.createElement('canvas');
    element.width = Math.ceil(w * fine); element.height = Math.ceil(h * fine);
    const g = element.getContext('2d');
    g.setTransform(fine, 0, 0, fine, -x0 * fine, -y0 * fine);
    trace(g, poly); g.clip();
    g.drawImage(floor.tex, -W / 2, -H / 2, W, H);
    pieces.push({ art: element, w, h, x, y, z: floor.z, vx: x * .05 + rand(-20, 20), vy: y * .05 + rand(-20, 20), vz: 0, r: 0, vr: rand(-1.4, 1.4), tip: 0, vt: rand(-2.4, 2.4), wait: 0, heavy: 1, level: floor.i, ...motion });
  }
  for (const g of [floor.g, floor.dg]) { g.globalCompositeOperation = 'destination-out'; trace(g, poly); g.fill(); g.lineWidth = .8; g.stroke(); g.globalCompositeOperation = 'source-over'; }
}
const inside = (x, y, by = .43) => Math.abs(x) < W * by && Math.abs(y) < H * by;

/* A web of cracks around a point; its cells are the pieces. */
function web(x, y, spokes, rings) {
  const far = Math.hypot(W, H), turn = rand(0, TAU);
  const angles = Array.from({ length: spokes }, (_, k) => turn + (k + rand(-.3, .3)) / spokes * TAU);
  const nodes = rings.map((r, ring) => angles.map(a => { const d = ring ? far * r * rand(.82, 1.18) : 0, b = a + (ring ? rand(-.1, .1) : 0); return [x + Math.cos(b) * d, y + Math.sin(b) * d]; }));
  return { x, y, nodes, spokes, rings };
}
function webLines(g, net, grown, color, wide) {
  const upto = grown * (net.rings.length - 1);
  g.strokeStyle = color; g.lineJoin = 'round'; g.lineCap = 'round';
  for (let ring = 1; ring < net.rings.length; ring++) {
    const part = clamp(upto - ring + 1, 0, 1);
    if (!part) break;
    g.lineWidth = Math.max(.8, wide * (1 - ring / net.rings.length));
    g.beginPath();
    for (let k = 0; k < net.spokes; k++) {
      const [ax, ay] = net.nodes[ring - 1][k], [bx, by] = net.nodes[ring][k], [ex, ey] = net.nodes[ring][(k + 1) % net.spokes];
      g.moveTo(ax, ay); g.lineTo(ax + (bx - ax) * part, ay + (by - ay) * part);
      if (part === 1 && (k * 7 + ring * 3) % 5) { g.moveTo(bx, by); g.lineTo(ex, ey); }
    }
    g.stroke();
  }
}
function burst(floor, net) {
  const from = Math.hypot(W, H) * .5;
  for (let ring = 1; ring < net.rings.length; ring++) for (let k = 0; k < net.spokes; k++) {
    const n = (k + 1) % net.spokes, poly = [net.nodes[ring - 1][k], net.nodes[ring - 1][n], net.nodes[ring][n], net.nodes[ring][k]];
    const mx = poly.reduce((s, p) => s + p[0], 0) / 4, my = poly.reduce((s, p) => s + p[1], 0) / 4;
    if (inside(mx, my, .44)) cut(floor, poly, { wait: Math.hypot(mx - net.x, my - net.y) / from * .3, vr: rand(-2, 2) });
  }
  webLines(floor.g, net, 1, floor.i === 2 ? '#ffffffb0' : '#8fa3cc', 1.6);
  // Cracks on the part that stays must not fill the hole again.
  floor.g.globalCompositeOperation = 'destination-in';
  floor.g.drawImage(floor.dark, -W / 2, -H / 2, W, H);
  floor.g.globalCompositeOperation = 'source-over';
}

/* What a press does to each floor. */
const HIT = [
  (floor, x, y) => {
    floor.taps = (floor.taps || 0) + 1;
    shakeBy = 4 + floor.taps * 3;
    puff(x, y, floor.z, 8);
    if (floor.taps === 1) floor.net = web(x, y, 11, [0, .07, .17, .31, .5, .95]);
    else if (floor.taps === 2) webLines(floor.g, web(x, y, 7, [0, .04, .09]), 1, '#7d90bb', 2.4);
    if (floor.taps < 3) { webLines(floor.g, floor.net, [.36, .72][floor.taps - 1], '#7d90bb', 3.2); SOUND.crack(); return; }
    SOUND.smash(); shakeBy = 20; puff(0, 0, floor.z, 26);
    burst(floor, floor.net); through();
  },
  (floor, x, y) => {
    const { tiles, size } = floor.grid;
    const tile = tiles.find(t => !t.gone && x >= t.x && x < t.x + size && y >= t.y && y < t.y + size);
    if (!tile) return;
    knock(floor, tile); SOUND.tile();
    const near = tiles.filter(t => !t.gone && Math.abs(t.i - tile.i) + Math.abs(t.j - tile.j) === 1 && Math.random() < .3);
    for (const other of near) knock(floor, other, rand(.06, .2));
    const middle = tiles.filter(t => inside(t.x + size / 2, t.y + size / 2));
    if (middle.filter(t => t.gone).length < middle.length * .4 || floor.open) return;
    for (const t of middle) if (!t.gone) knock(floor, t, Math.hypot(t.x - tile.x, t.y - tile.y) / Math.hypot(W, H) * 1.1);
    for (let i = 0; i < 9; i++) later(i * 60, SOUND.tile);
    through(.55);
  },
  (floor, x, y) => {
    if (cracking) return;
    cracking = { net: web(x, y, 17, [0, .035, .08, .14, .22, .33, .5, .95]), t: 0, next: 0 };
    SOUND.chip(); hiss(6000, .06, .8);
  },
  (floor, x, y) => { hold.path = [[x, y]]; },
  (floor, x, y) => { dent.x = x; dent.y = y; hold.press = true; if (still) { gape = { x, y, t: 1 }; finishGape(); } },
  (floor, x, y) => {
    if (bolt.go) return;
    if (Math.abs(x) < 120 && Math.abs(y) < 60 || x === target.x && aiming) { bolt.go = true; SOUND.clank(); if (still) openDoors(); } else { SOUND.clank(); shakeBy = 3; }
  },
  () => { if (!flight) bounce(true); }
];
function knock(floor, tile, wait = 0) {
  tile.gone = true;
  const { size } = floor.grid, { x, y } = tile;
  cut(floor, [[x, y], [x + size, y], [x + size, y + size], [x, y + size]], { wait, vt: rand(-4, 4) });
}
function halfPlane(poly, a, b, side) {
  const where = p => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) * side, result = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], dp = where(p), dq = where(q);
    if (dp >= 0) result.push(p);
    if (dp * dq < 0) { const t = dp / (dp - dq); result.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  });
  return result;
}
function torn() {
  const edge = [], sides = [[-1, -1, 1, 0], [1, -1, 0, 1], [1, 1, -1, 0], [-1, 1, 0, -1]], rx = W * .425, ry = H * .425;
  for (const [sx, sy, dx, dy] of sides) { const n = dx ? 22 : 15; for (let i = 0; i < n; i++) edge.push([sx * rx + dx * 2 * rx * i / n + rand(-9, 9), sy * ry + dy * 2 * ry * i / n + rand(-9, 9)]); }
  return edge;
}
function slash(floor, a, b) {
  if (floor.open) return;
  SOUND.tear();
  const edge = torn(), long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / long, ny = (b[0] - a[0]) / long;
  for (const side of [1, -1]) cut(floor, halfPlane(edge, a, b, side), { vx: nx * side * 130, vy: ny * side * 130, vr: side * .35, vt: side * 1.1, heavy: .42 });
  through(.5);
}
function drag(floor, x, y) {
  if (floor.i === 1) {
    const [px, py] = hold.at, n = Math.ceil(Math.hypot(x - px, y - py) / (floor.grid.size * .4));
    for (let i = 1; i <= n; i++) if (!floor.open) HIT[1](floor, px + (x - px) * i / n, py + (y - py) * i / n);
  } else if (floor.i === 3 && hold.path && !floor.open) {
    const before = hold.path.at(-1);
    if (Math.hypot(x - before[0], y - before[1]) < 5) return;
    hold.path.push([x, y]);
    for (const g of [floor.g, floor.dg]) { g.globalCompositeOperation = 'destination-out'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(...before); g.lineTo(x, y); g.stroke(); g.globalCompositeOperation = 'source-over'; }
    SOUND.rip();
    const a = hold.path[0];
    if (Math.hypot(x - a[0], y - a[1]) > Math.min(W, H) * .5) { slash(floor, a, [x, y]); if (hold) hold.path = null; }
  } else if (floor.i === 4) { dent.x = x; dent.y = y; }
  if (hold) hold.at = [x, y];
}
function release() {
  const floor = floors[cur];
  if (floor.i === 3 && hold?.path?.length === 1 && !floor.open) {
    // A tap only pokes a hole.
    const [x, y] = hold.path[0], r = rand(20, 30);
    cut(floor, Array.from({ length: 11 }, (_, i) => [x + Math.cos(i / 11 * TAU) * r * rand(.75, 1.2), y + Math.sin(i / 11 * TAU) * r * rand(.75, 1.2)]), { heavy: .4 });
    hiss(1500, .08, 1);
    floor.pokes = (floor.pokes || 0) + 1;
    if (floor.pokes > 8) slash(floor, [x - 100, y - 60], [x + 100, y + 60]);
  }
  if (floor.i === 4 && hold?.press && dent.d > .1) SOUND.boing(false);
  hold = null;
}
function finishGape() {
  const floor = floors[4], poly = Array.from({ length: 60 }, (_, i) => gapePoint(i / 60 * TAU, 1));
  for (const g of [floor.g, floor.dg]) {
    g.globalCompositeOperation = 'destination-out'; trace(g, poly); g.fill(); g.globalCompositeOperation = 'source-over';
  }
  floor.g.lineWidth = 13; floor.g.strokeStyle = '#0b2fb8'; trace(floor.g, poly); floor.g.stroke();
  floor.g.lineWidth = 5; floor.g.strokeStyle = '#7fb6ff'; trace(floor.g, poly.map(([x, y]) => [x - 2, y - 2])); floor.g.stroke();
  gape = null;
  dent.d = dent.v = 0;
  floor.flat = true;
  through(.1);
}
function gapePoint(a, t) {
  const grow = t < 1 ? 1 - (1 - t) ** 3 + .12 * Math.sin(t * 14) * (1 - t) : 1, mx = gape.x * (1 - grow), my = gape.y * (1 - grow);
  const wave = 1 + .03 * Math.sin(a * 5 + t * 9) + .1 * (1 - t) * Math.sin(a * 3 + t * 20);
  return [mx + Math.cos(a) * W * .41 * grow * wave, my + Math.sin(a) * H * .41 * grow * wave];
}
function openDoors() {
  doors.go = true;
  SOUND.doors();
  const { w, h } = hatch(), floor = floors[5];
  for (const g of [floor.g, floor.dg]) { g.globalCompositeOperation = 'destination-out'; g.fillRect(-w / 2, -h / 2, w, h); g.globalCompositeOperation = 'source-over'; }
  if (still) doors.angle = 1.45;
  through(.45);
}

/* Going down, and up again. */
function through(wait = .32) {
  const floor = floors[cur];
  if (floor.open) return;
  floor.open = busy = true;
  hold = null;
  if (still) {
    canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).finished.then(() => {
      if (!root) return;
      cur++; cam = floors[cur].z; busy = false; label(); run();
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
    }, () => {});
    run();
    return;
  }
  flight = { kind: 'fall', from: cam, to: floors[cur + 1].z, t: -wait, length: .72 };
}
function bounce(high) {
  const base = floors[LAST].z;
  bounces++;
  SOUND.boing(high);
  if (still) {
    flight = { kind: 'look' };
    const swap = (to, done) => canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).finished.then(() => { if (!root) return; cam = to; paint(); canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); done(); }, () => {});
    swap(-D * .75, () => later(1800, () => swap(base, () => { flight = null; })));
    return;
  }
  pad.v = -9;
  flight = { kind: 'bounce', t: 0, base, high: high === true ? base + D * .8 : high, length: high === true ? 3.5 : high > D * .3 ? 1.15 : .6, big: high === true };
}
function label() {
  $('say').textContent = TEXT[cur];
  $('level').textContent = `Floor ${cur + 1} of ${TEXT.length}`;
  canvas.setAttribute('aria-label', TEXT[cur] + ' Use the arrow keys to aim and Space to press.');
}
function puff(x, y, z, count) {
  if (still) return;
  for (let i = 0; i < count; i++) { const a = rand(0, TAU), v = rand(60, 320); dust.push({ x, y, z: z - 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(8, 34), t: 0, life: rand(.4, .9) }); }
}

/* Every frame */
function step(now) {
  frame = 0;
  const dt = Math.min(.034, (now - last) / 1000 || .016);
  last = now;
  const floor = floors[cur];
  if (cracking) {
    cracking.t += dt / (still ? .01 : 1.35);
    if (cracking.t > cracking.next) { cracking.next += rand(.05, .16); SOUND.chip(); shakeBy = 2; }
    if (cracking.t >= 1) { SOUND.glass(); shakeBy = 14; const { net } = cracking; cracking = null; burst(floor, net); through(.4); }
  }
  if (cur === 4 && !gape && !floor.open) {
    if (hold?.press) { dent.v = 0; dent.d += (1.25 - dent.d) * dt * 1.7; if (audio && Math.random() < dt * 7) tone(110 + dent.d * 130, 120 + dent.d * 140, .12, .16 * dent.d, 'triangle'); if (dent.d > 1) { gape = { x: dent.x, y: dent.y, t: 0 }; SOUND.snap(); shakeBy = 16; hold = null; } } else { dent.v += (-dent.d * 420 - dent.v * 7) * dt; dent.d += dent.v * dt; }
  }
  if (gape) { gape.t += dt * 1.7; if (gape.t >= 1) finishGape(); }
  if (bolt.go && !doors.go) { bolt.at = Math.min(1, bolt.at + dt * 4.5); if (bolt.at === 1) openDoors(); }
  if (doors.go && doors.angle < 1.45) { doors.v += 12 * dt; doors.angle += doors.v * dt; if (doors.angle >= 1.45) { doors.angle = 1.45; SOUND.clank(); } }
  pad.v += (-pad.dip * 260 - pad.v * 9) * dt;
  pad.dip += pad.v * dt;

  for (const p of pieces) {
    if ((p.wait -= dt) > 0) continue;
    p.vz += F * 2.6 * p.heavy * dt;
    if (p.heavy < .6) { p.vz *= Math.exp(-dt * 1.4); p.x += Math.sin(p.z / F * 9 + p.w) * 40 * dt; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt; p.tip += p.vt * dt;
    const under = floors[p.level + 1];
    if (p.up && p.z < cam - F * .7) p.dead = true;
    if (p.up || p.z < under.z) continue;
    if (under.i === LAST) { p.vz = -p.vz * rand(.9, 1.15); p.z = under.z - 1; p.up = true; p.vx *= 3; p.vy *= 3; pad.v = 6; if (Math.random() < .3) SOUND.boing(false); continue; }
    p.dead = true;
    if (Math.random() < .5) puff(p.x, p.y, under.z, 2);
  }
  pieces = pieces.filter(p => !p.dead);
  for (const d of dust) { d.t += dt; const slow = Math.exp(-dt * 4); d.vx *= slow; d.vy *= slow; d.x += d.vx * dt; d.y += d.vy * dt; }
  dust = dust.filter(d => d.t < d.life);

  if (flight?.kind === 'fall') {
    flight.t += dt;
    const t = clamp(flight.t / flight.length, 0, 1);
    cam = flight.from + (flight.to - flight.from) * t * t;
    if (t === 1) {
      flight = null; busy = false; cur++; label();
      if (cur === LAST) bounce(true);
      else { shakeBy = 15; SOUND.land(); puff(0, 0, floors[cur].z, 22); }
    }
  } else if (flight?.kind === 'bounce') {
    flight.t += dt;
    const t = clamp(flight.t / flight.length, 0, 1);
    cam = flight.base - flight.high * 4 * t * (1 - t);
    if (t === 1) { const { big, high } = flight; flight = null; cam = floors[LAST].z; pad.v = big ? 13 : 5; if (big) bounce(D * .42); else if (high > D * .3) bounce(D * .1); else SOUND.land(); }
  }
  shakeBy *= Math.exp(-dt * 9);
  paint();
  const live = pieces.length || dust.length || flight && flight.kind !== 'look' || cracking || gape || hold?.press || Math.abs(dent.d) > .004 || Math.abs(dent.v) > .05 || Math.abs(pad.dip) > .004 || Math.abs(pad.v) > .05 || shakeBy > .3 || bolt.go && !doors.go || doors.go && doors.angle < 1.45;
  if (live) run(); else { dent.d = dent.v = pad.dip = pad.v = shakeBy = 0; paint(); }
}
function run() { if (!frame && seen && root) { last = performance.now(); frame = requestAnimationFrame(step); } }

const scaleAt = z => { const d = F + z - cam; return d < F * .08 ? 0 : F / d; };
function wall(z0, z1, level) {
  const near = Math.max(z0, cam - F * .86), a = scaleAt(near), b = scaleAt(z1);
  if (!a || !b || a <= b) return;
  const w = W / 2, h = H / 2, sides = [
    [[-w, -h], [w, -h], '#1440c4'], [[-w, -h], [-w, h], '#0f36ae'], [[w, -h], [w, h], '#3f83ff'], [[-w, h], [w, h], '#2f6ff5']
  ];
  const stripes = 6;
  for (const [p, q, color] of sides) {
    c.fillStyle = color;
    c.beginPath(); c.moveTo(p[0] * a, p[1] * a); c.lineTo(q[0] * a, q[1] * a); c.lineTo(q[0] * b, q[1] * b); c.lineTo(p[0] * b, p[1] * b); c.fill();
  }
  c.strokeStyle = '#061c7c73';
  for (let i = 0; i <= stripes; i++) { const s = scaleAt(z0 + (z1 - z0) * i / stripes); if (s && s <= a + .001) { c.lineWidth = Math.max(.6, 3 * s); c.strokeRect(-w * s, -h * s, W * s, H * s); } }
  // It gets darker further down.
  for (let i = 0; i < 5; i++) {
    const m = scaleAt(Math.max(near, z0 + (z1 - z0) * i / 5)), dim = clamp((z0 + (z1 - z0) * i / 5 - cam) / (D * 2.6), 0, .8);
    if (!m || dim <= 0) continue;
    c.fillStyle = `rgb(4 14 62 / ${.34 * dim + .05})`;
    c.beginPath(); c.rect(-w * m, -h * m, W * m, H * m); c.rect(-w * b, -h * b, W * b, H * b); c.fill('evenodd');
  }
}
function put(image, s, alpha = 1) { c.globalAlpha = alpha; c.drawImage(image, -W / 2 * s, -H / 2 * s, W * s, H * s); c.globalAlpha = 1; }
function paint() {
  const jolt = still ? 0 : shakeBy;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.fillStyle = '#04103f'; c.fillRect(0, 0, W, H);
  c.translate(W / 2 + rand(-jolt, jolt), H / 2 + rand(-jolt, jolt));
  let deep = cur;
  while (deep < LAST && (floors[deep].open || deep === 2 || deep === 1 || deep === 3 || flight)) { deep++; if (!floors[deep].open && deep !== 2 && deep > cur) break; }
  for (let i = deep; i >= 0; i--) {
    const floor = floors[i], s = scaleAt(floor.z);
    if (s && s < 7) {
      texture(floor);
      const alpha = clamp(1 - (s - 2.2) / 3, 0, 1), thick = scaleAt(floor.z + F * .035), shade = clamp((floor.z - cam) / D, 0, 2) * .34;
      c.globalAlpha = alpha;
      if (i !== 2 && i !== LAST) put(floor.dark, thick, alpha * .85);
      put(floor.tex, s, alpha);
      c.save(); c.scale(s, s); c.globalAlpha = alpha; LIVE[i]?.(floor); c.restore();
      if (shade > .01) put(floor.dark, s, shade * alpha * (i === 2 ? .3 : 1));
      for (const d of dust) if (Math.abs(d.z + 2 - floor.z) < 1) { const t = d.t / d.life, r = d.r * (.6 + t) * s; c.globalAlpha = .34 * (1 - t) * Math.min(1, t * 8); c.fillStyle = '#e3edff'; c.beginPath(); c.arc(d.x * s, d.y * s, r, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
    }
    for (const p of pieces.filter(p => p.z >= floor.z - D && p.z < floor.z).sort((a, b) => b.z - a.z)) piece(p);
    wall(floor.z - (i ? D : 3 * D), floor.z, i);
  }
  for (const p of pieces) if (p.z < -D || p.z === floors[cur].z && p.wait > 0) piece(p);
  if (aiming && !busy) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(target.x, target.y, 22, 0, TAU); c.stroke(); c.strokeStyle = '#0a2fc4'; c.lineWidth = 2; c.beginPath(); c.arc(target.x, target.y, 25, 0, TAU); c.stroke(); }
  $('knob').style.transform = `translateY(${clamp(cam / floors[LAST].z, -.08, 1) * 100}%)`;
}
function piece(p) {
  const s = scaleAt(p.z);
  if (!s || s > 5) return;
  c.save();
  c.translate(p.x * s, p.y * s); c.rotate(p.r);
  // Tipping over, as seen from above.
  c.scale(s, s * Math.max(.12, Math.abs(Math.cos(p.tip))));
  c.drawImage(p.art, -p.w / 2, -p.h / 2, p.w, p.h);
  c.restore();
}
/* Parts of a floor that move. */
const LIVE = {
  2() { if (cracking) webLines(c, cracking.net, Math.min(1, cracking.t), '#ffffffe0', 2.2); },
  4(floor) {
    const gap = 56, { x, y, d } = dent, wide = Math.min(W, H) * .2, alpha = c.globalAlpha;
    const bend = (px, py) => { const pull = .62 * d * Math.exp(-((px - x) ** 2 + (py - y) ** 2) / (2 * wide * wide)); return [px + (x - px) * pull, py + (y - py) * pull]; };
    let poly = null;
    if (gape || floor.flat) {
      c.save();
      if (gape) { poly = Array.from({ length: 48 }, (_, i) => gapePoint(i / 48 * TAU, gape.t)); c.beginPath(); c.rect(-W / 2, -H / 2, W, H); poly.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); c.clip('evenodd'); }
    }
    if (!floor.flat) {
      c.strokeStyle = '#8fc0ff6b'; c.lineWidth = 2;
      c.beginPath();
      for (let gx = -Math.ceil(W / 2 / gap) * gap; gx <= W / 2; gx += gap) for (let gy = -H / 2, first = true; gy <= H / 2 + 18; gy += 18) { const [a, b] = bend(gx, gy); first ? c.moveTo(a, b) : c.lineTo(a, b); first = false; }
      for (let gy = -Math.ceil(H / 2 / gap) * gap; gy <= H / 2; gy += gap) for (let gx = -W / 2, first = true; gx <= W / 2 + 18; gx += 18) { const [a, b] = bend(gx, gy); first ? c.moveTo(a, b) : c.lineTo(a, b); first = false; }
      c.stroke();
      if (Math.abs(d) > .01) {
        const r = wide * 1.9, k = Math.abs(d), hole = c.createRadialGradient(x - r * .08, y - r * .08, 0, x, y, r);
        hole.addColorStop(0, `rgb(3 12 66 / ${.86 * k})`); hole.addColorStop(.32, `rgb(3 12 66 / ${.5 * k})`); hole.addColorStop(1, 'rgb(3 12 66 / 0)');
        c.fillStyle = hole; c.fillRect(x - r, y - r, 2 * r, 2 * r);
        const rim = c.createRadialGradient(x + r * .3, y + r * .3, 0, x + r * .3, y + r * .3, r * .42);
        rim.addColorStop(0, `rgb(150 200 255 / ${.34 * k})`); rim.addColorStop(1, 'rgb(150 200 255 / 0)');
        c.fillStyle = rim; c.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    }
    if (gape || floor.flat) c.restore();
    if (poly) {
      // The stretched sheet is still baked in: show the hole over it.
      trace(c, poly); c.fillStyle = '#04103f'; c.globalAlpha = alpha; c.fill();
      const next = scaleAt(floors[5].z) / scaleAt(floor.z); c.save(); trace(c, poly); c.clip(); wallsUnder(floor, next); c.restore();
      c.lineWidth = 13; c.strokeStyle = '#0b2fb8'; trace(c, poly); c.stroke(); c.lineWidth = 5; c.strokeStyle = '#7fb6ff'; c.stroke();
    }
  },
  5() {
    const { w, h } = hatch(), open = Math.cos(doors.angle), leaf = w / 2;
    if (doors.angle < 1.44) for (const side of [-1, 1]) {
      c.save(); c.translate(side * leaf, 0); c.scale(-side * Math.max(.02, open), 1);
      c.fillStyle = slope(c, 0, -h / 2, leaf, h / 2, side < 0 ? '#f1f6ff' : '#b9cef6', side < 0 ? '#c2d4f8' : '#dfe9ff'); round(c, 1, -h / 2 + 1, leaf - 2, h - 2, 6); c.fill();
      c.strokeStyle = '#7f9cdc'; c.lineWidth = 3; round(c, 22, -h / 2 + 22, leaf - 44, h - 44, 10); c.stroke();
      c.strokeStyle = '#ffffffc0'; c.lineWidth = 2; round(c, 24, -h / 2 + 24, leaf - 44, h - 44, 10); c.stroke();
      c.fillStyle = `rgb(4 16 63 / ${.6 * doors.angle / 1.45})`; c.fillRect(0, -h / 2, leaf, h);
      c.restore();
      c.fillStyle = '#5675b8'; for (const y of [-.32, .32]) { round(c, side * leaf - 7, y * h - 26, 14, 52, 6); c.fill(); }
    }
    if (doors.go) return;
    const x = bolt.at * 74;
    c.fillStyle = '#04103f4d'; round(c, -96, -19, 200, 50, 14); c.fill();
    c.fillStyle = slope(c, 0, -26, 0, 26, '#8fa9de', '#5f7dc0'); round(c, -104, -26, 92, 52, 12); c.fill(); round(c, 12, -26, 92, 52, 12); c.fill();
    c.fillStyle = slope(c, 0, -13, 0, 13, '#5fb0ff', '#0a45f5', '#0726a8'); round(c, -84 + x, -13, 150, 26, 13); c.fill();
    c.fillStyle = '#ffffff8c'; round(c, -72 + x, -9, 110, 4, 2); c.fill();
    c.fillStyle = slope(c, -14 + x, -24, 14 + x, 24, '#fff', '#dce8ff', '#86a8ee'); round(c, -12 + x, -25, 24, 50, 12); c.fill();
  },
  6() {
    const r = pad.r, dip = pad.dip;
    c.lineCap = 'round';
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, x = Math.cos(a), y = Math.sin(a); c.strokeStyle = i % 2 ? '#cfe0ff' : '#8eb0f2'; c.lineWidth = 4; c.beginPath(); c.moveTo(x * r * .84, y * r * .84); c.lineTo(x * r * 1.02, y * r * 1.02); c.stroke(); }
    const m = 1 - clamp(dip, -.5, 1) * .1;
    c.fillStyle = slope(c, -r * .8, -r * .8, r * .8, r * .8, '#3f93ff', '#0a45f5', '#0828b4'); c.beginPath(); c.arc(0, 0, r * .86, 0, TAU); c.fill();
    c.strokeStyle = '#a9d0ff80'; c.lineWidth = 3;
    for (const k of [.22, .44, .66]) { c.beginPath(); c.arc(0, 0, r * k * m * (1 - dip * .1 * (1 - k)), 0, TAU); c.stroke(); }
    const sink = c.createRadialGradient(0, 0, 0, 0, 0, r * .8);
    sink.addColorStop(0, `rgb(3 12 66 / ${clamp(Math.abs(dip) * .8, 0, .7)})`); sink.addColorStop(1, 'rgb(3 12 66 / 0)');
    c.fillStyle = sink; c.beginPath(); c.arc(0, 0, r * .86, 0, TAU); c.fill();
    c.lineWidth = r * .15; c.strokeStyle = '#7fa3ec'; c.beginPath(); c.arc(3, 4, r * 1.05, 0, TAU); c.stroke();
    c.strokeStyle = slope(c, -r, -r, r, r, '#fff', '#eaf2ff', '#a9c4f8'); c.beginPath(); c.arc(0, 0, r * 1.05, 0, TAU); c.stroke();
  }
};
function wallsUnder(floor, next) {
  c.fillStyle = '#0f36ae'; c.fillRect(-W / 2, -H / 2, W, H);
  for (const [x0, y0, x1, y1, color] of [[-1, 1, 1, 1, '#2358d6'], [1, -1, 1, 1, '#2f6ae8'], [-1, -1, 1, -1, '#1035a6']]) {
    c.fillStyle = color; c.beginPath(); c.moveTo(x0 * W / 2, y0 * H / 2); c.lineTo(x1 * W / 2, y1 * H / 2); c.lineTo(x1 * W / 2 * next, y1 * H / 2 * next); c.lineTo(x0 * W / 2 * next, y0 * H / 2 * next); c.fill();
  }
  texture(floors[5]);
  c.drawImage(floors[5].tex, -W / 2 * next, -H / 2 * next, W * next, H * next);
  c.save(); c.scale(next, next); LIVE[5](); c.restore();
  c.fillStyle = '#04103f57'; c.fillRect(-W / 2, -H / 2, W, H);
}

export function open(element, mend) {
  if (root) close();
  host = element;
  life = new AbortController();
  timers = new Set();
  still = calm.matches;
  seen = true; frame = 0; cur = 0; cam = 0; busy = false; aiming = false; bounces = 0;
  root = document.createElement('div');
  root.className = 'fl-stage';
  root.innerHTML = `<canvas class="fl-view" tabindex="0" role="application"></canvas>
    <p class="fl-say" role="status"></p>
    <div class="fl-gauge"><span class="fl-level"></span><div class="fl-rail" aria-hidden="true">${TEXT.map(() => '<i></i>').join('')}<div class="fl-knob"></div></div></div>
    <button class="fl-mend" type="button">Put the page back together</button>`;
  host.append(root);
  canvas = $('view');
  c = canvas.getContext('2d');
  build();
  label();
  const on = (target, type, run, options) => target.addEventListener(type, run, { signal: life.signal, ...options });
  on($('mend'), 'click', () => mend());
  const spot = event => { const box = canvas.getBoundingClientRect(); return [event.clientX - box.left - W / 2, event.clientY - box.top - H / 2]; };
  const press = (x, y) => { wake(); if (busy || flight) return; hold = { at: [x, y] }; HIT[cur](floors[cur], x, y); run(); };
  on(canvas, 'pointerdown', event => { aiming = false; canvas.setPointerCapture(event.pointerId); press(...spot(event)); });
  on(canvas, 'pointermove', event => {
    const [x, y] = spot(event);
    if (cur === 5) canvas.style.cursor = Math.abs(x) < 120 && Math.abs(y) < 60 ? 'pointer' : '';
    if (hold && event.buttons && !busy) { drag(floors[cur], x, y); run(); }
  });
  for (const type of ['pointerup', 'pointercancel']) on(canvas, type, () => { release(); run(); });
  on(canvas, 'keydown', event => {
    const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (go) { event.preventDefault(); aiming = true; target = { x: clamp(target.x + go[0] * 48, -W / 2 + 30, W / 2 - 30), y: clamp(target.y + go[1] * 48, -H / 2 + 30, H / 2 - 30) }; paint(); return; }
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (event.repeat) return;
    aiming = true;
    press(target.x, target.y);
    if (cur === 3 && hold) { hold = null; slash(floors[3], [target.x - 200, target.y + 90], [target.x + 200, target.y - 90]); }
  });
  on(canvas, 'keyup', () => { release(); run(); });
  on(canvas, 'blur', () => { aiming = false; release(); paint(); });
  let inView = true;
  const watch = () => { seen = inView && !document.hidden; if (!seen) { cancelAnimationFrame(frame); frame = 0; audio?.suspend().catch(() => {}); } else { audio?.resume().catch(() => {}); run(); } };
  on(document, 'visibilitychange', watch);
  const eyes = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; watch(); });
  eyes.observe(root);
  // A new size starts the floor the visitor is on afresh.
  const size = new ResizeObserver(() => {
    if (root.clientWidth === W && Math.abs(root.clientHeight - H) < 90) return;
    build(); busy = false;
    for (const floor of floors) if (floor.i < cur) { texture(floor); cut(floor, torn()); floor.open = true; if (floor.i === 4) floor.flat = true; }
    if (cur > 5) { doors.go = true; doors.angle = 1.45; }
    pieces = []; cam = floors[cur].z; label(); paint();
  });
  size.observe(root);
  life.signal.addEventListener('abort', () => { eyes.disconnect(); size.disconnect(); });
  paint();
  if (!still) canvas.animate([{ scale: '.93', opacity: 0 }, { scale: '1', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2, .8, .3, 1)' });
}
export function close() {
  if (!root) return;
  life.abort();
  cancelAnimationFrame(frame);
  for (const id of timers) clearTimeout(id);
  for (const animation of root.getAnimations({ subtree: true })) animation.cancel();
  audio?.close().catch(() => {});
  audio = out = noiseBuffer = null;
  root.remove();
  host.textContent = '';
  // Canvases are large: let go of them now.
  for (const floor of floors) for (const sheet of [floor.tex, floor.dark]) if (sheet) sheet.width = sheet.height = 0;
  root = host = canvas = c = null;
  floors = pieces = dust = [];
  frame = 0;
}
