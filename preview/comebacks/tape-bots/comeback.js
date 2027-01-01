// Tape bots that pull the floor shut.
//
// The pieces come up but hold on to nothing. Small machines drive tape from piece
// to piece, lock their wheels and reel it in, and that drags the floor shut. The
// last piece will not come, until it does, and throws the bot that was pulling.
//
// Everything runs on one clock. The pieces follow a front that runs outwards from
// the middle: inside it they are home, outside it they still keep their gaps, so
// they can never run into each other and always end exactly at rest. Springs are
// only used for small things on top: a dip, a knock, a bot that skids.

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// When things happen, in seconds. What follows the slam is planned when it happens,
// because a visitor can set it off early.
const RISE = .8, ARRIVE = .72, LAY = 1.3, LOCK = 3.06, PULL = 3.22, CLOSED = 4.42, SLAM = 5;
const SPREAD = .2, SUNKEN = .03;
// The bot, drawn at a size of about 46 by 34.
const REAR = 23, REEL = 12.5, CORE = 5.5;
// How fast a knock runs through the floor.
const WAVE = 1250;

function randomizer(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Geometry ---------- */

function centroid(points) {
  let area = 0, x = 0, y = 0;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length], cross = a[0] * b[1] - b[0] * a[1];
    area += cross; x += (a[0] + b[0]) * cross; y += (a[1] + b[1]) * cross;
  });
  return { x: x / (3 * area), y: y / (3 * area) };
}
function within(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
// Fewer corners, for everything that is not seen up close.
function thin(points, step) {
  const kept = [points[0]];
  for (const p of points) if (Math.hypot(p[0] - kept.at(-1)[0], p[1] - kept.at(-1)[1]) > step) kept.push(p);
  return kept;
}
const lengthOf = points => points.reduce((sum, p, i) => sum + (i ? gap(points[i - 1], p) : 0), 0);

function hermite(a, b, ax, ay, bx, by, t) {
  const t2 = t * t, t3 = t2 * t, h1 = 2 * t3 - 3 * t2 + 1, h2 = t3 - 2 * t2 + t, h3 = -2 * t3 + 3 * t2, h4 = t3 - t2;
  return { x: h1 * a.x + h2 * ax + h3 * b.x + h4 * bx, y: h1 * a.y + h2 * ay + h3 * b.y + h4 * by };
}
// A smooth line through all the points, as { x, y, s, node }: `s` is how far along
// it is, and `node` counts the points, with fractions in between.
function throughAll(points, step) {
  const out = [];
  let s = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i], p2 = points[i + 1], far = gap(p1, p2) || 1;
    const p0 = points[i - 1] ?? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y }, p3 = points[i + 2] ?? { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
    const way = (a, b) => { const d = gap(a, b) || 1; return [(b.x - a.x) / d * far * .8, (b.y - a.y) / d * far * .8]; };
    const [ax, ay] = way(p0, p2), [bx, by] = way(p1, p3), count = Math.max(4, Math.round(far / step));
    for (let k = i ? 1 : 0; k <= count; k++) {
      const point = { ...hermite(p1, p2, ax, ay, bx, by, k / count), node: i + k / count };
      if (out.length) s += gap(out.at(-1), point);
      point.s = s;
      out.push(point);
    }
  }
  return out;
}

// Who drives where: short routes without sharp bends that start near the rim and are
// about equally long. Swapping stops around at random finds good ones in a few ms.
function planRoutes(nodes, count, rim, crowd, inTheWay, unit, budget, random) {
  const cost = path => {
    if (!path.length) return 600 * unit;
    let long = rim(path[0]), bends = 0;
    const ends = crowd(path.at(-1)) + crowd(path[0]) + inTheWay(path.at(-1));
    for (let i = 1; i < path.length; i++) {
      long += gap(path[i - 1], path[i]);
      if (i < 2) continue;
      const a = Math.atan2(path[i - 1].y - path[i - 2].y, path[i - 1].x - path[i - 2].x), b = Math.atan2(path[i].y - path[i - 1].y, path[i].x - path[i - 1].x);
      bends += (1 - Math.cos(a - b)) ** 2;
    }
    return long + ends + 300 * unit * bends + Math.max(0, long - budget) ** 2 / (60 * unit) + 1.3 * Math.max(0, .55 * budget - long) + (path.length < 2 ? 400 * unit : 0);
  };
  // What fits on nobody's route is left out, at a price: its neighbours drag it along.
  const routes = Array.from({ length: count + 1 }, () => []);
  nodes.forEach((node, i) => routes[i % count].push(node));
  const price = (path, i) => (i === count ? path.length * 480 * unit : cost(path));
  const costs = routes.map(price);
  for (let n = 0, all = 14000; n < all; n++) {
    const heat = 90 * unit * (1 - n / all) ** 2 + .01;
    const a = Math.floor(random() * (count + 1)), b = Math.floor(random() * (count + 1));
    if (!routes[a].length) continue;
    const from = [...routes[a]], to = a === b ? from : [...routes[b]], i = Math.floor(random() * from.length);
    if (a === b && random() < .5) {
      const j = Math.floor(random() * from.length), [lo, hi] = i < j ? [i, j] : [j, i];
      from.splice(lo, hi - lo + 1, ...from.slice(lo, hi + 1).reverse());
    } else {
      const [node] = from.splice(i, 1);
      to.splice(Math.floor(random() * (to.length + 1)), 0, node);
    }
    const ca = price(from, a), cb = a === b ? 0 : price(to, b), change = ca + cb - costs[a] - (a === b ? 0 : costs[b]);
    if (change > 0 && random() > Math.exp(-change / heat)) continue;
    routes[a] = from; costs[a] = ca;
    if (a !== b) { routes[b] = to; costs[b] = cb; }
  }
  return routes.slice(0, count).filter(path => path.length > 1);
}

/* ---------- Drawing ---------- */

// Light comes from the upper left, for everything.
const LIGHT = { x: -.5, y: -.866 };

function softShadow() {
  const sprite = document.createElement('canvas');
  sprite.width = 136; sprite.height = 108;
  const pen = sprite.getContext('2d');
  // Many faint boxes of different sizes: soft edges without a blur filter.
  for (let i = 0; i < 16; i++) {
    const grow = 14 - i * 1.75;
    pen.fillStyle = 'rgb(3 12 48 / 7%)';
    pen.beginPath();
    pen.roundRect(24 - grow, 24 - grow, 88 + 2 * grow, 60 + 2 * grow, Math.max(5, 15 + grow));
    pen.fill();
  }
  return sprite;
}
function box(pen, x, y, w, h, r, fill) {
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
  pen.fillStyle = fill;
  pen.fill();
}
// A gradient along the light, whichever way the bot is turned.
function lit(pen, turn, reach, stops) {
  const x = LIGHT.x * Math.cos(turn) + LIGHT.y * Math.sin(turn), y = -LIGHT.x * Math.sin(turn) + LIGHT.y * Math.cos(turn);
  const fill = pen.createLinearGradient(x * reach, y * reach, -x * reach, -y * reach);
  stops.forEach((color, i) => fill.addColorStop(i / (stops.length - 1), color));
  return fill;
}
function drawWheels(pen, bot, dark) {
  for (const [x, y] of [[13.2, -13.6], [13.2, 13.6], [-12.6, -13.6], [-12.6, 13.6]]) {
    pen.save();
    pen.translate(x, y);
    const side = Math.sign(y) * Math.sign(x);
    pen.rotate((x > 0 ? bot.steer : -bot.steer * .25) * (1 - bot.lock) + bot.lock * side * Math.PI / 2);
    box(pen, -6, -3.5, 12, 7, 2.6, '#101d47');
    pen.strokeStyle = dark ? '#7f9be6' : '#2c418a';
    pen.lineWidth = .9;
    pen.stroke();
    // Grooves in the tyre, so that it can be seen to turn.
    pen.beginPath();
    for (let k = 0; k < 3; k++) {
      const at = (((bot.roll + k * 4) % 12) + 12) % 12 - 6;
      if (Math.abs(at) < 5) { pen.moveTo(at, -2.3); pen.lineTo(at, 2.3); }
    }
    pen.strokeStyle = '#5a74c4';
    pen.lineWidth = 1.1;
    pen.stroke();
    pen.restore();
  }
}
function drawTop(pen, bot, dark) {
  drawWheels(pen, bot, dark);
  pen.translate(bot.sway, bot.lean);
  // The bar behind the reel that cuts the tape.
  box(pen, -24 - bot.cut, -13.5, 3.6, 27, 1.3, '#8e9dbd');
  box(pen, -23.4 - bot.cut, -12.8, 1.1, 25.6, .5, '#dbe3f2');
  box(pen, -20.5, -13, 41, 26, 9, lit(pen, bot.h, 22, ['#ffffff', '#ffffff', '#eaf0fb', '#bccbe8']));
  pen.strokeStyle = dark ? '#dfe8ff99' : '#8298c8cc';
  pen.lineWidth = .8;
  pen.stroke();
  // A glossy streak along the nose.
  pen.strokeStyle = '#ffffff';
  pen.lineWidth = 1.5;
  pen.lineCap = 'round';
  pen.beginPath();
  pen.moveTo(17.3, -6); pen.lineTo(17.3, 6);
  pen.stroke();
  // The cradle, and the reel lying across it.
  box(pen, -13.6, -13.6, 27.2, 27.2, 4.5, '#16275e');
  const r = bot.reel, across = Math.cos(bot.h) * LIGHT.x + Math.sin(bot.h) * LIGHT.y;
  const round = pen.createLinearGradient(-r, 0, r, 0), shine = clamp(.5 + across * .36, .12, .88);
  round.addColorStop(0, '#0530b4');
  round.addColorStop(Math.max(.02, shine - .2), '#0a4bfa');
  round.addColorStop(shine, '#6fb0ff');
  round.addColorStop(Math.min(.98, shine + .2), '#0a4bfa');
  round.addColorStop(1, '#0530b4');
  box(pen, -r, -11.4, 2 * r, 22.8, 1.5, round);
  const up = Math.cos(bot.spin);
  if (up > .08) {
    const at = Math.sin(bot.spin) * r, wide = 3.8 * up;
    box(pen, at - wide / 2, -11.4, wide, 22.8, .6, '#dcebff');
  }
  for (const y of [-14, 11.4]) box(pen, -12.8, y, 25.6, 2.6, 1.3, lit(pen, bot.h, 15, ['#4d93ff', '#0a45f5', '#0634bd']));
}
function drawBelly(pen, bot, dark) {
  box(pen, -23.8, -13.5, 3.6, 27, 1.3, '#8e9dbd');
  box(pen, -20.5, -13, 41, 26, 9, lit(pen, bot.h, 22, ['#dbe4f4', '#b4c3e0', '#8295c0']));
  pen.strokeStyle = '#5f76ab';
  pen.lineWidth = .8;
  pen.stroke();
  // Axles and the frame they are fixed to.
  box(pen, -15, -5, 30, 10, 3, '#6f83b3');
  for (const x of [13.2, -12.6]) box(pen, x - 1.7, -14, 3.4, 28, 1.5, '#42568f');
  box(pen, -7.5, -7.5, 15, 15, 3, lit(pen, bot.h, 10, ['#b3c3e2', '#7c90bf']));
  drawWheels(pen, bot, dark);
}
function drawBot(pen, bot, scale, shadow, dark) {
  const high = bot.z;
  // Its shadow drifts off and softens as it leaves the floor.
  pen.save();
  pen.translate(bot.x - LIGHT.x * (3.4 * scale + high * .75), bot.y - LIGHT.y * (3.6 * scale + high * .75));
  pen.rotate(bot.h);
  const wide = Math.abs(Math.cos(bot.pitch)) * .75 + .25, tall = Math.abs(Math.cos(bot.tip)) * .7 + .3;
  const size = scale * .5 * (1 + high / 260);
  pen.globalAlpha = (dark ? 1 : .8) * clamp(1 - high / 230, .35, 1);
  pen.drawImage(shadow, -68 * size * wide, -54 * size * tall, 136 * size * wide, 108 * size * tall);
  pen.restore();

  pen.save();
  pen.translate(bot.x, bot.y);
  pen.rotate(bot.h);
  const near = scale * (1 + high / 230);
  pen.scale(near, near);
  // Its front wheels hang over an edge: seen from above it gets a little shorter.
  if (bot.nose > .02) { pen.translate(-12, 0); pen.scale(1 - .2 * bot.nose, 1 - .05 * bot.nose); pen.translate(12, 0); }
  // Turning over: the side comes into view while the top or the belly narrows.
  const cp = Math.cos(bot.pitch), sp = Math.sin(bot.pitch), ct = Math.cos(bot.tip), st = Math.sin(bot.tip), thick = 9;
  if (Math.abs(sp) > .04 || Math.abs(st) > .04) {
    const w = 20.5 * Math.abs(cp) + thick * Math.abs(sp), h = 13 * Math.abs(ct) + thick * Math.abs(st);
    box(pen, -w, -h, 2 * w, 2 * h, Math.min(9, w, h), lit(pen, bot.h, 20, ['#dfe8f8', '#aebfe0', '#8093c0']));
    pen.translate(thick * sp * .8, thick * st * .8);
    pen.scale(Math.max(.05, Math.abs(cp)), Math.max(.05, Math.abs(ct)));
  }
  if (cp * ct >= 0) drawTop(pen, bot, dark); else drawBelly(pen, bot, dark);
  if (bot.nose > .02) {
    const dim = pen.createLinearGradient(0, 0, 21, 0);
    dim.addColorStop(0, 'rgb(6 20 84 / 0%)');
    dim.addColorStop(1, `rgb(6 20 84 / ${(50 * clamp(bot.nose)).toFixed(0)}%)`);
    box(pen, 0, -13, 20.5, 26, [0, 9, 9, 0], dim);
  }
  pen.restore();
}

// A strip of tape along a line of points, torn at its beginning. Matte and a little
// see-through, like the strips that stay.
function drawTape(pen, points, wide, color, shade, lift = 0) {
  if (points.length < 2) return;
  const left = [], right = [];
  let px = 0, py = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], d = gap(a, b);
    if (d > .01) { px = -(b.y - a.y) / d * wide / 2; py = (b.x - a.x) / d * wide / 2; }
    left.push([points[i].x + px, points[i].y + py]);
    right.push([points[i].x - px, points[i].y - py]);
  }
  const outline = new Path2D();
  left.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
  for (let i = right.length - 1; i >= 0; i--) outline.lineTo(...right[i]);
  const ux = points[0].x - points[1].x, uy = points[0].y - points[1].y, d = Math.hypot(ux, uy) || 1;
  for (let k = 1; k < 7; k++) {
    const out = (k % 2 ? 2.6 : .4) * wide / 27;
    outline.lineTo(lerp(right[0][0], left[0][0], k / 7) + ux / d * out, lerp(right[0][1], left[0][1], k / 7) + uy / d * out);
  }
  outline.closePath();
  const drop = 1.2 + lift;
  pen.save();
  pen.translate(-LIGHT.x * drop, -LIGHT.y * drop);
  pen.fillStyle = `rgb(3 14 58 / ${shade * 100}%)`;
  pen.fill(outline);
  pen.restore();
  pen.fillStyle = `rgb(${color} / 66%)`;
  pen.fill(outline);
  pen.beginPath();
  for (const side of [left, right]) side.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.strokeStyle = `rgb(${color} / 55%)`;
  pen.lineWidth = 1.6;
  pen.stroke();
}

/* ---------- The show ---------- */

export function play(stage) {
  if (stage.reduced) return undefined;
  const { section, layer, under, pieces, tape, signal, unit, width, height, shake, dust } = stage;
  const view = stage.view, random = randomizer(21), phone = width < 680, pace = unit ** .5;
  const middle = { x: view.left + view.width / 2, y: view.top + view.height / 2 };
  const inView = (p, room = 0) => p.x > view.left + room && p.x < view.right - room && p.y > view.top + room && p.y < view.bottom - room;
  let seen = view;

  /* The pieces */
  const slabs = pieces.map(piece => {
    const [dx, dy, size, turn] = piece.sunk.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number);
    const rough = thin(piece.outline, 7 * unit), shape = new Path2D();
    rough.forEach(([x, y], i) => (i ? shape.lineTo(x - piece.x, y - piece.y) : shape.moveTo(x - piece.x, y - piece.y)));
    shape.closePath();
    return {
      piece, rough, shape, centre: centroid(piece.outline), x: piece.x, y: piece.y, far: Math.max(gap(piece, middle), 70 * unit), sunk: { dx, dy, size, turn },
      // Where it hangs at first, away from its place.
      open: { x: (piece.x - middle.x) * SPREAD + (random() - .5) * 7 * unit, y: (piece.y - middle.y) * SPREAD + (random() - .5) * 7 * unit, turn: (random() - .5) * 3 },
      late: .12 * random(), beat: 1.5 + random(), phase: TAU * random(), stuck: false, home: false,
      // Where it is now, and how much of its way it still has to go.
      dx: 0, dy: 0, turn: 0, size: 1, rest: 1, seen: 0, shown: '',
      dip: 0, dipping: 0, tx: 0, ty: 0, vx: 0, vy: 0, jolt: -9, jx: 0, jy: 0
    };
  });
  const span = ({ piece: { box: size } }) => Math.hypot(size.width, size.height) / 2;
  for (const slab of slabs) slab.near = slabs.filter(other => other !== slab && gap(other, slab) < span(other) + span(slab));
  const hung = (slab, p) => ({ x: slab.x + (p.x - slab.x) * (1 - SUNKEN) + slab.open.x, y: slab.y + (p.y - slab.y) * (1 - SUNKEN) + slab.open.y });
  const unhung = (slab, p) => ({ x: slab.x + (p.x - slab.x - slab.open.x) / (1 - SUNKEN), y: slab.y + (p.y - slab.y - slab.open.y) / (1 - SUNKEN) });
  const nowAt = (slab, p) => {
    const a = slab.turn * Math.PI / 180, x = (p.x - slab.x) * slab.size, y = (p.y - slab.y) * slab.size;
    return { x: slab.x + slab.dx + x * Math.cos(a) - y * Math.sin(a), y: slab.y + slab.dy + x * Math.sin(a) + y * Math.cos(a) };
  };
  const hungUnder = p => slabs.find(slab => { const at = unhung(slab, p); return within(slab.rough, at.x, at.y); });

  /* The popup that sits crooked, and the line along which a bot will be thrown at it */
  const popups = [...section.querySelectorAll('.slab > .wrap .shot')].map(element => {
    const a = element.getBoundingClientRect(), b = section.getBoundingClientRect(), left = a.left - b.left, top = a.top - b.top;
    return { left, top, width: a.width, height: a.height, bottom: top + a.height, x: left + a.width / 2, y: top + a.height / 2 };
  });
  // Each piece holds a copy of the whole page, and every picture in it would get a
  // layer of its own. Only what can be seen in a piece is kept, in one layer.
  const meets = (size, popup, room = 30) => size.left < popup.left + popup.width + room && size.left + size.width > popup.left - room && size.top < popup.bottom + room && size.top + size.height > popup.top - room;
  for (const { piece } of slabs) {
    for (const copy of piece.element.querySelectorAll('h2, .shot')) copy.style.willChange = 'auto';
    piece.element.querySelectorAll('.steps .shot').forEach((copy, i) => { if (!meets(piece.box, popups[i])) copy.style.visibility = 'hidden'; });
  }
  function aim() {
    const i = phone ? 0 : 1, popup = popups[i], next = popups[1], y = view.top + view.height * .42;
    if (popup && popup.top > view.top + 150 * unit && popup.top < view.bottom - 60 * unit) {
      return { i, x: popup.left + popup.width * (phone ? .74 : .85), y: popup.top, nx: 0, ny: -1 };
    }
    if (next && next.left > view.left + 200 && next.left < view.right - 20 && y > next.top && y < next.bottom) return { i: 1, x: next.left, y, nx: -1, ny: 0 };
    return { i: -1, x: view.left + view.width * .7, y: view.top + view.height * .55, nx: 0, ny: 0 };
  }
  const goal = aim(), target = popups[goal.i];
  const unitOf = v => { const d = Math.hypot(v.x, v.y) || 1; return { x: v.x / d, y: v.y / d }; };

  // The piece that will not come: the one furthest up and to the left.
  let pull = unitOf({ x: view.left - goal.x, y: view.top - goal.y });
  const along = p => p.x * pull.x + p.y * pull.y;
  const corner = slabs.filter(slab => inView(slab.centre, 14 * unit)).sort((a, b) => along(b.centre) - along(a.centre))[0];
  // Too little of it on screen for a show.
  if (view.width < 300 || view.height < 340 || !corner) return plainly();
  // It is held by a spot on the near side of its middle.
  const grip = { x: lerp(corner.centre.x, goal.x, .03), y: lerp(corner.centre.y, goal.y, .03) };
  pull = unitOf({ x: grip.x - goal.x, y: grip.y - goal.y });
  // Whatever lies beyond it is stuck behind it.
  const limit = along(corner.centre) - .5;
  for (const slab of slabs) slab.stuck = along(slab.centre) >= limit;
  const jam = (phone ? 30 : 58) * pace;
  const farthest = Math.max(...slabs.filter(slab => !slab.stuck).map(slab => slab.far)) + 1;

  // Where the bot that pulls it stands.
  const post = { ...grip };
  for (let n = 0; n < 400 && within(corner.rough, post.x, post.y); n++) { post.x -= pull.x * 2; post.y -= pull.y * 2; }
  post.x -= pull.x * 74 * unit; post.y -= pull.y * 74 * unit;
  const throwWay = Math.atan2(-pull.y, -pull.x);

  // The knock will turn the popup straight, so it starts crooked the other way.
  const crooked = target && {
    turn: -Math.sign((goal.x - target.x) * -pull.y - (goal.y - target.y) * -pull.x || 1) * 3.4,
    copies: slabs.filter(({ piece }) => meets(piece.box, target)).map(({ piece }) => piece.element.querySelectorAll('.steps .shot')[goal.i])
  };
  const tilt = angle => { for (const copy of crooked?.copies ?? []) copy.style.rotate = angle ? `${angle.toFixed(3)}deg` : ''; };
  tilt(crooked?.turn);

  const [below, above] = [under, layer].map((place, i) => {
    const canvas = document.createElement('canvas');
    canvas.className = 'tape-bots-canvas';
    const ratio = Math.min(i ? 2 : 1.5, devicePixelRatio || 1, Math.sqrt(9e6 / (width * height)));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    place.append(canvas);
    const pen = canvas.getContext('2d');
    return { canvas, pen, ratio, clear() { pen.setTransform(ratio, 0, 0, ratio, 0, 0); pen.clearRect(0, 0, width, height); } };
  });
  const shadow = softShadow();

  /* The bots */
  const wide = tape[0]?.wide ?? 27 * unit;
  function makeBot(stops, start, time) {
    const points = throughAll(stops.map(stop => stop.at), 6 * unit), total = points.at(-1).s;
    // Slower on a piece, faster across a gap, with a run-up and a stop.
    let before = null, pause = 1 + Math.floor(random() * 3), sum = 0;
    for (const point of points) {
      point.on = hungUnder(point) ?? null;
      let cost = (point.on ? 1 : .5) + 1.5 * Math.exp(-point.s / (22 * unit)) + 2 * Math.exp(-(total - point.s) / (20 * unit));
      // Once on the way it has to think about it, right at the edge.
      if (!point.on && before && !--pause) cost += 7;
      before = point.on;
      point.t = sum;
      sum += cost;
    }
    const all = points.at(-1).t;
    for (const point of points) point.t /= all;
    // Each gap is one hop.
    for (let i = 0; i < points.length; i++) {
      if (points[i].on) continue;
      let j = i;
      while (j < points.length - 1 && !points[j].on) j++;
      const from = Math.max(0, i - 2), to = Math.min(points.length - 1, j + 2);
      for (let k = from; k <= to; k++) points[k].hop = { from: points[from].s, long: points[to].s - points[from].s };
      i = j;
    }
    return {
      points, total, stops, start, time, drawn: 0, step: 0,
      firstWay: Math.atan2(points[2].y - points[0].y, points[2].x - points[0].x), lastWay: Math.atan2(points.at(-1).y - points.at(-3).y, points.at(-1).x - points.at(-3).x),
      // What it does, one leg after the other.
      legs: [], until: 0, now: null, wind: null, leaves: 0,
      x: -999, y: -999, h: 0, z: 0, pitch: 0, tip: 0, nose: 0, px: null, py: 0, ph: 0, on: null, cx: 0, cy: 0,
      steer: 0, roll: 0, whirr: 420, lock: 0, speed: 0, sway: 0, swing: 0, lean: 0, cut: 0,
      // Pushed off its line by a knock.
      kx: 0, ky: 0, kz: 0, kh: 0, kvx: 0, kvy: 0, kvz: 0, kvh: 0,
      spin: random() * 2, reel: REEL, most: 260 * unit, all: null, laid: 0, paying: 0, jobs: 0, tension: 0
    };
  }
  const nodes = slabs.filter(slab => !slab.stuck).map(slab => {
    // A spot well on the part of it that can be seen.
    const middleOf = hung(slab, slab.centre), room = 34 * unit;
    const at = { x: clamp(middleOf.x, view.left + room, view.right - room), y: clamp(middleOf.y, view.top + room, view.bottom - room) }, spot = unhung(slab, at);
    const clear = [[0, 0], [20, 0], [-20, 0], [0, 20], [0, -20]].every(([x, y]) => within(slab.rough, spot.x + x * unit, spot.y + y * unit));
    return clear && { slab, spot, at, x: at.x, y: at.y };
  }).filter(Boolean);
  const rim = p => Math.min(p.x - view.left, view.right - p.x, p.y - view.top, view.bottom - p.y);
  // Nobody starts or stops right next to the one that will be thrown.
  const postSlab = slabs.find(slab => within(slab.rough, post.x, post.y)) ?? slabs[0], postAt = hung(postSlab, post);
  const crowd = p => 3 * Math.max(0, 210 * unit - gap(p, postAt));
  // Nor stops where that one will come sliding by.
  const inTheWay = ({ spot }) => {
    const x = goal.x - post.x, y = goal.y - post.y, k = clamp(((spot.x - post.x) * x + (spot.y - post.y) * y) / (x * x + y * y || 1));
    return 9 * Math.max(0, 62 * unit - Math.hypot(spot.x - post.x - x * k, spot.y - post.y - y * k));
  };
  const routes = planRoutes(nodes, phone ? 2 : 4, rim, crowd, inTheWay, unit, phone ? 820 : 1350, random);
  const longest = Math.max(1, ...routes.map(lengthOf));
  const others = routes.map((path, i) => makeBot(path, LAY + .07 * i, clamp(.5 + 1.2 * lengthOf(path) / longest, .7, LOCK - LAY - .07 * i - .04 * random())));
  // The one that is always a beat late.
  const hero = makeBot([{ slab: corner, spot: grip, at: hung(corner, grip) }, { slab: postSlab, spot: post, at: postAt }], LAY + .78, .74);
  // Where two routes cross, one of them is quicker or starts later, so that they do not meet.
  const spotAt = ({ points, start, time }, t) => {
    const q = clamp((t - start) / time);
    let lo = 0, hi = points.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (points[mid].t <= q) lo = mid; else hi = mid; }
    const f = clamp((q - points[lo].t) / (points[hi].t - points[lo].t || 1));
    return { x: lerp(points[lo].x, points[hi].x, f), y: lerp(points[lo].y, points[hi].y, f) };
  };
  others.forEach((bot, i) => {
    const earlier = [hero, ...others.slice(0, i)], full = bot.time, first = bot.start;
    let best = null;
    for (const later of [0, .1, .2, .3]) for (const share of [1, .94, .88, .82, .76, .7]) {
      bot.start = first + later;
      bot.time = Math.min(full * share, LOCK - .04 - bot.start);
      let close = (1 - share) * .1 + later * .15;
      for (let t = LAY; t < LOCK; t += .03) for (const other of earlier) close += Math.max(0, 1 - gap(spotAt(bot, t), spotAt(other, t)) / (58 * unit));
      if (!best || close < best.close - 1e-6) best = { close, start: bot.start, time: bot.time };
    }
    bot.start = best.start;
    bot.time = best.time;
  });
  const bots = [...others, hero];

  // Each leg gives a pose for a share of its time.
  const leg = (bot, start, time, at, more) => { bot.legs.push({ start, time, at, ...more }); bot.until = start + time; };
  const poseAt = (bot, t) => {
    let now = bot.legs[0];
    for (const next of bot.legs) if (next.start <= t) now = next;
    return { ...now.at(clamp((t - now.start) / now.time), t), leg: now };
  };
  // Drive like a car: start and end in the right direction.
  function drive(bot, from, to, start, time, { back = false, ease = smooth, sway = 0, bend = .75 } = {}) {
    const far = gap(from, to) * bend * (back ? -1 : 1);
    const ax = Math.cos(from.h) * far, ay = Math.sin(from.h) * far, bx = Math.cos(to.h) * far, by = Math.sin(to.h) * far;
    leg(bot, start, time, q => {
      const s = clamp(ease(q)), e = s > .5 ? -.01 : .01, a = hermite(from, to, ax, ay, bx, by, s), b = hermite(from, to, ax, ay, bx, by, s + e);
      const h = Math.atan2(b.y - a.y, b.x - a.x) + ((e < 0) !== back ? Math.PI : 0), wave = sway * Math.sin(s * TAU * 1.5) * (1 - s);
      return { x: a.x - Math.sin(h) * wave, y: a.y + Math.cos(h) * wave, h: h + wave * .02 };
    }, { road: back ? -1 : 1 });
  }
  // These wheels can turn all the way, so a bot can also turn on the spot.
  function turnTo(bot, from, h, start) {
    const by = wrap(h - from.h);
    leg(bot, start, .07 + .11 * Math.abs(by), q => ({ x: from.x, y: from.y, h: from.h + by * smooth(q) }));
    return { x: from.x, y: from.y, h };
  }
  function goTo(bot, from, to, start, speed, options) {
    const straight = Math.atan2(to.y - from.y, to.x - from.x);
    if (Math.abs(wrap(straight - from.h)) > 1.15) {
      from = turnTo(bot, from, straight + clamp(wrap(straight - to.h), -.5, .5), start);
      start = bot.until;
    }
    drive(bot, from, to, start, .09 + gap(from, to) / speed, options);
  }

  // Coming in, pressing the end of the tape down, and off across the gaps.
  bots.forEach((bot, i) => {
    const { points, stops, start } = bot, h = bot.firstWay, rest = { x: points[0].x, y: points[0].y, h }, cos = Math.cos(h), sin = Math.sin(h);
    // From the nearest side, leaning towards the way it will go on.
    const side = [[rest.x - view.left, -1, 0], [view.right - rest.x, 1, 0], [rest.y - view.top, 0, -1], [view.bottom - rest.y, 0, 1]]
      .map(([d, x, y]) => ({ cost: d + 120 * unit * (x * cos + y * sin), x, y })).sort((a, b) => a.cost - b.cost)[0], away = 60 * unit;
    const from = {
      x: side.x ? (side.x < 0 ? view.left - away : view.right + away) : rest.x - cos * 50 * unit,
      y: side.y ? (side.y < 0 ? view.top - away : view.bottom + away) : rest.y - sin * 50 * unit, h: Math.atan2(-side.y, -side.x)
    };
    if (bot === hero) {
      // Brakes too late: the front wheels go over the edge, and it backs off.
      let edge = 0;
      while (edge < 300 && hungUnder({ x: rest.x + cos * edge, y: rest.y + sin * edge }) === corner) edge += 2;
      edge -= 7 * unit;
      const over = { x: rest.x + cos * edge, y: rest.y + sin * edge, h }, begin = start - 1.1;
      drive(bot, from, over, begin, .46, { ease: q => 1 - (1 - q) ** 1.7 });
      leg(bot, begin + .46, .3, q => {
        const d = 3 * unit * smooth(q * 4);
        return { x: over.x + cos * d, y: over.y + sin * d, h, nose: Math.sin(Math.min(1, q * 2.2) * Math.PI / 2) * (1 + .12 * Math.sin(q * 30) * (1 - q)) };
      }, { drop: true });
      leg(bot, begin + .76, .22, q => ({ x: lerp(over.x, rest.x, smooth(q)), y: lerp(over.y, rest.y, smooth(q)), h, nose: 1 - clamp(q * 3) }));
    } else drive(bot, from, rest, ARRIVE + .06 * i, .42 + .04 * i, { ease: q => 1 - (1 - q) ** 2.1, bend: .9 });
    // Back a little, then one short push.
    leg(bot, start - .12, .12, q => { const d = (q < .5 ? -5 * smooth(q * 2) : -5 + 5 * (q * 2 - 1) ** 2) * unit; return { x: rest.x + cos * d, y: rest.y + sin * d, h }; });
    leg(bot, start, bot.time, q => {
      let n = points[bot.step].t > q ? 0 : bot.step;
      while (n < points.length - 2 && points[n + 1].t < q) n++;
      bot.step = n;
      const a = points[n], b = points[n + 1], f = clamp((q - a.t) / (b.t - a.t || 1)), ahead = points[Math.min(points.length - 1, n + 2)], behind = points[Math.max(0, n - 1)];
      bot.drawn = lerp(a.s, b.s, f);
      let z = 0;
      if (a.hop && a.hop === b.hop) { const s = clamp((bot.drawn - a.hop.from) / a.hop.long); z = 4 * s * (1 - s) * Math.min(20, a.hop.long * .28) * pace; }
      return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), h: Math.atan2(ahead.y - behind.y, ahead.x - behind.x), z, rides: a.on ?? stops[Math.round(a.node)].slab };
    });
    // Then it stands on its piece and goes wherever that goes.
    const end = stops.at(-1);
    bot.home = { x: end.spot.x, y: end.spot.y, h: bot === hero ? throwWay : bot.lastWay };
    leg(bot, start + bot.time, 1, (q, t) => ({ ...nowAt(end.slab, end.spot), h: bot.lastWay + wrap(bot.home.h - bot.lastWay) * smooth((t - PULL) / .6), held: true }));
  });

  /* What is going on */
  let T = 0, slammed = Infinity, power = 1, thrown = null, floorShown = false, over = Infinity, worked = Infinity, finished = false;
  const rings = [], marks = [];
  const at = (time, run) => marks.push({ time, run });
  // How far out the floor has closed: it starts slowly, and goes in heaves.
  const frontAt = t => {
    const q = clamp((t - PULL) / (CLOSED - PULL)), heave = q - .8 * Math.sin(q * TAU * 4) / (TAU * 4);
    return q >= 1 ? farthest : farthest * (.35 * heave + .65 * heave * heave);
  };
  const ring = (x, y, strength) => rings.push({ x, y, strength, start: T, met: new Set() });
  const jolt = (slab, x, y) => { slab.jolt = T; slab.jx = x; slab.jy = y; };
  const kick = (bot, x, y, up, turn) => { bot.kvx += x; bot.kvy += y; bot.kvz += up; bot.kvh += turn; };
  function slam(strength = 1) {
    if (slammed < Infinity) return;
    slammed = T + .13;
    power = strength;
  }

  // The last gap is shut. What comes now: the throw, the rescue, the strips that stay.
  function landed() {
    const t = T, { box: size } = corner.piece, far = power > 1;
    shake(13 * unit);
    dust({ x: lerp(corner.centre.x, post.x, .55), y: lerp(corner.centre.y, post.y, .55), rx: 46 * unit, ry: 46 * unit }, 26, 330);
    dust({ x: corner.x, y: corner.y, rx: size.width / 2, ry: size.height / 2 }, 30, 210);
    ring(corner.centre.x, corner.centre.y, 1.1);
    for (const slab of slabs) if (slab.stuck) jolt(slab, pull.x * 5, pull.y * 5);

    const from = { x: hero.x, y: hero.y }, dx = Math.cos(throwWay), dy = Math.sin(throwWay), high = (phone ? 62 : 92) * (far ? 1.35 : 1);
    // It stops against the edge, which stands out a bit while the popup is crooked.
    const give = target ? (20 * unit + .059 * Math.abs(goal.nx ? goal.y - target.y : goal.x - target.x)) / Math.max(.25, Math.abs(goal.nx * dx + goal.ny * dy)) : 0;
    const end = { x: goal.x - dx * give, y: goal.y - dy * give }, fly = far ? .66 : .6, slide = .4, share = far ? .72 : .6, turns = far ? 5 : 3;
    const down = { x: lerp(from.x, end.x, share), y: lerp(from.y, end.y, share) };
    leg(hero, t, fly, q => ({ x: lerp(from.x, down.x, q), y: lerp(from.y, down.y, q), h: throwWay + .25 * q, z: 4 * q * (1 - q) * high, pitch: -turns * Math.PI * q, air: true }));
    // On its back, still going, with one small bounce.
    leg(hero, t + fly, slide, q => {
      const s = 1 - (1 - q) ** 1.35;
      return { x: lerp(down.x, end.x, s), y: lerp(down.y, end.y, s), h: throwWay + .25 + 2.05 * s, z: q < .4 ? 7 * unit * Math.sin(q / .4 * Math.PI) : 0, pitch: Math.PI, air: true };
    });
    // Off the edge again, and still turning a little.
    const hit = t + fly + slide, lie = { x: end.x + (goal.nx ? goal.nx * 13 : dx * 9) * unit, y: end.y + (goal.ny ? goal.ny * 13 : dy * 9) * unit, h: throwWay + 2.8 };
    leg(hero, hit, .42, q => { const s = 1 - (1 - q) ** 2.4; return { x: lerp(end.x, lie.x, s), y: lerp(end.y, lie.y, s), h: lie.h - .5 * (1 - s), pitch: Math.PI, air: true }; });
    thrown = { from: t, hit, lie, next: lie, flat: true, bump: null, push: { x: 0, y: 1 } };
    at(t + fly, () => { dust({ ...down, rx: 16 * unit, ry: 12 * unit }, 12, 130); ring(down.x, down.y, .4); });
    at(hit, () => {
      if (!target) return;
      thrown.bump = T;
      ring(goal.x, goal.y, .3);
      dust({ x: goal.x, y: goal.y, rx: 12 * unit, ry: 5 * unit }, 7, 90);
    });
    const ready = hit + .36;
    at(ready, showFloor);

    // Nobody moves for a beat. Then the nearest one goes to help.
    const helper = [...others].sort((a, b) => gap(a.home, lie) - gap(b.home, lie))[0], free = new Map();
    others.forEach((bot, i) => {
      const start = t + (bot === helper ? .6 : .68 + .06 * i), time = clamp(bot.total / (3000 * unit), .22, .36);
      bot.wind = { start, time };
      free.set(bot, start + time + .03);
    });
    let upright = hit + .55;
    if (helper) {
      // Past it, a stop, back round to its flat side, and a push.
      const start = helper.home, sides = [1, -1].map(side => ({ x: -Math.sin(lie.h) * side, y: Math.cos(lie.h) * side }));
      const reach = n => gap({ x: lie.x + n.x * 90, y: lie.y + n.y * 90 }, start), n = reach(sides[0]) < reach(sides[1]) ? sides[0] : sides[1];
      const beside = (k, along, h) => ({ x: lie.x + (n.x * k - n.y * along) * unit, y: lie.y + (n.y * k + n.x * along) * unit, h });
      const sign = (lie.x - start.x) * -n.y + (lie.y - start.y) * n.x >= 0 ? 1 : -1, facing = Math.atan2(-n.y, -n.x);
      const beyond = beside(44, 66 * sign, Math.atan2(n.x * sign, -n.y * sign)), ready = beside(92, 0, facing), touch = beside(40, 0, facing);
      goTo(helper, start, beyond, free.get(helper), 880 * pace, { ease: q => 1 - (1 - q) ** 1.9 });
      drive(helper, beyond, ready, helper.until + .1, .34, { back: true });
      drive(helper, ready, touch, helper.until + .05, .15, { ease: q => q * q });
      upright = helper.until;
      const rest = beside(47, 0, facing);
      leg(helper, upright, .16, q => ({ x: lerp(touch.x, rest.x, smooth(q)), y: lerp(touch.y, rest.y, smooth(q)), h: facing }));
      helper.rest = rest;
      free.set(helper, helper.until + .04);
      thrown.push = { x: -n.x, y: -n.y };
      // The push also moves it out of the way.
      thrown.next = { ...lie, x: lie.x - n.x * 14 * unit, y: lie.y - n.y * 14 * unit };
    }
    at(upright, () => flip(thrown.push));
    for (const bot of others) for (const next of bot.legs) next.set = true;
    planStrips(free, upright + .45, ready);
    steerClear(helper, upright);
  }

  // Back on its wheels, pushed by another bot or by a finger.
  function flip(push, high = 1) {
    if (!thrown.flat) { kick(hero, push.x * 60, push.y * 60, 20, 1); return; }
    thrown.flat = false;
    const from = { x: hero.x - hero.kx, y: hero.y - hero.ky, h: hero.h - hero.kh }, to = thrown.next, turn = wrap(to.h - from.h);
    const way = Math.sign(push.x * -Math.sin(from.h) + push.y * Math.cos(from.h)) || 1, later = hero.legs.filter(next => next.start > T + .3);
    dust({ x: from.x, y: from.y, rx: 14 * unit, ry: 12 * unit }, 6, 90);
    hero.legs = hero.legs.filter(next => next.start <= T);
    leg(hero, T, .3, q => ({
      x: lerp(from.x, to.x, smooth(q)), y: lerp(from.y, to.y, smooth(q)), h: from.h + turn * smooth(q), z: 20 * high * unit * Math.sin(Math.PI * Math.min(1, q * 1.1)),
      pitch: Math.PI, tip: way * Math.PI * smooth(q * 1.05), air: true
    }));
    // Rocks from side to side until it has settled.
    leg(hero, T + .3, .3, q => ({ ...to, tip: .34 * Math.sin(q * 15) * (1 - q) ** 1.5 * way }));
    hero.legs.push(...later);
  }

  // Each strip is laid by whoever can be there first. The one that was thrown does the last.
  function planStrips(free, heroReady, straight) {
    const on = ({ x, y, long }) => x + long / 2 > seen.left && x - long / 2 < seen.right && y + long / 2 > seen.top && y - long / 2 < seen.bottom;
    const left = tape.filter(on), lie = thrown.next, places = new Map(others.map(bot => [bot, bot.rest ?? bot.home]));
    for (const strip of tape) strip.laid = on(strip);
    const jobs = strip => [0, Math.PI].map(way => {
      const h = strip.angle * Math.PI / 180 + way, x = Math.cos(h), y = Math.sin(h), a = REAR * unit - strip.long / 2, b = (REAR + 2) * unit + strip.long / 2;
      return { strip, way, h, from: { x: strip.x + x * a, y: strip.y + y * a, h }, to: { x: strip.x + x * b, y: strip.y + y * b, h } };
    });
    const effort = (place, { from, h }) => {
      const way = Math.atan2(from.y - place.y, from.x - place.x);
      return gap(place, from) + 60 * unit * (Math.abs(wrap(way - place.h)) + Math.abs(wrap(h - way)));
    };
    const outside = strip => (strip.y > seen.top + 20 * unit && strip.y < seen.bottom - 20 * unit && strip.x > seen.left && strip.x < seen.right ? 0 : 400);
    function lay(bot, job, start, slow = 1) {
      const { strip, from, to, h } = job, time = strip.long / (540 * pace) * slow;
      leg(bot, start, time, q => { const s = 1 - (1 - q) ** 1.5; return { x: lerp(from.x, to.x, s), y: lerp(from.y, to.y, s), h }; }, { job });
      // Stop, a short jerk back, cut.
      leg(bot, start + time, .09, q => {
        const d = -4 * Math.sin(Math.PI * Math.min(1, q * 1.4)) * unit;
        return { x: to.x + Math.cos(h) * d, y: to.y + Math.sin(h) * d, h, cut: q < .6 ? Math.sin(q / .6 * Math.PI) : 0 };
      }, { done: job });
      bot.jobs++;
      return to;
    }
    const rush = q => q ** 1.45;
    const last = [...left].sort((a, b) => gap(a, lie) + outside(a) - gap(b, lie) - outside(b))[0];
    if (last) left.splice(left.indexOf(last), 1);
    // What is half off the screen is done on the way out, and nobody waits for it.
    let done = 0;
    while (left.length && others.length) {
      // The earliest pair of bot and strip, counting the ones it has already done.
      let best = null;
      for (const bot of others) for (const strip of left) for (const job of jobs(strip)) {
        let cost = free.get(bot) + effort(places.get(bot), job) / (1200 * pace) + (outside(strip) ? 3 : 0);
        // Not on a popup that has yet to be turned straight.
        if (strip.holds === 'popup' && strip.index === goal.i) cost = Math.max(cost, straight + .1) + .2;
        if (!best || cost < best.cost) best = { cost, bot, job };
      }
      const { bot, job } = best;
      const crookedStill = job.strip.holds === 'popup' && job.strip.index === goal.i;
      goTo(bot, places.get(bot), job.from, free.get(bot), 1250 * pace, { ease: rush });
      places.set(bot, lay(bot, job, crookedStill ? Math.max(bot.until, straight + .05) : bot.until));
      if (!outside(job.strip)) done = Math.max(done, bot.until);
      free.set(bot, bot.until + .03);
      left.splice(left.indexOf(job.strip), 1);
    }
    let place = lie;
    if (last) {
      const job = jobs(last).sort((a, b) => effort(lie, a) - effort(lie, b))[0], time = .2 + gap(lie, job.from) / (560 * pace), way = Math.atan2(job.from.y - lie.y, job.from.x - lie.x);
      // It lands on its wheels facing the way it has to go.
      thrown.next = { ...lie, h: way + clamp(wrap(way - job.h), -.6, .6) };
      drive(hero, thrown.next, job.from, Math.max(heroReady, done - time - .12 * last.long / (100 * unit)), time, { sway: 11 * unit, ease: q => smooth(q) * .6 + rush(q) * .4 });
      place = lay(hero, job, hero.until, 1.25);
    }
    worked = Math.max(...bots.map(bot => bot.until));
    // And away, each to another side.
    const used = [];
    const leave = (bot, place, start) => {
      const out = [[-1, 0, place.x - seen.left], [1, 0, seen.right - place.x], [0, -1, place.y - seen.top], [0, 1, seen.bottom - place.y]].map(([x, y, d]) => ({
        x, y, d: Math.max(0, d), cost: Math.max(0, d) + 170 * unit * (1 - x * Math.cos(place.h) - y * Math.sin(place.h)) + 260 * unit * used.filter(u => u === `${x}${y}`).length
      })).sort((a, b) => a.cost - b.cost)[0], aside = (place.y > middle.y ? -1 : 1) * 40 * unit;
      used.push(`${out.x}${out.y}`);
      const to = { x: place.x + out.x * (out.d + 70 * unit) + Math.abs(out.y) * aside, y: place.y + out.y * (out.d + 70 * unit) + Math.abs(out.x) * aside, h: Math.atan2(out.y, out.x) };
      goTo(bot, place, to, start, 1000 * pace, { ease: q => q ** 1.7 });
      bot.leaves = bot.until;
    };
    for (const bot of others) leave(bot, places.get(bot), free.get(bot) + .06);
    // The wrong way first.
    const wrong = { x: place.x + Math.cos(place.h) * 74 * unit, y: place.y + Math.sin(place.h) * 74 * unit, h: place.h };
    if (last && inView(wrong, 30 * unit)) { drive(hero, place, wrong, hero.until + .1, .26); place = wrong; }
    const back = turnTo(hero, place, place.h + 2.3, Math.max(heroReady, hero.until) + .1);
    leave(hero, back, hero.until + .04);
    over = Math.max(...bots.map(bot => bot.leaves)) + .05;
  }

  // Look ahead for bots that would run into each other. One of them drives around the
  // other, or waits a moment, whichever clears it best.
  function steerClear(helper, upright) {
    const tick = .03, begin = T, count = Math.ceil((over + 1 - begin) / tick);
    const where = (bot, t) => {
      const pose = poseAt(bot, t);
      // Once it is flipped it stands a little further on.
      return bot === hero && pose.leg.start < upright && t > upright ? { ...thrown.next, z: 0, leg: pose.leg } : pose;
    };
    const tracks = new Map(bots.map(bot => [bot, Array.from({ length: count }, (_, i) => where(bot, begin + i * tick))]));
    const reach = (bot, c, s) => (23 * Math.abs(Math.cos(bot.h) * c + Math.sin(bot.h) * s) + 16 * Math.abs(Math.cos(bot.h) * s - Math.sin(bot.h) * c)) * unit;
    // How deep they are into each other, or 0.
    const into = (a, b) => {
      const d = gap(a, b);
      if (d > 58 * unit || Math.abs((a.z ?? 0) - (b.z ?? 0)) > 12 * unit) return 0;
      let least = Infinity;
      for (const h of [a.h, a.h + Math.PI / 2, b.h, b.h + Math.PI / 2]) {
        const c = Math.cos(h), s = Math.sin(h);
        least = Math.min(least, reach(a, c, s) + reach(b, c, s) + 2 * unit - Math.abs((b.x - a.x) * c + (b.y - a.y) * s));
      }
      return Math.max(0, least);
    };
    const met = (bot, other, i) => {
      const t = begin + i * tick;
      // Whoever has left is in nobody's way.
      if (t > bot.leaves || t > other.leaves) return 0;
      // The push that flips it is meant to touch.
      if (t < upright + .3 && (bot === hero || other === hero) && (bot === helper || other === helper)) return 0;
      return into(tracks.get(bot)[i], tracks.get(other)[i]);
    };
    const trouble = (bot, from) => {
      let sum = 0;
      for (const other of bots) if (other !== bot) for (let i = from; i < count; i++) { const deep = met(bot, other, i); if (deep) sum += 4 * unit + deep; }
      return sum;
    };
    const around = (next, peak, by) => {
      const { at, road } = next, aside = q => by * smooth(q < peak ? q / peak : (1 - q) / (1 - peak));
      return (q, t) => {
        const pose = at(q, t), c = Math.cos(pose.h), s = Math.sin(pose.h), a = at(Math.max(0, q - .01), t), b = at(Math.min(1, q + .01), t);
        const on = ((b.x - a.x) * c + (b.y - a.y) * s) * road, out = aside(Math.min(1, q + .01)) - aside(Math.max(0, q - .01));
        return { ...pose, x: pose.x - s * aside(q), y: pose.y + c * aside(q), h: pose.h + (on > .01 ? road * Math.atan2(out, on) : 0) };
      };
    };
    const wait = (bot, from, by) => {
      for (let k = from; k < bot.legs.length; k++) bot.legs[k].start += by;
      bot.until += by; bot.leaves += by;
    };
    const retrace = (bot, from) => { const track = tracks.get(bot); for (let i = from; i < count; i++) track[i] = where(bot, begin + i * tick); };
    const given = new Set();
    for (let tries = 0; tries < 24; tries++) {
      let first = null;
      for (let i = 0; i < count && !first; i++) for (let a = 0; a < bots.length && !first; a++) for (let b = a + 1; b < bots.length; b++) {
        if (!given.has(`${a}${b}${i >> 3}`) && met(bots[a], bots[b], i)) { first = { i, a, b }; break; }
      }
      if (!first) break;
      let best = null;
      for (const bot of [bots[first.a], bots[first.b]]) {
        const now = tracks.get(bot)[first.i].leg, n = bot.legs.indexOf(now);
        if (now.at(0, 0).air || n < 0) continue;
        // Standing still between two legs, it can only leave later.
        const idle = begin + first.i * tick > now.start + now.time, from = clamp(Math.floor((now.start - begin) / tick), 0, count), old = trouble(bot, from);
        const judge = (bother, apply, undo) => {
          apply(); retrace(bot, from);
          const gain = old - trouble(bot, from) - bother;
          undo(); retrace(bot, from);
          if (gain > 0 && (!best || gain > best.gain)) best = { gain, apply, bot, from };
        };
        if (now.road && !idle) {
          const plain = now.at, peak = clamp((begin + first.i * tick + .04 - now.start) / now.time, .25, .75);
          for (const by of [18, -18, 32, -32, 46, -46, 60, -60]) judge(Math.abs(by) * .12 * unit, () => { now.at = around({ at: plain, road: now.road }, peak, by * unit); }, () => { now.at = plain; });
        }
        let k = n;
        while (k > 0 && !bot.legs[k].road) k--;
        if (!idle && bot.legs[k].road && !bot.legs[k].set && bot.legs[k].start > begin) {
          for (const by of [3, 6, 10, 15]) judge(by * 1.2 * unit, () => wait(bot, k, by * tick), () => wait(bot, k, -by * tick));
        }
      }
      if (best) { best.apply(); retrace(best.bot, 0); } else given.add(`${first.a}${first.b}${first.i >> 3}`);
    }
    worked = Math.max(worked, ...bots.flatMap(bot => bot.legs.filter(next => next.done).map(next => next.start + next.time)));
    over = Math.max(...bots.map(bot => bot.leaves)) + .05;
  }

  function showFloor() {
    if (floorShown || signal.aborted) return;
    floorShown = true;
    tilt(0);
    for (const slab of slabs) { slab.piece.rest(); slab.dx = slab.dy = slab.turn = 0; slab.size = 1; }
    below.clear();
    stage.showFloor();
    for (const strip of tape) if (strip.laid === false) strip.show();
  }
  // Safe to run twice, and from any moment.
  function finish() {
    if (finished) return;
    finished = true;
    for (const strip of tape) { if (strip.cover) strip.element.style.clipPath = strip.cover; strip.show(); }
    showFloor();
    below.canvas.remove();
    above.canvas.remove();
  }

  /* Every frame */
  function movePieces(dt) {
    const front = frontAt(T), jammed = smooth((T - PULL) / (CLOSED - PULL - .25)), hang = 1 - smooth((T - LOCK) / .35);
    const strain = slammed === Infinity ? smooth((T - CLOSED) / .25) : 0;
    const left = slammed === Infinity ? 1 : 1 - (1 - clamp((slammed - T) / .13)) ** 2;
    for (const slab of slabs) {
      const { open, sunk } = slab;
      let share;
      if (slab.stuck) {
        share = 1 - jammed;
        // It strains, but only by a hair.
        slab.dx = lerp(pull.x * jam, open.x, share) * left + strain * .7 * Math.sin(T * 170);
        slab.dy = lerp(pull.y * jam, open.y, share) * left + strain * .6 * Math.cos(T * 143);
        slab.rest = Math.max(share, .55 * left);
        if (T >= slammed) slab.dx = slab.dy = slab.rest = 0;
      } else {
        slab.rest = share = Math.max(0, 1 - front / slab.far);
        slab.dx = open.x * share;
        slab.dy = open.y * share;
        if (!share && !slab.home) arrived(slab);
      }
      const bob = hang * Math.min(1, share * 3);
      slab.turn = open.turn * share + .55 * bob * Math.sin(T * slab.beat * 2 + slab.phase);
      slab.dx += 1.7 * unit * bob * Math.sin(T * slab.beat * 1.7 + slab.phase * 2);
      slab.dy += 1.7 * unit * bob * Math.cos(T * slab.beat * 1.9 + slab.phase);
      slab.size = 1 - SUNKEN * slab.rest;
      // The dip under a bot.
      let load = 0, lx = 0, ly = 0;
      if (slab.rest) for (const bot of bots) if (bot.on === slab && bot.z < 2) {
        const half = Math.max(slab.piece.box.width, slab.piece.box.height) / 2;
        load = 1; lx += clamp((bot.x - slab.x - slab.dx) / half, -1, 1); ly += clamp((bot.y - slab.y - slab.dy) / half, -1, 1);
      }
      slab.dipping += (230 * (load - slab.dip) - 13 * slab.dipping) * dt; slab.dip += slab.dipping * dt;
      slab.vx += (210 * (lx - slab.tx) - 11 * slab.vx) * dt; slab.tx += slab.vx * dt;
      slab.vy += (210 * (ly - slab.ty) - 11 * slab.vy) * dt; slab.ty += slab.vy * dt;
      if (!slab.rest) { const keep = Math.exp(-dt * 60); slab.dip *= keep; slab.tx *= keep; slab.ty *= keep; }
      const since = T - slab.jolt;
      if (since < .3) { const swing = Math.abs(Math.exp(-since * 17) * Math.cos(since * 62)); slab.dx += slab.jx * swing; slab.dy += slab.jy * swing; }
      for (const wave of rings) {
        const d = gap(slab, wave), late = T - wave.start - d / (WAVE * pace);
        if (late <= 0 || late > .3 || d < 60 * unit) continue;
        const push = 3 * wave.strength * Math.sin(late / .3 * Math.PI) * clamp(1.25 - d / (900 * unit));
        slab.dx += (slab.x - wave.x) / d * push; slab.dy += (slab.y - wave.y) / d * push;
      }
    }
  }
  // A piece stops dead against the others, and they feel it.
  function arrived(slab) {
    slab.home = true;
    const d = gap(slab, middle) || 1, x = (slab.x - middle.x) / d, y = (slab.y - middle.y) / d, { box: size, onScreen } = slab.piece;
    for (const other of slabs) if (other.home && other !== slab && gap(other, slab) < 260 * unit && T - other.jolt > .06) jolt(other, -x * 1.3 * unit, -y * 1.3 * unit);
    jolt(slab, x * 2.4 * unit, y * 2.4 * unit);
    if (!onScreen) return;
    dust({ x: slab.centre.x - x * size.width * .42, y: slab.centre.y - y * size.height * .42, rx: 26 * unit, ry: 26 * unit }, 3, 95);
    for (const bot of bots) if (bot.stops.some(stop => stop.slab === slab)) kick(bot, Math.cos(bot.h) * 75 * unit, Math.sin(bot.h) * 75 * unit, 22, (random() - .5) * 1.4);
  }
  function placePieces() {
    for (const slab of slabs) {
      const { sunk, piece } = slab, near = 1 - (1 - clamp((T - slab.late - .1 * slab.far / farthest) / (RISE - .22))) ** 2.6;
      let size = slab.size * (1 - .016 * slab.dip), { dx, dy, turn } = slab, opaque = 1;
      if (near < 1) {
        // Up from the deep, towards the viewer.
        size = 1 / lerp(1 / sunk.size, 1 / slab.size, near);
        const k = (size - sunk.size) / (slab.size - sunk.size);
        dx = lerp(sunk.dx, dx, k); dy = lerp(sunk.dy, dy, k); turn = lerp(sunk.turn, turn, 1 - (1 - near) ** .8); opaque = clamp(near * 3);
      }
      slab.raw = { dx, dy, size, turn };
      const tilted = Math.abs(slab.tx) + Math.abs(slab.ty) > .02, still = !tilted && Math.abs(dx) + Math.abs(dy) < .02 && Math.abs(size - 1) < .0002 && Math.abs(turn) < .01;
      const shown = still ? 'none' : `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) ${tilted ? `perspective(900px) rotateX(${(-slab.ty * 3.2).toFixed(2)}deg) rotateY(${(slab.tx * 3.2).toFixed(2)}deg) ` : ''}rotate(${turn.toFixed(2)}deg) scale(${size.toFixed(4)})`;
      if (shown !== slab.shown) piece.element.style.transform = slab.shown = shown;
      if (opaque !== slab.seen) piece.element.style.opacity = slab.seen = opaque;
    }
  }

  // Under the pieces: their broken edges, as thick as the floor is, and their shadow.
  function drawUnder(dark) {
    below.clear();
    const { pen, ratio } = below, visible = slabs.filter(({ x, y, raw, piece: { box: size } }) => {
      const r = Math.max(size.width, size.height) * .7;
      return x + raw.dx + r > seen.left && x + raw.dx - r < seen.right && y + raw.dy + r > seen.top - 40 && y + raw.dy - r < seen.bottom + 40;
    });
    // Deeper things lie closer to the middle, which we look straight down on.
    const put = ({ x, y, raw }, deep, right, down) => {
      const k = 1 - deep, a = raw.turn * Math.PI / 180, size = raw.size * k * ratio, c = Math.cos(a) * size, s = Math.sin(a) * size;
      pen.setTransform(c, s, -s, c, (middle.x + (x + raw.dx - middle.x) * k + right) * ratio, (middle.y + (y + raw.dy - middle.y) * k + down) * ratio);
    };
    // The room sinks back into the blue, so that its words do not mix with the page's.
    const haze = .84 * smooth((T - .1) / .5), deep = pen.createLinearGradient(0, seen.top, 0, seen.bottom);
    for (const [stop, color] of [[0, '36 138 255'], [.45, '12 84 246'], [1, '9 44 196']]) deep.addColorStop(stop, `rgb(${color} / ${haze})`);
    pen.fillStyle = deep;
    pen.fillRect(0, 0, width, height);
    pen.fillStyle = 'rgb(2 10 70 / 20%)';
    pen.strokeStyle = 'rgb(2 10 70 / 5%)';
    pen.lineJoin = 'round';
    // Where the floor is shut there is no edge to see.
    const edges = visible.filter(slab => slab.rest || slab.near.some(other => other.rest)), flat = visible.filter(slab => !edges.includes(slab));
    for (const slab of edges) {
      if (slab.seen < 1) continue;
      put(slab, .06, 7 * unit, 13 * unit);
      pen.fill(slab.shape);
      for (const soft of [5, 11, 17, 23]) { pen.lineWidth = soft * unit; pen.stroke(slab.shape); }
    }
    const [low, high] = dark ? [[13, 24, 56], [49, 70, 128]] : [[112, 134, 182], [214, 224, 240]], layers = phone ? 6 : 9;
    for (let i = 0; i < layers; i++) {
      const up = i / (layers - 1);
      pen.fillStyle = `rgb(${low.map((v, k) => Math.round(lerp(v, high[k], up))).join(' ')})`;
      for (const slab of edges) { pen.globalAlpha = slab.seen; put(slab, .026 - up * .024, 0, (1 - up) * 3.4 * unit); pen.fill(slab.shape); }
    }
    pen.globalAlpha = 1;
    // Only a knock opens it by a hair, and then the broken edge shows, not the room.
    pen.strokeStyle = dark ? '#26386c' : '#a9b9d8';
    pen.lineWidth = 11 * unit;
    for (const slab of flat) { put(slab, 0, 0, 0); pen.fill(slab.shape); pen.stroke(slab.shape); }
  }

  // The long tape of one bot, from where it was pressed down to the back of the bot.
  function longTape(bot) {
    const { points, stops, total } = bot, standing = T >= bot.start + bot.time, tail = stops.length - 2;
    const rear = { x: bot.x - Math.cos(bot.h) * (REAR - 2) * unit, y: bot.y - Math.sin(bot.h) * (REAR - 2) * unit };
    const held = stops.map(stop => { const now = nowAt(stop.slab, stop.spot); return { now, x: now.x - stop.at.x, y: now.y - stop.at.y }; });
    if (standing) held[tail + 1] = { now: rear, x: rear.x - points.at(-1).x, y: rear.y - points.at(-1).y };
    const begin = { x: held[0].now.x - Math.cos(bot.firstWay) * REAR * unit, y: held[0].now.y - Math.sin(bot.firstWay) * REAR * unit }, out = [begin];
    const end = standing ? total : bot.drawn;
    bot.tension = 0;
    for (let i = 0; i < points.length; i += 2) {
      const p = points[i];
      if (p.s > end - (REAR + 4) * unit) break;
      const j = Math.min(tail, Math.floor(p.node)), f = p.node - j, a = held[j], b = held[j + 1];
      // The reel takes up the slack nearest to it first.
      const taut = smooth((T - PULL + .1 - (tail - j) * .07) / .16);
      const wave = (1 - taut) * smooth((end - p.s) / (120 * unit)) * Math.sin(f * Math.PI) * 8 * unit * Math.sin(f * 7.5 + j * 2.1 + total);
      const up = points[Math.min(points.length - 1, i + 1)], down = points[Math.max(0, i - 1)], d = gap(up, down) || 1;
      const from = j ? a.now : begin;
      out.push({
        x: lerp(p.x + lerp(a.x, b.x, f) - (up.y - down.y) / d * wave, lerp(from.x, b.now.x, f), taut),
        y: lerp(p.y + lerp(a.y, b.y, f) + (up.x - down.x) / d * wave, lerp(from.y, b.now.y, f), taut)
      });
      bot.tension = Math.max(bot.tension, taut);
    }
    if (out.length > 1 && gap(out.at(-1), rear) < 5 * unit) out.pop();
    out.push(rear);
    return out;
  }
  // What is left once the far end has been pulled in by `cut`.
  function pulledIn(points, cut) {
    for (let i = 1; i < points.length; i++) {
      const d = gap(points[i - 1], points[i]);
      if (cut < d) return [{ x: lerp(points[i - 1].x, points[i].x, cut / d), y: lerp(points[i - 1].y, points[i].y, cut / d) }, ...points.slice(i)];
      cut -= d;
    }
    return [];
  }

  // Lay bare as much of a strip as has come out behind the wheels.
  function uncover({ strip, way }, share) {
    const { element, long } = strip;
    strip.cover ??= element.style.clipPath;
    if (share >= 1) { element.style.clipPath = strip.cover; strip.show(); return; }
    if (share <= 0) return;
    strip.edge ??= strip.cover.match(/-?[\d.]+px -?[\d.]+px/g).map(pair => pair.split(' ').map(parseFloat));
    const line = way ? long * (1 - share) : long * share;
    element.style.clipPath = `polygon(${strip.edge.map(([x, y]) => `${(way ? Math.max(x, line) : Math.min(x, line)).toFixed(1)}px ${y}px`).join(',')})`;
    strip.show();
  }

  function moveBot(bot, dt) {
    const pose = poseAt(bot, T), { leg: now } = pose;
    if (now !== bot.now) {
      bot.now = now;
      if (now.drop) jolt(corner, Math.cos(pose.h) * 3 * unit, Math.sin(pose.h) * 3 * unit);
      if (now.done) uncover(now.done, 1);
    }
    // Springs for whatever it did not plan itself: knocks and jerks.
    bot.kvx += (-170 * bot.kx - 15 * bot.kvx) * dt; bot.kx += bot.kvx * dt;
    bot.kvy += (-170 * bot.ky - 15 * bot.kvy) * dt; bot.ky += bot.kvy * dt;
    bot.kvh += (-190 * bot.kh - 13 * bot.kvh) * dt; bot.kh += bot.kvh * dt;
    bot.kvz -= 900 * dt; bot.kz += bot.kvz * dt;
    if (bot.kz <= 0) { bot.kz = 0; bot.kvz = bot.kvz < -60 ? -.3 * bot.kvz : 0; }
    let { x, y, h } = pose;
    // While it drives, it goes along with the bobbing of the piece under it.
    const rides = pose.held || T > LOCK + .3 ? null : pose.rides ?? hungUnder(pose), ease = 1 - Math.exp(-dt * 26);
    bot.on = pose.held ? bot.stops.at(-1).slab : rides;
    bot.cx = lerp(bot.cx, rides ? rides.dx - rides.open.x : 0, ease);
    bot.cy = lerp(bot.cy, rides ? rides.dy - rides.open.y : 0, ease);
    x += bot.cx; y += bot.cy;
    if (bot === hero && slammed === Infinity && T > CLOSED) {
      // Full power, and nothing happens. Once it is even dragged back a little.
      const strain = smooth((T - CLOSED) / .2), slip = 7 * unit * (smooth((T - CLOSED - .22) / .07) - smooth((T - CLOSED - .42) / .1)), shiver = strain * 1.1 * unit;
      x += shiver * Math.sin(T * 210) + pull.x * slip; y += shiver * Math.cos(T * 187) + pull.y * slip; h += strain * .022 * Math.sin(T * 160);
    }
    x += bot.kx; y += bot.ky; h += bot.kh;
    bot.z = (pose.z ?? 0) + bot.kz; bot.pitch = pose.pitch ?? 0; bot.tip = pose.tip ?? 0; bot.nose = pose.nose ?? 0; bot.cut = (pose.cut ?? 0) * 3.5;
    // The body sits on springs: it leans back when it starts, and forward when it stops.
    if (bot.px !== null) {
      const going = ((x - bot.px) * Math.cos(h) + (y - bot.py) * Math.sin(h)) / dt, turning = wrap(h - bot.ph) / dt, push = clamp((going - bot.speed) / dt, -9000, 9000);
      bot.speed = going;
      bot.swing += (-420 * bot.sway - 24 * bot.swing - (pose.air ? 0 : push * .09 / unit)) * dt;
      bot.sway = clamp(bot.sway + bot.swing * dt, -2.4, 2.4);
      bot.lean = lerp(bot.lean, pose.air ? 0 : clamp(-turning * going * .0006 / unit, -1.6, 1.6), 1 - Math.exp(-dt * 20));
      const steer = pose.air ? 0 : Math.abs(going) > 30 * unit ? clamp(Math.atan(turning * 27 * unit / going), -.65, .65) : clamp(turning * .25, -.9, .9);
      bot.steer = lerp(bot.steer, steer, 1 - Math.exp(-dt * 24));
      // In the air and on its back the wheels keep spinning, and run down slowly.
      if (pose.air) { bot.whirr *= Math.exp(-dt * 1.25); bot.roll += bot.whirr * dt; } else if (bot.lock < .5) bot.roll += going * dt / unit;
    }
    bot.px = x; bot.py = y; bot.ph = h;
    const locked = pose.held && T > bot.start + bot.time + .05 && !(bot.wind && T > bot.wind.start + bot.wind.time);
    bot.lock = pose.air ? 0 : lerp(bot.lock, locked ? 1 : 0, 1 - Math.exp(-dt * 22));
    bot.x = x; bot.y = y; bot.h = h;

    if (now.job) {
      const { job } = now, { strip } = job, out = clamp(((x - strip.x) * Math.cos(job.h) + (y - strip.y) * Math.sin(job.h) - (REAR - 1) * unit) / strip.long + .5);
      uncover(job, Math.min(.999, out));
      bot.paying = out * strip.long;
    } else if (bot.paying) { bot.laid += bot.paying; bot.paying = 0; }
  }

  // The reel turns with the tape that comes off it or goes back on, and gets thinner.
  function turnReel(bot, out) {
    const given = bot.laid + bot.paying, all = out + given;
    bot.most = Math.max(bot.most, out);
    bot.reel = lerp(REEL, CORE, clamp(out / bot.most * .85 + given / (Math.max(1, bot.jobs) * 90 * unit) * .9));
    bot.spin += (all - (bot.all ?? all)) / (bot.reel * unit);
    bot.all = all;
  }

  function drawAbove(dark) {
    above.clear();
    const { pen } = above, color = dark ? '214 222 238' : '196 206 226', shade = dark ? .4 : .2;
    for (const bot of bots) {
      let out = 0;
      if (bot === hero && thrown) {
        // Torn loose by the slam: it flutters after the bot and is gone.
        const q = clamp((T - thrown.from) / .42), long = 190 * unit * (1 - q) ** 1.5, cos = Math.cos(throwWay), sin = Math.sin(throwWay);
        if (long > 6) {
          const points = Array.from({ length: 14 }, (_, i) => {
            const k = 1 - i / 13, d = REAR * unit * .6 + long * k, wave = 15 * unit * k * Math.sin(k * 6 - T * 34);
            return { x: bot.x - cos * d - sin * wave, y: bot.y - sin * d + cos * wave };
          });
          drawTape(pen, points, wide * .92, color, shade * .7, bot.z * .6);
          out = long;
        }
      } else if (T > bot.start - .06 && !(bot.wind && T >= bot.wind.start + bot.wind.time)) {
        let points = longTape(bot), lift = 0;
        if (bot.wind && T > bot.wind.start) {
          const q = (T - bot.wind.start) / bot.wind.time;
          points = pulledIn(points, lengthOf(points) * q * q * (1.6 - .6 * q));
          lift = 5 * unit;
        }
        out = lengthOf(points);
        drawTape(pen, points, wide * lerp(1, .85, bot.tension), color, shade, lift);
      }
      turnReel(bot, out);
    }
    const room = 90 * unit;
    for (const bot of [...bots].sort((a, b) => a.z - b.z)) {
      if (bot.x > -room && bot.x < width + room && bot.y > -room && bot.y < height + room) drawBot(pen, bot, unit, shadow, dark);
    }
  }

  // The bump turns the popup: one hard push, slightly too far, and back.
  function straighten() {
    if (!thrown?.bump || floorShown) return;
    const q = clamp((T - thrown.bump) / .32);
    tilt(q >= 1 ? 0 : crooked.turn * (q < .3 ? 1 - smooth(q / .3) : -.2 * Math.sin((q - .3) / .7 * Math.PI)));
  }

  function step(dt) {
    T += dt;
    if (T >= SLAM) slam();
    if (!thrown && T >= slammed) landed();
    for (const mark of marks.filter(({ time }) => T >= time)) { marks.splice(marks.indexOf(mark), 1); mark.run(); }
    for (const wave of rings) for (const bot of bots) {
      const d = gap(bot, wave) || 1;
      if (wave.met.has(bot) || (T - wave.start) * WAVE * pace < d) continue;
      wave.met.add(bot);
      const push = wave.strength * clamp(1.1 - d / (420 * unit));
      if (push && !bot.now?.at(0, T).air) kick(bot, (bot.x - wave.x) / d * 330 * push * unit, (bot.y - wave.y) / d * 330 * push * unit, 120 * push * unit, (random() < .5 ? -1 : 1) * 6.5 * push);
    }
    while (rings[0] && T - rings[0].start > 1.8) rings.shift();
    if (!floorShown) movePieces(dt);
    for (const bot of bots) moveBot(bot, dt);
  }

  // A press knocks on the floor. Nothing needs it, and it never holds up the show.
  function press(event) {
    if (event.target.closest?.('.comeback-skip')) return;
    const frame = section.getBoundingClientRect(), p = { x: event.clientX - frame.left, y: event.clientY - frame.top };
    if (thrown?.flat && T > thrown.hit && gap(p, hero) < (phone ? 38 : 32)) { flip({ x: hero.x - p.x || .1, y: hero.y - p.y || 1 }, 1.3); return; }
    if (T < RISE * .7) return;
    ring(p.x, p.y, 1);
    dust({ ...p, rx: 7 * unit, ry: 7 * unit }, 4, 60);
    // One good knock is all the stuck piece needed.
    const seam = { x: lerp(hero.x, corner.x + corner.dx, .5), y: lerp(hero.y, corner.y + corner.dy, .5) };
    if (T > CLOSED && gap(p, seam) < 150 * unit) slam(1.5);
  }

  return new Promise((resolve, reject) => {
    const quiet = new AbortController(), own = { signal: quiet.signal };
    let frame = 0, last = performance.now(), touch = null;
    const stop = () => { cancelAnimationFrame(frame); quiet.abort(); };
    signal.addEventListener('abort', () => { stop(); resolve(); }, own);
    section.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch') touch = event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
      else if (!event.button) press(event);
    }, own);
    // A finger that moves is scrolling, not knocking.
    section.addEventListener('pointerup', event => {
      if (touch?.id === event.pointerId && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 10) press(event);
      touch = null;
    }, own);
    section.addEventListener('pointercancel', () => { touch = null; }, own);

    function tick(now) {
      const passed = clamp((now - last) / 1000, .001, .05);
      last = now;
      try {
        seen = stage.view;
        // All gone, or scrolled away and nobody is watching.
        const empty = T > worked && !bots.some(({ x, y }) => x > seen.left - 50 && x < seen.right + 50 && y > seen.top - 50 && y < seen.bottom + 50);
        if (T >= over || empty || seen.height < 60) { finish(); stop(); resolve(); return; }
        const count = Math.ceil(passed / .0084);
        for (let i = 0; i < count; i++) step(passed / count);
        straighten();
        const dark = document.documentElement.dataset.theme === 'dark';
        if (!floorShown) { placePieces(); drawUnder(dark); }
        drawAbove(dark);
      } catch (error) { stop(); reject(error); return; }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  });

  // Hardly anything on screen: up they come, and that is it.
  async function plainly() {
    await Promise.all(pieces.map(async piece => {
      if (piece.onScreen) await piece.element.animate([{ transform: piece.sunk, opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.2, .6, .3, 1)' }).finished.catch(() => {});
      piece.rest();
    }));
    if (signal.aborted) return;
    stage.showFloor();
    for (const strip of tape) strip.show();
  }
}
