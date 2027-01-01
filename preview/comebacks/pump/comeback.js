// Pump it up, then plug the leaks. A foot pump inflates a cushion under the
// broken floor and lifts it. The floor leaks, a roll of tape is blown from leak to
// leak, and once the last one is sealed the air has only one way out.
//
// Everything runs on one clock in one loop: plan() works out where things go,
// update() moves them and the draw functions paint them on two canvases, one
// below the pieces and one above.

const STEPS = [.12, .25, .45, .68, .88, 1];
const LOOSE = [1.25, 1, .72, .48, .27, 0];
const LIMIT = 11;
const GATE = 8, NODES = 22;
const TAU = Math.PI * 2;

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const span = (v, a, b) => clamp((v - a) / (b - a));
const towards = (v, goal, rate, dt) => goal + (v - goal) * Math.exp(-rate * dt);
const unitOf = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

// The same show every time.
function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// A weight on a spring: `swing` below 1 makes it overshoot.
function spring(body, goal, speed, swing, dt) {
  body.v += (speed * speed * (goal - body.at) - 2 * swing * speed * body.v) * dt;
  body.at += body.v * dt;
}
function pathOf(points, x = 0, y = 0) {
  const path = new Path2D();
  for (const [px, py] of points) path.lineTo(px - x, py - y);
  path.closePath();
  return path;
}
function holds(outline, x, y) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[i], [bx, by] = outline[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
const overlap = (a, b, gap = 0) => Math.abs(a.x - b.x) < a.rx + b.rx + gap && Math.abs(a.y - b.y) < a.ry + b.ry + gap;
const isDark = () => document.documentElement.dataset.theme === 'dark';

export async function play(stage) {
  if (stage.reduced) return;
  const show = plan(stage);
  await run(stage, show);
}

/* ---------- Where everything goes ---------- */

function plan(stage) {
  const { section, unit, width, height, pieces, tape } = stage, view = stage.view, random = dice(5);
  const phone = width < 680;
  const origin = section.getBoundingClientRect();
  const boxOf = element => {
    const r = element.getBoundingClientRect();
    return { x: r.left - origin.left + r.width / 2, y: r.top - origin.top + r.height / 2, rx: r.width / 2, ry: r.height / 2 };
  };
  const slab = section.querySelector('.slab');
  const title = boxOf(slab.querySelector('h2')), shots = [...slab.querySelectorAll('.shot')].map(boxOf);
  const texts = [...slab.querySelectorAll('.steps h3, .steps p, .facts')].map(boxOf);
  const middle = { x: view.left + view.width / 2, y: view.top + view.height / 2 };

  const shards = pieces.map(piece => {
    const dx = piece.x - middle.x, dy = piece.y - middle.y, turn = random() * TAU, far = (.35 + .65 * random()) * 46 * unit;
    return {
      piece, element: piece.element, x: piece.x, y: piece.y, dx, dy, far: Math.hypot(dx, dy),
      path: pathOf(piece.outline, piece.x, piece.y), keys: new Set(piece.outline.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)),
      box: { x: piece.x, y: piece.y, rx: piece.box.width / 2, ry: piece.box.height / 2 },
      // How it lies on the cushion: a little off, and turned.
      lieX: Math.cos(turn) * far, lieY: Math.sin(turn) * far, lieTurn: (random() - .5) * 62,
      ox: { at: 0, v: 0 }, oy: { at: 0, v: 0 }, turn: { at: 0, v: 0 }, seat: 0, seatAt: 0, scale: .1, px: middle.x, py: middle.y, angle: 0, css: null
    };
  });
  const reach = Math.max(...shards.map(s => s.far));

  // The pump stands on a slab at the edge of the view. Look for the place that
  // is in nobody's way, with a slab next to it that the hose can go under.
  const size = (phone ? 48 : 75) * (phone ? 1 : Math.max(.8, unit));
  const skip = { x: view.right - 50, y: view.bottom - 40, rx: 58, ry: 40 };
  const seen = tape.filter(strip => strip.x > view.left - 6 && strip.x < view.right + 6 && strip.y > view.top + 4 && strip.y < view.bottom - 4);
  let best = null;
  const spots = [];
  for (let y = view.top + size * 1.12; y < view.bottom - size * .9; y += size * .3) spots.push([view.left + size * (phone ? .86 : .98), y, -1], [view.right - size * (phone ? .86 : .98), y, 1]);
  for (const [x, y, side] of spots) {
    const disc = { x, y, rx: size, ry: size };
    let cost = phone ? (view.bottom - y) * .7 : Math.abs(y - view.top) * .12;
    if (overlap(disc, title, 14)) cost += 2000;
    if (overlap(disc, skip, 6)) cost += 2000;
    cost += shots.filter(box => overlap(disc, box)).length * (phone ? 20 : 400);
    cost += seen.filter(strip => Math.hypot(strip.x - x, strip.y - y) < size + strip.long * .5 + 4).length * 500;
    const ledge = shards.filter(({ piece }) => {
      for (let i = 0; i < 24; i++) {
        const a = i * TAU / 12, r = size * (i < 12 ? .98 : .5), px = clamp(x + Math.cos(a) * r, 1, width - 1), py = y + Math.sin(a) * r;
        if (holds(piece.outline, px, py)) return true;
      }
      return false;
    });
    cost += ledge.length * 60;
    for (const shard of shards) {
      if (ledge.includes(shard)) continue;
      const shared = shard.piece.outline.filter(([px, py]) => ledge.some(({ keys }) => keys.has(`${px.toFixed(1)},${py.toFixed(1)}`)));
      const inView = shared.filter(([px, py]) => px > view.left + 12 && px < view.right - 12 && py > view.top + 12 && py < view.bottom - 12);
      if (inView.length < 5) continue;
      let price = cost;
      if (overlap(shard.box, title, -6)) price += 300;
      price += shots.filter(box => overlap(shard.box, box, -8)).length * 70 + texts.filter(box => overlap(shard.box, box, -4)).length * 40;
      price += seen.filter(strip => overlap(shard.box, { x: strip.x, y: strip.y, rx: strip.long * .3, ry: strip.long * .3 })).length * 260;
      price += Math.max(0, 60 * unit - Math.min(shard.box.rx, shard.box.ry)) * 6;
      if (shard.x < view.left || shard.x > view.right || shard.y < view.top || shard.y > view.bottom) price += 600;
      // The hose goes through in the middle of the edge they share. A long way off looks like a detour.
      const ends = [inView[0], inView.at(-1)];
      const clear = ([px, py]) => Math.min(px - view.left, view.right - px, py - view.top, view.bottom - py, 60 * unit) + 2 * Math.min(44 * unit, ...ends.map(([ex, ey]) => Math.hypot(ex - px, ey - py))) - 2 * Math.max(0, size * 1.95 - Math.hypot(px - x, py - y));
      const [gx, gy] = [...inView].sort((a, b) => clear(b) - clear(a))[0];
      price += Math.max(0, Math.hypot(gx - x, gy - y) - size * 2.5) * 2.5;
      // Any closer, and the thick hose would have to double back on itself.
      price += Math.max(0, size * 1.95 - Math.hypot(gx - x, gy - y)) * 14;
      // White on the white headphones of a popup it would be hard to make out.
      if (shots.some(box => overlap({ x: gx, y: gy, rx: 8, ry: 8 }, { ...box, y: box.y - box.ry * .6, rx: box.rx * .4, ry: box.ry * .3 }))) price += 400;
      // From there the hose has to lead into the hole, not back under the pump.
      const [ix, iy] = unitOf(shard.x - gx, shard.y - gy), [mx, my] = unitOf(middle.x - gx, middle.y - gy);
      price += Math.max(0, .35 - ix * mx - iy * my) * 1500;
      if (!best || price < best.price) best = { price, x, y, side, ledge, propped: shard, gate: { x: gx, y: gy } };
    }
  }
  const { ledge, propped, gate } = best;
  for (const shard of ledge) shard.ledge = true;
  propped.propped = true;
  const into = unitOf(propped.x - gate.x, propped.y - gate.y);
  const deep = { x: mix(middle.x, gate.x, .34), y: mix(middle.y, gate.y, .2) + 30 * unit };
  const bore = phone ? 12 : 18 * Math.max(.8, unit), bend = easiestBend({ pump: { x: best.x, y: best.y, size }, gate, into, bore, view, ledge, deep });
  const pump = { x: best.x, y: best.y, size, side: best.side, socket: bend.socket, shift: 0, shiftV: 0, turn: 0, vx: 0, vy: 0, spin: 0, dome: { at: 1, v: 0 }, swell: 0, gone: false };

  const leaks = seen.map(strip => {
    const a = strip.angle * Math.PI / 180, along = [Math.cos(a), Math.sin(a)];
    const body = strip.holds === 'title' ? title : strip.holds === 'popup' ? shots[strip.index] : null;
    // Out of a crack the air goes along the strip, off a corner straight outwards.
    let out = [...along];
    if (body) {
      out = [-along[1], along[0]];
      if (out[0] * (strip.x - body.x) + out[1] * (strip.y - body.y) < 0) out = [-out[0], -out[1]];
    } else if (out[1] > 0) out = [-out[0], -out[1]];
    return { strip, x: strip.x, y: strip.y, along, out, body: strip.holds, index: strip.index, power: 0, open: false, sealed: false, laid: 0, dome: { at: 0, v: 0 }, seedA: random() * 9, blow: 0 };
  });
  // The worst crack takes two strips, and the second one is the very last.
  const worst = leaks.filter(leak => leak.body === 'crack' && leak.index === 0);
  if (worst.length > 1) { worst[0].second = worst[1]; worst[1].first = worst[0]; }

  const from = worst[0] ?? leaks.at(-1) ?? propped;
  const resting = restingPlace({ from, view, propped, title, shots, pump, gate, ledge, unit });
  const flutters = [{ box: title, kind: 'title', index: 0, name: 'h2' }, ...shots.map((box, index) => ({ box, kind: 'popup', index, name: '.shot' }))].map(target => ({
    ...target, nudge: { x: { at: 0, v: 0 }, y: { at: 0, v: 0 } }, css: '',
    copies: shards.filter(shard => overlap(shard.box, target.box, 30)).map(shard => shard.element.querySelectorAll(target.name)[target.index]).filter(Boolean),
    corners: leaks.filter(leak => leak.body === target.kind && leak.index === target.index).map(leak => ({ leak, sx: Math.sign(leak.x - target.box.x), sy: Math.sign(leak.y - target.box.y), amount: 0 }))
  }));
  return {
    phone, unit, view, middle, width, height, shards, reach, title, shots, pump, ledge, propped, gate, into, bend, leaks, tape, resting, flutters, random,
    bore, deep,
    ledgePath: ledge.reduce((all, { piece }) => { all.addPath(pathOf(piece.outline)); return all; }, new Path2D())
  };
}

// How the hose gets from the pump to the gate without a kink: of all the ways out
// of the pump and into the gate, the one whose tightest turn is the widest.
function easiestBend({ pump, gate, into, bore, view, ledge, deep }) {
  const toGate = Math.atan2(gate.y - pump.y, gate.x - pump.x), heading = Math.atan2(into[1], into[0]), down = unitOf(deep.x - gate.x, deep.y - gate.y);
  let best = null;
  for (let way = -2; way <= 2.001; way += .25) for (let turn = -1; turn <= 1.001; turn += .25) for (const k of [.3, .5, .8, 1.2]) for (const q of [.3, .5, .8, 1.2]) {
    const socket = toGate + way, arrive = heading + turn, out = [Math.cos(socket), Math.sin(socket)], dir = [Math.cos(arrive), Math.sin(arrive)];
    const from = { x: pump.x + out[0] * (pump.size * 1.13 + bore * 1.1), y: pump.y + out[1] * (pump.size * 1.13 + bore * 1.1) };
    const d = Math.max(40, Math.hypot(gate.x - from.x, gate.y - from.y));
    const points = [from, { x: from.x + out[0] * d * k, y: from.y + out[1] * d * k }, { x: gate.x - dir[0] * d * q, y: gate.y - dir[1] * d * q }, gate];
    const middles = [];
    let long = 0, tight = 4 * bore, bad = 0, a = null, b = null;
    for (let i = 0; i <= 16; i++) {
      const c = bezier(points, i / 16);
      if (b) long += Math.hypot(c.x - b.x, c.y - b.y);
      if (a) {
        const turned = Math.abs(Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)));
        tight = Math.min(tight, Math.hypot(c.x - a.x, c.y - a.y) / 2 / Math.max(.001, turned));
      }
      if (i && Math.hypot(c.x - pump.x, c.y - pump.y) < pump.size + bore * .7) bad += 40;
      if (Math.min(c.x - view.left, view.right - c.x, c.y - view.top, view.bottom - c.y) < bore) bad += 30;
      if (i % 4 === 2) middles.push(c);
      a = b; b = c;
    }
    let good = 30 * tight / bore - bad - long * .06 - Math.abs(turn) * 5 - 16 * Math.acos(clamp(dir[0] * down[0] + dir[1] * down[1], -1));
    if (best && good <= best.good) continue;
    // Better on its slab than hanging over the edge.
    good -= 5 * middles.filter(({ x, y }) => !ledge.some(({ piece }) => holds(piece.outline, x, y))).length;
    if (!best || good > best.good) best = { good, socket, dir, long, first: [out[0] * d * k, out[1] * d * k], last: [dir[0] * d * q, dir[1] * d * q] };
  }
  return best;
}
function bezier([a, b, c, d], t) {
  const u = 1 - t, p = u * u * u, q = 3 * u * u * t, r = 3 * u * t * t, s = t * t * t;
  return { x: p * a.x + q * b.x + r * c.x + s * d.x, y: p * a.y + q * b.y + r * c.y + s * d.y };
}

// Where the empty roll comes to a stop: beside the propped slab, where the air from
// under it can push it over the nearest edge.
function restingPlace({ from, view, propped, title, shots, pump, gate, ledge, unit }) {
  let best = null;
  const r = 20 * unit, { outline } = propped.piece;
  for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24, ux = Math.cos(a), uy = Math.sin(a);
    const edge = Math.max(...outline.map(([x, y]) => ((x - propped.x) * ux + (y - propped.y) * uy) * (Math.abs((x - propped.x) * uy - (y - propped.y) * ux) < 40 ? 1 : .0)));
    for (const gap of [14, 40]) {
      const x = propped.x + ux * (edge + r + gap * unit), y = propped.y + uy * (edge + r + gap * unit);
      if (x < view.left + r || x > view.right - r || y < view.top + r || y > view.bottom - r) continue;
      const exits = [[ux > .05 ? (view.right - x) / ux : 1e9], [ux < -.05 ? (view.left - x) / ux : 1e9], [uy > .05 ? (view.bottom - y) / uy : 1e9], [uy < -.05 ? (view.top - y) / uy : 1e9]];
      const exit = Math.min(...exits.flat());
      let cost = exit + gap;
      if (overlap({ x, y, rx: r, ry: r }, title, 4)) cost += 300;
      cost += shots.filter(box => overlap({ x, y, rx: r, ry: r }, box)).length * 80;
      if (Math.hypot(x - gate.x, y - gate.y) < 80 * unit) cost += 400;
      if (Math.hypot(x - pump.x, y - pump.y) < pump.size * 1.7 + r || ledge.some(({ piece }) => holds(piece.outline, x, y))) cost += 500;
      // Not over the propped slab on its way there.
      for (let n = 2; n < 20; n++) if (holds(outline, mix(from.x, x, n / 20), mix(from.y, y, n / 20))) { cost += 400; break; }
      for (let n = 0; n < 20; n++) if (Math.hypot(mix(from.x, x, n / 20) - pump.x, mix(from.y, y, n / 20) - pump.y) < pump.size + r) { cost += 250; break; }
      // Nor across the hose.
      const side = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      if (side(pump.x, pump.y, gate.x, gate.y, from.x, from.y) * side(pump.x, pump.y, gate.x, gate.y, x, y) < 0 && side(from.x, from.y, x, y, pump.x, pump.y) * side(from.x, from.y, x, y, gate.x, gate.y) < 0) cost += 400;
      if (!best || cost < best.cost) best = { cost, x, y, ux, uy, exit };
    }
  }
  return best ?? { x: propped.x, y: view.top + r, ux: 0, uy: -1, exit: 60 };
}

/* ---------- The show ---------- */

async function run(stage, show) {
  const { section, signal, layer, under, pieces, tape } = stage;
  const { unit, phone, view: start, middle, shards, reach, pump, propped, gate, into, bend, leaks, flutters, random, bore, resting, shots } = show;
  const canvas = name => {
    const element = document.createElement('canvas');
    element.className = 'pump-canvas';
    name.append(element);
    return { element, pen: element.getContext('2d') };
  };
  const above = canvas(layer), below = canvas(under);
  const shade = proppedShadow(propped, gate, unit);
  propped.element.parentElement.append(shade.element);
  // Their order among themselves must not lift them over the tape.
  propped.element.parentElement.style.isolation = 'isolate';

  for (const shard of shards) shard.element.style.zIndex = shard.propped ? 6 : shard.ledge ? 4 : 1;
  section.classList.add('pump-section');
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
  const button = section.querySelector('.mend');

  const state = {
    t: 0, part: 'pump', lift: { at: STEPS[0], v: 0 }, unfold: { at: 0, v: 0 }, presses: 0, started: 0, auto: .52,
    stroke: null, queued: 0, bulges: [], seatFrom: 0, bulge: { at: 0, v: 0 }, bulgeGoal: 0, tilt: 0, tiltV: 0, since: 0, surge: 0, sealed: 0, held: null, next: 0,
    hose: [], swing: 0, free: false, dust: [], roll: null, hops: 0, entry: 0, stiff: 0, landed: false, belowStill: false, floorShown: false, quick: 0, finished: false
  };
  const arrive = (phone ? 200 : 330) * (phone ? 1 : unit);
  state.slide = { from: pump.side * (arrive + pump.size), at: pump.side * (arrive + pump.size) };
  startHose();

  // The one way it ends, whatever happened before. Safe to run twice.
  const finish = () => {
    for (const piece of pieces) piece.rest();
    for (const strip of tape) {
      for (const name of ['scale', 'translate', 'maskImage']) strip.element.style[name] = '';
      strip.show();
    }
    for (const { copies } of flutters) for (const copy of copies) copy.style.transform = '';
    shade.element.remove();
    above.element.remove();
    below.element.remove();
    if (!state.floorShown) { state.floorShown = true; stage.showFloor(); }
  };

  /* ----- Presses ----- */
  const press = quickly => {
    if (state.part === 'end') return;
    if (state.stroke && state.stroke.age < (quickly ? .28 : state.stroke.long)) { state.queued = Math.min(2, state.queued + 1); return; }
    state.queued = Math.max(0, state.queued - 1);
    const heavy = state.part === 'pump' && state.started === 4;
    if (state.part === 'pump') { if (state.started >= 5) { if (state.stroke) return; } else state.started++; }
    const counts = state.part === 'pump' && !(state.started === 5 && !heavy);
    state.stroke = { age: 0, long: heavy ? .82 : quickly ? .34 : .46, heavy, counts, sent: false };
    if (state.part === 'leak') state.surge = 1;
  };
  const visitor = () => {
    state.quick = state.t - (state.lastPress ?? -9) < .45 ? 1 : .3;
    state.lastPress = state.t;
    state.auto = state.t + .8;
    if (state.t < .5) { state.queued = 1; return; }
    press(true);
  };
  const place = event => {
    const box = section.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const leakAt = ([x, y]) => state.part !== 'leak' ? null : leaks.filter(leak => leak.open && !leak.sealed && !(leak.first && remaining().length > 1))
    .map(leak => ({ leak, far: Math.hypot(leak.x - x, leak.y - y) })).filter(({ far }) => far < Math.max(44, 58 * unit)).sort((a, b) => a.far - b.far)[0]?.leak ?? null;
  let finger = null;
  section.addEventListener('pointerdown', event => {
    if (event.button > 0 || event.target.closest('.comeback-skip button')) return;
    const at = place(event), leak = leakAt(at);
    if (leak) {
      state.held = leak;
      if (state.roll?.mode === 'fly' && state.roll.leak !== leak) sendTo(leak);
      return;
    }
    // A finger may be about to scroll: wait and see.
    if (event.pointerType === 'mouse') visitor(); else finger = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }, { signal });
  addEventListener('pointerup', event => {
    state.held = null;
    if (finger?.id === event.pointerId && Math.hypot(event.clientX - finger.x, event.clientY - finger.y) < 12) visitor();
    finger = null;
  }, { signal });
  addEventListener('pointercancel', () => { state.held = finger = null; }, { signal });
  addEventListener('keydown', event => {
    if ((event.key !== ' ' && event.key !== 'Enter') || event.target.closest?.('button, a, input')) return;
    event.preventDefault();
    if (!event.repeat) visitor();
  }, { signal });

  /* ----- The hose: a chain that is pulled along, with a bit of stiffness ----- */
  function socket(more = 0) {
    const a = pump.socket + pump.turn, r = pump.size * 1.13 + more;
    return { x: pump.x + state.slide.at + pump.shift + Math.cos(a) * r, y: pump.y + (pump.dy ?? 0) + Math.sin(a) * r };
  }
  function startHose() {
    const from = socket();
    for (let i = 0; i < NODES; i++) {
      const u = i / (NODES - 1), x = from.x + pump.side * (pump.size * .5 + 330 * unit * u), y = from.y + Math.sin(u * 7) * 26 * unit;
      state.hose.push({ x, y, lastX: x, lastY: y, s: 1 });
    }
  }
  function valve() {
    const u = clamp(state.unfold.at), lift = state.lift.at;
    const goal = { x: middle.x + (gate.x + into[0] * 92 * unit - middle.x) * lift, y: middle.y + (gate.y + into[1] * 92 * unit - middle.y) * lift };
    return { x: mix(show.deep.x, goal.x, u), y: mix(show.deep.y, goal.y, u) };
  }
  function moveHose(dt) {
    const { hose } = state, rest = state.free ? state.links : new Array(NODES - 1);
    const a = socket(), b = socket(bore * 1.1), end = valve();
    // While it is flung over it is drawn out, with no slack that could crumple.
    const settled = smooth(state.swing), knee = hose[GATE], tip = hose[NODES - 1];
    const near = mix(Math.hypot(knee.x - b.x, knee.y - b.y) * 1.03, bend.long * 1.01, settled) / (GATE - 1);
    const hang = Math.max(150 * unit, Math.hypot(end.x - gate.x, end.y - gate.y) * mix(1.1, 1.02, state.stiff));
    const far = (state.swing ? mix(Math.hypot(tip.x - knee.x, tip.y - knee.y) * 1.03, hang, settled) : 250 * unit) / (NODES - 1 - GATE);
    if (!state.free) for (let i = 0; i < NODES - 1; i++) rest[i] = i === 0 ? bore * 1.1 : i < GATE ? near : far;
    const drag = Math.exp(-(state.free ? 1.2 : 7) * dt);
    for (const node of hose) {
      const vx = (node.x - node.lastX) * drag, vy = (node.y - node.lastY) * drag;
      node.lastX = node.x; node.lastY = node.y;
      node.x += vx; node.y += vy;
    }
    const swing = state.swing;
    const pin = (i, x, y) => { hose[i].x = x; hose[i].y = y; };
    for (let round = 0; round < 10; round++) {
      pin(0, a.x, a.y);
      pin(1, b.x, b.y);
      if (!state.free && swing > 0) {
        const from = state.swingFrom, u = smooth(swing);
        pin(GATE, mix(from.gate.x, gate.x, u), mix(from.gate.y, gate.y, u));
        // The end is flung round over the pump, and down into the hole.
        const cx = gate.x, cy = Math.min(from.end.y, gate.y) - 60 * unit, w = swing * swing * (3 - 2 * swing);
        const fx = mix(mix(from.end.x, cx, w), mix(cx, end.x, w), w), fy = mix(mix(from.end.y, cy, w), mix(cy, end.y, w), w);
        pin(NODES - 1, swing >= 1 ? end.x : fx, swing >= 1 ? end.y : fy);
      }
      for (let i = 0; i < NODES - 1; i++) pull(hose[i], hose[i + 1], rest[i], 1);
      for (let i = 0; i < NODES - 2; i++) {
        const apart = (rest[i] + rest[i + 1]) * .9, dx = hose[i + 2].x - hose[i].x, dy = hose[i + 2].y - hose[i].y;
        if (dx * dx + dy * dy < apart * apart) pull(hose[i], hose[i + 2], apart, .35 + .4 * state.stiff);
      }
      // Thick rubber never kinks: every joint is drawn in between its neighbours.
      if (swing > 0) for (let i = 2; i < NODES - 1; i++) {
        const even = state.free ? .12 : .16 + .2 * (1 - settled);
        hose[i].x += ((hose[i - 1].x + hose[i + 1].x) / 2 - hose[i].x) * even;
        hose[i].y += ((hose[i - 1].y + hose[i + 1].y) / 2 - hose[i].y) * even;
      }
    }
    pin(0, a.x, a.y);
    pin(1, b.x, b.y);
    // Torn loose, it follows the pump link by link.
    if (state.free) for (let i = 1; i < NODES - 1; i++) {
      const dx = hose[i + 1].x - hose[i].x, dy = hose[i + 1].y - hose[i].y, d = Math.hypot(dx, dy);
      if (d > state.links[i]) pin(i + 1, hose[i].x + dx / d * state.links[i], hose[i].y + dy / d * state.links[i]);
    }
    else state.links = hose.slice(1).map((node, i) => Math.hypot(node.x - hose[i].x, node.y - hose[i].y));
    // It settles into one easy bend from the pump to the gate, and another down to the cushion.
    if (!state.free && swing > 0) {
      const u = settled, { first, last, dir } = bend, d = Math.hypot(end.x - gate.x, end.y - gate.y);
      const tail = hose[NODES - 1], sag = 34 * unit * (1 - state.stiff) * (1 - .6 * state.lift.at), side = [-(tail.y - gate.y) / (d || 1), (tail.x - gate.x) / (d || 1)];
      const near = [b, { x: b.x + first[0], y: b.y + first[1] }, { x: hose[GATE].x - last[0], y: hose[GATE].y - last[1] }, hose[GATE]];
      const down = [hose[GATE], { x: hose[GATE].x + dir[0] * d * .3, y: hose[GATE].y + dir[1] * d * .3 }, { x: mix(gate.x, tail.x, .66) + side[0] * sag, y: mix(gate.y, tail.y, .66) + side[1] * sag }, tail];
      for (let i = 2; i < NODES - 1; i++) {
        if (i === GATE) continue;
        const goal = i < GATE ? bezier(near, (i - 1) / (GATE - 1)) : bezier(down, (i - GATE) / (NODES - 1 - GATE)), share = i < GATE ? u : u * mix(1, .1, Math.sqrt((i - GATE) / (NODES - 1 - GATE)));
        hose[i].x = mix(hose[i].x, goal.x, share);
        hose[i].y = mix(hose[i].y, goal.y, share);
      }
    }
    hose.forEach((node, i) => {
      const goal = state.free || i <= GATE || !swing ? 1 : mix(1, mix(.3, state.lift.at, clamp(state.unfold.at)), smooth(swing) * Math.sqrt((i - GATE) / (NODES - 1 - GATE)));
      node.s = towards(node.s, goal, 18, dt);
    });
  }
  function pull(a, b, rest, strength) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, off = (d - rest) / d * .5 * strength;
    a.x += dx * off; a.y += dy * off; b.x -= dx * off; b.y -= dy * off;
  }

  /* ----- The roll of tape ----- */
  const remaining = () => leaks.filter(leak => !leak.sealed);
  const ready = leak => !leak.first || remaining().length === 1;
  function nearest(x, y) {
    const open = remaining().filter(ready);
    // The worst one waits until the others are done.
    const others = open.filter(leak => !leak.second);
    return (others.length ? others : open).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  }
  const rollSize = () => mix((phone ? 21 : 29 * Math.max(.8, unit)), (phone ? 14 : 19 * Math.max(.8, unit)), clamp(state.sealed / Math.max(1, leaks.length)));
  function sendTo(leak) {
    const roll = state.roll, { strip } = leak, r = rollSize();
    const v = unitOf(roll.vx, roll.vy), far = strip.long / 2 + r * .5;
    // Come in from whichever end is the easier way.
    const ways = [1, -1].map(way => {
      const d = [leak.along[0] * way, leak.along[1] * way], x = strip.x - d[0] * far, y = strip.y - d[1] * far, go = unitOf(x - roll.x, y - roll.y);
      const outside = Math.max(0, start.left + 4 - x, x - start.right + 4, start.top + 4 - y, y - start.bottom + 4);
      return { way, d, x, y, cost: Math.hypot(x - roll.x, y - roll.y) - 70 * unit * (go[0] * d[0] + go[1] * d[1]) - 30 * unit * (go[0] * v[0] + go[1] * v[1]) + outside * 3 };
    }).sort((a, b) => a.cost - b.cost)[0];
    const end = { x: ways.x, y: ways.y }, legs = [];
    const direct = Math.hypot(end.x - roll.x, end.y - roll.y), bounce = roll.entering ? null : bounceOff(roll, end, direct, r);
    const curve = (p, a, q, b) => {
      const k = Math.hypot(q.x - p.x, q.y - p.y) * .36;
      const points = [p, { x: p.x + a[0] * k, y: p.y + a[1] * k }, { x: q.x - b[0] * k, y: q.y - b[1] * k }, q];
      let long = 0, last = p;
      for (let i = 1; i <= 12; i++) { const at = bezier(points, i / 12); long += Math.hypot(at.x - last.x, at.y - last.y); last = at; }
      return { points, long };
    };
    if (bounce) {
      const inwards = unitOf(bounce.x - roll.x, bounce.y - roll.y), away = unitOf(end.x - bounce.x, end.y - bounce.y);
      const first = unitOf(v[0] * .35 + inwards[0], v[1] * .35 + inwards[1]);
      legs.push({ ...curve(roll, first, bounce, inwards), hit: bounce }, curve(bounce, away, end, ways.d));
    } else legs.push(curve({ x: roll.x, y: roll.y }, roll.entering ? unitOf(end.x - roll.x, end.y - roll.y) : v, end, ways.d));
    legs[0].points[0] = { x: roll.x, y: roll.y };
    const total = legs.reduce((sum, { long }) => sum + long, 0), pace = (phone ? 620 : 1120 * unit) * (1 + .11 * state.hops);
    Object.assign(roll, { mode: 'fly', leak, way: ways.way, d: ways.d, legs, total, gone: 0, leg: 0, pace: Math.min(pace, total / .1), entering: false });
  }
  // A way there that glances off the edge of a popup.
  function bounceOff(from, end, direct, r) {
    let best = null;
    for (const [index, box] of shots.entries()) {
      const walls = [
        { nx: 0, ny: -1, at: box.y - box.ry - r, a: box.x - box.rx, b: box.x + box.rx }, { nx: 0, ny: 1, at: box.y + box.ry + r, a: box.x - box.rx, b: box.x + box.rx },
        { nx: -1, ny: 0, at: box.x - box.rx - r, a: box.y - box.ry, b: box.y + box.ry }, { nx: 1, ny: 0, at: box.x + box.rx + r, a: box.y - box.ry, b: box.y + box.ry }
      ];
      for (const wall of walls) {
        const flat = wall.ny !== 0, h = flat ? (from.y - wall.at) * wall.ny : (from.x - wall.at) * wall.nx, k = flat ? (end.y - wall.at) * wall.ny : (end.x - wall.at) * wall.nx;
        if (h < 12 * unit || k < -4 * unit) continue;
        const u = h / (h + Math.max(0, k) + .001), along = flat ? mix(from.x, end.x, u) : mix(from.y, end.y, u);
        if (along < wall.a + 20 * unit || along > wall.b - 20 * unit) continue;
        const spot = flat ? { x: along, y: wall.at } : { x: wall.at, y: along };
        if (spot.x < start.left + r || spot.x > start.right - r || spot.y < start.top + r || spot.y > start.bottom - r) continue;
        const long = Math.hypot(spot.x - from.x, spot.y - from.y) + Math.hypot(end.x - spot.x, end.y - spot.y);
        const back = Math.hypot(end.x - spot.x, end.y - spot.y);
        if (long > direct * 1.5 + 30 * unit || back < 70 * unit) continue;
        if (!best || long < best.long) best = { ...spot, long, index, nx: wall.nx, ny: wall.ny };
      }
    }
    return best;
  }
  function moveRoll(dt) {
    const roll = state.roll;
    if (!roll || roll.mode === 'gone') return;
    const hurry = (1 + .7 * state.surge) * Math.max(1, leaks.length / 9) * (state.t > 7.6 ? 1.9 : 1), oldX = roll.x, oldY = roll.y;
    if (roll.mode === 'fly' || roll.mode === 'coast') {
      const leg = roll.legs[roll.leg], left = 1 - roll.gone / roll.total;
      // It is blown off fast, and friction slows it down a little.
      const step = roll.pace * (roll.mode === 'coast' ? .12 + 1.5 * left : .72 + .62 * left) * hurry * dt;
      roll.gone += step;
      roll.along = (roll.along ?? 0) + step;
      const u = roll.along / leg.long;
      Object.assign(roll, bezier(leg.points, Math.min(1, u)));
      if (u >= 1) {
        roll.along = 0;
        if (leg.hit) {
          const shot = flutters[leg.hit.index + 1].nudge;
          shot.x.v -= leg.hit.nx * 130; shot.y.v -= leg.hit.ny * 130;
          roll.spin *= -.8;
          roll.squash = 1;
        }
        if (++roll.leg >= roll.legs.length) {
          if (roll.mode === 'coast') { roll.mode = 'rest'; roll.wobble = 0; } else {
            roll.mode = 'lay';
            roll.laid = 0;
            roll.leak.strip.show();
            roll.leak.laying = true;
            roll.leak.from = roll.way;
          }
        }
      }
      if (roll.mode === 'coast' && left < .02) { roll.mode = 'rest'; }
    } else if (roll.mode === 'lay') {
      const { leak } = roll, { strip } = leak, long = strip.long + rollSize();
      roll.laid += (phone ? 420 : 640 * unit) * (1 + .09 * state.hops) * hurry * dt;
      const u = Math.min(1, roll.laid / long), off = (u - .5) * long;
      roll.x = strip.x + roll.d[0] * off;
      roll.y = strip.y + roll.d[1] * off;
      leak.laid = clamp((roll.laid - rollSize() * .5) / strip.long);
      leak.dome.v += 30 * dt;
      if (u >= 1) seal(leak);
    } else if (roll.mode === 'rest') {
      roll.spin = towards(roll.spin, 0, 3.4, dt);
      roll.tip = (roll.tip ?? .5) * Math.exp(-3.2 * dt);
      roll.tipTurn = (roll.tipTurn ?? 0) + (14 + 8 / (roll.tip + .12)) * dt;
    } else if (roll.mode === 'pushed') {
      roll.x += roll.vx * dt; roll.y += roll.vy * dt;
      roll.vx *= Math.exp(-.5 * dt); roll.vy *= Math.exp(-.5 * dt);
      roll.spin = towards(roll.spin, 9, 6, dt);
      const r = rollSize() + 14;
      if (roll.x < state.view.left - r || roll.x > state.view.right + r || roll.y < state.view.top - r || roll.y > state.view.bottom + r || roll.y < -r || roll.y > show.height + r) roll.mode = 'gone';
    }
    // The pump stands in the way: round it, with a knock.
    if (roll.mode === 'fly' || roll.mode === 'coast') {
      const dx = roll.x - pump.x, dy = roll.y - pump.y, d = Math.hypot(dx, dy), near = pump.size + rollSize() + 3;
      if (d < near) {
        roll.x = pump.x + dx / d * near;
        roll.y = pump.y + dy / d * near;
        if (!roll.knocked) { roll.knocked = true; pump.shiftV -= dx / d * 90 * unit; roll.squash = .8; }
      } else if (d > near + 20) roll.knocked = false;
    }
    if (roll.mode === 'fly' || roll.mode === 'lay' || roll.mode === 'coast') {
      roll.vx = (roll.x - oldX) / dt; roll.vy = (roll.y - oldY) / dt;
      const speed = Math.hypot(roll.vx, roll.vy);
      roll.spin = towards(roll.spin, Math.sign(roll.spin || 1) * speed / rollSize() * .55, 9, dt);
    }
    roll.squash = (roll.squash ?? 0) * Math.exp(-14 * dt);
    roll.turn += roll.spin * dt;
  }
  function seal(leak) {
    const roll = state.roll;
    leak.laying = false;
    leak.laid = 1;
    leak.sealed = true;
    leak.strip.element.style.maskImage = '';
    if (leak.first) leak.first.calm = true;
    // The cut end springs off the roll, and the air squeezed out behind it blows it away.
    state.sealed++;
    state.hops++;
    if (state.held === leak) state.held = null;
    roll.cut = 1;
    const tail = { x: leak.x + roll.d[0] * leak.strip.long * .5, y: leak.y + roll.d[1] * leak.strip.long * .5 };
    for (let i = 0; i < 14; i++) puff(tail.x, tail.y, roll.d[0], roll.d[1], (420 + 420 * random()) * unit, .34, 3.4, .3);
    if (remaining().length) return sendTo(state.held && state.held !== leak && ready(state.held) ? state.held : nearest(roll.x, roll.y));
    // All shut. What is left of the roll slides off and stops.
    state.part = 'hold';
    state.since = 0;
    state.bulgeGoal = .011;
    const v = unitOf(roll.vx, roll.vy), k = Math.hypot(resting.x - roll.x, resting.y - roll.y) * .4, last = unitOf(resting.x - roll.x, resting.y - roll.y);
    const points = [{ x: roll.x, y: roll.y }, { x: roll.x + v[0] * k, y: roll.y + v[1] * k }, { x: resting.x - last[0] * k * .6, y: resting.y - last[1] * k * .6 }, { x: resting.x, y: resting.y }];
    let long = 0, before = points[0];
    for (let i = 1; i <= 12; i++) { const at = bezier(points, i / 12); long += Math.hypot(at.x - before.x, at.y - before.y); before = at; }
    Object.assign(roll, { mode: 'coast', legs: [{ points, long }], leg: 0, along: 0, gone: 0, total: long, pace: Math.max(260 * unit, long / .62) });
  }

  /* ----- Air ----- */
  function puff(x, y, ux, uy, speed, spread, size, life, thick = .75) {
    if (state.dust.length > (phone ? 260 : 460)) return;
    const a = Math.atan2(uy, ux) + (random() - .5) * spread;
    state.dust.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, size: size * (.7 + .6 * random()) * unit, life: life * (.7 + .6 * random()), age: 0, thick });
  }
  // The thin streams a leak blows out right now: where from, and which way.
  function streams(leak) {
    const { along, out, strip } = leak, list = [];
    const across = [-out[1], out[0]];
    if (leak.sealed && leak.second && !leak.calm) {
      // One strip is not enough: it comes out from under both sides.
      const side = [-along[1], along[0]];
      for (const [at, way] of [[-.26, 1], [.2, 1], [.3, -1], [-.16, -1]]) {
        list.push({ x: leak.x + along[0] * strip.long * at + side[0] * way * strip.wide * .55, y: leak.y + along[1] * strip.long * at + side[1] * way * strip.wide * .55, ux: side[0] * way + along[0] * at, uy: side[1] * way + along[1] * at, share: .8 });
      }
      return list;
    }
    if (leak.sealed) return list;
    for (const [at, lean, share] of leak.body === 'crack' ? [[-3, -.05, .74], [2, .03, 1]] : [[-3, -.07, .7], [2, .03, 1]]) {
      const back = leak.body === 'crack' ? 0 : -6;
      list.push({ x: leak.x + (across[0] * at + out[0] * back) * unit, y: leak.y + (across[1] * at + out[1] * back) * unit, ux: out[0] + across[0] * lean, uy: out[1] + across[1] * lean, share });
    }
    return list;
  }
  function moveAir(dt) {
    const step = state.part === 'leak' ? 1 + 1.1 * state.sealed / Math.max(1, leaks.length) : 0;
    for (const leak of leaks) {
      const blowing = leak.open && state.part === 'leak' && (!leak.sealed || (leak.second && !leak.calm)) && !(leak.first && !leak.first.sealed);
      let goal = blowing ? step * (leak.first ? 0 : 1) * (state.held && state.held !== leak ? 1.35 : 1) * (1 + .5 * state.surge) : 0;
      if (state.held === leak) goal = 0;
      if (leak.laying) goal *= 1 - .8 * leak.laid;
      leak.power = towards(leak.power, goal, goal > leak.power ? 13 : 20, dt);
      leak.owed = (leak.owed ?? 0) + (leak.power > .08 ? 42 * dt : 0);
      if (leak.owed >= 1) {
        leak.owed -= .5 + random();
        const all = streams(leak), jet = all[Math.floor(random() * all.length)];
        if (jet) {
          const ahead = (30 + 60 * random()) * unit * jet.share;
          puff(jet.x + jet.ux * ahead, jet.y + jet.uy * ahead, jet.ux, jet.uy, 420 * unit * Math.sqrt(leak.power) * jet.share, .2, 8, .42, .42);
        }
      }
      // The strip over it: pushed up by the air, then pulled flat.
      const { strip, dome } = leak;
      if (!leak.laid) continue;
      const wild = leak.sealed && leak.second && !leak.calm;
      const goalDome = leak.laying ? 1 : wild ? .8 + .16 * Math.sin(state.t * 71) : 0;
      spring(dome, goalDome, leak.laying ? 26 : 30, .42, dt);
      const tight = state.part === 'hold' ? .03 * smooth(state.since / .12) * (1 + .3 * Math.sin(state.t * 88)) : 0;
      strip.element.style.scale = Math.abs(dome.at) < .004 && !tight ? '' : `${(1 + tight - .02 * dome.at).toFixed(4)} ${(1 + .25 * dome.at - tight).toFixed(4)}`;
      if (leak.laying) {
        const edge = (leak.laid * 100).toFixed(1);
        strip.element.style.maskImage = `linear-gradient(${roll90(leak.from)}deg, #000 ${edge}%, transparent ${edge}%)`;
      }
      const up = state.bulge.at * swellAt(leak.x, leak.y);
      strip.element.style.translate = Math.abs(up) < .0002 ? '' : `${((leak.x - middle.x) * up).toFixed(2)}px ${((leak.y - middle.y) * up).toFixed(2)}px`;
    }
    for (const bit of state.dust) {
      const drag = Math.exp(-5 * dt);
      bit.age += dt;
      bit.vx *= drag; bit.vy *= drag;
      bit.x += bit.vx * dt; bit.y += bit.vy * dt;
    }
    state.dust = state.dust.filter(bit => bit.age < bit.life);
  }
  const roll90 = way => (way > 0 ? 90 : 270);
  const swellAt = (x, y) => Math.max(0, 1 - (Math.hypot(x - middle.x, y - middle.y) / (reach * .85)) ** 2);

  /* ----- The floor ----- */
  // Folded up on the end of the hose at first, then as large as the whole floor.
  // However it swells, it stays on the end of the hose.
  function cushion() {
    const lift = state.lift.at, u = clamp(state.unfold.at, 0, 1.06), end = state.hose[NODES - 1], margin = 78 * unit;
    const rx = mix(40 * unit * end.s, (show.width / 2 + margin) * lift * 1.03, u), ry = mix(27 * unit * end.s, (show.height / 2 + margin) * lift * 1.05, u);
    const wholeX = middle.x + (show.width / 2 - middle.x) * lift, wholeY = middle.y + (show.height / 2 - middle.y) * lift;
    return { u, rx, ry, wholeX, wholeY, cx: clamp(mix(end.x, wholeX, u), end.x - rx * .85, end.x + rx * .85), cy: clamp(mix(end.y, wholeY, u), end.y - ry * .85, end.y + ry * .85) };
  }
  function moveShards(dt) {
    const { lift, presses } = state, t = state.t;
    // While it unfolds, the pieces lying on it spread out with it.
    const spot = state.presses && state.unfold.at < .999 && !state.swelled ? cushion() : null;
    for (const shard of shards) {
      if (shard.ledge) {
        place3(shard, state.slide.at ? `translate(${state.slide.at.toFixed(2)}px, 0)` : '', '1');
        continue;
      }
      if (state.seatFrom) {
        const begin = state.seatFrom + .34 * shard.far / reach, u = span(t, begin, begin + .24);
        // Pressed in: slow at first, then it snaps home.
        shard.seat = u * u * (1.6 - .6 * u);
        if (u >= 1) shard.seat = 1;
      }
      const loose = LOOSE[presses];
      for (const [body, goal] of [[shard.ox, shard.lieX * loose], [shard.oy, shard.lieY * loose], [shard.turn, shard.lieTurn * loose]]) spring(body, goal, 11, .5, dt);
      const seat = shard.seat, out = shard.far / reach;
      // The top of the cushion is round, so what lies further out lies lower.
      const round = lift.at * (1 - .2 * (1 - lift.at) * out * out), spread = 1 + .1 * loose;
      const up = state.bulge.at * swellAt(shard.x, shard.y);
      const size = mix(round, 1, seat) + up, x = (shard.dx * mix(spread, 1, seat) + shard.ox.at * (1 - seat)) * size, y = (shard.dy * mix(spread, 1, seat) + shard.oy.at * (1 - seat)) * size;
      const turn = shard.turn.at * (1 - seat), lean = (1 - seat) * (1 - lift.at) * 26 * out;
      shard.px = middle.x + x; shard.py = middle.y + y; shard.scale = size; shard.angle = turn; shard.lean = lean;
      if (spot) {
        const open = Math.min(1, spot.u);
        shard.px = spot.cx + (shard.px - spot.wholeX) * open;
        shard.py = spot.cy + (shard.py - spot.wholeY) * open;
        // Much smaller than this, and the browser has to prepare every picture anew, which takes a while.
        shard.scale = Math.max(.1, size * open);
      }
      const shown = state.presses ? smooth((state.unfold.at - .42) / .16) : 0;
      shard.shown = shown;
      if (shard.propped && state.tilt > .001) {
        const d = unitOf(gate.x - shard.x, gate.y - shard.y), angle = 9 * state.tilt, rise = Math.sin(angle * Math.PI / 180) * shard.half;
        place3(shard, `translate(${(shard.px - shard.x).toFixed(2)}px, ${(shard.py - shard.y).toFixed(2)}px) perspective(620px) translateZ(${rise.toFixed(2)}px) rotate3d(${d[1].toFixed(4)}, ${(-d[0]).toFixed(4)}, 0, ${angle.toFixed(3)}deg) rotate(${turn.toFixed(2)}deg) scale(${shard.scale.toFixed(4)})`, shown.toFixed(3));
        continue;
      }
      if (seat === 1 && Math.abs(up) < .0002) { place3(shard, '', '1'); continue; }
      const [ax, ay] = unitOf(-shard.dy, shard.dx);
      place3(shard, `translate(${(shard.px - shard.x).toFixed(2)}px, ${(shard.py - shard.y).toFixed(2)}px) ` +
        (lean > .05 ? `perspective(700px) rotate3d(${ax.toFixed(3)}, ${ay.toFixed(3)}, 0, ${(-lean).toFixed(2)}deg) ` : '') + `rotate(${turn.toFixed(2)}deg) scale(${shard.scale.toFixed(4)})`, shown.toFixed(3));
    }
    shade.place(state.tilt);
  }
  {
    const d = unitOf(gate.x - propped.x, gate.y - propped.y);
    propped.half = Math.max(...propped.piece.outline.map(([x, y]) => -((x - propped.x) * d[0] + (y - propped.y) * d[1])));
  }
  function place3(shard, transform, opacity) {
    const css = transform + '|' + opacity;
    if (shard.css === css) return;
    shard.css = css;
    shard.element.style.transform = transform;
    shard.element.style.opacity = opacity === '1' || opacity === '1.000' ? '' : opacity;
  }
  function moveFlutters(dt) {
    for (const target of flutters) {
      let css = '';
      const { nudge, box } = target;
      for (const axis of [nudge.x, nudge.y]) spring(axis, 0, 34, .3, dt);
      if (Math.abs(nudge.x.at) + Math.abs(nudge.y.at) > .05) css += `translate(${nudge.x.at.toFixed(2)}px, ${nudge.y.at.toFixed(2)}px) `;
      for (const corner of target.corners) {
        const { leak, sx, sy } = corner, lifted = leak.power > .05 && !leak.sealed ? leak.power : 0;
        corner.amount = towards(corner.amount, leak.laying ? lifted * .4 : lifted, 16, dt);
        if (corner.amount < .01) continue;
        const beat = .62 + .24 * Math.sin(state.t * 47 + leak.seedA) + .2 * Math.sin(state.t * 73 + leak.seedA * 3);
        // It lifts at this corner and hinges on the opposite one.
        const high = Math.min(1.5, corner.amount) * beat * (target.kind === 'title' ? 24 : 17) * unit, [ux, uy] = unitOf(sx * box.rx, sy * box.ry);
        const angle = Math.atan(high / (2 * Math.hypot(box.rx, box.ry))) * 180 / Math.PI;
        css += `translate(${-sx * box.rx}px, ${-sy * box.ry}px) perspective(520px) rotate3d(${uy.toFixed(4)}, ${(-ux).toFixed(4)}, 0, ${angle.toFixed(3)}deg) translate(${sx * box.rx}px, ${sy * box.ry}px) `;
      }
      if (css === target.css) continue;
      target.css = css;
      for (const copy of target.copies) copy.style.transform = css;
    }
  }

  /* ----- What happens when ----- */
  function direct(dt) {
    const { t } = state;
    // It slides in with its slab, which stops dead, while the pump skids on a little.
    if (!state.stopped) {
      const u = clamp(t / .36);
      state.slide.at = state.slide.from * (1 - u) ** 1.35;
      if (u >= 1) {
        state.stopped = true;
        state.slide.at = 0;
        pump.shiftV = -pump.side * 420 * unit;
        stage.shake(4);
        const { hose } = state;
        state.swingFrom = { end: { ...hose[NODES - 1] }, gate: { ...hose[GATE] } };
      }
    } else if (state.part !== 'end') {
      const body = { at: pump.shift, v: pump.shiftV };
      spring(body, 0, 30, .38, dt);
      pump.shift = body.at; pump.shiftV = body.v;
      const before = state.swing;
      state.swing = Math.min(1, state.swing + dt / .34);
      if (before < 1 && state.swing === 1) state.lift.v += .12;
    }
    button.style.scale = String(1 - .1 * smooth(t / .09));
    button.style.opacity = String(1 - .45 * smooth(t / .09));

    if (state.part === 'pump') {
      if (t >= state.auto && state.started < 5) { press(false); if (state.stroke) state.auto = t + .6; }
      if (state.queued && t >= .5 && (!state.stroke || state.stroke.age >= .28)) press(true);
      spring(state.lift, STEPS[state.presses], state.presses === 5 ? 9 : 13, state.presses === 5 ? .8 : .36, dt);
      spring(state.unfold, state.presses ? 1 : 0, 15, .6, dt);
      if (state.seatFrom && t > state.seatFrom + .16 && !state.swelled) { state.swelled = true; state.bulgeGoal = .02; }
      if (state.seatFrom && t > state.seatFrom + .46) { state.bulgeGoal = 0; }
      if (state.seatFrom && t > state.seatFrom + .6 && !state.thudded) { state.thudded = true; stage.shake(5); }
      if (state.seatFrom && t > state.seatFrom + .84) { state.part = 'leak'; state.since = 0; }
    } else if (state.part === 'leak') {
      // First one gives way, then the rest.
      const order = state.order ??= [...leaks].filter(leak => !leak.first).sort((a, b) => (b.second ? 1 : 0) - (a.second ? 1 : 0) || Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y));
      order.forEach((leak, i) => {
        if (leak.open || state.since < (i ? .2 + .045 * i : 0)) return;
        leak.open = true;
        for (const { x, y, ux, uy } of streams(leak)) for (let n = 0; n < 3; n++) puff(x, y, ux, uy, 640 * unit, .3, 4.5, .4);
      });
      for (const leak of leaks) if (leak.first?.sealed) leak.open = true;
      if (!state.roll && state.since > .4) enterRoll();
      if (!leaks.length && state.since > .3) { state.part = 'hold'; state.since = 0; state.bulgeGoal = .011; }
      if (state.queued && (!state.stroke || state.stroke.age >= .28)) press(true);
    } else if (state.part === 'hold') {
      if (state.since > .42) {
        // The only way out is back through the pump.
        state.part = 'end';
        state.since = 0;
        state.free = true;
        state.stroke = null;
        const away = phone ? unitOf(-.12 * -pump.side, 1) : unitOf(pump.side, -.12);
        pump.ax = away[0]; pump.ay = away[1];
        state.bulgeGoal = 0;
        // The slab it stood on feels the kick.
        stage.shake(4);
      }
    } else {
      const push = state.since < .2 ? 9000 : 3200;
      pump.vx += pump.ax * push * unit * dt; pump.vy += pump.ay * push * unit * dt;
      pump.shift += pump.vx * dt; pump.dy = (pump.dy ?? 0) + pump.vy * dt;
      pump.spin = towards(pump.spin, 17 * pump.side, 9, dt);
      pump.turn += pump.spin * dt;
      const tail = state.hose[NODES - 1], out = (tail.x - gate.x) * into[0] + (tail.y - gate.y) * into[1] < 2;
      if (state.hose.length && !state.hoseGone) {
        const before = state.hose[NODES - 3], [ux, uy] = unitOf(tail.x - before.x, tail.y - before.y);
        if (out) for (let i = 0; i < 2; i++) puff(tail.x + random() * 20 * ux, tail.y + random() * 20 * uy, ux, uy, (200 + 420 * random()) * unit, .5, 5.5, .4);
        // The air shooting out of its end throws it about.
        const kick = Math.sin(state.t * 52) * 1.5 * unit;
        if (out) { tail.x += -uy * kick; tail.y += ux * kick; }
      }
      // Not before the kick of the pump has died down: two shakes at once make the browser stutter.
      if (!state.falling && state.since > .3) state.falling = true;
      if (state.falling && !state.landed) {
        state.tiltV += 62 * dt;
        state.tilt -= state.tiltV * dt;
        if (state.tilt <= 0) {
          state.tilt = 0;
          state.landed = true;
          state.landedAt = state.t;
          stage.shake(8);
          stage.dust(propped.box, phone ? 16 : 26, 250 * unit);
          state.bulge.v = -.06;
          const roll = state.roll;
          if (roll && roll.mode !== 'gone') {
            roll.mode = 'pushed';
            const fast = Math.max(330 * unit, resting.exit * 2.3);
            roll.vx = resting.ux * fast; roll.vy = resting.uy * fast;
            for (let i = 0; i < 16; i++) puff(resting.x - resting.ux * 46 * unit, resting.y - resting.uy * 46 * unit, resting.ux, resting.uy, (300 + 380 * random()) * unit, .5, 5, .45);
          }
        }
      }
      if (state.landed && !state.floorShown && state.t > state.landedAt + .43) {
        state.bulge.at = state.bulge.v = 0;
        moveShards(0);
        for (const piece of pieces) piece.rest();
        for (const strip of tape) { strip.element.style.translate = strip.element.style.scale = ''; strip.show(); }
        state.floorShown = true;
        stage.showFloor();
        below.element.style.display = shade.element.style.display = 'none';
      }
      const pumpGone = !inSight(pump.x + pump.shift, pump.y + pump.dy, pump.size * 1.6);
      state.hoseGone = pumpGone && state.hose.every(node => !inSight(node.x, node.y, 20));
      if (state.floorShown && state.hoseGone && (!state.roll || state.roll.mode === 'gone') && !state.dust.length) state.finished = true;
      if (state.since > 2.2) state.finished = true;
    }
    if (state.part !== 'end' && t > LIMIT - .9) state.finished = true;

    // The stroke: down fast, a push of air down the hose, and up again.
    const { stroke } = state;
    let down = 0;
    if (stroke) {
      stroke.age += dt;
      const u = stroke.age / stroke.long, bottom = stroke.heavy ? .5 : .36;
      down = u < bottom ? smooth(u / bottom) : 1 - smooth((u - bottom) / (1 - bottom));
      if (!stroke.sent && u >= bottom * .8) {
        stroke.sent = true;
        state.bulges.push({ at: 0, long: stroke.heavy ? .3 : .25, big: stroke.heavy ? 1.5 : 1, counts: stroke.counts });
      }
      if (u >= 1) state.stroke = null;
    }
    pump.down = towards(pump.down ?? 0, down, 60, dt);
    for (const bulge of state.bulges) {
      bulge.at += dt / bulge.long;
      if (bulge.at >= 1 && !bulge.done) {
        bulge.done = true;
        if (!bulge.counts || state.presses >= 5) continue;
        state.presses++;
        const force = (state.quick || .3) * (state.presses === 5 ? .3 : 1);
        for (const shard of shards) {
          const kick = (120 + 260 * force) * unit * (.4 + random());
          shard.ox.v += shard.dx / (shard.far || 1) * kick + (random() - .5) * kick;
          shard.oy.v += shard.dy / (shard.far || 1) * kick + (random() - .5) * kick;
          shard.turn.v += (random() - .5) * (160 + 420 * force);
        }
        if (state.presses === 5) { state.seatFrom = t + .1; }
      }
    }
    state.bulges = state.bulges.filter(bulge => bulge.at < 1.3);
    if (state.seatFrom && state.part !== 'end') {
      const u = span(t, state.seatFrom + .2, state.seatFrom + .5);
      state.tilt = u < 1 ? smooth(u) * (1 + .25 * Math.sin(u * Math.PI)) : 1 + (state.part === 'leak' ? .045 * Math.sin(t * 41) : state.part === 'hold' ? .1 + .05 * Math.sin(t * 90) : 0);
    }
    const full = state.part === 'hold' ? 1.45 : state.part === 'leak' ? state.sealed / Math.max(1, leaks.length) : state.part === 'end' ? 0 : 0;
    pump.swell = towards(pump.swell, full, state.part === 'end' ? 6 : 10, dt);
    state.stiff = towards(state.stiff, state.part === 'hold' ? 1 : .6 * full, 8, dt);
    state.surge *= Math.exp(-3.2 * dt);
    spring(state.bulge, state.bulgeGoal, 17, state.part === 'hold' ? .5 : .55, dt);
    if (state.seatFrom && state.part === 'leak' && Math.abs(state.bulge.at) < .0004 && Math.abs(state.bulge.v) < .004) state.bulge.at = state.bulge.v = 0;
  }
  const inSight = (x, y, r) => x > state.view.left - r && x < state.view.right + r && y > state.view.top - r && y < state.view.bottom + r;
  function enterRoll() {
    // In from the side away from the pump, straight for the first leak.
    const side = -pump.side, x = (side > 0 ? start.right : start.left) + side * 50;
    const first = state.held && ready(state.held) ? state.held : nearest(x, mix(start.top, start.bottom, phone ? .25 : .3));
    state.roll = { x, y: first.y + (first.y > start.top + 130 ? -70 : 60) * unit, vx: -side * 900, vy: 0, spin: 20 * side, turn: 0, entering: true, cut: 0 };
    sendTo(first);
  }

  /* ----- Painting ----- */
  const sheet = { left: 0, top: 0, width: 0, height: 0, ratio: 1 };
  function fitSheets(view) {
    const spare = 70;
    if (sheet.width && view.top >= sheet.top && view.bottom <= sheet.top + sheet.height) return;
    sheet.left = 0;
    sheet.width = Math.ceil(stage.width);
    sheet.top = Math.max(0, Math.floor(view.top - spare));
    const high = Math.ceil(Math.min(show.height, view.bottom + spare) - sheet.top);
    const ratio = Math.min(2, devicePixelRatio || 1, Math.sqrt(4.2e6 / (sheet.width * high)));
    sheet.height = high;
    sheet.ratio = ratio;
    for (const { element } of [above, below]) {
      element.width = Math.round(sheet.width * ratio);
      element.height = Math.round(high * ratio);
      element.style.cssText = `left:0;top:${sheet.top}px;width:${sheet.width}px;height:${high}px`;
    }
    state.belowStill = false;
  }
  const home = pen => pen.setTransform(sheet.ratio, 0, 0, sheet.ratio, 0, -sheet.top * sheet.ratio);
  const wipe = pen => { home(pen); pen.clearRect(0, sheet.top, sheet.width, sheet.height); };
  const plumes = { light: softPlume([104, 124, 176]), dark: softPlume([178, 196, 234]) };
  const puffs = { light: softPuff('112 130 178'), dark: softPuff('172 188 224') };

  function paint() {
    const dark = isDark(), look = { dark };
    if (!state.floorShown) {
      const still = state.part === 'leak' && !state.bulges.length && state.bulge.at === 0;
      if (!(still && state.belowStill === dark + 1)) {
        wipe(below.pen);
        paintBelow(below.pen, look);
        state.belowStill = still ? dark + 1 : 0;
      }
    }
    const pen = above.pen;
    wipe(pen);
    // The pump and its hose, on their slab.
    if (!(state.part === 'end' && state.hoseGone)) {
      pen.save();
      if (state.tilt > .01 || (state.seatFrom && !state.landed)) {
        const cover = new Path2D();
        cover.rect(-500, sheet.top - 500, sheet.width + 1000, sheet.height + 1000);
        cover.addPath(raised());
        pen.clip(cover, 'evenodd');
      }
      paintHose(pen, true);
      pen.restore();
      paintPump(pen);
    }
    if (state.part === 'leak' || state.part === 'hold') for (const leak of leaks) paintDome(pen, leak);
    paintAir(pen, dark ? puffs.dark : puffs.light, dark ? plumes.dark : plumes.light);
    paintRoll(pen, dark);
  }
  // The propped slab as it looks from above, near edge larger.
  function raised() {
    const d = unitOf(gate.x - propped.x, gate.y - propped.y), angle = 9 * state.tilt * Math.PI / 180, rise = Math.sin(angle) * propped.half;
    return pathOf(propped.piece.outline.map(([x, y]) => {
      const dx = x - propped.x, dy = y - propped.y, along = dx * d[0] + dy * d[1], side = dx * -d[1] + dy * d[0];
      const near = 620 / (620 - rise - along * Math.sin(angle)), a = along * Math.cos(angle) * near, b = side * near;
      return [propped.x + d[0] * a - d[1] * b, propped.y + d[1] * a + d[0] * b];
    }));
  }

  function paintBelow(pen, { dark }) {
    const lift = state.lift.at, u = clamp(state.unfold.at, 0, 1.06);
    const flopped = state.swing > .3;
    // The hose comes down from the edge and goes in under the pile.
    const filled = lift > .93 && state.seatFrom;
    if (flopped) {
      const { cx, cy, rx, ry } = cushion();
      const corner = Math.min(rx, ry) * mix(.9, mix(.62, .3, span(lift, .25, 1)), u);
      paintCushion(pen, cx, cy, rx, ry, corner, clamp(u), lift, dark);
    }
    if (state.presses && !filled) {
      // The pieces' edges and the shadow they throw on the cushion, all at once.
      const sides = new Path2D(), shown = shards.find(shard => !shard.ledge)?.shown ?? 0;
      for (const shard of shards) {
        if (shard.ledge) continue;
        const a = shard.angle * Math.PI / 180, flat = Math.cos((shard.lean ?? 0) * Math.PI / 180), s = shard.scale * .992;
        sides.addPath(shard.path, new DOMMatrix().translate(shard.px + 1.5 * lift, shard.py + 6 * lift * unit).rotate(a * 180 / Math.PI).scale(s * mix(1, flat, .5), s * mix(1, flat, .5)));
      }
      pen.save();
      pen.globalAlpha = shown;
      pen.shadowColor = 'rgb(2 8 44 / .6)';
      pen.shadowBlur = (6 + 16 * lift) * sheet.ratio;
      pen.shadowOffsetX = 7 * lift * sheet.ratio;
      pen.shadowOffsetY = 13 * lift * sheet.ratio;
      pen.fillStyle = dark ? '#31457f' : '#b4c2de';
      pen.fill(sides);
      pen.restore();
    }
    // The slab the pump stands on has an edge, and throws a shadow down.
    if (!filled) {
      pen.save();
      pen.shadowColor = 'rgb(2 8 44 / .5)';
      pen.shadowBlur = 26 * sheet.ratio;
      pen.shadowOffsetX = 12 * sheet.ratio;
      pen.shadowOffsetY = 20 * sheet.ratio;
      pen.fillStyle = dark ? '#31457f' : '#b4c2de';
      pen.translate(state.slide.at + 2 * unit, 7 * unit);
      pen.fill(show.ledgePath);
      pen.restore();
    }
    paintHose(pen, false);
  }

  function paintCushion(pen, x, y, rx, ry, corner, open, lift, dark) {
    const shape = grow => { const path = new Path2D(); path.roundRect(x - rx + grow, y - ry + grow, 2 * (rx - grow), 2 * (ry - grow), Math.max(1, corner - grow * .8)); return path; };
    const body = shape(0);
    pen.save();
    pen.shadowColor = 'rgb(2 6 50 / .55)';
    pen.shadowBlur = (10 + 40 * lift) * sheet.ratio;
    pen.shadowOffsetX = 10 * lift * sheet.ratio;
    pen.shadowOffsetY = 18 * lift * sheet.ratio;
    pen.fillStyle = dark ? '#0d2468' : '#0b1e5b';
    pen.fill(body);
    pen.restore();
    pen.save();
    pen.clip(body);
    // Round all over: light from the top left, darker towards the far rim.
    const big = Math.max(rx, ry), glow = pen.createRadialGradient(x - rx * .36, y - ry * .42, 0, x - rx * .2, y - ry * .2, big * 1.25);
    glow.addColorStop(0, 'rgb(86 140 255 / .85)');
    glow.addColorStop(.28, 'rgb(52 102 228 / .6)');
    glow.addColorStop(.62, 'rgb(24 56 156 / .35)');
    glow.addColorStop(1, 'rgb(5 14 58 / .55)');
    pen.fillStyle = glow;
    pen.fillRect(x - rx, y - ry, 2 * rx, 2 * ry);
    const rim = pen.createLinearGradient(x - rx, y - ry, x + rx * .2, y + ry * .2);
    rim.addColorStop(0, 'rgb(96 150 255 / .5)');
    rim.addColorStop(1, 'rgb(96 150 255 / 0)');
    pen.fillStyle = rim;
    pen.fillRect(x - rx, y - ry, 2 * rx, 2 * ry);
    pen.restore();
    const seam = Math.max(3, Math.min(rx, ry) * .07);
    pen.lineWidth = Math.max(1, 3.2 * lift * unit);
    pen.strokeStyle = 'rgb(3 10 48 / .6)';
    pen.save();
    pen.translate(0, pen.lineWidth * .7);
    pen.stroke(shape(seam));
    pen.restore();
    pen.strokeStyle = `rgb(138 178 255 / ${.45 + .4 * open})`;
    pen.stroke(shape(seam));
  }

  function paintHose(pen, onSlab) {
    const { hose } = state, points = [], tight = 1 + .1 * pump.swell;
    for (let i = 0; i < NODES - 1; i++) {
      const p = hose[Math.max(0, i - 1)], a = hose[i], b = hose[i + 1], q = hose[Math.min(NODES - 1, i + 2)];
      for (let k = 0; k < 4; k++) {
        const t = k / 4, t2 = t * t, t3 = t2 * t, at = (i + t) / (NODES - 1);
        const f = (p, a, b, q) => .5 * (2 * a + (b - p) * t + (2 * p - 5 * a + 4 * b - q) * t2 + (3 * a - p - 3 * b + q) * t3);
        let wide = bore * mix(a.s, b.s, t) * tight;
        for (const bulge of state.bulges) wide *= 1 + .62 * bulge.big * Math.exp(-(((at - bulge.at * 1.05) / .075) ** 2));
        points.push({ x: f(p.x, a.x, b.x, q.x), y: f(p.y, a.y, b.y, q.y), wide });
      }
    }
    // On the slab it ends at the gate. The rest hangs in the hole.
    const cutOff = onSlab && !state.free && state.swing >= 1;
    if (cutOff) points.length = GATE * 4 + 3;
    else points.push({ ...hose[NODES - 1], wide: bore * hose[NODES - 1].s * tight });
    const s = onSlab ? 1 : .8;
    if (onSlab) {
      pen.fillStyle = 'rgb(8 24 82 / .1)';
      for (const [grow, off] of [[1.55, 5], [1.25, 4], [1, 3]]) ribbon(pen, points, grow, off * .7, off * 1.3);
    }
    pen.fillStyle = '#7d90ba';
    ribbon(pen, points, 1, 0, 0);
    pen.fillStyle = '#b3c2df';
    ribbon(pen, points, .86, -.025 * bore * s, -.04 * bore * s);
    pen.fillStyle = '#e1e9f7';
    ribbon(pen, points, .68, -.05 * bore * s, -.09 * bore * s);
    pen.fillStyle = '#fff';
    ribbon(pen, points, .42, -.09 * bore * s, -.15 * bore * s);
    if (cutOff) return;
    // A navy collar at its end.
    const last = points.at(-1), before = points.at(-4), a = Math.atan2(last.y - before.y, last.x - before.x);
    pen.save();
    pen.translate(last.x, last.y);
    pen.rotate(a);
    pen.fillStyle = '#0c1f5e';
    pen.beginPath();
    pen.roundRect(-last.wide * .7, -last.wide * .62, last.wide * 1.1, last.wide * 1.24, last.wide * .22);
    pen.fill();
    pen.fillStyle = 'rgb(120 160 255 / .55)';
    pen.beginPath();
    pen.roundRect(-last.wide * .6, -last.wide * .48, last.wide * .9, last.wide * .28, last.wide * .14);
    pen.fill();
    pen.restore();
  }
  function ribbon(pen, points, share, dx, dy) {
    const left = [], right = [];
    points.forEach((point, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], [ux, uy] = unitOf(b.x - a.x, b.y - a.y), h = point.wide * share / 2;
      left.push([point.x - uy * h + dx, point.y + ux * h + dy]);
      right.push([point.x + uy * h + dx, point.y - ux * h + dy]);
    });
    pen.beginPath();
    for (const [x, y] of left) pen.lineTo(x, y);
    for (const [x, y] of right.reverse()) pen.lineTo(x, y);
    pen.closePath();
    pen.fill();
    const tip = points[0];
    pen.beginPath();
    pen.arc(tip.x + dx, tip.y + dy, tip.wide * share / 2, 0, TAU);
    pen.fill();
  }

  function paintPump(pen) {
    const R = pump.size, shake = state.part === 'hold' ? 1.5 * smooth(state.since / .1) : 0;
    const x = pump.x + state.slide.at + pump.shift + Math.sin(state.t * 97) * shake, y = pump.y + (pump.dy ?? 0) + Math.cos(state.t * 83) * shake;
    const lifted = state.part === 'end' ? clamp(state.since / .1) : 0;
    const shadow = pen.createRadialGradient(x + R * .1, y + R * .17, R * .78, x + R * .1, y + R * (.17 + .1 * lifted), R * (1.24 + .1 * lifted));
    shadow.addColorStop(0, 'rgb(6 18 72 / .42)');
    shadow.addColorStop(.45, 'rgb(6 18 72 / .16)');
    shadow.addColorStop(1, 'rgb(6 18 72 / 0)');
    pen.fillStyle = shadow;
    pen.fillRect(x - R * 1.5, y - R * 1.5, R * 3.2, R * 3.2);
    // The socket sits under the ring.
    pen.save();
    pen.translate(x, y);
    pen.rotate(pump.socket + pump.turn);
    const wide = bore * 1.42, steel = pen.createLinearGradient(0, -wide / 2, 0, wide / 2);
    steel.addColorStop(0, '#2a4aa8'); steel.addColorStop(.35, '#12297a'); steel.addColorStop(1, '#081644');
    pen.fillStyle = steel;
    pen.beginPath();
    pen.roundRect(R * .85, -wide / 2, R * .15 + bore * 1.15, wide, bore * .24);
    pen.fill();
    pen.fillStyle = 'rgb(255 255 255 / .16)';
    pen.fillRect(R + bore * .5, -wide / 2, bore * .14, wide);
    pen.restore();
    // The ring, with a raised rounded edge.
    const disc = r => { pen.beginPath(); pen.arc(x, y, Math.max(.1, r), 0, TAU); pen.fill(); };
    const shine = pen.createLinearGradient(x - R * .7, y - R * .7, x + R * .7, y + R * .7);
    shine.addColorStop(0, '#fff'); shine.addColorStop(.55, '#eef3fc'); shine.addColorStop(1, '#a9b9da');
    pen.fillStyle = shine;
    disc(R);
    const dish = pen.createLinearGradient(x - R * .7, y - R * .7, x + R * .7, y + R * .7);
    dish.addColorStop(0, '#c4d0e8'); dish.addColorStop(.5, '#e9effa'); dish.addColorStop(1, '#fff');
    pen.fillStyle = dish;
    disc(R * .925);
    // Three recessed screws: they show that it turns.
    for (let i = 0; i < 3; i++) {
      const a = pump.socket + pump.turn + Math.PI + (i - 1) * TAU / 3.6, sx = x + Math.cos(a) * R * .875, sy = y + Math.sin(a) * R * .875;
      pen.fillStyle = '#8fa2c9';
      pen.beginPath(); pen.arc(sx, sy, R * .034, 0, TAU); pen.fill();
      pen.fillStyle = '#dfe7f6';
      pen.beginPath(); pen.arc(sx + .5, sy + .8, R * .022, 0, TAU); pen.fill();
    }
    // The dome, pressed in or blown up.
    const down = pump.down ?? 0, r = R * .785 * (1 - .12 * down) * (1 + .1 * pump.swell + (shake ? .012 * Math.sin(state.t * 110) : 0));
    const contact = pen.createRadialGradient(x + R * .04, y + R * .07, r * .84, x + R * .04, y + R * .07, r * 1.13);
    contact.addColorStop(0, 'rgb(6 20 84 / .6)'); contact.addColorStop(1, 'rgb(6 20 84 / 0)');
    pen.fillStyle = contact;
    disc(r * 1.2);
    const blue = pen.createRadialGradient(x - r * .34, y - r * .4, r * .04, x - r * .08, y - r * .1, r * 1.12);
    blue.addColorStop(0, '#5aa8ff'); blue.addColorStop(.3, '#1f74ff'); blue.addColorStop(.72, '#0a4cf2'); blue.addColorStop(.93, '#0630b4'); blue.addColorStop(1, '#1b4fd6');
    pen.fillStyle = blue;
    disc(r);
    // One fold round the bellows, closing up as it goes down.
    pen.lineWidth = R * .02;
    pen.strokeStyle = 'rgb(4 26 120 / .5)';
    pen.beginPath(); pen.arc(x, y, r * mix(.8, .87, down), 0, TAU); pen.stroke();
    pen.strokeStyle = 'rgb(140 195 255 / .5)';
    pen.beginPath(); pen.arc(x, y + R * .018, r * mix(.8, .87, down), 0, TAU); pen.stroke();
    const spot = mix(1, .74, down) * (1 + .1 * pump.swell);
    pen.save();
    pen.translate(x - r * .3, y - r * .36);
    pen.rotate(-.72);
    pen.scale(1, .56);
    const light = pen.createRadialGradient(0, 0, 0, 0, 0, r * .36 * spot);
    light.addColorStop(0, `rgb(255 255 255 / ${.86 + .1 * down})`); light.addColorStop(.4, 'rgb(255 255 255 / .5)'); light.addColorStop(1, 'rgb(255 255 255 / 0)');
    pen.fillStyle = light;
    pen.beginPath(); pen.arc(0, 0, r * .36 * spot, 0, TAU); pen.fill();
    pen.restore();
  }

  function paintAir(pen, sprite, plume) {
    for (const leak of leaks) {
      if (leak.power < .06) continue;
      for (const { x, y, ux, uy, share } of streams(leak)) {
        // It shivers, and no two streams do so together.
        const n = x * 1.7 + y, a = Math.atan2(uy, ux) + .035 * Math.sin(state.t * 53 + n), beat = .84 + .1 * Math.sin(state.t * 67 + n) + .08 * Math.sin(state.t * 109 + n * 2);
        const long = 128 * unit * Math.sqrt(leak.power) * share * beat, wide = (17 + 5 * leak.power) * unit * (.45 + .55 * share);
        pen.save();
        pen.translate(x, y);
        pen.rotate(a);
        pen.globalAlpha = Math.min(1, .55 + .3 * leak.power);
        pen.drawImage(plume, -2, -wide, long, 2 * wide);
        pen.restore();
      }
    }
    const { ratio, top } = sheet;
    for (const bit of state.dust) {
      const u = bit.age / bit.life, speed = Math.hypot(bit.vx, bit.vy), size = bit.size * (1 + 2.6 * u), long = size + speed * .011, c = bit.vx / (speed || 1), s = bit.vy / (speed || 1);
      pen.globalAlpha = .34 * bit.thick * Math.min(1, u * 8) * (1 - u) ** 1.3;
      pen.setTransform(c * ratio, s * ratio, -s * ratio, c * ratio, bit.x * ratio, (bit.y - top) * ratio);
      pen.drawImage(sprite, -long, -size, 2 * long, 2 * size);
    }
    pen.globalAlpha = 1;
    home(pen);
  }

  // The air under a strip: a lighter middle while it stands up.
  function paintDome(pen, leak) {
    const high = clamp(leak.dome.at, 0, 1.2);
    if (!leak.laid || high < .03) return;
    const { strip } = leak, a = strip.angle * Math.PI / 180, way = leak.from ?? 1, from = -strip.long / 2, done = strip.long * leak.laid, middleAt = way > 0 ? from + done / 2 : -from - done / 2;
    pen.save();
    pen.translate(strip.x, strip.y);
    pen.rotate(a);
    // Under the strip's raised edge it gets darker.
    pen.fillStyle = `rgb(20 40 100 / ${.16 * high})`;
    pen.fillRect(middleAt - done / 2 + 3, strip.wide * .5 * (1 + .18 * high), Math.max(0, done - 6), 3 * unit * high);
    pen.scale(1, strip.wide * .46 / Math.max(1, done * .5));
    const glow = pen.createRadialGradient(middleAt, 0, 0, middleAt, 0, done * .5 + .01);
    glow.addColorStop(0, `rgb(255 255 255 / ${.62 * high})`); glow.addColorStop(.5, `rgb(255 255 255 / ${.3 * high})`); glow.addColorStop(1, 'rgb(255 255 255 / 0)');
    pen.fillStyle = glow;
    pen.beginPath(); pen.arc(middleAt, 0, done * .5, 0, TAU); pen.fill();
    pen.restore();
  }

  function paintRoll(pen, dark) {
    const { roll } = state;
    if (!roll || roll.mode === 'gone') return;
    const full = phone ? 21 : 29 * Math.max(.8, unit), core = full * .5, empty = state.part === 'hold' || state.part === 'end', r = empty ? core * 1.28 : rollSize();
    const main = dark ? '#d6deee' : '#c4cee2', deep = dark ? '#aab7d3' : '#9dabc9', pale = dark ? '#eef3fc' : '#e6ecf7';
    const tip = roll.mode === 'rest' || roll.mode === 'pushed' ? (roll.tip ?? 0) : 0;
    pen.save();
    pen.translate(roll.x, roll.y);
    const shade = pen.createRadialGradient(r * .14, r * .24, r * .7, r * .14, r * .24, r * 1.34);
    shade.addColorStop(0, 'rgb(6 18 72 / .36)'); shade.addColorStop(1, 'rgb(6 18 72 / 0)');
    pen.fillStyle = shade;
    pen.beginPath(); pen.arc(r * .14, r * .24, r * 1.34, 0, TAU); pen.arc(0, 0, core * .72, 0, TAU, true); pen.fill('evenodd');
    if (tip) { pen.rotate(roll.tipTurn ?? 0); pen.scale(1, 1 - .5 * tip); pen.rotate(-(roll.tipTurn ?? 0)); }
    if (roll.squash > .02) { const a = Math.atan2(roll.vy, roll.vx); pen.rotate(a); pen.scale(1 - .16 * roll.squash, 1 + .1 * roll.squash); pen.rotate(-a); }
    const ring = (outer, inner, fill) => { pen.fillStyle = fill; pen.beginPath(); pen.arc(0, 0, outer, 0, TAU); pen.arc(0, 0, inner, 0, TAU, true); pen.fill('evenodd'); };
    const sheen = (a, b, c, size) => { const g = pen.createLinearGradient(-size * .7, -size * .7, size * .7, size * .7); g.addColorStop(0, a); g.addColorStop(.5, b); g.addColorStop(1, c); return g; };
    if (!empty) {
      // The loose end, trailing in the draught.
      pen.save();
      pen.rotate(roll.turn);
      const wave = Math.sin(state.t * 38) * .22, long = full * .62;
      pen.beginPath();
      pen.moveTo(0, -r); pen.quadraticCurveTo(long * .55, -r - full * .02, long, -r - long * (.16 + wave));
      pen.lineTo(long * .96, -r - long * (.16 + wave) + full * .15); pen.quadraticCurveTo(long * .5, -r + full * .15, 0, -r + full * .2);
      pen.closePath();
      pen.fillStyle = deep;
      pen.fill();
      pen.restore();
      ring(r, core, sheen(pale, main, deep, r));
      pen.lineWidth = Math.max(.6, full * .022);
      pen.strokeStyle = dark ? 'rgb(90 108 150 / .35)' : 'rgb(74 92 136 / .3)';
      for (let n = 1; core + n * full * .1 < r - 1; n++) { pen.beginPath(); pen.arc(0, 0, core + n * full * .1, 0, TAU); pen.stroke(); }
    }
    if (empty) ring(core * 1.28, core, sheen('#fff', main, deep, core));
    ring(core * 1.06, core * .7, sheen('#3f92ff', '#0a53f5', '#062fae', core));
    pen.lineWidth = core * .07;
    pen.strokeStyle = 'rgb(3 20 100 / .45)';
    pen.beginPath(); pen.arc(0, 0, core * .72, 0, TAU); pen.stroke();
    // A reel with five thin spokes, so that the floor shows through and its turning can be seen.
    pen.rotate(roll.turn);
    for (let n = 0; n < 5; n++) {
      pen.rotate(TAU / 5);
      pen.fillStyle = dark ? '#86b6ff' : '#0a48e0';
      pen.fillRect(0, -core * .075, core * .74, core * .15);
      }
    pen.fillStyle = '#fff';
    pen.beginPath(); pen.arc(0, 0, core * .24, 0, TAU); pen.fill();
    pen.fillStyle = '#0a48e0';
    pen.beginPath(); pen.arc(0, 0, core * .1, 0, TAU); pen.fill();
    pen.restore();
  }

  /* ----- The clock ----- */
  await new Promise(done => {
    let last = 0, owed = 0;
    const SLICE = 1 / 120;
    const tick = now => {
      if (signal.aborted) return done();
      const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60;
      last = now;
      state.view = stage.view;
      if (state.view.height < 40 || state.finished) return done();
      fitSheets(state.view);
      owed += dt;
      while (owed >= SLICE - 1e-6 && !state.finished) {
        owed -= SLICE;
        state.t += SLICE;
        state.since += SLICE;
        direct(SLICE);
        moveHose(SLICE);
        moveRoll(SLICE);
        moveAir(SLICE);
        if (!state.floorShown) { moveFlutters(SLICE); }
      }
      if (!state.floorShown) moveShards(Math.max(SLICE, dt));
      paint();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  if (!signal.aborted) finish();
}

// The shadow under the propped slab, drawn once. It lies on the floor around it,
// so it goes in between the pieces.
function proppedShadow({ piece, x, y }, gate, unit) {
  const pad = 40, element = document.createElement('canvas'), { box } = piece;
  element.className = 'pump-shade';
  element.width = box.width + 2 * pad;
  element.height = box.height + 2 * pad;
  element.style.cssText = `left:${box.left - pad}px;top:${box.top - pad}px;width:${element.width}px;height:${element.height}px;z-index:5;opacity:0`;
  const pen = element.getContext('2d');
  // Only the shadow: the shape itself is drawn far outside.
  pen.shadowColor = 'rgb(4 12 56 / .62)';
  pen.shadowBlur = 15;
  pen.shadowOffsetX = 4000;
  pen.translate(pad - box.left - 4000, pad - box.top);
  pen.fill(pathOf(piece.outline));
  // It spreads out from the edge that still touches the floor.
  const [dx, dy] = unitOf(x - gate.x, y - gate.y), far = Math.max(...piece.outline.map(([px, py]) => (px - x) * dx + (py - y) * dy));
  element.style.transformOrigin = `${x + dx * far - box.left + pad}px ${y + dy * far - box.top + pad}px`;
  let css = '';
  return {
    element,
    place(tilt) {
      const now = tilt > .01 ? `${Math.min(1, tilt).toFixed(3)}|${(tilt * 1.5 * unit).toFixed(1)}px ${(tilt * 3 * unit).toFixed(1)}px|${(1 + .065 * tilt).toFixed(4)}` : '0|0 0|1';
      if (now === css) return;
      css = now;
      [element.style.opacity, element.style.translate, element.style.scale] = now.split('|');
    }
  };
}
function softPuff(color) {
  const puff = document.createElement('canvas');
  puff.width = puff.height = 48;
  const pen = puff.getContext('2d'), fade = pen.createRadialGradient(24, 24, 0, 24, 24, 24);
  for (const [at, strength] of [[0, 1], [.35, .62], [.7, .16], [1, 0]]) fade.addColorStop(at, `rgb(${color} / ${strength})`);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 48, 48);
  return puff;
}
// A thin jet of air, drawn once: sharp where it comes out, wider and gone at the end.
function softPlume([red, green, blue]) {
  const W = 200, H = 56, plume = document.createElement('canvas');
  plume.width = W;
  plume.height = H;
  const pen = plume.getContext('2d'), image = pen.createImageData(W, H);
  for (let x = 0; x < W; x++) {
    const u = x / W, half = .05 + .8 * u ** .9, along = Math.min(1, u * 30) * (1 - u) ** 1.5 * (.42 + .34 * (1 - u));
    for (let y = 0; y < H; y++) {
      const v = ((y + .5) / H * 2 - 1) / half, at = 4 * (y * W + x);
      image.data.set([red, green, blue, 255 * along * Math.exp(-3 * v * v)], at);
    }
  }
  pen.putImageData(image, 0, 0);
  return plume;
}
