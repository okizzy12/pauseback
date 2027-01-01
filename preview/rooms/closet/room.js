// Behind the page is a storage closet. The page's own things were dumped in it in
// a hurry, and the last of them is still coming to rest.
import { wearRoom, wearWood } from './worn.js';
import { putUp } from './front.js';
import { visit } from './guest.js';
import { solid, STEPS } from './solid.js';
import { world, body, spot, inside, settle, STEP } from './physics.js';
import { THINGS } from './things.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const TURN = Math.PI * 2, DEG = Math.PI / 180;
const MAIN = .46, BACK = .84, FRONT = .33, NEAR = .12, SHELF = .28; // How deep in the closet: 0 is the doorway, 1 the back wall.
const TITLE = { ring: [0, 4, 7, 9, 12, 16], tune: [0, 2, 4, 3, 1, 4, 5, 2, 0, 3, 4, 1, 2, 5, 3, 0] };

// Where everything was dumped: [thing@size, place, along, angle, height above it, row]
// Places are shelves (L left, R right, from the top) or F, the floor. Row 1 stands
// at the back wall, row 2 near the doorway, and the rest in between.
const WIDE = {
  shelves: { L1: [0, .375, .245, 1.6], L2: [0, .295, .49, -1.2], L3: [0, .335, .725, 2.6], R1: [.7, 1, .30, -1.5], R2: [.69, 1, .585, -5] },
  things: [
    ['iconsBox', 'L1', .2, 0, 0], ['icon3', 'L1', .2, 24, 12], ['cookies', 'L1', .8, 0, 0], ['cookies', 'L1', .47, -62, 0], ['letter-t', 'L1', .7, 8, 60],
    ['speaker', 'L2', .17, 0, 0], ['tape@.8', 'L2', .43, 0, 0], ['video', 'L2', .76, 25, 8],
    ['arrow', 'L3', .17, 4, 0], ['line', 'L3', .84, 0, 0], ['pause', 'L3', .54, -13, 2],
    ['scrollbar', 'R1', .02, 84, 0], ['pointer', 'R1', .28, 14, 0], ['cablesBox', 'R1', .7, 0, 0], ['phones', 'R1', .7, 28, 30],
    ['picture@.85', 'R2', .245, 9, 0], ['download', 'R2', .775, 0, 0], ['play', 'R2', .53, 4, 4],
    ['lettersBox', 'F', .085, 92, 0], ['letter-u', 'F', .115, 75, 12], ['letter-H@.92', 'F', .18, -10, 0], ['letter-w@.92', 'F', .295, -14, 0],
    ['icon1', 'F', .25, 12, 0, 1], ['window', 'F', .635, -47, 0, 1], ['icon2', 'F', .76, 0, 0, 1], ['floor1', 'F', .86, 0, 0, 1], ['switch', 'F', .95, 82, 0, 1],
    ['four', 'F', .526, -26, 0], ['four2', 'F', .752, 14, 0],
    ['crate', 'F', .865, 0, 0], ['bar1', 'F', .84, 12, 20], ['bar2', 'F', .865, -8, 20], ['bar5', 'F', .895, -14, 20], ['toggle', 'F', .87, 32, 130],
    ['spinner', 'F', .955, 0, 0, 2], ['bar4', 'F', .84, 88, 0, 2], ['floor2@.7', 'F', .03, 0, 0, 2]
  ],
  live: [['zero', 'F', .6, 46, 0, 2, { vx: 20, vy: 0, w: 1 }], ['letter-o@.92', 'F', .24, 0, 20, 0, { vx: 10, vy: 0, w: 2 }]],
  edge: ['tape2', 'L1', .9, 0, 59], coil: [.415, .4], hatch: [.5, 176, 150], bulb: [.5, 128],
  cable: [['R1', .6, -40], ['R1', -.04, -8], ['R1', -.1, 60], ['R2', .12, -60], ['R2', .02, -60], ['R2', -.03, -6], ['R2', -.05, 60], ['F', .67, -3], ['F', .47, -3]]
};
const TALL = {
  shelves: { L1: [0, .6, .2], R1: [.45, 1, .405, 3], L2: [0, .55, .62], R2: [.52, 1, .765, 2] },
  things: [
    ['iconsBox', 'L1', .24, 0, 0], ['icon3', 'L1', .25, 24, 12], ['cookies', 'L1', .76, 0, 0], ['letter-H@.8', 'L1', .62, -12, 62], ['letter-o@.8', 'L1', .8, 0, 62],
    ['picture@.8', 'R1', .17, -8, 0], ['video', 'R1', .65, -6, 0], ['toggle', 'R1', .6, 8, 110],
    ['speaker', 'L2', .17, 0, 0], ['floor2@.28', 'L2', .63, 0, 0], ['pause', 'L2', .53, -14, 4],
    ['spinner@.7', 'R2', .2, 0, 0], ['download', 'R2', .62, 0, 0], ['play@.85', 'R2', .9, 0, 40],
    ['lettersBox@.85', 'F', .1, 92, 0], ['letter-u@.85', 'F', .13, 80, 12], ['letter-w@.8', 'F', .23, 12, 0, 2],
    ['window', 'F', .72, 64, 0, 1], ['icon2', 'F', .88, 8, 0, 1], ['icon1', 'F', .19, 12, 0, 1],
    ['four@.72', 'F', .36, -26, 0], ['four2@.72', 'F', .66, 20, 0],
    ['crate@.8', 'F', .86, 0, 0], ['bar1@.8', 'F', .83, 12, 20], ['pointer@.8', 'F', .88, -10, 20], ['bar4', 'F', .84, 88, 0, 2]
  ],
  live: [['zero@.72', 'F', .445, 46, 0, 2, { vx: 15, vy: 0, w: 1 }]],
  edge: ['tape2', 'L2', .93, 0, 0], coil: [.325, .33], hatch: [.4, 106, 168], bulb: [.72, 92],
  cable: [['L2', .2, -90], ['L2', 1.04, -8], ['L2', 1.08, 44], ['F', .5, -3], ['F', .9, -3]]
};

const shapes = new Map(); let shapesAt = 0;
let keys = false, host, root, view, g, life, mendIt, timers, frame, seen, still, audio, out, lastThud;
let W, H, D, u, X0, X1, F, C, ex, ey, plan, sill, set, rim, glow, soft;
let sim, things, boards, rope, bulb, light, hatch, edge, rocker, held, chosen, frozen, left, before, clock, tune, video, hint, pending, drops, order, strong;
const $ = name => root.querySelector('.cl-' + name);
const later = (ms, run) => { const id = setTimeout(() => { timers.delete(id); run(); }, ms); timers.add(id); return id; };

/* The closet in perspective. */
const near = z => 1 / (1 + .36 * z);
const px = (x, z) => ex + (x - ex) * near(z), py = (y, z) => ey + (y - ey) * near(z);
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
function face(c, points, fill) { c.beginPath(); for (const [x, y, z] of points) c.lineTo(px(x, z), py(y, z)); c.closePath(); c.fillStyle = fill; c.fill(); }
const blend = (c, x0, y0, x1, y1, ...stops) => { const f = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => f.addColorStop(i / (stops.length - 1), s)); return f; };

function fit(w, h) { // How the closet fills a window of this size.
  const tall = w / h < .9, sill = w < 700 && h > w ? 92 : h < 480 ? 54 : 66, top = tall ? 20 : 30, wide = Math.min(w - (tall ? 22 : 104), (h - sill) * 1.72);
  return { plan: tall ? TALL : WIDE, sill, top, wide, size: tall ? .6 * Math.min(wide / 353, (h - sill - top) / 690) : Math.min(wide / 1176, (h - sill - top) / 704) };
}
function measure() {
  W = root.clientWidth; H = root.clientHeight; D = Math.min(2, devicePixelRatio || 1);
  const f = fit(W, H), narrow = f.plan === TALL;
  plan = f.plan; sill = f.sill; C = f.top; u = f.size;
  X0 = (W - f.wide) / 2; X1 = W - X0; F = H - sill;
  ex = W / 2; ey = C + (F - C) * (narrow ? .36 : .33);
  root.style.setProperty('--sill', sill + 'px');
  // The picture keeps the size it was made for, and is never stretched.
  const scene = $('scene').style; scene.width = W + 'px'; scene.height = H + 'px'; scene.marginLeft = -W / 2 + 'px';
  view.width = Math.round(W * D); view.height = Math.round(H * D);
  g = view.getContext('2d', { alpha: false });
}
const along = (place, t) => { if (place === 'F') return [mix(X0, X1, t), F]; const b = boards[place]; return [b.x0 + (b.x1 - b.x0) * t, b.y + ((t - .5) * (b.x1 - b.x0)) * Math.tan(b.a)]; };

/* Painting the empty closet, once. */
function paintRoom() {
  set = canvas(W * D, H * D);
  const c = set.getContext('2d'); c.scale(D, D);
  c.fillStyle = '#0a1434'; c.fillRect(0, 0, W, H);
  const bx0 = px(X0, 1), bx1 = px(X1, 1), by0 = py(C, 1), by1 = py(F, 1);
  // Walls of painted boards, a ceiling, and planks on the floor.
  face(c, [[X0, C, 1], [X1, C, 1], [X1, F, 1], [X0, F, 1]], blend(c, 0, by0, 0, by1, '#8f949f', '#7f8591', '#666c7a'));
  face(c, [[X0, C, 0], [X0, C, 1], [X0, F, 1], [X0, F, 0]], blend(c, px(X0, 0), 0, bx0, 0, '#3a4150', '#626979'));
  face(c, [[X1, C, 0], [X1, C, 1], [X1, F, 1], [X1, F, 0]], blend(c, px(X1, 0), 0, bx1, 0, '#3a4150', '#626979'));
  face(c, [[X0, C, 0], [X1, C, 0], [X1, C, 1], [X0, C, 1]], blend(c, 0, py(C, 0), 0, by0, '#343a49', '#555c6c'));
  face(c, [[X0, F, 0], [X1, F, 0], [X1, F, 1], [X0, F, 1]], blend(c, 0, by1, 0, py(F, 0), '#484e5d', '#5f6676', '#525968'));
  c.lineWidth = 1;
  const groove = (a, b, dark, pale) => { c.strokeStyle = dark; c.beginPath(); c.moveTo(px(a[0], a[2]), py(a[1], a[2])); c.lineTo(px(b[0], b[2]), py(b[1], b[2])); c.stroke(); c.strokeStyle = pale; c.beginPath(); c.moveTo(px(a[0], a[2]) + 1.3, py(a[1], a[2])); c.lineTo(px(b[0], b[2]) + 1.3, py(b[1], b[2])); c.stroke(); };
  const plank = 82 * Math.max(u, .72), many = Math.round((X1 - X0) / plank);
  for (let i = 1; i < many; i++) groove([mix(X0, X1, i / many), C, 1], [mix(X0, X1, i / many), F, 1], '#3b425488', '#aab0bd3a');
  for (let i = 1; i < 5; i++) for (const x of [X0, X1]) groove([x, C, i / 5], [x, F, i / 5], '#414a5f88', '#a8b0c244');
  const wide = Math.round(many * .8);
  for (let i = 1; i < wide; i++) groove([mix(X0, X1, i / wide), F, 0], [mix(X0, X1, i / wide), F, 1], '#495267aa', '#b6bdcc44');
  for (let i = 0; i < wide; i++) { const z = (i * .37 + .22) % 1, a = mix(X0, X1, i / wide), b = mix(X0, X1, (i + 1) / wide); c.strokeStyle = '#49526799'; c.beginPath(); c.moveTo(px(a, z), py(F, z)); c.lineTo(px(b, z), py(F, z)); c.stroke(); }
  wearRoom(c, { X0, X1, C, F, px, py, u, tall: plan === TALL });
  // Skirting board, with a piece broken off.
  const sk = 24 * Math.max(u, .7);
  face(c, [[X0, F - sk, .985], [X1, F - sk, .985], [X1, F, .985], [X0, F, .985]], blend(c, 0, py(F - sk, 1), 0, py(F, 1), '#9299a8', '#6f7686'));
  const split = mix(X0, X1, plan === TALL ? .46 : .43), torn = mix(X0, X1, plan === TALL ? .58 : .5);
  face(c, [[split, F - sk - 1, .98], [split + 12 * u, F - sk * .5, .98], [split - 5 * u, F + 1, .98], [torn, F + 1, .98], [torn + 9 * u, F - sk * .6, .98], [torn - 6 * u, F - sk - 1, .98]], '#1c2130');
  wearWood(c, [[px(X0, .985), py(F - sk, .985)], [px(X1, .985), py(F - sk, .985)], [px(X1, .985), py(F, .985)], [px(X0, .985), py(F, .985)]], [[px(X0, .985), py(F - sk, .985)], [px(X1, .985), py(F - sk, .985)]], Math.max(u, .6) * .8, 9, 1.1);
  for (const x of [X0, X1]) face(c, [[x, F - sk, 0], [x, F - sk, 1], [x, F, 1], [x, F, 0]], '#5d6474');
  // Darker where surfaces meet.
  const dim = (x0, y0, x1, y1, w, h, x, y) => { c.fillStyle = blend(c, x0, y0, x1, y1, '#0c184466', '#0c184400'); c.fillRect(x, y, w, h); };
  dim(bx0, 0, bx0 + 70 * u, 0, 70 * u, by1 - by0, bx0, by0); dim(bx1, 0, bx1 - 70 * u, 0, 70 * u, by1 - by0, bx1 - 70 * u, by0);
  dim(0, by0, 0, by0 + 46 * u, bx1 - bx0, 46 * u, bx0, by0); dim(0, by1, 0, by1 + 22 * u, bx1 - bx0, 22 * u, bx0, by1);
  // What the shelves keep dark below them, then the shelves.
  for (const b of Object.values(boards)) {
    const low = 78 * u, x0 = b.x0, x1 = b.x1, y0 = along(b.name, 0)[1], y1 = along(b.name, 1)[1];
    c.beginPath(); c.moveTo(px(x0, 1), py(y0, 1)); c.lineTo(px(x1, 1), py(y1, 1)); c.lineTo(px(x1 + (b.side < 0 ? 26 * u : 0), 1), py(y1 + low, 1)); c.lineTo(px(x0 - (b.side > 0 ? 26 * u : 0), 1), py(y0 + low, 1)); c.closePath();
    c.fillStyle = blend(c, 0, py(Math.min(y0, y1), 1), 0, py(Math.max(y0, y1) + low, 1), '#0b1746a0', '#0b174655', '#0b174600'); c.fill();
  }
  for (const side of [-1, 1]) rails(c, side);
  for (const b of Object.values(boards)) { brackets(c, b); shelfTop(c, b); }
  hookPlate(c);
  // Shelf fronts go over whatever stands behind them.
  rim = canvas(W * D, H * D);
  const r = rim.getContext('2d'); r.scale(D, D);
  for (const b of Object.values(boards)) shelfFront(r, b);
  // The doorway itself, drawn last of all.
  frameDoor();
}
// Slotted rails on the back wall carry the brackets under the shelves.
const railAt = side => { const list = Object.values(boards).filter(b => b.side === side), x0 = Math.max(...list.map(b => b.x0)), x1 = Math.min(...list.map(b => b.x1)); return [.2, .8].map(t => mix(x0, x1, t)); };
function rails(c, side) {
  const list = Object.values(boards).filter(b => b.side === side), w = 13 * Math.max(u, .75);
  // On a narrow closet each shelf has short rails of its own.
  const spans = plan === TALL ? list.map(b => [b.y - 26 * u, b.y + 66 * u]) : [[Math.min(...list.map(b => b.y)) - 46 * u, Math.max(...list.map(b => b.y)) + 74 * u]];
  for (const [top, low] of spans) for (const x of railAt(side)) {
    const x0 = px(x - w / 2, 1), x1 = px(x + w / 2, 1), y0 = py(top, 1), y1 = py(low, 1);
    c.fillStyle = '#1b254544'; c.fillRect(x0 + 2, y0 + 4, x1 - x0, y1 - y0);
    c.fillStyle = blend(c, x0, 0, x1, 0, '#8d94a3', '#767e8f', '#565d6e'); c.fillRect(x0, y0, x1 - x0, y1 - y0);
    c.fillStyle = '#6c7690';
    for (let y = top + 9 * u; y < low - 10 * u; y += 21 * u) { c.beginPath(); c.roundRect((x0 + x1) / 2 - 1.5 * u, py(y, 1), 3 * Math.max(u, .75), 9 * u, 1.5 * u); c.fill(); }
  }
}
function brackets(c, b) {
  railAt(b.side).forEach((x, i) => {
    const y = b.y + (x - (b.x0 + b.x1) / 2) * Math.tan(b.a) + b.thick, low = 52 * u, loose = b.a && i === (b.side > 0 ? 0 : 1), w = 5 * u * Math.sign(ex - x);
    const q = [[x, y, SHELF + .1], [x, y, 1], [x, y + low, 1], [x, y + low * .74, .97]];
    if (loose) { // This one hangs from its last screw.
      const t = [[-9, 10], [9, 10], [34, 52], [26, 62], [-9, 30]], d = b.side;
      for (const [o, color] of [[5, '#1b254566'], [2.5, '#8c9fca'], [0, '#dfe7f6']]) face(c, t.map(([X, Y]) => [x + (X * -d + o * .6) * u, y + (Y + o) * u, .99]), color);
      c.fillStyle = '#6c7690'; c.beginPath(); c.arc(px(x, .99), py(y + 19 * u, .99), 2.4 * u, 0, TURN); c.fill();
      return;
    }
    face(c, q.map(([X, Y, Z]) => [X + w, Y, Z]), '#a1a8b8'); face(c, q, '#555d72');
  });
}
function corners(b, z) { // The four corners of a shelf's outline at a depth.
  const s = Math.sin(b.a), c = Math.cos(b.a), hw = (b.x1 - b.x0) / 2, mx = (b.x0 + b.x1) / 2, t = b.thick;
  return [[-hw, 0], [hw, 0], [hw, t], [-hw, t]].map(([x, y]) => [mx + x * c - y * s, b.y + x * s + y * c, z]);
}
function shelfTop(c, b) {
  const n = corners(b, SHELF), f = corners(b, 1);
  if (b.y > ey) face(c, [n[0], n[1], f[1], f[0]], blend(c, 0, py(b.y, 1), 0, py(b.y, SHELF), '#59617a', '#8991a6'));
  if (b.y + b.thick < ey) face(c, [n[3], n[2], f[2], f[3]], blend(c, 0, py(b.y, SHELF), 0, py(b.y, 1), '#2d3447', '#1e2434'));
  const end = b.side < 0 ? [1, 2] : [0, 3];
  face(c, [n[end[0]], n[end[1]], f[end[1]], f[end[0]]], '#8ba1d0');
  if (b.y > ey) { c.strokeStyle = '#6078ae66'; c.lineWidth = 1; for (const t of [.35, .68]) { const z = mix(SHELF, 1, t), q = corners(b, z); c.beginPath(); c.moveTo(px(q[0][0], z), py(q[0][1], z)); c.lineTo(px(q[1][0], z), py(q[1][1], z)); c.stroke(); } }
}
function shelfFront(c, b) {
  const n = corners(b, SHELF);
  c.save(); c.shadowColor = '#08123e88'; c.shadowBlur = 9 * u * D; c.shadowOffsetY = 6 * u * D;
  const y = py(b.y, SHELF);
  face(c, n, blend(c, 0, y, 0, y + b.thick, '#b9c0cf', '#949cae', '#6b7387'));
  c.restore();
  const on = n.map(([x, y]) => [px(x, SHELF), py(y, SHELF)]);
  wearWood(c, on, [on[0], on[1]], Math.max(u, .6), 20 + b.name.charCodeAt(0) + b.name.charCodeAt(1) * 7, 1.25);
  c.strokeStyle = '#ffffff50'; c.lineWidth = 1; c.beginPath(); c.moveTo(px(n[0][0], SHELF), py(n[0][1], SHELF) + .8); c.lineTo(px(n[1][0], SHELF), py(n[1][1], SHELF) + .8); c.stroke();
}
function hookPlate(c) {
  const x = px(hatch.coil.x, 1), y = py(hatch.coil.y, 1), s = u * .8;
  c.fillStyle = '#0c184455'; c.beginPath(); c.roundRect(x - 11 * s, y - 24 * s, 26 * s, 36 * s, 6 * s); c.fill();
  c.fillStyle = blend(c, 0, y - 28 * s, 0, y + 8 * s, '#eaf1ff', '#a4b7df'); c.beginPath(); c.roundRect(x - 13 * s, y - 28 * s, 26 * s, 36 * s, 6 * s); c.fill();
  c.fillStyle = '#6a80b3'; for (const d of [-21, 1]) { c.beginPath(); c.arc(x, y + d * s, 2.6 * s, 0, TURN); c.fill(); }
}
function drawHook(c) {
  const x = px(hatch.coil.x, .9), y = py(hatch.coil.y, .9), s = u * .8;
  c.setTransform(D, 0, 0, D, 0, 0); c.lineCap = 'round';
  for (const [w, color, d] of [[9, '#5d74aa', 1], [6.5, '#b9c9ea', 0], [2, '#ffffff', -1.4]]) { c.lineWidth = w * s; c.strokeStyle = color; c.beginPath(); c.moveTo(x, y - 12 * s + d); c.lineTo(x, y + 2 * s + d); c.quadraticCurveTo(x + 1 * s, y + 12 * s + d, x + 10 * s, y + 8 * s + d); c.stroke(); }
}
let door;
function frameDoor() {
  door = canvas(W * D, H * D);
  const c = door.getContext('2d'); c.scale(D, D);
  const narrow = plan === TALL, wood = narrow ? X0 : 40, x0 = X0, x1 = X1, top = C;
  // The casing throws a soft shadow into the closet.
  for (const [a, b, x] of [[x0, x0 + 46 * u, x0], [x1, x1 - 46 * u, x1 - 46 * u]]) { c.fillStyle = blend(c, a, 0, b, 0, '#07103a99', '#07103a00'); c.fillRect(x, top, 46 * u, F - top); }
  c.fillStyle = blend(c, 0, top, 0, top + 50 * u, '#07103a99', '#07103a00'); c.fillRect(x0, top, x1 - x0, 50 * u);
  // The wall around it.
  c.fillStyle = '#e9f0fd'; c.fillRect(0, 0, x0, H); c.fillRect(x1, 0, W - x1, H); c.fillRect(0, 0, W, top);
  if (!narrow) {
    const wall = (a, b, x, w) => { c.fillStyle = blend(c, a, 0, b, 0, '#6f7891', '#9aa3b7'); c.fillRect(x, 0, w, H); };
    wall(x0 - wood, x0 - wood - 60, 0, x0 - wood); wall(x1 + wood, x1 + wood + 60, x1 + wood, W - x1 - wood);
  }
  const side = (x, w, flip) => {
    const [a, b] = flip ? [x + w, x] : [x, x + w];
    c.fillStyle = blend(c, a, 0, b, 0, '#8f98ab', '#cfd5e1', '#b4bccb', '#adb5c5', '#c8cedb', '#788197'); c.fillRect(x, 0, w, H);
  };
  side(x0 - wood, wood, false); side(x1, wood, true);
  c.fillStyle = blend(c, 0, 0, 0, top, '#c8cedb', '#aeb6c6', '#7d869b');
  c.beginPath(); c.moveTo(x0 - wood, 0); c.lineTo(x1 + wood, 0); c.lineTo(x1, top); c.lineTo(x0, top); c.closePath(); c.fill();
  c.strokeStyle = '#8399ca88'; c.lineWidth = 1; c.beginPath(); c.moveTo(x0 - wood * .9, 0); c.lineTo(x0, top); c.moveTo(x1 + wood * .9, 0); c.lineTo(x1, top); c.stroke();
  if (!narrow) { // Hinges on one side, the plate for the latch on the other.
    for (const t of [.17, .8]) { const y = mix(C, F, t); c.fillStyle = '#5f76ac'; c.beginPath(); c.roundRect(x0 - 11, y, 13, 74 * u, 3); c.fill(); c.fillStyle = blend(c, x0 - 10, 0, x0 + 1, 0, '#eef4ff', '#9aafdb'); for (let i = 0; i < 3; i++) { c.beginPath(); c.roundRect(x0 - 10, y + 1 + i * 24.5 * u, 11, 23 * u, 4); c.fill(); } }
    const y = mix(C, F, .5); c.fillStyle = blend(c, 0, y, 0, y + 70 * u, '#f4f8ff', '#93a8d6'); c.beginPath(); c.roundRect(x1 + 3, y, 13, 70 * u, 4); c.fill(); c.fillStyle = '#22356b'; c.beginPath(); c.roundRect(x1 + 6, y + 23 * u, 7, 24 * u, 2); c.fill();
  }
  // Knocked about by everything that was ever pushed through it.
  const edge = Math.max(u, .6);
  if (!narrow) for (const [a, b, n] of [[x0 - wood, x0, 51], [x1, x1 + wood, 57]]) wearWood(c, [[a, 0], [b, 0], [b, F], [a, F]], n === 51 ? [[b, 0], [b, F]] : [[a, 0], [a, F]], edge, n, .8, true);
  wearWood(c, [[x0 - wood, 0], [x1 + wood, 0], [x1, top], [x0, top]], [[x0, top], [x1, top]], edge, 63, .8, true);
  // The doorstep, where the button sits.
  c.fillStyle = '#07103a66'; c.fillRect(x0, F - 5, x1 - x0, 5);
  c.fillStyle = blend(c, 0, F, 0, H, '#cfd5e1', '#b3bbcc', '#8f99ae'); c.fillRect(0, F, W, H - F);
  wearWood(c, [[0, F], [W, F], [W, H], [0, H]], [[0, F], [W, F]], edge, 77, .5, true);
  c.fillStyle = '#e8ecf4'; c.fillRect(0, F, W, 1); c.fillStyle = '#9db1da'; c.fillRect(0, F + 9, W, 1); c.fillStyle = '#ffffff40'; c.fillRect(0, F + 10, W, 1);
}
function paintLight() {
  glow = canvas(512, 512); let c = glow.getContext('2d'), f = c.createRadialGradient(256, 256, 0, 256, 256, 256);
  [[0, '#ffffff'], [.2, '#f3f5fa'], [.42, '#c6ccd9'], [.64, '#868ea3'], [.84, '#525a72'], [1, '#3a4159']].forEach(([t, s]) => f.addColorStop(t, s));
  c.fillStyle = f; c.fillRect(0, 0, 512, 512);
  soft = canvas(128, 128); c = soft.getContext('2d'); f = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  [[0, '#060f38ff'], [.45, '#060f38cc'], [.75, '#060f3844'], [1, '#060f3800']].forEach(([t, s]) => f.addColorStop(t, s));
  c.fillStyle = f; c.fillRect(0, 0, 128, 128);
}

/* Putting things in it. */
// The things take a moment to work out, so that starts as soon as this file is
// loaded, one thing at a time, and is done by the time the floor gives way.
const detail = (d, u) => Math.ceil(d * u * 19) / 20;
let idle = 0;
(function ahead() {
  const page = document.documentElement, f = fit(page.clientWidth, innerHeight), size = detail(Math.min(2, devicePixelRatio || 1), f.size);
  const keys = ['coil', 'ball', 'knob', f.plan.edge[0], ...f.plan.things.map(t => t[0]), ...f.plan.live.map(t => t[0])];
  const next = () => { if (root || !keys.length) return; shape(keys.pop().split('@')[0], size); idle = setTimeout(next, 16); };
  idle = setTimeout(next, 60);
})();
function shape(key, size = detail(D, u)) { // Drawn again only when the closet has become much larger or smaller.
  if (!shapesAt || size > shapesAt * 1.15 || size < shapesAt * .6) { shapes.clear(); shapesAt = size; }
  size = shapesAt;
  const name = { four2: 'four', toggle: 'toggleOn' }[key] ?? key;
  let s = shapes.get(name);
  if (!s) {
    const spec = THINGS[name]();
    s = solid(spec, size);
    if (spec.hollow) { s.backing = solid(spec.back, size); s.facing = solid(spec.front, size); }
    shapes.set(name, s);
  }
  return s;
}
function outlines(t) {
  const q = u * t.k;
  return (t.spec.solid ?? [t.s.hull]).map(p => p.r ? { x: p.x * q, y: p.y * q, r: p.r * q } : p.map(([px, py]) => [px * q, py * q]));
}
function add(name, x, y, a, row = 0, extra = {}) {
  const [key, k = 1] = name.split('@'), s = shape(key), spec = s.spec;
  const t = { key, k: +k, spec, s, half: spec.thick * k / 2, bob: 0, on: key === 'toggle' ? 1 : 0, knob: key === 'toggle' ? 1 : 0, pick: 0, roll: spec.slide ? spec.slide.start : 0, rollv: 0, ...extra };
  const b = t.b = body(outlines(t), { x, y, a, layer: row + 1, dense: spec.dense ?? 1, grip: spec.m ? .75 : .5 });
  b.thing = t; t.z = depth(t);
  things.push(t); sim.add(b);
  return t;
}
// How far back a thing belongs right now.
const depth = t => t.hung ? .93 : t.b.layer === 2 ? BACK : t.b.layer === 3 ? FRONT : t.b.pass?.size && [...t.b.pass].some(o => o.board) ? NEAR : MAIN + (t.dz ?? 0);
const low = (s, a) => { let m = 0; for (const [x, y] of s.hull) m = Math.max(m, x * Math.sin(a) + y * Math.cos(a)); return m; };
function put([name, place, t, deg, up, row]) {
  const [x, y] = along(place, t), a = deg * DEG, [key, k = 1] = name.split('@');
  return add(name, x, y - (low(shape(key), a) * k + up) * u - 1, a, row);
}
function shell() { // Everything that does not move.
  sim = world(); sim.gravity = 1900 * Math.max(u, .7); boards = {};
  const wide = X1 - X0, tall = F - C, wall = (x, y, w, h, more) => Object.assign(sim.add(body([[[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]], { x, y, still: true, grip: .6 })), more);
  for (const [name, [a, b, y, tilt = 0]] of Object.entries(plan.shelves)) {
    const side = name[0] === 'L' ? -1 : 1, x0 = X0 + wide * a, x1 = X0 + wide * b, thick = 15 * Math.max(u, .75);
    const board = boards[name] = { name, side, x0, x1, y: C + tall * y, a: tilt * DEG, thick };
    const q = corners(board, 0).map(([x, y]) => [x, y]);
    board.body = Object.assign(sim.add(body([q], { still: true, grip: .6 })), { board });
  }
  wall(ex, F + 200, wide + 900, 400, { ground: true }); wall(X0 - 200, F - 900, 400, 2600); wall(X1 + 200, F - 900, 400, 2600);
  const size = plan.hatch[1] * (plan === WIDE ? u : 1);
  hatch = { open: 0, want: 0, ...hatch, x: mix(X0, X1, plan.hatch[0]), y: F - plan.hatch[2] * u - size / 2, size, coil: { x: mix(X0, X1, plan.coil[0]), y: C + tall * plan.coil[1] } };
  bulb = { a: 0, v: 0, pull: 0, pv: 0, tug: 0, ...bulb, x: mix(X0, X1, plan.bulb[0]), y: C, long: plan.bulb[1] * (plan === WIDE ? u : 1) };
}
function furnish() {
  things = []; pending = false; drops = 0; hatch = bulb = null;
  shell();
  const coil = add('coil', hatch.coil.x, hatch.coil.y + 54 * u, .05, 1);
  hang(coil);
  plan.things.forEach((item, i) => { const t = put(item); if (!item[5] && item[4] < 40 && !t.spec.hollow) t.dz = ((i * .618) % 1 - .5) * .1; });
  // The cable: from the headphones, over a shelf edge and along the floor.
  const path = plan.cable.map(([place, t, up]) => { const [x, y] = along(place, t); return [x, y + up * u]; }), nodes = [];
  let total = 0; for (let i = 1; i < path.length; i++) total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  const n = plan === WIDE ? 46 : 34, seg = total * 1.16 / n;
  for (let i = 0; i <= n; i++) { let d = total * i / n, k = 1; while (k < path.length - 1) { const l = Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]); if (d <= l) break; d -= l; k++; } const l = Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]), x = mix(path[k - 1][0], path[k][0], d / l), y = mix(path[k - 1][1], path[k][1], d / l); nodes.push({ x, y, ox: x, oy: y }); }
  const from = things.find(t => t.key === 'phones') ?? things.find(t => t.key === 'speaker');
  rope = { nodes, seg, from, quiet: 0, hold: null, spot: from.key === 'phones' ? [-46, 70] : [-30, 60] };
  for (let i = 0; i < 340; i++) { sim.step(); if (i % 2) ropeStep(); }
  sim.hits.length = 0;
  const t = put(plan.edge); t.b.asleep = true;
  edge = { t, way: plan === WIDE || plan.edge[1][0] === 'L' ? 1 : -1, y: t.b.y, at: 0, falling: false };
  for (const b of sim.all) if (!b.still) { b.vx *= .1; b.vy *= .1; b.w *= .1; }
}
// The window has another size: the same closet, with everything where the visitor left it.
function refit() {
  if (held) drop(false);
  const was = { u, X0, X1, F, C, boards, plan, sim }, f = fit(root.clientWidth, root.clientHeight);
  if (f.plan !== plan) { build(false); return; }
  measure(); rope.hold = null;
  const q = u / was.u, across = x => mix(X0, X1, (x - was.X0) / (was.X1 - was.X0)), slope = (b, x) => b.y + (x - (b.x0 + b.x1) / 2) * Math.tan(b.a);
  shell();
  const move = (x, y) => { // By its height above the shelf or floor that is under it.
    let from = was.F, to = F; const nx = across(x);
    for (const [name, b] of Object.entries(was.boards)) { const top = slope(b, x); if (x > b.x0 - 4 && x < b.x1 + 4 && top > y - 6 * was.u && top < from) { from = top; to = slope(boards[name], nx); } }
    return [nx, to - (from - y) * q];
  };
  // In the same proportions what lay still goes on lying still.
  const same = plan === WIDE && Math.abs((X1 - X0) / (was.X1 - was.X0) / q - 1) < .01;
  const olds = new Map(Object.entries(was.boards).map(([name, b]) => [b.body, boards[name].body]));
  for (const t of things) {
    const o = t.b; t.s = shape(t.key);
    const b = t.b = body(outlines(t), { layer: o.layer, dense: t.spec.dense ?? 1, grip: o.grip });
    [b.x, b.y] = move(o.x, o.y); b.a = o.a; b.vx = o.vx * q; b.vy = o.vy * q; b.w = o.w; b.held = o.held; b.thing = t;
    b.asleep = same && o.asleep; settle(b); olds.set(o, b);
    if (t.fly) { [t.fly.x, t.fly.y] = move(t.fly.x, t.fly.y); continue; }
    sim.add(b);
    if (t.hung) { t.hung = null; hang(t); }
  }
  for (const [o, b] of olds) if (o.pass?.size) b.pass = new Set([...o.pass].map(p => olds.get(p)).filter(Boolean));
  for (const n of rope.nodes) { [n.x, n.y] = move(n.x, n.y); n.ox = n.x; n.oy = n.y; }
  rope.seg *= q; rope.quiet = rope.age = 0; [, edge.y] = move(edge.t.b.x, edge.y); order = null;
  paintRoom();
  if (still) rest();
}
function hang(t) { t.hung = { b: t.b, x: hatch.coil.x, y: hatch.coil.y + 4 * u, lx: -t.b.cx * 1, ly: -56 * u - t.b.cy, force: 60000, calm: .995 }; sim.joints.push(t.hung); sim.wake(t.b); }
function unhang(t) { if (!t.hung) return; sim.joints.splice(sim.joints.indexOf(t.hung), 1); t.hung = null; }

/* The cable is a chain of points. */
function ropeStep() {
  const { nodes, seg, from, hold, spot: at } = rope;
  const c = Math.cos(from.b.a), s = Math.sin(from.b.a), lx = at[0] * u * from.k - from.b.cx, ly = at[1] * u * from.k - from.b.cy, ax = from.b.x + lx * c - ly * s, ay = from.b.y + lx * s + ly * c;
  let most = 0;
  const grip = n => Math.abs(n.x - n.ox) < (hold ? .6 : 3.2) ? n.ox : mix(n.x, n.ox, .5);
  rope.age = hold || !from.b.asleep ? 0 : (rope.age ?? 0) + 1;
  const drag = rope.age > 90 ? .8 : .982; // Left alone, it soon stops swaying.
  for (const n of nodes) { const vx = clamp((n.x - n.ox) * drag, -14, 14), vy = clamp((n.y - n.oy) * drag, -14, 14); n.ox = n.x; n.oy = n.y; n.x += vx; n.y += vy + .42 * u; }
  for (let k = 0; k < 14; k++) {
    nodes[0].x = ax; nodes[0].y = ay;
    if (hold) { nodes[hold.i].x = hold.x; nodes[hold.i].y = hold.y; }
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], b = nodes[i], x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y) || 1e-6;
      if (d <= seg) continue;
      const k = (d - seg) / d / 2, wa = i === 1 ? 0 : 1, wb = i === 1 ? 2 : 1;
      a.x += x * k * wa; a.y += y * k * wa; b.x -= x * k * wb; b.y -= y * k * wb;
    }
    for (const b of Object.values(boards)) for (let i = 1; i < nodes.length; i++) { // It may hang over a shelf's end, not through the shelf.
      const a = nodes[i - 1], n = nodes[i], [hi, lo] = a.y < n.y ? [a, n] : [n, a];
      if (lo.x <= b.x0 || lo.x >= b.x1 || hi.y > b.body.t + 2 || lo.y < b.body.d - 4) continue;
      const out = b.side > 0 ? b.x0 - 2 : b.x1 + 2; if (lo !== nodes[0]) lo.x = mix(lo.x, out, .5);
    }
    for (const n of nodes) {
      n.x = clamp(n.x, X0 + 5, X1 - 5);
      for (const b of Object.values(boards)) if (n.x > b.x0 && n.x < b.x1) { const top = b.y + (n.x - (b.x0 + b.x1) / 2) * Math.tan(b.a) - 3 * u; if (n.y > top && n.oy < top + 4 * u) { n.y = top; n.x = grip(n); } }
      if (n.y > F - 3 * u) { n.y = F - 3 * u; n.x = grip(n); }
    }
  }
  for (const n of nodes) most = Math.max(most, Math.abs(n.x - n.ox) + Math.abs(n.y - n.oy));
  rope.quiet = (most < .2 || rope.age > 420) && !hold ? rope.quiet + 1 : 0;
}

/* Drawing. */
const lamp = () => [bulb.x + Math.sin(bulb.a) * bulb.long, bulb.y + Math.cos(bulb.a) * bulb.long];
let spend = 0;
function lit(s, turn, t) { // The picture for this angle, or the nearest one there is when time is short.
  const step = ((Math.round(turn / TURN * STEPS) % STEPS) + STEPS) % STEPS;
  if (s.cache.has(step)) { const p = s.cache.get(step); if (s.cache.size > 6) { s.cache.delete(step); s.cache.set(step, p); } return p; }
  if (spend > 0 || !s.cache.size) { const now = performance.now(), p = s.light(step); spend -= performance.now() - now; trim(W < 700 ? 40e6 : 110e6); return p; }
  pending = true;
  let best, far = 99;
  for (const k of s.cache.keys()) { const d = Math.min(Math.abs(k - step), STEPS - Math.abs(k - step)); if (d < far) { far = d; best = k; } }
  return s.cache.get(best);
}
// Pictures for other angles are kept only as long as there is room for them.
function trim(most) {
  const all = [...shapes.values()].flatMap(s => [s, s.backing, s.facing]).filter(Boolean), weigh = s => s.w * s.h * s.px * s.px * 8;
  let sum = all.reduce((a, s) => a + s.cache.size * weigh(s), 0);
  for (let keep = 8; sum > most && keep > 1; keep--) for (const s of all) while (s.cache.size > keep && sum > most) { s.cache.delete(s.cache.keys().next().value); sum -= weigh(s); }
}
function aim(x, y) { const [lx, ly] = lamp(); return clamp(Math.atan2(lx - x, Math.max(20, y - ly)), -1.15, 1.15) * .9; }
function stamp(image, s, x, y, z, a, size = 1) {
  const k = near(z) * D * u * size, c = Math.cos(a) * k, n = Math.sin(a) * k;
  g.setTransform(c, n, -n, c, px(x, z) * D, py(y, z) * D);
  g.drawImage(image, -s.w / 2, -s.h / 2, s.w, s.h);
}
function slab(s, x, y, a, zf, zb, size = 1, top = true, turn = null) {
  const p = lit(s, a - (turn ?? aim(x, y)), s), reach = Math.hypot(Math.abs(x - ex) + s.w * u / 2, Math.abs(y - ey) + s.h * u / 2), n = Math.max(2, Math.ceil(reach * (near(zf) - near(zb)) / 1.15));
  for (let i = 0; i < n; i++) stamp(p.back, s, x, y, mix(zb, zf, i / n), a, size);
  if (top) stamp(p.front, s, x, y, zf, a, size);
}
const centre = t => spot(t.b);
function shadows(t, pass) {
  const [x, y] = centre(t), b = t.b, s = t.s.shadow, [lx, ly] = lamp(), w = (strong ?? 1);
  if (!w) return;
  if (pass === 'wall') {
    const gap = 1 - t.z, ox = (x - lx) * .2 * gap, oy = Math.max(6 * u, (y - ly) * .16 * gap);
    g.globalAlpha = .42 * w * (1 - gap * .25);
    const k = near(1) * D * u * t.k * (1.1 + gap * .12), c = Math.cos(b.a) * k, n = Math.sin(b.a) * k;
    g.setTransform(c, n, -n, c, px(x + ox, 1) * D, py(y + oy, 1) * D); g.drawImage(s.canvas, -s.w / 2, -s.h / 2, s.w, s.h);
  } else {
    // On whatever it stands on, and on what is behind it. This is drawn before
    // anything in its own row, so that it never lies over a neighbour's front.
    let floor = F; for (const o of Object.values(boards)) { const top = o.y + (x - (o.x0 + o.x1) / 2) * Math.tan(o.a); if (x > o.x0 && x < o.x1 && top > b.d - 10 * u && top < floor && t.z > SHELF) floor = top; }
    const high = Math.max(0, floor - b.d), dark = .8 * w * clamp(1 - high / (230 * u), 0, 1);
    if (floor > ey && dark > .02) {
      const half = t.half + .05 + high * .0006, zf = clamp(t.z - half, 0, .97), zb = clamp(t.z + half, 0, .99), y0 = py(floor, zb), y1 = py(floor, zf) + 2, wide = (b.r - b.l) * .5 * 1.16 + 5 * u + high * .1, cx = px((b.l + b.r) / 2 + (x - lx) * (.02 + high * .0008), t.z);
      g.globalAlpha = dark; g.setTransform(D, 0, 0, D, 0, 0);
      g.drawImage(soft, cx - wide * near(t.z), y0 - 3, wide * 2 * near(t.z), y1 - y0 + 7);
    }
    g.globalAlpha = .46 * w;
    const off = 7 * u, d = Math.hypot(x - lx, y - ly) || 1;
    stamp(s.canvas, s, x + (x - lx) / d * off, y + Math.max(.35, (y - ly) / d) * off, t.z + t.half + .01, b.a, 1.03 * t.k);
  }
  g.globalAlpha = 1;
}
// Where one thing rests on another, the lower one is dark right along the edge.
function leans() {
  const list = new Map();
  for (const { a, b, points } of sim.memory.values()) {
    if (!a.thing || !b.thing || !points.length || Math.abs(points[0].ny) < .5) continue;
    const top = points[0].ny > 0 ? a.thing : b.thing, under = top === a.thing ? b.thing : a.thing;
    if (!list.has(top)) list.set(top, []);
    list.get(top).push({ under, l: Math.min(...points.map(p => p.x)), r: Math.max(...points.map(p => p.x)), y: points.reduce((s, p) => s + p.y, 0) / points.length });
  }
  return list;
}
function press(t, list) {
  if (!list || !strong || t.b.held) return;
  g.setTransform(D, 0, 0, D, 0, 0); g.globalAlpha = .6 * strong;
  for (const { under, l, r, y } of list) { const z = Math.max(.01, under.z - under.half), m = 15 * u, x0 = px(l - m, z), x1 = px(r + m, z); g.drawImage(soft, x0, py(y, z) - 9 * u, x1 - x0, 18 * u); }
  g.globalAlpha = 1;
}
function quad(points, fill) { g.beginPath(); for (const [x, y, z] of points) g.lineTo(px(x, z), py(y, z)); g.closePath(); g.fillStyle = fill; g.fill(); }
const local = (t, x, y) => { const [cx, cy] = centre(t), c = Math.cos(t.b.a), s = Math.sin(t.b.a); return [cx + (x * c - y * s) * u * t.k, cy + (x * s + y * c) * u * t.k]; };
function flap(t, from, to, zf, zb, cast = 0) {
  let a = local(t, ...from), b = local(t, ...to); b = [b[0], Math.min(b[1], F - 2)];
  const [lx, ly] = lamp(), nx = -(b[1] - a[1]), ny = b[0] - a[0], l = Math.hypot(nx, ny) || 1, up = Math.abs(((lx - a[0]) * nx + (ly - a[1]) * ny) / l / Math.hypot(lx - a[0], ly - a[1])), k = clamp(.5 + up * .55 - cast, .4, 1);
  const tone = (r, q, p) => `rgb(${r * k | 0},${q * k | 0},${p * mix(1, k, .8) | 0})`;
  const th = 3.5 * u;
  quad([[a[0], a[1] + th, zf], [b[0], b[1] + th, zf], [b[0], b[1] + th, zb], [a[0], a[1] + th, zb]], tone(96, 116, 160));
  quad([[a[0], a[1], zf], [b[0], b[1], zf], [b[0], b[1], zb], [a[0], a[1], zb]], tone(168, 187, 224));
  quad([[a[0], a[1], zf], [b[0], b[1], zf], [b[0], b[1] + th, zf], [a[0], a[1] + th, zf]], tone(196, 212, 242));
  quad([[b[0], b[1], zf], [b[0], b[1], zb], [b[0], b[1] + th, zb], [b[0], b[1] + th, zf]], tone(140, 160, 202));
}
function draw1(t, part) {
  const [x, y] = centre(t), a = t.b.a, half = t.half, zf = Math.max(.01, t.z - half), zb = Math.min(.985, t.z + half), s = t.key === 'toggle' ? shape(t.on ? 'toggleOn' : 'toggleOff') : t.s, size = (1 + t.bob * .13) * (t.size ?? 1) * t.k, turn = aim(x, y);
  if (t.spec.hollow) {
    const { w, h } = t.spec;
    if (part !== 'front') {
      slab(t.s.backing, x, y, a, zb - .025, zb, size, true, turn + .5);
      g.setTransform(D, 0, 0, D, 0, 0);
      if (t.spec.flaps) flap(t, [-w / 2, -h / 2], [w / 2, -h / 2], zb - .005, zb, 1); // The far rim.
      if (part === 'back') return;
    }
    slab(t.s, x, y, a, zf + .02, zb - .02, size, true, turn);
    if (t.spec.flaps) { const open = t.spec.flaps === 'open'; g.setTransform(D, 0, 0, D, 0, 0); flap(t, [-w / 2, -h / 2], open ? [-w / 2 - 27, -h / 2 + 24] : [-w / 2 - 5, -h / 2 + 30], zf + .03, zb - .03); flap(t, [w / 2, -h / 2], open ? [w / 2 + 6, -h / 2 + 28] : [w / 2 + 6, -h / 2 + 26], zf + .03, zb - .03); }
    slab(t.s.facing, x, y, a, zf, zf + .025, size, true, turn);
    return;
  }
  slab(s, x, y, a, zf, zb, size, true, turn);
  const on = (key, lx, ly, deep = .035) => { const q = shape(key), [wx, wy] = local(t, lx, ly); g.globalAlpha = .5; const sh = q.shadow; stamp(sh.canvas, sh, wx + 2 * u, wy + 4 * u, zf - .001, a, t.k); g.globalAlpha = 1; slab(q, wx, wy, a, Math.max(.005, zf - deep), zf, size, true, turn); };
  if (t.key === 'toggle') on('knob', mix(-25, 25, ease(t.knob)), 0);
  if (t.key === 'switch') { const at = [-86, -15, 72]; on('thumb' + Math.round(clamp(t.knob, 0, 2)), at[Math.floor(t.knob)] + (at[Math.min(2, Math.ceil(t.knob))] - at[Math.floor(t.knob)]) * ease(t.knob % 1), 0, .025); }
  if (t.spec.slide) { const { kind, from, to } = t.spec.slide; on(kind, mix(from[0], to[0], t.roll), mix(from[1], to[1], t.roll), kind === 'ball' ? .05 : .03); }
}
function drawRope() {
  const n = rope.nodes, lie = p => { const k = clamp((p.y - F + 26 * u) / (26 * u), 0, 1); return k; };
  const at = n.map((p, i) => { const z = mix(SHELF - .05, .2 + .11 * Math.sin(i * .62), lie(p)); return [px(p.x, z), py(p.y, z), z]; });
  const path = (dx, dy) => { g.beginPath(); g.moveTo(at[0][0] + dx, at[0][1] + dy); for (let i = 1; i < at.length - 1; i++) g.quadraticCurveTo(at[i][0] + dx, at[i][1] + dy, (at[i][0] + at[i + 1][0]) / 2 + dx, (at[i][1] + at[i + 1][1]) / 2 + dy); g.lineTo(at.at(-1)[0] + dx, at.at(-1)[1] + dy); };
  g.setTransform(D, 0, 0, D, 0, 0); g.lineCap = g.lineJoin = 'round';
  const w = Math.max(4, 6 * u);
  g.strokeStyle = '#060f3838'; g.lineWidth = w * 1.5; path(2, w * .9); g.stroke();
  g.strokeStyle = '#060f3855'; g.lineWidth = w; path(1, w * .5); g.stroke();
  for (const [color, k, dy] of [['#56617c', 1, 0], ['#96a1b8', .8, -.07], ['#c3ccdc', .48, -.16], ['#f2f5fb', .18, -.24]]) { g.strokeStyle = color; g.lineWidth = w * k; path(0, w * dy); g.stroke(); }
  // The plug on its end.
  const [x1, y1] = at.at(-1), [x0, y0] = at.at(-4), a = Math.atan2(y1 - y0, x1 - x0), s = Math.max(.72, u);
  g.translate(x1, y1); g.rotate(a);
  const up = Math.cos(a) >= 0 ? 1 : -1, rod = (x, l, h, ...c) => { g.fillStyle = blend(g, 0, -h / 2 * up, 0, h / 2 * up, ...c); g.beginPath(); g.roundRect(x, -h / 2, l, h, h * .35); g.fill(); };
  rod(22 * s, 22 * s, 7 * s, '#ffffff', '#c7d5f2', '#6d82b4'); rod(-4 * s, 29 * s, 16 * s, '#8fc0ff', '#1f66ff', '#0a2fa8');
  g.setTransform(D, 0, 0, D, 0, 0);
}
function drawBulb() {
  const [x, y] = lamp(), z = .42, tx = px(bulb.x, z), ty = py(bulb.y, z), bx = px(x, z), by = py(y, z), s = Math.max(.8, u), on = strong;
  g.setTransform(D, 0, 0, D, 0, 0); g.lineCap = 'round';
  g.fillStyle = blend(g, 0, ty, 0, ty + 12 * s, '#8ea4d2', '#e6edfc'); g.beginPath(); g.roundRect(tx - 20 * s, ty - 4, 40 * s, 12 * s, 5 * s); g.fill();
  for (const [w, c] of [[4, '#1b2a5c'], [1.4, '#7f95c8']]) { g.lineWidth = w * s; g.strokeStyle = c; g.beginPath(); g.moveTo(tx, ty + 6); g.lineTo(bx, by - 30 * s); g.stroke(); }
  // The string to pull.
  const [ax, ay, ex1, ey1] = cordEnds(); const px0 = ax, py0 = ay;
  for (const [w, c] of [[3, '#3c5089'], [1.6, '#eef3ff']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(px0, py0); g.quadraticCurveTo(px0 + (ex1 - px0) * .3, (py0 + ey1) / 2, ex1, ey1); g.stroke(); }
  const k = g.createRadialGradient(ex1 - 2 * s, ey1 - 3 * s, 0, ex1, ey1, 8 * s); k.addColorStop(0, '#fff'); k.addColorStop(.5, '#d5e1fa'); k.addColorStop(1, '#7088bd'); g.fillStyle = k; g.beginPath(); g.arc(ex1, ey1, 7 * s, 0, TURN); g.fill();
  g.save(); g.translate(bx, by); g.rotate(-bulb.a);
  g.fillStyle = blend(g, -11 * s, 0, 11 * s, 0, '#26386f', '#7f97cd', '#2c3f78', '#16244f'); g.beginPath(); g.roundRect(-11 * s, -38 * s, 22 * s, 24 * s, 4 * s); g.fill();
  g.strokeStyle = '#12204a88'; g.lineWidth = 1.5; for (const d of [-22, -18]) { g.beginPath(); g.moveTo(-10 * s, d * s); g.lineTo(10 * s, d * s); g.stroke(); }
  const r = 21 * s, glass = () => { g.beginPath(); g.moveTo(-9 * s, -15 * s); g.bezierCurveTo(-10 * s, -8 * s, -r, -6 * s, -r, 7 * s); g.arc(0, 7 * s, r, Math.PI, 0, true); g.bezierCurveTo(r, -6 * s, 10 * s, -8 * s, 9 * s, -15 * s); g.closePath(); g.fill(); };
  const fill = (...stops) => { const f = g.createRadialGradient(-r * .2, -r * .15, 1, 0, 4 * s, r * 1.15); stops.forEach(([t, c]) => f.addColorStop(t, c)); g.fillStyle = f; };
  // Dead glass first, then its filament, then the light in it: as bright as the room is.
  fill([0, '#5d6884'], [.5, '#353f5b'], [1, '#1b2340']); glass();
  g.fillStyle = '#d5deef3a'; g.beginPath(); g.ellipse(-r * .42, -1 * s, r * .16, r * .36, .5, 0, TURN); g.fill();
  const wire = (w, c) => { g.strokeStyle = c; g.lineWidth = w * s; g.beginPath(); g.moveTo(-5 * s, -12 * s); g.lineTo(-5 * s, 4 * s); g.lineTo(-2 * s, 0); g.lineTo(2 * s, 4 * s); g.lineTo(5 * s, 0); g.lineTo(5 * s, -12 * s); g.stroke(); };
  wire(1.2, '#9aa6c0'); if (on > .02 && on < .6) wire(1.8, `rgba(225,236,255,${Math.min(1, on * 3)})`);
  g.globalAlpha = Math.min(1, on ** 1.3 * 1.15); fill([0, '#ffffff'], [.6, '#ffffff'], [1, '#d3e4ff']); glass(); g.globalAlpha = 1;
  g.restore();
}
function cordEnds() { // Where the string starts and ends on the screen.
  const [x, y] = lamp(), s = Math.max(.8, u), bx = px(x, .42) + 9 * s, by = py(y, .42) - 20 * s, long = 104 * s + bulb.tug * 16;
  return [bx, by, bx + 6 * s + Math.sin(bulb.pull) * long, by + Math.cos(bulb.pull) * long];
}
function drawHatch() {
  // Shut, it still stands a finger's width open, and there is light in the gap.
  const { x, y, size } = hatch, open = Math.max(hatch.open, .2), k = near(1), sx = px(x, 1), sy = py(y, 1), s = size * k, x0 = sx - s / 2, y0 = sy - s / 2, e = 7 * u;
  g.setTransform(D, 0, 0, D, 0, 0);
  g.fillStyle = '#0b174655'; g.beginPath(); g.roundRect(x0 - e + 2, y0 - e + 4, s + e * 2, s + e * 2, 5); g.fill();
  g.fillStyle = blend(g, 0, y0 - e, 0, y0 + s + e, '#9aa2b3', '#686f82'); g.beginPath(); g.roundRect(x0 - e, y0 - e, s + e * 2, s + e * 2, 5); g.fill();
  if (hatch.open <= .2) { g.fillStyle = '#02040c'; g.fillRect(x0, y0, s, s); } else {
    g.fillStyle = '#02040c'; g.fillRect(x0, y0, s, s); guest?.paintInside(g, D); g.setTransform(D, 0, 0, D, 0, 0);
    g.fillStyle = blend(g, 0, y0, 0, y0 + s * .2, '#060f3890', '#060f3800'); g.fillRect(x0, y0, s, s * .2); g.fillStyle = blend(g, x0, 0, x0 + s * .14, 0, '#060f3890', '#060f3800'); g.fillRect(x0, y0, s * .14, s);
  }
  hatch.gap = [x0 + Math.cos(ease(open) * 118 * DEG) * s, y0, s];
  const a = ease(open) * 118 * DEG, w = Math.cos(a) * s, big = Math.sin(a) * s * .1;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + w, y0 - big); g.lineTo(x0 + w, y0 + s + big); g.lineTo(x0, y0 + s); g.closePath();
  g.fillStyle = blend(g, x0, y0, x0 + (Math.abs(w) < 1 ? 1 : w), y0 + s, open > .5 ? '#656d82' : '#747c90', open > .5 ? '#3f465a' : '#4f566a'); g.fill();
  wearWood(g, [[x0, y0], [x0 + w, y0 - big], [x0 + w, y0 + s + big], [x0, y0 + s]], [[x0, y0 + s], [x0 + w, y0 + s + big]], Math.max(u, .6) * .9, 33, .8);
  g.strokeStyle = '#33488188'; g.lineWidth = 1; g.stroke();
  if (Math.abs(w) > s * .2) {
    const at = (p, q) => [x0 + w * p, y0 + s * q + big * (q - .5) * 2 * p];
    g.beginPath(); for (const p of [[.14, .14], [.86, .14], [.86, .86], [.14, .86]]) g.lineTo(...at(...p)); g.closePath(); g.strokeStyle = '#3d528d99'; g.lineWidth = 2; g.stroke(); g.strokeStyle = '#c2d2f388'; g.lineWidth = 1; g.stroke();
    if (open < .5) { const [kx, ky] = at(.87, .5), f = g.createRadialGradient(kx - 2, ky - 3, 0, kx, ky, 8 * u); f.addColorStop(0, '#fff'); f.addColorStop(.5, '#cfdcf7'); f.addColorStop(1, '#6b82b8'); g.fillStyle = '#0b174666'; g.beginPath(); g.arc(kx + 1, ky + 4, 7 * u, 0, TURN); g.fill(); g.fillStyle = f; g.beginPath(); g.arc(kx, ky, 7 * u, 0, TURN); g.fill(); }
  }
}
const GLOWS = { toggle: t => t.on, spinner: () => 1, line: () => 1, download: () => 1, pause: () => frozen };
function draw() {
  spend = still ? 1e4 : 5; pending = false;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  g.drawImage(set, 0, 0);
  drawHatch();
  // From the back to the front, and within a row from the outside to the middle:
  // that is how the side faces cover each other when seen from the doorway.
  const row = t => t.z > .65 ? 3 : t.z > .385 ? 2 : t.z >= SHELF + .02 ? 1 : 0, far = t => Math.hypot(t.b.x - ex, t.b.y - ey) + (t.z - MAIN) * 900 * u;
  for (const t of things) { t.row = row(t); t.far = far(t); }
  order = [...things].sort((a, b) => b.row - a.row || b.far - a.far);
  const touching = leans();
  const close = order.filter(t => !t.row), rest = order.filter(t => t.row);
  for (const t of rest) if (!t.fly) shadows(t, 'wall');
  const group = list => {
    for (const t of list) if (t.spec.hollow) { shadows(t, 'near'); draw1(t, 'back'); }
    for (const t of list) if (!t.spec.hollow && !t.fly) shadows(t, 'near');
    for (const t of list) if (!t.spec.hollow) { press(t, touching.get(t)); draw1(t); }
    for (const t of list) if (t.spec.hollow) draw1(t, 'front');
  };
  group(rest.filter(t => t.row === 3)); drawHook(g);
  group(rest.filter(t => t.row === 2)); group(rest.filter(t => t.row === 1));
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(rim, 0, 0);
  drawRope();
  for (const t of close) if (!t.fly) shadows(t, 'wall');
  group(close);
  // The light of the bulb over everything, then the bulb.
  const [lx, ly] = lamp(), x = px(lx, .42), y = py(ly, .42), reach = Math.max(W * .72, H * .98);
  g.setTransform(D, 0, 0, D, 0, 0);
  g.globalCompositeOperation = 'multiply';
  if (strong < 1) { g.fillStyle = `rgb(${mix(20, 255, strong) | 0},${mix(28, 255, strong) | 0},${mix(66, 255, strong) | 0})`; g.fillRect(0, 0, W, H); }
  if (strong > 0) { g.globalAlpha = strong; const sy = .96; g.drawImage(glow, x - reach, y - reach * sy, reach * 2, reach * 2 * sy); g.fillStyle = '#3a4159'; if (x - reach > 0) g.fillRect(0, 0, x - reach, H); if (x + reach < W) g.fillRect(x + reach, 0, W, H); if (y + reach * sy < H) g.fillRect(Math.max(0, x - reach), y + reach * sy, Math.min(W, reach * 2), H); g.globalAlpha = 1; }
  g.globalCompositeOperation = 'source-over';
  if (strong < .5 && hatch.open <= .2) { // Light behind the small door.
    const [hx, hy, hs] = hatch.gap, end = px(hatch.x, 1) + hs / 2;
    g.fillStyle = '#eaf2ff'; g.fillRect(hx, hy, Math.max(1.5, end - hx), hs);
    g.globalCompositeOperation = 'lighter'; const r = hs * .5; g.save(); g.translate(end, hy + hs / 2); g.scale(.5, 1); const f = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.3); f.addColorStop(0, '#8fb4ff66'); f.addColorStop(1, '#8fb4ff00'); g.fillStyle = f; g.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6); g.restore();
    g.globalCompositeOperation = 'source-over';
  }
  if (strong < .5) { g.globalCompositeOperation = 'lighter'; for (const t of order) if (GLOWS[t.key]?.(t)) { const [cx, cy] = centre(t), r = Math.max(t.spec.w, t.spec.h) * u * t.k, f = g.createRadialGradient(px(cx, t.z), py(cy, t.z), 0, px(cx, t.z), py(cy, t.z), r); f.addColorStop(0, '#2a6cff70'); f.addColorStop(1, '#2a6cff00'); g.fillStyle = f; g.fillRect(px(cx, t.z) - r, py(cy, t.z) - r, r * 2, r * 2); } g.globalCompositeOperation = 'source-over'; for (const t of order) if (GLOWS[t.key]?.(t)) { 
      const was = strong; strong = 0; g.save();
      for (const o of order) if (o.spec.hollow && o !== t && t.z > SHELF && t.row >= o.row) { // Not through the front of a box it is in.
        const z = o.z - o.half, hw = o.spec.w / 2, hh = o.spec.h / 2;
        g.beginPath(); g.rect(0, 0, W, H); [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].forEach(([x, y], i) => { const [wx, wy] = local(o, x, y); g[i ? 'lineTo' : 'moveTo'](px(wx, z), py(wy, z)); }); g.closePath(); g.clip('evenodd');
      }
      draw1(t); g.restore(); strong = was; g.setTransform(D, 0, 0, D, 0, 0); } }
  if (strong > 0) { g.globalCompositeOperation = 'lighter'; const r = 210 * Math.max(.75, u), f = g.createRadialGradient(x, y + 6, 0, x, y + 6, r); f.addColorStop(0, `rgba(190,215,255,${.62 * strong})`); f.addColorStop(.16, `rgba(150,185,255,${.27 * strong})`); f.addColorStop(.5, `rgba(120,160,255,${.08 * strong})`); f.addColorStop(1, 'rgba(120,160,255,0)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; }
  drawBulb();
  if (chosen && keys && document.activeElement === view) ring(chosen);
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(door, 0, 0);
}
function ring(t) {
  const b = t.b, m = 9, k = t.z - t.half, x = px(b.l, k) - m, y = py(b.t, k) - m, w = px(b.r, k) + m - x, h = py(b.d, k) + m - y;
  g.setTransform(D, 0, 0, D, 0, 0);
  for (const [l, c] of [[6, '#0a2cae'], [3, '#ffffff']]) { g.lineWidth = l; g.strokeStyle = c; g.beginPath(); g.roundRect(x, y, w, h, 14); g.stroke(); }
}

/* Time. */
function run() { if (!frame && seen && root) { before = 0; frame = requestAnimationFrame(tick); } }
function tick(now) {
  frame = 0;
  const dt = before ? Math.min(.04, (now - before) / 1000) : 1 / 60; passed = before ? Math.min(.5, (now - before) / 1000) : 1 / 60; before = now;
  const busy = advance(dt) || Boolean(guest?.indoors);
  // Nothing of the closet can be seen behind the curtain.
  if (!guest?.covers) draw();
  place();
  if ((busy || pending) && seen) frame = requestAnimationFrame(tick); else { before = 0; trim(W < 700 ? 16e6 : 45e6); }
}
// A bad connection: now and then the bulb stutters and goes out, long enough to
// leave the room dark, then struggles back. Each step is [seconds, brightness]. Never
// more than three flashes in any second, and not at all with reduced motion.
// Behind the wall nothing moves yet but the light.
let covered = false, cover = null;
let fault = { list: [], at: 0 }, passed = 0; // Real time, so that a slow computer is not left in the dark for longer.
const DIPS = [
  [[.09, .35], [.16, .9], [1.5, 0], [.12, .5], [.3, .12], [.9, 1]],
  [[.1, .3], [.3, .85], [1, 0], [.5, 1]],
  [[2.3, 0], [.1, .4], [.35, .05], [.8, 1]],
  [[.5, .45], [.35, .2], [1.2, 0], [.7, .6], [.5, 1]]
];
const CRASH = [[.35, 1], [.08, .2], [.14, .8], [1.3, 0], [.12, .5], [.25, .1], [.6, 1]];
function flicker() {
  if (!fault.list.length) return 1;
  fault.at += passed;
  while (fault.list.length && fault.at > fault.list[0][0]) { fault.at -= fault.list[0][0]; fault.list.shift(); if (audio && fault.list[0]?.[1] < .5) tone(1900, .012, .03, 'square', 900); }
  return fault.list[0]?.[1] ?? 1;
}
function failing() { later(1500 + 2600 * Math.random(), () => { if (light && seen && !frozen && !still && !guest && !fault.list.length) { fault = { at: 0, list: DIPS[Math.random() * DIPS.length | 0].map(d => [...d]) }; run(); } failing(); }); }
function advance(dt) {
  let busy = false;
  if (!frozen && !covered) {
    clock += dt; left += dt;
    while (left >= STEP) { left -= STEP; if (sim.awake()) sim.step(); if (rope.hold || rope.quiet < 40 || !rope.from.b.asleep) ropeStep(); }
    for (const h of sim.hits) struck(h);
    sim.hits.length = 0;
    if (rocker && clock > 1.6) { if (!rocker.b.held) rocker.b.w *= 1 - 3 * dt; if (clock > 3) rocker = null; } // What was still rocking calms down.
    if (edge.at && clock > edge.at) { // One thing rolls slowly to its edge, and drops.
      const b = edge.t.b;
      if (b.held || edge.t.fly || b.y > edge.y + 30 * u) { edge.at = 0; edge.falling = !b.held && !edge.t.fly; } else { sim.wake(b); b.vx += (edge.way * 70 * u - b.vx) * Math.min(1, dt * 4); b.w = b.vx / (edge.t.spec.w / 2 * u); }
    }
    if (edge.falling) edge.t.b.vx = clamp(edge.t.b.vx, -48 * u, 48 * u); // Straight down, more or less.
    bulb.v += (-11.5 * Math.sin(bulb.a) - .75 * bulb.v) * dt; bulb.a += bulb.v * dt; if (Math.abs(bulb.a) > 1.1) { bulb.a = Math.sign(bulb.a) * 1.1; bulb.v *= -.3; }
    bulb.pv += (-30 * (bulb.pull - bulb.a * .5) - 2.2 * bulb.pv) * dt; bulb.pull += bulb.pv * dt; bulb.tug = Math.max(0, bulb.tug - dt * 4);
    if (Math.abs(bulb.a) + Math.abs(bulb.v) * .3 < .0035 && Math.abs(bulb.pv) < .01 && !bulb.tug) bulb.v = bulb.pv = 0; else busy = true;
    bulb.v = clamp(bulb.v, -2.6, 2.6);
    if (playing(dt)) busy = true;
    for (const t of things) {
      if (t.spec.slide) { // A ball on a line runs along it by its own weight.
        const { from, to } = t.spec.slide, long = Math.hypot(to[0] - from[0], to[1] - from[1]) * u, pull = Math.sin(t.b.a + (from[0] ? 0 : Math.PI / 2)) * sim.gravity * .5;
        if (t.b.asleep && Math.abs(pull) < 60 && Math.abs(t.rollv) < .03) t.rollv = 0;
        else { t.rollv += (pull / long - Math.sign(t.rollv) * Math.min(.25, Math.abs(t.rollv))) * dt; t.rollv *= 1 - .9 * dt; const was = t.roll; t.roll += t.rollv * dt; if (t.roll < 0 || t.roll > 1) { t.roll = clamp(t.roll, 0, 1); if (Math.abs(t.rollv) > .8) tick2(t.rollv); t.rollv *= -.25; if (Math.abs(t.rollv) < .12) t.rollv = 0; } if (Math.abs(was - t.roll) > 1e-4) busy = true; }
      }
      const want = t.fly ? t.z : t.b.held ? NEAR : depth(t);
      if (Math.abs(want - t.z) > .002) { t.z = mix(t.z, want, 1 - Math.exp(-dt * 13)); busy = true; } else t.z = want;
      if (t.bob) { t.bobt += dt; t.bob = Math.exp(-t.bobt * 4.5) * Math.cos(t.bobt * 26); if (t.bobt > .9) t.bob = 0; busy = true; }
    }
    for (const t of things) if (t.hung && t.b.held) unhang(t);
  }
  for (const t of things) { const to = t.key === 'toggle' ? t.on : t.pick; if (t.knob !== to) { const d = dt * 6; t.knob = Math.abs(to - t.knob) < d ? to : t.knob + Math.sign(to - t.knob) * d; busy = true; } }
  if (hatch.open !== hatch.want) { const d = dt * 2.2; hatch.open = Math.abs(hatch.want - hatch.open) < d ? hatch.want : hatch.open + Math.sign(hatch.want - hatch.open) * d; busy = true; if (hatch.open === hatch.want && hatch.open) later(250, run); }
  const lamp1 = light ? flicker() : 0; if (strong !== lamp1) { strong = Math.abs(lamp1 - strong) < dt * 16 ? lamp1 : strong + Math.sign(lamp1 - strong) * dt * 16; busy = true; }
  if (light && fault.list.length) busy = true;
  return busy || !!held || (!frozen && !covered && (sim.awake() || rope.quiet < 40));
}
function rest() { // No motion wanted: work out where everything ends up, and show that.
  hatch.open = hatch.want; strong = light ? 1 : 0;
  for (const t of things) { t.bob = 0; t.knob = t.key === 'toggle' ? t.on : t.pick; }
  if (frozen) return;
  for (let i = 0; i < 1400 && (sim.awake() || rope.quiet < 30); i++) { sim.step(); if (i % 2) ropeStep(); }
  sim.hits.length = 0; bulb.a = bulb.v = bulb.pull = bulb.pv = 0; rope.quiet = 99;
  for (const t of things) { t.z = depth(t); if (t.spec.slide) { const p = Math.sin(t.b.a + (t.spec.slide.from[0] ? 0 : Math.PI / 2)); if (Math.abs(p) > .03) t.roll = p > 0 ? 1 : 0; } }
}
function struck({ a, b, v }) {
  const t = a.thing ?? b.thing, other = a.still || b.still ? null : b.thing, m = Math.min(a.still ? 1e9 : a.mass, b.still ? 1e9 : b.mass) / (u * u);
  if (v > 220 && !still) bulb.v += (Math.random() < .5 ? -1 : 1) * Math.min(.22, v * m * 2e-8);
  if (edge.falling && v > 200 && (t === edge.t || other === edge.t)) { edge.falling = false; edge.t.b.w *= .2; edge.t.b.vx *= .2; bulb.v += bulb.a < 0 ? -1.5 : 1.5; } // It lands, and the bulb jumps.
  const loud = clamp((v - 90) / 900, 0, 1) * clamp(m / 9000, .25, 1);
  if (loud > .02) { knock(t, loud); if (other && other.spec.note === 'bar') knock(other, loud * .8); }
}

/* What things do. */
function use(t) {
  wake();
  const kind = t.spec.tap, b = t.b;
  if (frozen && kind !== 'pause' && kind !== 'play') return;
  const jump = (up, turn = 0) => { sim.wakeNear(b, 2); b.vy -= up * Math.sqrt(u); b.vx += (Math.random() - .5) * 60 * u; b.w += turn || (Math.random() - .5) * 3; };
  if (kind === 'pause' || (kind === 'play' && frozen)) {
    if (held) drop(false);
    frozen = !frozen; click(frozen ? .7 : 1);
    if (audio) frozen ? out.gain.setTargetAtTime(0, audio.currentTime, .01) : out.gain.setTargetAtTime(.5, audio.currentTime, .02);
    say(frozen ? 'Paused. Press it again' : ''); if (!frozen) for (const o of things) sim.wake(o.b);
    if (!still) { t.bob = 1; t.bobt = 0; }
  } else if (kind === 'toggle') { t.on = 1 - t.on; click(t.on ? 1.2 : .9); said(`Toggle ${t.on ? 'on' : 'off'}`); }
  else if (kind === 'slide') { t.pick = (t.pick + 1) % 3; click(1 + t.pick * .15); said(['Pause', 'Mute', 'Get quieter'][t.pick]); }
  else if (kind === 'ring') { note(t); t.bob = 1; t.bobt = 0; if (!still) jump(150); }
  else if (kind === 'spin') { jump(90); b.w += (b.x < ex ? 1 : -1) * 15; click(1.3); }
  else if (kind === 'thump') { boom(); t.bob = .8; t.bobt = 0; for (const o of things) { const d = Math.hypot(o.b.x - b.x, o.b.y - b.y), far = 300 * u; if (o !== t && !o.b.held && d < far) { sim.wake(o.b); const k = (1 - d / far) * 380 * Math.sqrt(u); o.b.vx += (o.b.x - b.x) / d * k; o.b.vy += (o.b.y - b.y) / d * k * .5 - k * .6; o.b.w += (Math.random() - .5) * 5; } } bulb.v += .5; }
  else if (kind === 'play') { tune = tune ? null : { at: 0, next: 0, i: 0 }; video = 0; t.bob = .8; t.bobt = 0; said(tune ? 'Playing' : ''); click(1.1); }
  else if (kind === 'video') { t.bob = .6; t.bobt = 0; if (tune) { video = 2.6; say('Paused for the video'); } blips(); }
  else if (kind === 'download') { t.bob = .5; t.bobt = 0; click(1); if (drops < 3) { drops++; fall('parcel'); } }
  else if (kind === 'click') { jump(200); click(1.6); later(70, () => click(1.4)); }
  else { jump(260); if (t.spec.note !== 'bar') click(.9); else note(t, t.spec.pitch); }
  if (still) { rest(); }
  run();
}
function fall(key) { const t = add(key, mix(X0, X1, .5) + (Math.random() - .5) * 90 * u, C - 90 * u, Math.random() - .5); t.b.vy = 60; t.b.w = (Math.random() - .5) * 5; return t; }
function playing(dt) {
  if (!tune) return false;
  if (video > 0) { video -= dt; if (video <= 0) said('Playing'); return true; }
  tune.next -= dt;
  if (tune.next > 0) return true;
  const bars = things.filter(t => t.spec.tap === 'ring').sort((a, b) => a.spec.pitch - b.spec.pitch), step = tune.i++;
  tune.next = .26;
  const t = bars[TITLE.tune[step % 16] % bars.length];
  if (t) { note(t); t.bob = still ? 0 : .9; t.bobt = 0; if (!still && !t.b.held) { sim.wake(t.b); t.b.vy -= 105 * Math.sqrt(u); } }
  if (tune.i > 47) { tune = null; say(''); }
  return true;
}
// Into the small door, and out of the ceiling.
// The recordings, fetched when the closet opens and played through the same output as
// every other sound, so that they stop with it.
const LINES = ['hey', 'how', 'get-out', 'fine', 'kick', 'small-out', 'small-stay', 'small-no', 'small-still', 'small-day', 'small-NO', 'small-button'];
// Trying voices out: ?voice=growler-deep&tiny=tiny-pip picks another pair.
const chosenVoice = new URLSearchParams(location.search), BIG = chosenVoice.get('voice') ?? 'giant-deep', TINY = chosenVoice.get('tiny') ?? 'tiny-squeak';
const recordings = new Map();
function fetchVoices() { for (const name of LINES) if (!recordings.has(name)) recordings.set(name, fetch(new URL(`voice/${name.startsWith('small') ? TINY : BIG}/${name}.mp3`, import.meta.url)).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null)); }
// Starts a line and gives its length in seconds, or 0 if it cannot be played.
async function voice(name) {
  const data = await recordings.get(name); if (!data || !audio) return 0;
  const heard = audio, sound = await heard.decodeAudioData(data.slice(0)).catch(() => null); if (!sound || audio !== heard) return 0;
  const player = heard.createBufferSource(); player.buffer = sound; player.connect(heard.destination); player.start();
  return sound.duration;
}
// Someone lives behind the small door.
let guest = null;
function unfreeze() { frozen = false; if (audio) out.gain.setTargetAtTime(.5, audio.currentTime, .02); for (const t of things) sim.wake(t.b); }
function openHatch() {
  if (guest || hatch.want) return;
  wake(); if (held) drop(false); if (frozen) unfreeze();
  light = 1; fault.list = []; $('cord').setAttribute('aria-pressed', 'true'); hatch.want = 1; click(.7); say(''); $('hatch').setAttribute('aria-expanded', 'true'); $('scene').inert = true;
  if (keys) $('mend').focus({ preventScroll: true }); // The door it was pressed on is out of reach now.
  if (still) rest();
  guest = visit(root, {
    still, voice, run,
    place() { const s = hatch.size * near(1); return { left: X0, hole: { x: px(hatch.x, 1) - s / 2, y: py(hatch.y, 1) - s / 2, size: s }, floor: F }; },
    clear: clearDoor,
    jolt(k) { shakeRoom(k * 11); hop(k * .8); run(); },
    hide() { covered = true; },
    sound: {
      breath() { for (const [at, f] of [[0, 62], [900, 48]]) later(at, () => tone(f, .12, .75, 'sawtooth', f * .72)); },
      creak: () => tone(210, .05, .8, 'sawtooth', 96),
      stomp: k => { tone(66, .8 * k, .42, 'sine', 26); tone(120, .12 * k, .1, 'triangle', 44); },
      scrape: () => { for (const at of [0, 90, 180]) later(at, () => tone(95 + 30 * Math.random(), .035, .1, 'sawtooth', 70)); },
      step: (k = .5) => tone(190, .07 * k + .02, .05, 'sine', 120), pip: high => tone(430 + high, .025, .08, 'sine', 640 + high), zip: () => tone(240, .035, .4, 'triangle', 900)
    }
  });
  run();
}
const shakeRoom = power => { if (!still) $('scene').animate([0, 1, -.7, .5, -.3, .15, 0].map((t, i) => ({ transform: `translate(${(i % 2 ? .4 : -.4) * t * power}px, ${t * power}px)` })), { duration: 380 }); };
// Whatever is piled up in front of the small door is blown out of the way.
function clearDoor(k) {
  let blocked = 0; const s = hatch.size * near(1) * .5, hx = px(hatch.x, 1), hy = py(hatch.y, 1);
  for (const t of things) {
    const b = t.b, z = t.z; if (t.hung || b.held || px(b.r, z) < hx - s || px(b.l, z) > hx + s || py(b.d, z) < hy - s || py(b.t, z) > hy + s) continue;
    const way = Math.sign(px(b.x, z) - hx) || 1; blocked++; sim.wakeNear(b, 6); b.vx = way * (380 + 260 * Math.random()) * u * (.6 + k); b.vy = -(260 + 220 * Math.random()) * u * (.6 + k); b.w += way * (2 + 3 * Math.random());
  }
  run(); return blocked;
}
// Everything that stands about jumps.
function hop(k) {
  bulb.v += (Math.random() < .5 ? -1 : 1) * 1.5 * k; bulb.tug = 1;
  for (const t of things) if (!t.hung && !t.b.held && !(t === edge.t && edge.at)) { sim.wake(t.b); t.b.vy -= (45 + 75 * Math.random()) * Math.sqrt(u) * k; t.b.w += (Math.random() - .5) * .5 * k; }
}
function pullCord() { wake(); light = light ? 0 : 1; bulb.tug = 1; if (!still && !frozen) bulb.v += .35; click(light ? 1.15 : .8); $('cord').setAttribute('aria-pressed', String(!!light)); said(light ? 'Light on' : 'Light off'); if (still) { strong = light; bulb.tug = 0; } run(); }

/* Picking up. */
const back = (sx, sy, z) => [ex + (sx - ex) / near(z), ey + (sy - ey) / near(z)];
function hit(sx, sy, spare) {
  const over = [...(order ?? things)].reverse(), fronts = over.filter(t => t.spec.hollow), rest = over.filter(t => !t.spec.hollow), test = (t, m) => {
    if (t.fly) return false;
    const front = Math.max(.01, t.z - t.half), [x, y] = back(sx, sy, front);
    if (!t.spec.hollow) { // Its front, and the sides that are seen behind it.
      if (inside(t.b, x, y, m + (t.spec.slide ? 8 * u : 0))) return true;
      for (let i = 1; i < 6 && !m; i++) if (inside(t.b, ...back(sx, sy, mix(front, Math.min(.985, t.z + t.half), i / 5)))) return true;
      return false;
    }
    const [cx, cy] = centre(t), c = Math.cos(-t.b.a), s = Math.sin(-t.b.a), lx = (x - cx) * c - (y - cy) * s, ly = (x - cx) * s + (y - cy) * c;
    return Math.abs(lx) < t.spec.w * u * t.k / 2 && Math.abs(ly) < t.spec.h * u * t.k / 2;
  };
  for (const m of spare ? [0, spare] : [0]) { const near1 = rest.filter(t => t.z < .385).find(t => test(t, m)) ?? fronts.filter(t => t.z < .65).find(t => test(t, m)) ?? rest.find(t => test(t, m)) ?? fronts.find(t => test(t, m)); if (near1) return near1; }
}
function overHatch(x, y) { const s = hatch.size * near(1) / 2 + 6; return Math.abs(x - px(hatch.x, 1)) < s && Math.abs(y - py(hatch.y, 1)) < s; }
function grab(t, sx, sy) {
  if (held) drop(false);
  const b = t.b, [x, y] = back(sx, sy, t.z), c = Math.cos(-b.a), s = Math.sin(-b.a), dx = clamp(x, b.l, b.r) - b.x, dy = clamp(y, b.t, b.d) - b.y;
  unhang(t); t.dz = 0;
  if (b.layer !== 1) { b.layer = 1; b.pass = new Set(sim.all.filter(o => !o.still && o !== b && o.layer === 1 && o.l < b.r && o.r > b.l && o.t < b.d && o.d > b.t)); }
  sim.wakeNear(b); b.held = true;
  held = { t, sx, sy, joint: { b, x: b.x + dx, y: b.y + dy, lx: dx * c - dy * s, ly: dx * s + dy * c, calm: .975 } };
  sim.joints.push(held.joint);
  root.classList.add('cl-holding'); view.style.cursor = 'grabbing';
}
function carry(sx, sy) {
  const [x, y] = back(clamp(sx, px(X0, NEAR), px(X1, NEAR)), clamp(sy, 4, py(F, NEAR)), held.t.z), j = held.joint;
  if (frozen) { // It goes along, but not through the walls or the floor.
    const b = held.t.b; b.x += x - j.x; b.y += y - j.y; b.vx = b.vy = b.w = 0; settle(b); b.x += Math.max(0, X0 - b.l) - Math.max(0, b.r - X1); b.y -= Math.max(0, b.d - F); settle(b); held.t.z = mix(held.t.z, NEAR, .2); }
  j.x = x; j.y = y; held.sx = sx; held.sy = sy;
  run();
}
function drop(throwIt = true) {
  if (!held) return;
  const t = held.t, b = t.b;
  const i = sim.joints.indexOf(held.joint); if (i >= 0) sim.joints.splice(i, 1);
  held = null; b.held = false; root.classList.remove('cl-holding'); view.style.cursor = '';
  const fast = Math.hypot(b.vx, b.vy), most = throwIt ? 1500 : 200; if (fast > most) { b.vx *= most / fast; b.vy *= most / fast; }
  if (t.key === 'coil' && Math.abs(b.x - hatch.coil.x) < 46 * u && Math.abs(b.t - hatch.coil.y) < 50 * u) { b.layer = 2; hang(t); }
  else {
    b.pass ??= new Set();
    for (const o of Object.values(boards)) { const s = o.body; if (b.l > s.r || b.r < s.l || b.t > s.d || b.d < s.t) continue; if (b.y < s.t && b.d - s.t < Math.min(44 * u, (b.d - b.t) * .4)) continue; b.pass.add(s); }
  }
  sim.wake(b);
  if (still) rest();
  run();
}

/* Sound: only after a click, and quiet. */
function wake() {
  if (!audio) { const A = window.AudioContext ?? window.webkitAudioContext; if (!A) return; try { audio = new A(); } catch { return; } out = audio.createGain(); out.gain.value = .5; out.connect(audio.destination); }
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}
function tone(freq, loud, long, type = 'sine', to = freq) {
  if (!audio || !seen || frozen) return;
  const t = audio.currentTime, o = audio.createOscillator(), v = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + long);
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(loud, t + .004); v.gain.exponentialRampToValueAtTime(.0001, t + long);
  o.connect(v).connect(out); o.start(t); o.stop(t + long + .02);
}
const pitchOf = t => 261.6 * 2 ** (TITLE.ring[clamp(Math.round((128 - t.spec.h) / 11), 0, 5)] / 12);
function note(t, f = pitchOf(t)) { tone(f, .16, .9); tone(f * 2.76, .05, .35); }
const click = k => tone(900 * k, .07, .045, 'triangle', 420 * k);
const tick2 = v => tone(1500, .03 * Math.min(1, Math.abs(v)), .03, 'triangle', 900);
function boom() { tone(120, .5, .32, 'sine', 42); }
function blips() { [0, .12, .24, .4].forEach((d, i) => later(d * 1000, () => tone([520, 660, 590, 780][i], .06, .1, 'triangle'))); }
function knock(t, loud) {
  const now = performance.now(); if (!audio || now - lastThud < 35) return; lastThud = now;
  const kind = t.spec.note;
  if (kind === 'bar') return note(t, t.spec.tap === 'ring' ? pitchOf(t) : t.spec.pitch);
  const f = { card: 120, stone: 210, block: 165 }[kind] ?? 150;
  tone(f * (1 + Math.random() * .2), .34 * loud, .11, 'sine', f * .55); tone(f * 4.3, .07 * loud, .035, 'triangle', f * 2);
}

/* Words. */
function say(text) { if (root && $('say').textContent !== text) $('say').textContent = text; }
function said(text) { say(text); clearTimeout(hint); timers.delete(hint); if (text) { hint = setTimeout(() => { if (root && !frozen && $('say').textContent === text) say(''); }, 2600); timers.add(hint); } }
function place() { // The string can be pressed wherever it swings to.
  const [x0, y0, x1, y1] = cordEnds(), c = $('cord').style, w = 46, h = Math.round(y1 - y0 + 26);
  c.width = w + 'px'; c.height = h + 'px'; c.transform = `translate(${Math.round((x0 + x1) / 2 - w / 2)}px,${Math.round(y0 - 4)}px)`;
  const s = hatch.size * near(1), q = $('hatch').style; q.width = q.height = s + 'px'; q.transform = `translate(${px(hatch.x, 1) - s / 2}px,${py(hatch.y, 1) - s / 2}px)`;
}

function build(opening) {
  measure(); held = null; chosen = null; frozen = false; tune = null; video = 0; rocker = null; clock = 0; left = 0; order = null; strong = light ? 1 : 0;
  root.classList.remove('cl-holding'); view.style.cursor = ''; $('hatch').setAttribute('aria-expanded', 'false'); if (!opening) say(cover?.up ? 'Open the door' : '');
  if (audio) out.gain.setTargetAtTime(.5, audio.currentTime, .02);
  furnish(); paintRoom(); if (!glow) paintLight();
  const fresh = plan.live.map(([key, at, t, deg, up, row, go]) => { const one = put([key, at, t, deg, up, row]); one.b.vx = go.vx * u; one.b.vy = go.vy * u; one.b.w = go.w; return one; });
  for (const t of things) t.z = depth(t);
  if (opening && !still) { edge.at = 6.2; rocker = fresh[0]; rocker.b.lively = 1.4; bulb.a = .5; bulb.v = -.4; bulb.pull = .1; bulb.pv = 2; } else { // It has all happened already.
    const b = edge.t.b; for (let i = 0; i < 240; i++) { if (b.y < edge.y + 30 * u) { sim.wake(b); b.vx = edge.way * 70 * u; b.w = b.vx / (edge.t.spec.w / 2 * u); } else b.vx = clamp(b.vx, -48 * u, 48 * u); sim.step(); }
    rest();
  }
}

export function open(element, mend) {
  if (root) close();
  clearTimeout(idle);
  host = element; mendIt = mend; life = new AbortController(); timers = new Set(); still = calm.matches; frame = 0; seen = true; lastThud = 0; light = 1; hint = 0;
  root = document.createElement('div');
  root.className = 'cl-stage';
  root.innerHTML = `
    <div class="cl-scene"><canvas class="cl-view" tabindex="0" role="application" aria-label="Storage closet. Left and right arrows choose a thing, Enter picks it up, arrows move it, Enter lets go, Space uses it."></canvas>
    <button class="cl-cord" type="button" aria-label="Light" aria-pressed="true"></button>
    <button class="cl-hatch" type="button" aria-label="Small door" aria-expanded="false"></button></div>
    <div class="cl-foot"><p class="cl-say" role="status"></p><button class="cl-mend" type="button">Put the page back together</button></div>`;
  host.append(root);
  view = $('view');
  build(true); draw(); place();
  // The closet is behind a wall, until someone tries the door.
  covered = true; $('scene').inert = true; say('Open the door'); fetchVoices();
  cover = putUp(root, {
    later, still, say,
    sound: {
      wake, rattle: () => { for (const d of [0, .07, .15]) later(d * 1000, () => { tone(310, .05, .05, 'triangle', 150); tone(1250, .02, .03, 'triangle', 700); }); },
      creak: (k = 1) => tone(180 * k, .035, .55, 'sawtooth', 92 * k), squeak: () => tone(620, .025, .42, 'triangle', 860),
      slam: k => { tone(74, .55 * k, .5, 'sine', 30); tone(150, .14 * k, .14, 'triangle', 50); }
    },
    onFall() { covered = false; run(); },
    onLand(k) { // Everything inside jumps.
      hop(k);
      fault = { at: 0, list: (k === 1 ? CRASH : DIPS[1]).map(d => [...d]) }; run();
    },
    onGone() { $('scene').inert = false; say('Pick something up'); if (document.activeElement === document.body && keys) view.focus({ preventScroll: true }); run(); }
  });
  cover.paint({ W, F, tall: plan === TALL });
  const on = (target, type, go, options) => target.addEventListener(type, go, { signal: life.signal, ...options });
  const at = event => { const box = view.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
  on($('mend'), 'click', () => mendIt());
  on($('cord'), 'click', pullCord);
  on($('hatch'), 'click', openHatch);
  let finger = null;
  const wire = (x, y) => { let best = 15, i = -1; rope.nodes.forEach((n, k) => { if (!k) return; const d = Math.hypot(px(n.x, .23) - x, py(n.y, .23) - y); if (d < best) { best = d; i = k; } }); return i; };
  const what = (x, y, touch) => y > F || x < X0 || x > X1 ? null : hit(x, y, 0) ?? (wire(x, y) > 0 ? { wire: wire(x, y) } : hit(x, y, touch ? 9 : 4)) ?? (overHatch(x, y) ? { door: true } : null);
  // On touch the page scrolls, unless the finger is on something.
  on(view, 'touchstart', event => { const f = event.touches[0], box = view.getBoundingClientRect(); if (event.touches.length === 1 && what(f.clientX - box.left, f.clientY - box.top, true)) event.preventDefault(); }, { passive: false });
  on(view, 'pointerdown', event => {
    if (finger || event.button) return;
    const [x, y] = at(event), found = what(x, y, event.pointerType === 'touch');
    if (!found) return;
    if (held) drop(false); // What the keyboard was holding.
    wake(); keys = false;
    finger = { id: event.pointerId, x, y, when: performance.now(), found, moved: false };
    try { view.setPointerCapture(event.pointerId); } catch {}
    if (found.wire) { const n = rope.nodes[found.wire]; rope.hold = { i: found.wire, x: n.x, y: n.y }; rope.quiet = 0; run(); } else if (!found.door) chosen = found;
  });
  on(view, 'pointermove', event => {
    const [x, y] = at(event);
    if (!finger) { if (event.pointerType === 'mouse') { const w = what(x, y); view.style.cursor = w ? w.door ? 'pointer' : 'grab' : ''; } return; }
    if (event.pointerId !== finger.id) return;
    if (!finger.moved && Math.hypot(x - finger.x, y - finger.y) > (event.pointerType === 'mouse' ? 4 : 8)) { finger.moved = true; if (finger.found.b && !finger.found.fly) { grab(finger.found, finger.x, finger.y); if ($('say').textContent === 'Pick something up') say(''); } }
    if (held) carry(x, y); else if (rope.hold && !frozen) { [rope.hold.x, rope.hold.y] = back(x, clamp(y, 0, py(F, .23)), .23); run(); }
  });
  const up = event => {
    if (!finger || event.pointerId !== finger.id) return;
    const { found, moved } = finger; finger = null;
    rope.hold = null;
    if (held) drop(event.type === 'pointerup');
    else if (event.type === 'pointerup' && !moved) { if (found.door) openHatch(); else if (found.b) { if ($('say').textContent === 'Pick something up') say(''); use(found); } }
    if (still) rest();
    run();
  };
  on(view, 'pointerup', up); on(view, 'pointercancel', up);
  on(view, 'focus', () => { if (!chosen && view.matches(':focus-visible')) chosen = things.find(t => t.key === 'pause'); keys = view.matches(':focus-visible'); run(); });
  on(view, 'blur', () => { if (held) drop(false); run(); });
  on(view, 'keydown', event => {
    const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    const name = t => t.spec.name;
    keys = true;
    if (go) {
      event.preventDefault();
      if (held) { carry(held.sx + go[0] * 26, held.sy + go[1] * 26); return; }
      const from = chosen ? [chosen.b.x, chosen.b.y] : [ex, ey];
      let best, low = Infinity;
      for (const t of things) { if (t === chosen || t.fly) continue; const dx = t.b.x - from[0], dy = t.b.y - from[1], along = dx * go[0] + dy * go[1], off = Math.abs(dx * go[1]) + Math.abs(dy * go[0]); if (along < 6) continue; const d = along + off * 2.2; if (d < low) { low = d; best = t; } }
      if (best) { chosen = best; say(name(best)); }
      run();
    } else if (event.key === 'Enter' && chosen) {
      event.preventDefault(); wake();
      if (held) { drop(false); say(`${name(chosen)} let go`); } else if (!chosen.fly) { const k = chosen.z; grab(chosen, px(chosen.b.x, k), py(chosen.b.y - (chosen.b.d - chosen.b.t) * .3, k)); carry(held.sx, held.sy - 30 * u); say(`Holding: ${name(chosen)}`); }
    } else if (event.key === ' ' && chosen && !held && !chosen.fly) { event.preventDefault(); use(chosen); }
    else if (event.key === 'Escape' && held) { drop(false); say(''); }
  });
  // Whoever uses the keyboard keeps their place when the door they pressed is gone.
  on(root, 'keydown', () => { keys = true; }, { capture: true }); on(root, 'pointerdown', () => { keys = false; }, { capture: true });
  let inView = true;
  const watch = () => {
    const now = inView && !document.hidden;
    if (now === seen) return;
    seen = now; guest?.hold(!seen);
    if (!seen) { cancelAnimationFrame(frame); frame = 0; if (held) drop(false); finger = null; rope.hold = null; audio?.suspend().catch(() => {}); } else { if (audio) audio.resume().catch(() => {}); run(); }
  };
  on(document, 'visibilitychange', watch);
  const eyes = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; watch(); });
  eyes.observe(root);
  let sizing = 0;
  const size = new ResizeObserver(() => {
    if (!root || (root.clientWidth === W && root.clientHeight === H)) return;
    clearTimeout(sizing); timers.delete(sizing);
    sizing = later(150, () => { if (root.clientWidth === W && root.clientHeight === H) return; finger = null; refit(); draw(); place(); if (cover.up) cover.paint({ W, F, tall: plan === TALL }); guest?.resize(); run(); });
  });
  fault = { at: 0, list: still ? [] : DIPS[1].map(d => [...d]) }; if (!still) failing();
  size.observe(root);
  life.signal.addEventListener('abort', () => { eyes.disconnect(); size.disconnect(); });
  run();
}
export function close() {
  if (!root) return;
  guest?.stop(); guest = null;
  life.abort(); cancelAnimationFrame(frame); frame = 0;
  for (const id of timers) clearTimeout(id);
  audio?.close().catch(() => {}); audio = out = null;
  for (const s of shapes.values()) for (const one of [s, s.backing, s.facing]) one?.cache.clear();
  root.remove(); host.textContent = '';
  covered = false; cover = null;
  root = view = g = host = set = rim = door = sim = things = boards = rope = held = chosen = order = tune = null;
}
