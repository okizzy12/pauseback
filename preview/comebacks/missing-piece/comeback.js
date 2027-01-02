// He is the missing piece. The page comes back up from below with one big hole in it.
// Fetching the last piece means climbing all the way down again, so he tries to be
// the piece himself. He is not nearly big enough.
//
// One loop runs everything: tweens, then him, then what he touches, then the drawing.
import { littleGuy, sheet, loop, POSES } from '../little-guy-2.js?v=c0c0d626';

const RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t), fast = t => 1 - (1 - t) ** 3, falling = t => t * t;
// What he does with his arms besides what he knows by name: as wide as they go, as high as
// they go without covering his eyes, and held out, to show how big a piece is.
POSES.wide = { arms: [[20, 153], [20, 153]], quick: 15 };
POSES.tall = { arms: [[37, 114], [37, 114]], quick: 15 };
POSES.own = { arms: [[26, 150], [26, 150]], quick: 15 };
// Sitting on the edge of the board, with his hands on it beside him.
POSES.sit = { arms: [[34, 190], [34, 190]], quick: 22 };

const make = (name, parent, tag = 'div') => { const e = document.createElement(tag); if (name) e.className = name; parent.append(e); return e; };
const put = (e, left, top, width, height) => Object.assign(e.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' });
// A line along the edge of some pieces.
function outlined(parent, pieces, name) {
  const svg = parent.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg')), line = svg.appendChild(document.createElementNS(svg.namespaceURI, 'path'));
  svg.setAttribute('class', name); line.setAttribute('d', pieces.map(piece => 'M' + piece.outline.map(spot => spot.join()).join('L') + 'Z').join('')); return line;
}
// Where a level line crosses an outline, from left to right.
function crossings(outline, y) {
  const found = [];
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) { const [ax, ay] = outline[i], [bx, by] = outline[j]; if ((ay > y) !== (by > y)) found.push(ax + (bx - ax) * (y - ay) / (by - ay)); }
  return found.sort((a, b) => a - b);
}
const spans = (outline, y) => { const x = crossings(outline, y), all = []; for (let i = 0; i + 1 < x.length; i += 2) all.push([x[i], x[i + 1]]); return all; };
const contains = (outline, x, y) => spans(outline, y).some(([a, b]) => x > a && x < b);

// What is where: the floor, his size, and the piece that will be missing.
function plan({ view, pieces, tape, unit }) {
  const V = view, size = clamp(Math.min(V.width, V.height) * .095, 40, 74);
  const sill = V.width < 700 && V.height > V.width ? 92 : V.height < 480 ? 54 : 66, F = V.bottom - sill, chest = F - .75 * size;
  const from = V.left + V.width * .2, to = V.left + V.width * .66, seen = pieces.filter(p => p.onScreen && p.box.top < F);
  const openings = seen.flatMap(p => spans(p.outline, chest).map(([a, b]) => ({ p, a, b, middle: (a + b) / 2 })));
  const good = openings.filter(o => o.b > from && o.a < to && o.b - o.a >= 2.2 * size).sort((a, b) => a.p.box.top - b.p.box.top);
  // None is good enough: the nearest and largest.
  const other = openings.sort((a, b) => (b.b - b.a - Math.abs(b.middle - (from + to) / 2)) - (a.b - a.a - Math.abs(a.middle - (from + to) / 2)));
  const missing = (good[0] ?? other[0])?.p ?? pieces.reduce((a, b) => (Math.hypot(a.x - (from + to) / 2, a.y - F) < Math.hypot(b.x - (from + to) / 2, b.y - F) ? a : b));
  // The middle at his feet, or at his chest if it is too tight down there.
  const widest = y => spans(missing.outline, y).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0], foot = widest(F - 1);
  const level = (foot && foot[1] - foot[0] > 2.2 * size ? foot : widest(chest) ?? foot) ?? [missing.box.left, missing.box.left + missing.box.width];
  const X = clamp((level[0] + level[1]) / 2, V.left + 1.9 * size, V.right - 120 - size);
  const onIt = strip => {
    const c = Math.cos(strip.angle * RAD), s = Math.sin(strip.angle * RAD);
    for (let i = -5; i <= 5; i++) for (const j of [-.5, 0, .5]) { const a = i / 10 * strip.long, b = j * strip.wide; if (contains(missing.outline, strip.x + a * c - b * s, strip.y + a * s + b * c)) return true; }
    return false;
  };
  return { V, size, sill, F, unit, missing, X, held: tape.filter(onIt), free: tape.filter(strip => !onIt(strip)), rest: pieces.filter(p => p !== missing) };
}

// Few and quiet, and nothing at all if it is not allowed.
function soundsOf() {
  let audio, out, noise;
  try {
    audio = new (window.AudioContext ?? window.webkitAudioContext)(); out = audio.createGain(); out.gain.value = .42; out.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch { audio = null; }
  const on = () => audio?.state === 'running';
  function tone(from, to, loud, long, type = 'sine') {
    if (!on()) return; const t = audio.currentTime, o = audio.createOscillator(), v = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(loud, t + .005); v.gain.exponentialRampToValueAtTime(.0001, t + long); o.connect(v).connect(out); o.start(t); o.stop(t + long + .02);
  }
  // Air and friction. `marks` are [time, loudness, pitch].
  function hiss(type, q, marks) {
    if (!on()) return; const t = audio.currentTime, s = audio.createBufferSource(), f = audio.createBiquadFilter(), v = audio.createGain(), long = marks.at(-1)[0];
    s.buffer = noise; f.type = type; f.Q.value = q; v.gain.setValueAtTime(0, t); f.frequency.setValueAtTime(marks[0][2], t);
    for (const [at, loud, pitch] of marks) { v.gain.linearRampToValueAtTime(loud, t + at); f.frequency.linearRampToValueAtTime(pitch, t + at); }
    s.connect(f).connect(v).connect(out); s.start(t, Math.random() * .4); s.stop(t + long + .02);
  }
  return {
    step: () => tone(300, 170, .045, .05, 'triangle'),
    rip: () => hiss('bandpass', 1.3, [[.01, .16, 1500], [.05, .07, 1900], [.07, .2, 2100], [.12, .09, 2600], [.14, .22, 2900], [.2, .1, 3500], [.22, 0, 3800]]),
    scrape: () => hiss('lowpass', .8, [[.05, .2, 320], [.22, .13, 480], [.42, 0, 240]]),
    breath: () => hiss('bandpass', 1.8, [[.04, .05, 1300], [.16, .035, 950], [.26, 0, 700]]),
    thud: (loud = 1) => { tone(105, 44, .5 * loud, .26); tone(240, 110, .07 * loud, .06, 'triangle'); },
    close() { if (audio) { const was = audio; audio = null; was.close().catch(() => {}); } }
  };
}

// The closet's shut curtain behind, the floorboard in front.
function scenery({ layer, under }, { V, F, sill }) {
  const room = make('mp-room', under); put(room, V.left, V.top, V.width, V.height);
  const blind = make('mp-blind', room); blind.style.height = F - V.top + 'px'; make('mp-closed', blind, 'span').textContent = 'CLOSED'; make('', blind, 'i');
  const board = make('mp-board', layer); put(board, V.left, F, V.width, sill + 2);
  for (const [x, y, w] of [[.03, .36, .24], [.2, .62, .31], [.43, .44, .2], [.58, .76, .34], [.74, .34, .19]]) Object.assign(make('', board, 'i').style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%' });
  for (const x of [.025, .975]) for (const y of [.34, .72]) Object.assign(make('', board, 'b').style, { left: `calc(${x * 100}% - 3px)`, top: y * 100 + '%' });
  return { room, board };
}

export async function play(stage) {
  const { layer, pieces, tape, signal, reduced, unit } = stage;
  if (signal.aborted) return;
  const p = plan(stage), { V, size, F, X, missing } = p;
  const room = { left: V.left + 6, right: V.right - 6, top: V.top + 6 };
  if (reduced) return still(stage, p);

  const sounds = soundsOf(), { room: backdrop, board } = scenery(stage, p);
  signal.addEventListener('abort', sounds.close, { once: true });

  /* The page and its last piece. Each is one stiff sheet: everything on it, tape as well, gets the same movement. */
  const group = (list, strips, px, py, extra = 1) => {
    const copies = make('mp-tapes', layer); copies.style.transformOrigin = `${px}px ${py}px`; layer.insertBefore(copies, board);
    for (const { element, x, y, angle, long, wide } of strips) { const e = make('', copies, 'i'); put(e, x - long / 2, y - wide / 2, long, wide); e.style.rotate = angle + 'deg'; e.style.clipPath = element.style.clipPath; }
    // White on white, a loose piece would have no edge to push against, so it gets a thin dark one.
    const edge = extra === 1 ? null : outlined(copies, list, 'mp-edge');
    const one = {
      dx: 0, dy: 0, a: 0, k: 1, up: false, done: false,
      // Where a spot on the sheet is now.
      at(x, y) { const c = Math.cos(one.a * RAD) * one.k, s = Math.sin(one.a * RAD) * one.k; return [px + (x - px) * c - (y - py) * s + one.dx, py + (x - px) * s + (y - py) * c + one.dy]; },
      paint() {
        if (one.done) return; copies.style.visibility = one.up ? '' : 'hidden'; if (!one.up) return;
        const turn = ` rotate(${one.a}deg) scale(${one.k})`; copies.style.transform = `translate(${one.dx}px,${one.dy}px)${turn}`; if (edge) edge.style.opacity = clamp(Math.abs(one.a) / 3);
        for (const piece of list) { const [x, y] = one.at(piece.x, piece.y); piece.element.style.opacity = '1'; piece.element.style.transform = `translate(${x - piece.x}px,${y - piece.y}px)${turn}`; }
      },
      rest() { one.done = true; for (const piece of list) { piece.rest(); piece.element.style.willChange = 'auto'; } for (const strip of strips) strip.show(); copies.remove(); }
    };
    if (extra !== 1) for (const piece of list) Object.assign(piece.element.style, { zIndex: '1', willChange: 'auto' });
    return one;
  };
  // Behind the page the curtain lies in its shadow, so that the hole is a dark one.
  const shade = make('mp-shade', stage.under); put(shade, V.left + 5, 5, V.width - 10, stage.height - 5); shade.style.transformOrigin = `${V.width / 2 - 5}px ${F - 5}px`;
  outlined(shade, [missing], 'mp-rim').ownerSVGElement.style.left = -V.left - 5 + 'px'; // The torn edge of the hole. Only its inner half shows.
  const page = group(p.rest, p.free, V.left + V.width / 2, F), lost = group([missing], p.held, missing.x, missing.y, 2);
  page.paint(); lost.paint(); shade.style.visibility = 'hidden';

  /* Him. */
  const start = Math.max(V.left - .6 * size, X - 2.7 * size);
  const guy = littleGuy({ size, x: start, y: F, signal, shadow: 0, within: () => room, sound: { step: sounds.step } }), { it, want } = guy;
  const top = Math.max(V.top, F - 3.6 * size), view = sheet(layer, { left: V.left, top, width: V.width, height: V.bottom - top });
  const tweens = new Set(), K = 1.5 / 221 * size;
  let stretch = 0, leanOn = null, sunk = 0, seat = null, hold = 0, planted = null, lying = false; // hold: how firmly his hands are on the edge of the board. planted: where, if they stay put there.
  // f gets 0 to 1. The promise is one of his, so it also ends when he is told to stop.
  const tween = (ms, f, ease = smooth) => { if (!signal.aborted) tweens.add({ t: 0, long: ms / 1000, f, ease }); return guy.wait(ms); };
  const wait = guy.wait;

  function tick(dt) {
    for (const t of tweens) { t.t = Math.min(t.long, t.t + dt); const e = t.t > t.long - 1e-4 ? 1 : t.t / t.long; if (e === 1) tweens.delete(t); t.f(t.ease(e)); }
    guy.step(dt);
    if (stretch) { it.squash = mix(it.squash, -stretch, 1 - Math.exp(-dt * 16)); it.sv = 0; }
    if (leanOn) touch();
    if (seat !== null) { it.y = F + seat + sunk; guy.edge = null; }
    if (hold) for (const d of [-1, 1]) grip(d);
    if (lying) { it.y += F - lowest(); if (hold) for (const d of [-1, 1]) grip(d); }
    // His fingers are on the edge for as long as his arms get there, and never dwindle to threads.
    if (guy.edge !== null) it.fingers = [-1, 1].every(d => guy.spot(100 + d * 16, 158).y - F < 64 * K) ? 1 : 0;
  }
  // His hand on the edge of the board, so far out that his arm stays nearly straight: near him it would have to fold.
  // Once his shoulders are behind the board, the peek pose does it.
  function grip(d) {
    if (planted && planted[d] === null) return;
    const from = guy.spot(100 + d * 16, 158), y = F + sunk, far = Math.sqrt(Math.max(0, (62 * K) ** 2 - (y - from.y) ** 2));
    if (guy.edge !== null && from.y > y) return;
    guy.grasp(d, { x: planted ? clamp(planted[d], from.x - far, from.x + far) : from.x + d * Math.min(50 * K, far), y }, hold);
  }
  // Under all of him, also when he lies down.
  function shadow(c) {
    if (guy.edge !== null || seat !== null) return;
    const far = guy.spot(100, 60).x - it.x; c.fillStyle = '#0205208c'; c.beginPath(); c.ellipse(it.x + far * .55, F + 1, size * .36 + Math.abs(far) * .42, size * .08, 0, 0, Math.PI * 2); c.fill();
  }
  // The lowest spot of him, whichever way up he is: shoes, headphones or hands.
  function lowest() {
    const h = guy.hands(), spots = [[85.5, 218, 12], [114.5, 218, 12], [34, 90, 15], [34, 114, 15], [166, 90, 15], [166, 114, 15]].map(([x, y, r]) => guy.spot(x, y).y + r * K);
    const low = (hand, d) => hand.y + h.radius * (planted && planted[d] === null ? 1 : 1 - hold); // A hand that holds the edge is on it, not above it.
    return Math.max(...spots, low(h.left, -1), low(h.right, 1));
  }
  // His hand stays flat against the edge of the last piece, wherever it and he lean. A hand is
  // round: it meets whatever sticks out the most along its height, not only what is level with its middle.
  const edge = shape => (y, r) => {
    let most; for (let i = -6; i <= 6; i++) { const x = crossings(shape, y + i / 6 * r); if (!x.length) continue; const at = (leanSide < 0 ? -x[0] : x.at(-1)) + r * Math.sqrt(1 - (i / 6) ** 2); if (most === undefined || at > most) most = at; }
    return most === undefined ? most : most * leanSide;
  };
  let leanSide = -1;
  const handAt = (y, r) => edge(missing.outline.map(([a, b]) => lost.at(a, b)))(y, r);
  function touch() {
    const { grip: hand, radius } = guy.hands(), to = handAt(hand.y, radius);
    if (to !== undefined) it.x += (to - hand.x) * leanOn;
  }

  const stop = loop(all => {
    for (let left = all; left > 1e-5;) { const dt = Math.min(.02, left); left -= dt; tick(dt); }
    page.paint(); lost.paint(); shade.style.visibility = page.up ? '' : 'hidden'; shade.style.transform = `translate(${page.dx}px,${page.dy}px) rotate(${page.a}deg)`;
    board.style.transform = sunk ? `translateY(${sunk}px)` : '';
    view.clear(); shadow(view.pen); guy.draw(view.pen);
  }, signal);

  // Down behind the board, feet first. He stays low: standing up he would not reach the edge.
  async function down(ms) {
    guy.pose('crouch'); await tween(Math.max(110, ms * .3), e => { hold = e; });
    guy.edge = F; guy.pose('peek'); want.low = 1;
    await tween(ms, e => { it.y = F + e * 1.95 * size; }, t => t * t * (1.9 - .9 * t));
    hold = want.low = 0;
  }
  // Out from behind it again, on his stomach: hands, eyes, a heave, and over he flops.
  // `to` is where he ends up standing, `way` the side his head goes to.
  async function up(to, way, { flat = 400, quick = 1, tilt = 1.18 } = {}) {
    const far = .75 * size, x0 = to + way * far * Math.sin(tilt);
    it.x = x0; it.y = F + 1.95 * size; guy.edge = F; guy.pose('peek'); want.lean = it.lean = 0; want.lx = want.ly = 0; it.lx = it.ly = 0;
    await tween(260 * quick, e => { it.y = F + mix(1.72, .78, e) * size; }, fast); await wait(130 * quick);
    want.strain = 1; want.ly = -.5; sounds.breath();
    await tween(200 * quick, e => { it.y = F + mix(.78, .62, e) * size; });
    // His hands stay where they are on the edge, and he heaves himself over them.
    const hands = guy.hands(); planted = { [-1]: hands.left.x, 1: hands.right.x }; want.lid = .3;
    await tween(330 * quick, e => {
      hold = clamp(e * 8); const a = way * tilt * e; it.lean = want.lean = a; it.x = x0 - far * Math.sin(a);
      it.y = mix(F + .62 * size, it.y + F - lowest(), smooth(clamp(e * 1.15)));
      // All of him is over it: the hand behind him lets go. If he stays down it goes to his hip: along his side it would look like a third leg. He lies on the other one.
      if (e * 1.15 >= 1 && guy.edge !== null) { guy.edge = null; guy.ground = F; planted[-way] = null; guy.pose(flat ? 'hips' : 'idle'); want.lean = a; }
    }, t => t * t * (2.4 - 1.4 * t));
    want.strain = 0; want.ly = 0; sounds.thud(.3); it.sv += 2;
    lying = true; await wait(flat);
    want.lid = 1; await tween(300 * quick, e => { hold = clamp(1.6 - e * 2.4); it.lean = want.lean = way * tilt * (1 - e); it.x = to; });
    lying = false; planted = null; hold = 0; it.y = F; it.lean = want.lean = 0; it.sv += 2.5;
  }

  async function story() {
    // He comes along, and remembers where everything went.
    await guy.walkTo(X, { speed: size * 6.2 });
    guy.look(0, 0); await wait(200);
    guy.look(.1, 1); await wait(150); sounds.breath(); want.cross = .5; it.sv += 5; await wait(260);
    await down(360);
    sounds.rip(); await wait(170); sounds.rip(); await wait(110); sounds.thud(.5); await wait(20);

    // The whole page comes up, in three heaves. Nobody has to see how hard that was.
    const from = V.bottom - Math.min(...pieces.map(one => one.box.top)) + 40, sag = 10 * unit;
    page.dy = from; page.up = true;
    for (const [to, lean, rest] of [[.55, -1.2, 190], [.2, 1.2, 190], [0, 0, 0]]) {
      const was = page.dy, a = page.a, end = from * to;
      sounds.breath(); await wait(50); sounds.scrape();
      await tween(400, e => { page.dy = mix(was, end, e); page.a = mix(a, to ? 0 : lean, e); }, to ? fast : t => 1 - (1 - t) ** 2);
      if (rest) { await tween(rest * .7, e => { page.dy = end + sag * e; page.a = lean * e; }); await wait(rest * .3); }
    }
    page.rest(); stage.shake(4); sounds.thud(); stage.dust({ x: V.left + V.width / 2, y: V.top, rx: V.width / 2, ry: 6 }, 26, 130);
    await wait(60);

    // All done. Is it?
    await up(X - 1.2 * size, 1, { flat: 260, quick: .68 });
    want.cross = 0; guy.pose('hips'); guy.look(.25, -.9); await wait(150);
    for (let i = 0; i < 2; i++) { want.ly = .5; await wait(75); want.ly = -.9; await wait(75); }
    guy.look(1, -.45); await wait(280);
    guy.look(.55, 1); await wait(210);
    guy.look(0, 0); await wait(180); await guy.blink();
    guy.look(1, -.45); await wait(150);

    // He could be a piece.
    guy.pose('idle'); guy.look(0, 0); await guy.walkTo(X, { speed: size * 3.4, face: -1, look: false });
    guy.pose('wide'); want.low = .45; want.lx = 0; want.ly = -.6; await wait(700);
    want.ly = 0; await wait(330);
    want.ly = -1; await wait(140);
    guy.pose('tall'); stretch = .36; await wait(330);
    want.lx = -.6; want.ly = 0; await wait(150); want.lx = .6; await wait(160);
    guy.pose('wide'); want.low = .45; stretch = 0; want.lx = 0; await wait(380);
    want.lid = 0; await wait(190); want.lid = 1; await wait(170);

    // No. So it is all the way down again.
    guy.pose('idle'); want.cross = 1; want.ly = .7; it.sv += 3; await wait(90);
    await guy.say('fine.', { hold: -320 });
    want.ly = 0; await down(220);

    // The last piece. It is his own size several times over, and crooked.
    const limit = V.right - 120, room = 1.05 * size, L = spans(missing.outline, F - .5 * size), left = (L[0]?.[0] ?? missing.box.left) - room, right = (L.at(-1)?.[1] ?? missing.box.left + missing.box.width) + room;
    const crooked = side => Object.assign(lost, { dx: side * 10 * unit, dy: 12 * unit, a: side * -6, k: 1.02 });
    // The side where the edge is the more upright at the height of his hands: on a slanting one they would slide about.
    const slant = side => { crooked(leanSide = side); const all = []; for (let i = 2; i <= 9; i++) all.push(handAt(F - i / 10 * size, 8 * K) ?? Infinity); const most = Math.max(...all) - Math.min(...all); return most >= 0 ? most : Infinity; };
    const fits = [[left, -1], [right, 1]].filter(([x]) => x > V.left + .6 * size && x < limit).map(([x, side]) => [x, side, slant(side) + Math.abs(x - X) * .05]).sort((a, b) => a[2] - b[2]);
    const [spot, side] = fits[0] ?? [clamp(left, V.left + .6 * size, limit), -1]; leanSide = side;
    Object.assign(crooked(side), { up: true, dy: V.bottom - missing.box.top + 30 });
    const low = 12 * unit, deep = lost.dy;
    for (const [to, ms] of [[low + (deep - low) * .42, 210], [low, 230]]) {
      const was = lost.dy; sounds.scrape(); await tween(ms, e => { lost.dy = mix(was, to, e); }, fast);
      if (to !== low) await tween(80, e => { lost.dy = to + sag * e; });
    }
    await up(spot, spot + side * 1.6 * size < limit ? side : -side, { flat: 0, quick: .5, tilt: .8 });

    // All of him against it.
    guy.pose('push', { face: -side }); want.lean = -side * .08; want.cross = .6; guy.look(side * .8, 0);
    const x = it.x; leanOn = .0001; await tween(130, e => { leanOn = e; }, t => t * t); leanOn = 1;
    want.strain = 1; want.lean = -side * .2; await wait(90);
    sounds.scrape(); want.lean = -side * .46; want.lid = .3; await wait(220); // His feet slide.
    want.lean = -side * .3; await wait(90); sounds.breath();
    const was = { ...lost };
    await tween(180, e => { for (const key of ['dx', 'dy', 'a']) lost[key] = mix(was[key], 0, e); lost.k = mix(1.02, 1, e); }, falling);
    lost.rest(); stage.shake(3); sounds.thud(.9); want.strain = 0; want.lid = 1; want.lean = -side * .12; it.sv += 2; await wait(110);
    leanOn = null;

    // So that is how big a piece is.
    guy.pose('idle'); want.cross = 0; guy.look(-side, -.5); await wait(290); // Longer than the shake: a title first drawn while it shakes stays blurred.
    backdrop.remove(); shade.remove(); stage.showFloor();
    guy.pose('own'); want.cross = .5; guy.look(-.7, .9); await wait(220); guy.look(.7, .9); await wait(200);

    // He sits down, and that is that.
    guy.pose('sit'); want.cross = .25; guy.look(0, 0); seat = 0;
    await tween(170, e => { seat = .27 * size * e; hold = clamp(e * 2 - 1); }, falling); it.sv += 2.5; await wait(70);
    await tween(620, e => { sunk = e * (p.sill + 1.9 * size); }, t => t * t * (1.6 - .6 * t));
  }
  try { await story(); } catch (error) { if (!signal.aborted) throw error; } finally { stop(); sounds.close(); }
}

// Nothing moves: the finished page, and him in front of it with his arms out.
async function still({ layer, tape, signal, showFloor }, { V, F, sill, size, X }) {
  showFloor(); for (const strip of tape) strip.show();
  const { board, room } = scenery({ layer, under: layer }, { V, F, sill }); room.remove();
  const guy = littleGuy({ size, x: X, y: F, signal }), top = Math.max(V.top, F - 2.5 * size), view = sheet(layer, { left: V.left, top, width: V.width, height: V.bottom - top });
  guy.pose('wide'); guy.step(.5); guy.step(.5); guy.draw(view.pen);
  await new Promise(done => { const timer = setTimeout(done, 1800); signal.addEventListener('abort', () => { clearTimeout(timer); done(); }, { once: true }); });
  view.remove(); board.remove();
}
