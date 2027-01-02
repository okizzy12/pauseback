// The little blue guy from the closet (drafts/rooms/closet/guest.js), without the closet.
// This is little-guy.js with the closet's arms, as short as a person's. Same exports and
// functions: change the import, and whatever wrote into it.l and it.r (see ARMS).
// little-guy-2.html shows everything he can do.
//
//   import { littleGuy, sheet, loop } from '../little-guy-2.js?v=d48a614f';
//   const view = sheet(stage.layer, { left: 0, top: 0, width: 600, height: 400 });
//   const guy = littleGuy({ size: 60, x: 100, y: 300, signal: stage.signal });
//   loop(dt => { guy.step(dt); view.clear(); guy.draw(view.pen); }, stage.signal);
//   await guy.walkTo(300); guy.pose('carry'); await guy.wait(400);
//
// UNITS. Page pixels, in whatever system the pen draws in. `x`, `y` is the spot between
// his feet. He is 1.5 x `size` tall (guy.tall) and 1 x `size` wide.
//
// TIME. Everything runs on step(dt), dt in seconds: no timers of its own. Every action
// returns a promise. When `signal` aborts they all reject with an AbortError, so a script
// of awaits stops where it is. Ones nobody waits for do not log anything. A new walk, hop
// or slide replaces the one before, whose promise then resolves with false.
//
// STATE. it: what he looks like now, want: what that eases to (lid, cross, lift, lean, low,
// lx, ly, k, strain). pose() sets want.lean and want.low; change them after it if you like.
//
// ARMS. An arm is the place of its hand, two numbers [x, y] on his sheet of 200 by 240, and no
// longer the six numbers of a bend: it.l and it.r, ARM, and what may stand in POSES instead of a
// name, as in POSES.mine = { arms: ['hip', [30, 126]] }. All are written as left hands, so x
// is mirrored for the right one. The arm follows by itself: always as long, in one soft curve,
// in front of his face when raised. At full stretch a hand gets .44 x `size` from its shoulder,
// which is as high as his forehead, never to the top of his head.
// Do not write into it.l and it.r. To keep a hand on something, call this after every step():
//   guy.grasp(1, { x, y })   1: the hand on the right of the page, -1: the one on the left
// It puts the hand there, or as near as the arm can go, and returns whether it got there. A
// third number from 0 to 1 goes only part of the way: raise it to 1 over some frames to move the
// hand there softly. When you stop calling it, the hand goes back to the pose by itself.
// reaches(d, spot) only tells whether it would get there.
//
// HANDS. hands() is where they are drawn in this very frame: call it after step() and grasp()
// and put things there. handsIn(pose, { x, y, face }) is where they would be: use it to plan.
// Both also have `grip`: of the two, the hand that does the work in this pose.
//
// carry: the thing lies on his head. His hands go up to steady it, and stop at his ears.
// lift: held up in front of his forehead, so that he looks out from under it. For both, the
// underside of the thing lies on hands().top, turned by hands().angle.
// hold: its bottom edge is at hands().middle. push and drag: standAt() says where to stand.
// reach and pull: one hand, on the side he faces, takes something that hangs beside him.
// standBeside(x) says where to stand, hands().grip is the hand, drawFist() closes it.
//
// LAYERS. draw() is all of him with shadow and bubble. If he holds something in front of
// himself, draw him, then the thing, then drawHands(), on another sheet if need be.

const TURN = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-dt * k));

// He is drawn on a sheet of 200 by 240 with his feet at 230.
const BLUE = '#5b8df6', EDGE = '#3c68cc', PAPER = 1.5 / 221, DROP = 22, HAND = 8;
const HEAD = new Path2D('M100 30C132 30 149 52 158 82C169 120 150 148 100 148C50 148 31 120 42 82C51 52 68 30 100 30Z'), CURL = new Path2D('M93 40C86 26 90 11 103 9C113 8 117 17 111 21C106 24 106 31 110 40Z');
const MIDDLE = new Path2D('M100 136C118 136 123 148 125 162C127 174 132 182 130 194C128 207 115 211 100 211C85 211 72 207 70 194C68 182 73 174 75 162C77 148 82 136 100 136Z'), BAND = new Path2D('M40 92C42 50 66 29 100 29C134 29 158 50 160 92');
// Where each hand goes. These are left hands; right ones mirror them.
// up is a little wider than in the closet, to keep that arm clear of his eye when he looks aside.
const SHOULDER = [84, 158], LONG = 65, FAR = LONG - .5;
const ARM = {
  down: [50, 210], hip: [70, 201], out: [24, 160], up: [39, 112], reach: [30, 126], pull: [42, 178], across: [143, 166],
  // For working with things.
  carry: [36, 116], above: [40, 111], shove: [23, 152], hold: [56, 194], floor: [38, 200], edge: [40, 127], knee: [57, 206]
};
// [left arm, right arm] when he faces right; the other way round when he faces left.
// reach, pull: up beside him with one hand, and down with what it took.
// drag: what he pulls is behind him. push: what he pushes is in front of him. One hand gets
// there, the other helps that arm. carry: on his head. lift: in front of his forehead.
// crouch: hands on the floor. peer: looks down over an edge in front of his feet.
// peek: see peekOver().
export const POSES = {
  idle: { arms: ['down', 'down'] }, hips: { arms: ['hip', 'hip'] }, point: { arms: ['hip', 'out'] }, up: { arms: ['up', 'up'] }, reach: { arms: ['down', 'reach'] }, pull: { arms: ['hip', 'pull'], quick: 26 },
  drag: { arms: ['out', 'across'], lean: .13, grip: -1 }, push: { arms: ['across', 'shove'], lean: .1 }, carry: { arms: ['carry', 'carry'], load: 1 }, lift: { arms: ['above', 'above'] }, hold: { arms: ['hold', 'hold'] },
  crouch: { arms: ['floor', 'floor'], low: 1 }, peer: { arms: ['knee', 'knee'], low: .75, lean: .1 }, peek: { arms: ['edge', 'edge'] }
};
const armsOf = (name, face) => { const [l, r] = POSES[name].arms.map(arm => ARM[arm] ?? arm); return face < 0 ? [r, l] : [l, r]; };
// A hand seen from its shoulder: how far, and which way. The way is counted from up and across
// his face, where no arm goes, so that a hand always swings round the outside.
const CUT = -Math.PI / 4;
function polar([x, y]) { const dx = x - SHOULDER[0], dy = y - SHOULDER[1]; let way = Math.atan2(dy, dx); if (way < CUT) way += TURN; return [Math.hypot(dx, dy), way]; }
const fromPolar = (far, way) => [SHOULDER[0] + Math.cos(way) * far, SHOULDER[1] + Math.sin(way) * far];
// The nearest the hand gets to a spot.
function nearest(hand) { const [far, way] = polar(hand); return far > FAR ? fromPolar(FAR, way) : hand; }
// The side an arm curves to: 1 is down and away from him, for a raised hand; -1 is up and away.
const sideOf = ([x, y]) => { const dx = x - SHOULDER[0], dy = y - SHOULDER[1]; return (-dx - dy * 2) / (Math.hypot(dx, dy) || 1); };
// The middle point of the curve. The nearer the hand, the rounder it is.
function curve([x, y], bend) { const [sx, sy] = SHOULDER, dx = x - sx, dy = y - sy, far = Math.hypot(dx, dy) || 1, out = 2 * Math.sqrt(Math.max(0, LONG * far - far * far) * .375) * bend; return [sx + dx / 2 + dy / far * out, sy + dy / 2 - dx / far * out]; }
const stopped = () => new DOMException('He was told to stop', 'AbortError');
const hushed = promise => { promise.catch(() => {}); return promise; };

// Options: size (or tall), x, y; signal; shadow, its darkness from 0 to 1, .55 in the closet;
// within() => { left, right, top }, what the bubble has to stay inside;
// sound: { step, pip(high), land, stamp, scrape, say(words) }, each called at the right moment.
export function littleGuy({ size = 60, tall = 0, x = 0, y = 0, signal, shadow = .55, within, sound = {} } = {}) {
  if (tall) size = tall / 1.5;
  const it = { x, y, k: 1, squash: 0, sv: 0, lid: 1, blink: 0, lx: 0, ly: 0, cross: 0, turn: 0, lean: 0, low: 0, lift: 0, strain: 0, step: 0, walking: false, pose: 'idle', face: 1, l: [...ARM.down], r: [...ARM.down], bendL: -1, bendR: -1, load: 0, held: 0, fingers: 0 };
  const want = { k: 1, lid: 1, lx: 0, ly: 0, cross: 0, lean: 0, low: 0, lift: 0, strain: 0 };
  const PACE = { k: 9, lid: 20, lx: 14, ly: 14, cross: 12, lean: 14, low: 13, lift: 26, strain: 12 };
  let time = 0, move = null, edge = null, ground = y, bubble = null, dead = Boolean(signal?.aborted);
  const waits = new Set(), grasped = { [-1]: 0, 1: 0 }, turns = { [-1]: -1, 1: -1 }; // How firmly each hand holds on to something, and which way its arm curves.
  const guy = { it, want, size, shadow, visible: true };

  /* Time. */
  function stop() {
    if (dead) return; dead = true;
    for (const w of waits) w.fail(stopped()); waits.clear(); move?.fail(stopped()); move = null; bubble = null;
  }
  signal?.addEventListener('abort', stop, { once: true });
  const wait = ms => hushed(new Promise((done, fail) => { if (dead) return fail(stopped()); waits.add({ until: time + ms / 1000, done, fail }); }));
  // One movement at a time: run(dt) says true when it has arrived.
  const go = run => hushed(new Promise((done, fail) => { if (dead) return fail(stopped()); const was = move; it.walking = false; it.step = 0; move = { run, done, fail }; was?.done(false); }));
  const action = f => (...all) => hushed(f(...all));

  function step(dt) { if (dead) return; for (let left = clamp(dt, 0, .5); left > 1e-6;) { const d = Math.min(.02, left); left -= d; tick(d); } }
  function tick(dt) {
    time += dt;
    for (const w of waits) if (time >= w.until - 1e-6) { waits.delete(w); w.done(true); }
    const pose = POSES[it.pose], arms = armsOf(it.pose, it.face);
    for (const [hand, to] of [[it.l, arms[0]], [it.r, arms[1]]]) { const now = polar(hand), then = polar(to), quick = pose.quick ?? 13; [hand[0], hand[1]] = fromPolar(ease(now[0], then[0], quick, dt), now[1] + clamp(ease(now[1], then[1], quick, dt) - now[1], -1.5 * quick * dt, 1.5 * quick * dt)); } // However far it has to swing, it does not whirl.
    it.load = ease(it.load, pose.load ?? 0, 13, dt);
    for (const key in want) it[key] = ease(it[key], want[key], PACE[key], dt);
    it.blink = Math.max(0, it.blink - dt * 7); it.turn = ease(it.turn, 0, 30, dt);
    it.sv += (-420 * it.squash - 17 * it.sv) * dt; it.squash = clamp(it.squash + it.sv * dt, -.45, .9);
    if (move) { const now = move; if (now.run(dt) && move === now) { move = null; now.done(true); } }
    let holds = false; const over = edge !== null && it.pose === 'peek'; it.held = over ? Math.min(1, it.held + dt * 9) : 0;
    if (over) { // His hands stay on the edge while the rest of him moves, for as long as they get there.
      const at = 230 + (edge - it.y) / tallness() - it.low * DROP, under = at - SHOULDER[1], room = Math.sqrt(Math.max(0, FAR * FAR - under * under));
      const to = nearest([under > 0 ? Math.max(ARM.edge[0], SHOULDER[0] - room) : ARM.edge[0], at]); holds = Math.abs(to[1] - at) < .5;
      for (const a of [it.l, it.r]) { a[0] = mix(a[0], to[0], it.held); a[1] = mix(a[1], to[1], it.held); }
    }
    it.fingers = ease(it.fingers, holds ? 1 : 0, 30, dt);
    // Going from one side to the other an arm straightens first. A hand that holds on to something is slow to.
    for (const [hand, bend, d] of [[it.l, 'bendL', -1], [it.r, 'bendR', 1]]) { const side = sideOf(hand), firm = Math.max(grasped[d], it.held); if (over) turns[d] = hand[1] > SHOULDER[1] + 2 ? -1 : 1; else if (Math.abs(side) > mix(.04, .6, firm)) turns[d] = Math.sign(side); it[bend] = ease(it[bend], turns[d], 24, dt); grasped[d] = Math.max(0, grasped[d] - dt * 9); }
  }

  /* Drawing. */
  const k = s => guy.size * s.k * PAPER, tallness = () => k(it) * (1 - it.squash * .3);
  const stride = () => (it.walking ? Math.sin(it.step) : 0);
  const swing = () => (it.pose === 'idle' ? stride() * 9 : 0);
  const tilt = s => s.turn + s.lean + (s === it ? stride() * .08 + Math.sin(time * 41) * .014 * it.strain : 0);
  function place(c) { const q = it.squash; c.translate(it.x, it.y); c.rotate(tilt(it)); c.scale(k(it) * (1 + q * .28), k(it) * (1 - q * .3)); c.translate(-100, -230); c.lineCap = c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = BLUE; }
  // A hand as it is drawn, as a left one. While its arm straightens to curve the other way it is pushed out a little, so that the arm stays as long.
  function handNow(d) {
    const [x, y] = d < 0 ? it.l : it.r, bend = d < 0 ? it.bendL : it.bendR, [far, way] = polar([x - d * swing(), y]), loose = (1 - bend * bend) * (1 - Math.max(grasped[d], it.held));
    return fromPolar(Math.min(FAR, mix(far, FAR, loose)), way);
  }
  // How far an arm is in front of the rest of him, from 0 to 1. He is blue all over, so there it has a thin darker edge.
  const front = ([x, y]) => clamp(Math.max(150 - y, x - 104) / 8, 0, 1);
  const mirrored = (c, d, f) => { c.save(); if (d > 0) { c.translate(200, 0); c.scale(-1, 1); } f(); c.restore(); };
  function arm(c, d) {
    const hand = handNow(d), by = curve(hand, d < 0 ? it.bendL : it.bendR), edged = front(hand), [sx, sy] = SHOULDER;
    const line = (w, colour) => { c.lineWidth = w; c.strokeStyle = colour; c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(...by, ...hand); c.stroke(); };
    mirrored(c, d, () => {
      if (edged) { c.save(); c.globalAlpha *= edged; line(19.5, EDGE); c.restore(); c.fillStyle = BLUE; c.beginPath(); c.arc(sx, sy, 11, 0, TURN); c.fill(); }
      line(2 * HAND, BLUE);
    });
  }
  // How his head sits on him: moved by x and y, and turned around his neck.
  const headOf = s => ({ x: s.lx * 3, y: s.cross * 5 + Math.max(0, s.squash) * 12, turn: (s === it ? -stride() * .05 : 0) + s.lx * .03 });
  function body(c) {
    const s = stride(), sulk = it.cross, low = it.low * DROP;
    c.save(); place(c);
    // Plain round legs. Crouching brings the rest of him down between them.
    for (const d of [-1, 1]) { const up = Math.max(0, d * s) * 15 + (d < 0 ? it.lift * 24 : 0), to = s * d * 3 + d * it.low * 7; c.lineWidth = 24; c.beginPath(); c.moveTo(100 + d * 14, 190 + low); c.lineTo(100 + d * 14.5 + to, 218 - up); c.stroke(); }
    const ahead = d => front(handNow(d)) > 0;
    c.translate(0, low); for (const d of [-1, 1]) if (!ahead(d)) arm(c, d); c.fill(MIDDLE);
    // The head hangs forward when he is cross, and looks where the eyes do.
    const head = headOf(it); c.save(); c.translate(100 + head.x, 148); c.rotate(head.turn); c.translate(-100, -148 + head.y);
    c.save(); c.translate(0, 36); c.scale(1, mix(1, .2, it.load)); c.translate(0, -36); c.fill(CURL); c.restore(); c.fill(HEAD); // What he carries flattens his curl.
    const open = Math.max(.1, Math.min(it.lid > .5 ? 1 : it.lid * 2, 1 - it.blink)); c.fillStyle = '#05060a'; for (const d of [-1, 1]) { c.beginPath(); c.ellipse(100 + d * 31 + it.lx * 7, 116 + it.ly * 6 + sulk * 3, 8, 8.4 * open, 0, 0, TURN); c.fill(); }
    for (const [w, colour] of [[14, '#b9c8ec'], [10.5, '#f7f9ff']]) { c.lineWidth = w; c.strokeStyle = colour; c.stroke(BAND); }
    c.fillStyle = '#f7f9ff'; c.strokeStyle = '#b9c8ec'; c.lineWidth = 2; for (const x of [20, 150]) { c.beginPath(); c.roundRect(x, 76, 30, 52, 14); c.fill(); c.stroke(); }
    c.restore(); for (const d of [-1, 1]) if (ahead(d)) arm(c, d);
    c.restore();
  }
  function drawShadow(c) {
    if (edge !== null || ground === null || !guy.visible) return;
    const s = guy.size * it.k, on = ground + 1, far = clamp((on - it.y) / (s * 5), 0, 1);
    c.fillStyle = `rgba(2,5,20,${guy.shadow * (1 - far)})`; c.beginPath(); c.ellipse(it.x, on, s * .36 * (1 - far * .5), s * .08, 0, 0, TURN); c.fill();
  }
  // Only the far end of both arms, for over the front of what he holds.
  function drawHands(c) {
    c.save(); place(c); c.translate(0, it.low * DROP); c.lineWidth = 2 * HAND;
    for (const d of [-1, 1]) { const [x, y] = handNow(d), [bx, by] = curve([x, y], d < 0 ? it.bendL : it.bendR), t = .7, mx = mix(bx, x, t), my = mix(by, y, t); // That part of the curve.
      mirrored(c, d, () => { c.beginPath(); c.moveTo(mix(mix(SHOULDER[0], bx, t), mx, t), mix(mix(SHOULDER[1], by, t), my, t)); c.quadraticCurveTo(mx, my, x, y); c.stroke(); }); }
    c.restore();
  }
  // One hand closed round something small, such as a ring: draw it over that.
  function drawFist(c, d = (POSES[it.pose].grip ?? 1) * it.face) { const [left, right] = both(it), at = d < 0 ? left : right; c.save(); c.fillStyle = BLUE; c.strokeStyle = EDGE; c.lineWidth = Math.max(1, 1.75 * k(it)); c.beginPath(); c.arc(at.x, at.y, 9 * k(it), 0, TURN); c.fill(); c.stroke(); c.restore(); }
  function drawBody(c) {
    if (!guy.visible) return;
    if (edge === null) return body(c);
    const far = guy.size * it.k * 4;
    c.save(); c.beginPath(); c.rect(it.x - far, edge - far, far * 2, far); c.clip(); body(c); c.restore();
    // His fingers, over the edge.
    if (it.pose !== 'peek' || it.fingers < .05) return;
    c.save(); c.lineCap = 'round';
    for (const [w, colour] of [[19.5, EDGE], [2 * HAND, BLUE]]) { c.lineWidth = w * k(it) * it.fingers; c.strokeStyle = colour; for (const h of both(it)) { c.beginPath(); c.moveTo(h.x, edge - 1 * k(it)); c.lineTo(h.x, edge + 7 * k(it)); c.stroke(); } }
    c.restore();
  }
  function drawBubble(c) {
    if (!bubble) return;
    const { words, px, dx, dy, from } = bubble, t = clamp((time - from) / .16, 0, 1), grow = mix(.6, 1, 1 - (1 - t) ** 2), high = px * 1.76;
    c.save(); c.font = `700 ${px}px ${guy.font}`; const wide = c.measureText(words).width + px * 1.52, room = within?.() ?? {};
    let bx = it.x + dx, by = it.y - guy.size * it.k * 1.56 - 16 - high / 2 + dy;
    if (room.right !== undefined) bx = Math.min(bx, room.right - wide / 2 - 6); if (room.left !== undefined) bx = Math.max(bx, room.left + wide / 2 + 6); if (room.top !== undefined) by = Math.max(by, room.top + high / 2 + 6);
    c.translate(bx, by + 6 * (1 - t)); c.scale(grow, grow);
    // Shadows ignore the pen's scale, so it is put in by hand.
    const ratio = Math.hypot(c.getTransform().a, c.getTransform().b) / grow; c.shadowColor = '#04081c80'; c.shadowBlur = 12 * ratio; c.shadowOffsetY = 4 * ratio;
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-wide / 2, -high / 2, wide, high, high / 2); c.fill(); c.shadowColor = 'transparent';
    c.fillStyle = '#14256a'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(words, 0, px * .33); c.restore();
  }

  /* Where things are. */
  const UNDER = 1.92; // How far below an edge his feet are, in sizes, when nothing of him shows.
  // A spot on his sheet, on the page. Spots above the legs come down when he crouches.
  function spot(sx, sy, s = it) { const a = tilt(s), q = s.squash, X = (sx - 100) * k(s) * (1 + q * .28), Y = (sy + s.low * DROP - 230) * k(s) * (1 - q * .3); return { x: s.x + X * Math.cos(a) - Y * Math.sin(a), y: s.y + X * Math.sin(a) + Y * Math.cos(a) }; }
  function unspot(x, y) { const a = tilt(it), q = it.squash, X = x - it.x, Y = y - it.y; return [100 + (X * Math.cos(a) + Y * Math.sin(a)) / (k(it) * (1 + q * .28)), 230 - it.low * DROP + (Y * Math.cos(a) - X * Math.sin(a)) / (k(it) * (1 - q * .3))]; }
  function both(s) { const [l, r] = s === it ? [handNow(-1), handNow(1)] : [nearest(s.l), nearest(s.r)]; return [spot(l[0], l[1], s), spot(200 - r[0], r[1], s)]; }
  // The top of his curl, or of his head under what he carries.
  function crownOf(s) { const head = headOf(s), X = mix(3, 0, s.load), Y = mix(9, 29, s.load) - 148 + head.y, a = head.turn; return spot(100 + head.x + X * Math.cos(a) - Y * Math.sin(a), 148 + X * Math.sin(a) + Y * Math.cos(a), s); }
  // Puts a hand on a spot on the page, or as near as it gets; see ARMS at the top.
  function aim(d, { x, y }) { let [X, Y] = unspot(x, y); if (d > 0) X = 200 - X; const to = nearest([X, Y]); return { to, there: Math.hypot(to[0] - X, to[1] - Y) < .05 }; }
  function grasp(d, place, amount = 1) {
    const hand = d < 0 ? it.l : it.r, { to, there } = aim(d, place), sway = d * swing(); amount = clamp(amount, 0, 1);
    hand[0] = mix(hand[0], to[0] + sway, amount); hand[1] = mix(hand[1], to[1], amount); grasped[d] = Math.max(grasped[d], amount); return there && amount === 1;
  }
  // left, right, middle: the centres. radius: half as thick as a hand. angle: the way from left
  // to right, in radians. top, bottom: in the middle, on and under both hands. grip: the one of
  // the two that does the work. What he carries is on his head, so there top and angle are its.
  function handsOf(s) {
    const [left, right] = both(s), radius = HAND * k(s), angle = Math.atan2(right.y - left.y, right.x - left.x), middle = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 }, up = tilt(s);
    const crown = crownOf(s), load = s.load;
    const off = by => ({ x: middle.x + Math.sin(up) * by, y: middle.y - Math.cos(up) * by }); const on = off(radius), top = { x: mix(on.x, crown.x, load), y: mix(on.y, crown.y, load) };
    return { left, right, middle, top, bottom: off(-radius), radius, angle: mix(angle, up + headOf(s).turn, load), tilt: up, grip: (POSES[s.pose].grip ?? 1) * s.face < 0 ? left : right };
  }
  function handsIn(name, { x = it.x, y = it.y, face = it.face, lean, low } = {}) {
    const pose = POSES[name], [l, r] = armsOf(name, face);
    return handsOf({ x, y, k: want.k, squash: 0, turn: 0, lean: lean ?? (pose.lean ?? 0) * face, low: low ?? pose.low ?? 0, lx: want.lx, cross: want.cross, load: pose.load ?? 0, pose: name, face, l, r });
  }
  // Where he has to stand so that his hands touch the upright side of something at `side`.
  function standAt(side, name = 'push', face = 1) {
    const ahead = name === 'drag' ? -face : face, h = handsIn(name, { x: 0, face }), reach = ahead > 0 ? Math.max(h.left.x, h.right.x) : Math.min(h.left.x, h.right.x);
    return side - reach - ahead * h.radius;
  }

  // Where he has to stand to take something that hangs at x, with the hand on the side he faces.
  const standBeside = (x, face = 1, name = 'reach') => x - handsIn(name, { x: 0, face }).grip.x;

  /* What he does. */
  // Resolves when he is in the pose, or nearly. `face` is 1 for right and -1 for left.
  function pose(name, { face = it.face } = {}) { if (!POSES[name]) throw new Error(`He has no pose called ${name}`); it.pose = name; it.face = face; want.lean = (POSES[name].lean ?? 0) * face; want.low = POSES[name].low ?? 0; return wait(280); }
  // From -1 to 1 each way; look(0, 0) looks at you. lookAt takes a spot on the page.
  function look(dx = 0, dy = 0) { want.lx = clamp(dx, -1, 1); want.ly = clamp(dy, -1, 1); return wait(200); }
  function lookAt(x, y) { const e = spot(100, 116), X = x - e.x, Y = y - e.y, far = Math.max(guy.size * .5, Math.hypot(X, Y)); return look(X / far, Y / far); }
  const blink = action(async (times = 1) => { for (let i = 0; i < times; i++) { it.blink = 1; await wait(i < times - 1 ? 240 : 150); } });
  // He walks in whole steps: the last foot comes down just where he stops. `look: false`
  // leaves his eyes alone, `face` turns him another way than he goes (to walk backwards).
  function walkTo(to, { speed = guy.size * 2.6, face, look: eyes = true } = {}) {
    const from = it.x, way = to - from, far = Math.abs(way); if (far < .5) { it.x = to; return wait(0); }
    const steps = Math.max(1, Math.round(far / (guy.size * it.k * .4))); let gone = 0, heard = 0;
    it.face = face ?? Math.sign(way); want.lean = (POSES[it.pose].lean ?? 0) * it.face; if (eyes) { want.lx = Math.sign(way) * .9; want.ly = 0; }
    const walk = go(dt => {
      gone = Math.min(far, gone + speed * dt); it.x = from + Math.sign(way) * gone; it.step = gone / far * steps * Math.PI;
      const down = Math.floor(gone / far * steps + 1e-6); if (down > heard) { heard = down; sound.step?.(); }
      if (gone < far) return false; it.walking = false; it.step = 0; return true;
    });
    if (!dead) it.walking = true; return walk;
  }
  // Without a place he hops where he is. `high` is in page pixels, `soft` how much he squashes on landing.
  function hop(x = it.x, y = it.y, { high = guy.size * .24, ms = 170 + 300 * Math.sqrt(high / guy.size), soft = 7 } = {}) {
    const x0 = it.x, y0 = it.y, from = ground; let t = 0; if (!dead) { it.sv -= 6; sound.pip?.(high); }
    return go(dt => {
      t = Math.min(1, t + dt * 1000 / ms); it.x = mix(x0, x, t); it.y = mix(y0, y, t) - Math.sin(Math.PI * t) * high; it.turn = (x - x0) / (guy.size * 12.2) * Math.cos(Math.PI * t);
      ground = t < .5 ? from : y; if (t < 1) return false;
      it.sv += soft; if (soft) sound.land?.(); return true;
    });
  }
  // Moves him evenly, feet still: up, down, or along with something.
  function slide(x, y, ms = 400) { const x0 = it.x, y0 = it.y; let t = 0; return go(dt => { t = Math.min(1, t + dt * 1000 / ms); const e = t * t * (3 - 2 * t); it.x = mix(x0, x, e); it.y = mix(y0, y, e); if (edge === null) ground = it.y; return t === 1; }); }
  const stamp = action(async (times = 2) => { for (let i = 0; i < times; i++) { want.lift = 1; await wait(150); want.lift = 0; await wait(85); sound.stamp?.(); it.sv += 2.5; await wait(110); } });
  // Breathes in, and lets it all out.
  const huff = action(async (times = 1) => { for (let i = 0; i < times; i++) { it.sv -= 3.5; await wait(230); it.sv += 4.5; await wait(330); } });
  // Walks along with something heavy in short heaves. Halfway he stops and looks at you.
  const haul = action(async (to, { pose: name = 'drag', heaves, rest = true } = {}) => {
    const face = Math.sign(to - it.x) || 1, from = it.x; heaves ??= Math.max(2, Math.round(Math.abs(to - from) / (guy.size * .62))); pose(name, { face }); const lean = POSES[name].lean ?? 0;
    for (let i = 0; i < heaves; i++) {
      want.lean = (lean + .07) * face; want.strain = 1; await wait(110); sound.scrape?.();
      const walk = walkTo(i === heaves - 1 ? to : mix(from, to, (i + 1) / heaves), { speed: guy.size * 2, face }); want.lean = (lean + .07) * face; await walk;
      want.strain = 0; want.lean = lean * .5 * face; want.lx = .5 * face;
      if (rest && heaves > 2 && i === heaves >> 1) { await wait(620); want.lx = 0; it.blink = 1; await wait(330); } else await wait(130);
    }
    want.lean = 0;
  });
  // Up onto something low, as he gets on his box: a foot up, that will not do, so a hop.
  // `tries` is how many hops fall short first.
  const climb = action(async (x, y, { tries = 0 } = {}) => {
    const side = Math.sign(x - it.x), s = guy.size; await look(side * .7, .5); await wait(250);
    want.lift = 1; await wait(330); want.lift = 0; await wait(200); pose('up', { face: side || 1 });
    for (let i = 0; i < tries; i++) { await hop(it.x, it.y, { high: Math.min(s * .14, Math.abs(y - it.y) * .5), soft: 3 }); await wait(380); await look(0, 0); await blink(); await wait(260); look(side * .7, .5); await wait(160); }
    await hop(x, y, { high: s * .24, ms: 380, soft: 5 }); pose('idle'); await wait(300);
  });
  // He is behind an edge (a floor, a page) at height `at`, holding on to it. `show` is how much
  // of him is above it, from 0 (his curl only) to 1 (standing on it); .5 is down to the eyes.
  // At HANG he hangs by his arms. Any lower and his hands do not get to the edge.
  const HANG = .43;
  const below = show => show >= .5 ? mix(guy.size * .7, 0, (show - .5) * 2) : mix(guy.size * 1.385, guy.size * .7, show * 2);
  const peekOver = action(async (at, { show = .5, ms = 420 } = {}) => { if (edge === null && !dead) { it.y = at + guy.size * it.k * UNDER; edge = at; } pose('peek'); want.lx = want.ly = 0; await slide(it.x, at + below(show), ms); });
  // Up over the edge from below, in the end. Each try gets him a little way, and back down.
  const climbOver = action(async (at, { tries = 1, x = it.x } = {}) => {
    if (edge === null) { await peekOver(at, { show: 0 }); await wait(350); } await peekOver(at, { show: .5 }); await wait(350);
    for (let i = 0; i < tries; i++) { want.strain = 1; look(0, -.6); await slide(it.x, at + below(.72), 620); await wait(260); want.strain = 0; await slide(it.x, at + below(HANG), 200); await wait(420); look(0, 0); await slide(it.x, at + below(.5), 320); await wait(300); await blink(); await wait(250); }
    want.strain = 1; look(0, -.6); await slide(it.x, at + below(.86), 760); await wait(160); want.strain = 0; pose('up'); await hop(x, at, { high: guy.size * .2, soft: 8 }); edge = null; ground = at; look(0, 0); pose('idle'); await wait(300);
  });
  // Lets himself down behind an edge he stands on, until he is out of sight. He stays low until his legs are over.
  const climbDown = action(async (at = it.y, { ms = 900 } = {}) => { await pose('crouch'); if (dead) throw stopped(); edge = at; pose('peek'); want.low = 1; look(0, 0); const down = slide(it.x, at + below(.5), ms); await wait(ms * .45); want.low = 0; await down; await wait(200); await slide(it.x, at + guy.size * it.k * UNDER, ms * .5); });
  // Resolves when it has been up for long enough to read, and takes it down unless `keep`.
  const say = action(async (words, { hold = 500, keep = false, px = 16.8, dx = 0, dy = 0 } = {}) => { if (dead) throw stopped(); const mine = bubble = { words, px, dx, dy, from: time }; sound.say?.(words); await wait(500 + words.length * 46 + hold); if (!keep && bubble === mine) bubble = null; });

  return Object.defineProperties(guy, Object.getOwnPropertyDescriptors({
    step, wait, stop, pose, look, lookAt, blink, walkTo, hop, slide, stamp, huff, haul, climb, peekOver, climbOver, climbDown, say,
    hush() { bubble = null; },
    font: getComputedStyle(document.body).fontFamily,
    draw(c) { drawShadow(c); drawBody(c); drawBubble(c); }, drawShadow, drawBody, drawHands, drawFist, drawBubble,
    hands: () => handsOf(it), handsIn, standAt, standBeside, spot, grasp, reaches: (d, place) => aim(d, place).there,
    // The top of his curl, or of his head while he carries something there.
    get crown() { return crownOf(it); },
    get tall() { return guy.size * it.k * 1.5; }, get busy() { return move !== null; },
    get x() { return it.x; }, set x(v) { it.x = v; },
    get y() { return it.y; }, set y(v) { it.y = v; ground = v; }, // Puts him down there.
    // The height his shadow falls on; null for none. hop() and slide() keep it under his feet.
    get ground() { return ground; }, set ground(v) { ground = v; },
    // What is below this height is hidden; null for nothing. peekOver() and the climbs set it.
    get edge() { return edge; }, set edge(v) { edge = v; }
  }));
}

// A canvas inside `parent`, sharp on any screen, whose pen draws in the parent's own
// coordinates. Keep it no larger than what is on screen; move() it to follow scrolling.
export function sheet(parent, { left = 0, top = 0, width, height }) {
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'); let D = 1;
  Object.assign(canvas.style, { position: 'absolute', pointerEvents: 'none', maxWidth: 'none' }); canvas.setAttribute('aria-hidden', 'true'); parent.append(canvas);
  const view = {
    canvas, pen,
    move(x, y, w = width, h = height) {
      left = Math.round(x); top = Math.round(y); width = Math.ceil(w); height = Math.ceil(h); D = Math.min(3, Math.max(1, devicePixelRatio || 1));
      const W = Math.round(width * D), H = Math.round(height * D); if (canvas.width !== W) canvas.width = W; if (canvas.height !== H) canvas.height = H;
      Object.assign(canvas.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' }); view.clear();
    },
    clear() { pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, canvas.width, canvas.height); pen.setTransform(D, 0, 0, D, -left * D, -top * D); },
    remove() { canvas.remove(); }
  };
  view.move(left, top); return view;
}

// Calls each(dt) on every frame until the signal aborts, or until the function it returns is called.
export function loop(each, signal) {
  let before = 0, frame = 0; const stop = () => { cancelAnimationFrame(frame); frame = 0; signal?.removeEventListener('abort', stop); };
  const run = now => { const dt = before ? Math.min(.1, (now - before) / 1000) : 1 / 60; before = now; frame = requestAnimationFrame(run); each(dt); };
  if (!signal?.aborted) { frame = requestAnimationFrame(run); signal?.addEventListener('abort', stop); }
  return stop;
}
