// Too light. The page hangs on one end of a cord and he hangs on the other, and the page
// is heavier. So he has to give up his box, which is not too light at all.
//
// ONE NUMBER, s, is how far the page has come up. It is also how much longer the cord has
// become on his side: cord() works out s from where the box is, so the two cannot differ.
import { littleGuy, loop, POSES } from '../little-guy-2.js?v=64621295';

const TURN = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PACE = 1.1; // How fast the whole thing goes.
const smooth = t => t * t * (3 - 2 * t), PAPER = 1.5 / 221;
// The ring, on his sheet of 200 by 240: AWAY is how far beside him he takes it, TALL how high that is with his arm
// straight up. It hangs JUMP higher than that. HEAVE is how far he can pull himself up, TIPPED how crooked he hangs,
// TUCKED how far he pulls his feet up.
const AWAY = 70, TALL = 107, JUMP = 30, HEAVE = 18, TIPPED = .25, TUCKED = .3;
// His headband, for when it is turned away from us.
const BAND = new Path2D('M40 92C42 50 66 29 100 29C134 29 158 50 160 92');
// Both palms flat on the wall in front of him.
POSES.palms = { arms: ['out', 'out'] };
// pull and point, with the other hand lower on his hip: that arm stays a soft curve there, without an elbow.
const HIP = [70, 201]; POSES.tug = { arms: [HIP, 'pull'], quick: 26 }; POSES.nudge = { arms: [HIP, 'out'] };

/* Sound: a handful of soft noises. Nothing at all when the browser does not allow it. */
function noises() {
  let audio, out, hiss;
  try {
    audio = new (window.AudioContext ?? window.webkitAudioContext)(); out = audio.createGain(); out.gain.value = .4; out.connect(audio.destination);
    hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const data = hiss.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  } catch { audio = null; }
  const shape = (loud, long, soft = .005) => { const t = audio.currentTime, v = audio.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(loud, t + soft); v.gain.exponentialRampToValueAtTime(.0001, t + long); v.connect(out); return [t, v]; };
  const ready = () => audio && audio.state === 'running';
  function tone(from, to, loud, long, type = 'sine') { if (!ready()) return; const [t, v] = shape(loud, long), o = audio.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long); o.connect(v); o.start(t); o.stop(t + long); }
  function rub(from, to, loud, long, sharp = 1.4) { if (!ready()) return; const [t, v] = shape(loud, long, long * .3), n = audio.createBufferSource(), f = audio.createBiquadFilter(); n.buffer = hiss; f.type = 'bandpass'; f.Q.value = sharp; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + long); n.connect(f).connect(v); n.start(t, Math.random() * .4, long); }
  return {
    step: () => tone(300, 170, .05, .05, 'triangle'), pat: () => tone(210, 120, .16, .07, 'triangle'), scrape: () => rub(420, 300, .16, .32), land: () => tone(150, 80, .2, .11),
    creak() { if (!ready()) return; const [t, v] = shape(.05, .7, .15), o = audio.createOscillator(), f = audio.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(64, t); o.frequency.linearRampToValueAtTime(96, t + .35); o.frequency.linearRampToValueAtTime(58, t + .7); f.type = 'bandpass'; f.frequency.value = 760; f.Q.value = 5; o.connect(f).connect(v); o.start(t); o.stop(t + .7); },
    snap: () => tone(190, 90, .22, .12, 'triangle'), rise: long => rub(160, 520, .07, long, .8), thud: () => { tone(74, 34, .55, .42); rub(140, 70, .2, .3); }, slip: () => rub(700, 1500, .05, .4), knock: () => tone(130, 70, .16, .12),
    end: wait => { if (audio && audio.state !== 'closed') { const shut = audio; audio = null; if (wait && shut.state === 'running') { const o = shut.createOscillator(); o.onended = () => shut.close().catch(() => {}); o.start(); o.stop(shut.currentTime + .25); } else shut.close().catch(() => {}); } }
  };
}

export async function play(stage) {
  const { layer, under, pieces, tape, signal, unit, reduced } = stage, V = stage.view;
  const size = clamp(Math.min(V.width, V.height) * .095, 40, 74), sill = V.width < 700 && V.height > V.width ? 92 : V.height < 480 ? 54 : 66;
  const F = V.bottom - sill, E = V.left + .64 * V.width, C = E - .6 * size, P = V.left + .3 * V.width, HOOK = V.top + 12;
  const K = size * PAPER, Q = Math.max(6.5, .135 * size); // Q is how big the ring is. He holds it at the bottom.
  const RING = F - (TALL + JUMP) * K - Q, WIDE = .98 * size, HIGH = .62 * size, SIDE = WIDE / 2 + .03 * size;
  const within = () => ({ left: V.left + 6, right: V.right - 6, top: V.top + 6 });

  /* What there is to see. */
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), D = Math.min(2, devicePixelRatio || 1);
  canvas.className = 'light-view'; canvas.width = Math.round(V.width * D); canvas.height = Math.round(V.height * D);
  Object.assign(canvas.style, { left: V.left + 'px', top: V.top + 'px', width: V.width + 'px', height: V.height + 'px' });
  const fresh = () => { pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, canvas.width, canvas.height); pen.setTransform(D, 0, 0, D, -V.left * D, -V.top * D); };

  if (reduced) {
    for (const piece of pieces) piece.rest();
    stage.showFloor(); for (const strip of tape) strip.show();
    layer.append(canvas);
    const guy = littleGuy({ size, x: E - .42 * size, y: F, signal, within });
    guy.pose('peer', { face: 1 }); guy.look(.6, 1); guy.say('no.', { keep: true }); for (let i = 0; i < 3; i++) guy.step(.5);
    fresh(); board(0); guy.draw(pen);
    await new Promise(done => { const timer = setTimeout(done, 1800); signal.addEventListener('abort', () => { clearTimeout(timer); done(); }, { once: true }); });
    canvas.remove(); return;
  }

  const sound = noises();
  const room = document.createElement('div'), blind = document.createElement('div'), word = document.createElement('span'), copies = document.createElement('div');
  room.className = 'light-room'; blind.className = 'light-blind'; word.className = 'light-closed'; word.textContent = 'CLOSED'; copies.className = 'light-tapes';
  Object.assign(room.style, { left: V.left + 'px', top: V.top + 'px', width: V.width + 'px', height: V.height + 'px' });
  const SHUT = F - V.top - 11; blind.style.height = SHUT + 'px'; blind.append(word, document.createElement('i')); room.append(blind); under.append(room);
  for (const { element, onScreen, x, y, long, wide } of tape) if (onScreen) {
    const copy = element.cloneNode(); copy.style.cssText = element.style.cssText; copy.style.visibility = 'visible'; copy.style.left = x - long / 2 + 'px'; copy.style.top = y - wide / 2 + 'px'; copies.append(copy);
  }
  // All the pieces lie still on one sheet, and only that sheet travels. Each one moving by itself
  // is the same to look at, but far too much for a sharp screen: pieces went missing.
  const whole = pieces[0].element.parentElement; whole.classList.add('light-whole');
  layer.append(copies, canvas);

  /* The page: one cracked sheet, hanging from the cord at P. */
  const HEAD = Math.min(...pieces.map(({ box }) => box.top)), FAR = V.bottom - HEAD + 40, KNOT = HEAD + 15;
  const title = tape.filter(({ holds }) => holds === 'title').reduce((at, { x, y }, _, all) => ({ x: at.x + x / all.length, y: at.y + y / all.length }), { x: 0, y: 0 });
  const sheet = { s: 0, up: 0, a: 0, home: false };
  const turned = (x, y) => { const co = Math.cos(sheet.a), si = Math.sin(sheet.a), X = x - P, Y = y - HEAD; return { x: P + X * co - Y * si, y: HEAD + X * si + Y * co + FAR - sheet.s - sheet.up }; };
  function placePage() {
    if (sheet.home) return;
    const deg = sheet.a * 180 / Math.PI;
    for (const { style } of [whole, copies]) { style.transformOrigin = `${P}px ${HEAD}px`; style.transform = `translate(0px, ${FAR - sheet.s - sheet.up}px) rotate(${deg}deg)`; }
  }
  placePage(); for (const piece of pieces) piece.rest();
  function settle() { sheet.home = true; sheet.a = sheet.up = 0; whole.style.transform = ''; for (const strip of tape) strip.show(); copies.remove(); }

  /* His box, and the cord. */
  const HOLD = -.25 * size; // The cord is stuck on the lid left of its middle, where he gets to.
  const box = { x: C - 2.6 * size, y: F, a: 0, shown: true, patch: false };
  const onLid = (dx = HOLD, dy = -HIGH) => ({ x: box.x + dx * Math.cos(box.a) - dy * Math.sin(box.a), y: box.y + dx * Math.sin(box.a) + dy * Math.cos(box.a) });
  const LONG = Math.hypot(E - .05 * size + HOLD - C, F - HIGH - RING) + .07 * size, FIRST = RING - HOOK, WHOLE = FIRST + LONG;
  const ring = { x: C, y: RING }, tail = { x: C, y: RING + LONG, way: 'free' }, line = { gone: 0 };
  function cord() {
    if (tail.way === 'free') { const over = Math.abs(box.x - C) < WIDE / 2 ? F - HIGH - 1 : Infinity; tail.x = C; tail.y = Math.min(RING + LONG, over); }
    if (tail.way !== 'stuck') return;
    Object.assign(tail, onLid());
    const dx = tail.x - C, dy = tail.y - HOOK, far = Math.hypot(dx, dy);
    if (!sheet.home) sheet.s = clamp(far - WHOLE, 0, FAR);
    if (far >= WHOLE) { ring.x = tail.x - dx * LONG / far; ring.y = tail.y - dy * LONG / far; }
    else if (Math.hypot(tail.x - C, tail.y - RING) > LONG) { // Pulled aside, but not straight yet.
      const at = (FIRST ** 2 - LONG ** 2 + far ** 2) / (2 * far), off = Math.sqrt(Math.max(0, FIRST ** 2 - at ** 2));
      ring.x = C + (dx * at + dy * off) / far; ring.y = HOOK + (dy * at - dx * off) / far; if (ring.x > tail.x) { ring.x = C + (dx * at - dy * off) / far; ring.y = HOOK + (dy * at + dx * off) / far; }
    } else { ring.x = C; ring.y = RING; }
  }

  /* Him. */
  const guy = littleGuy({ size, x: box.x - 1.25 * size, y: F, signal, within, sound: { step: sound.step, land: sound.land } }), { it, want } = guy;
  const hand = { l: null, r: null }; // While set: () => the spot it is on. `w` grows to 1.
  const hold = (d, spot) => { const side = d < 0 ? 'l' : 'r'; const was = hand[side]; hand[side] = spot && { spot, w: was?.w ?? 0, t: 1 };
    if (spot && was) { const from = was.spot(); Object.assign(hand[side], { t: 0, spot: () => { const to = spot(), t = smooth(hand[side]?.t ?? 1); return { x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) }; } }); } // From one spot to the next, without a jump.
  };
  const R = 8 * K;

  /* Time. Everything that moves is worked out in step(), from the same numbers. */
  let clock = 0, hem = 0, hemTo = 0, inside = true, angle = 0, floorDown = 0, hang = null, drop = null, pushing = null, fall = null, swing = null, loose = null, watch = null, onTop = false; // onTop: his hand is over the cord.
  const jobs = new Set(), stopped = () => new DOMException('Stopped', 'AbortError');
  // Calls f with 0 to 1.
  const tween = (ms, f, ease = smooth) => { const p = new Promise((done, fail) => { if (signal.aborted) return fail(stopped()); jobs.add({ t: 0, ms, f, ease, done, fail }); }); p.catch(() => {}); return p; };
  let landed, unlanded; const landing = new Promise((done, fail) => { landed = done; unlanded = fail; }); landing.catch(() => {});
  const giveUp = () => { for (const job of jobs) job.fail(stopped()); jobs.clear(); unlanded(stopped()); guy.stop(); sound.end(); }; // Whatever the story is waiting for now, it stops there.
  signal.addEventListener('abort', giveUp, { once: true });

  function step(dt) {
    clock += dt; guy.step(dt);
    for (const job of jobs) { job.t = Math.min(1, job.t + dt * 1000 / job.ms); job.f(job.ease(job.t)); if (job.t === 1) { jobs.delete(job); job.done(); } }
    hem += (hemTo - hem) * (1 - Math.exp(-dt * (hemTo ? 15 : 17)));
    if (pushing !== null) { const from = box.x; box.x = it.x + pushing; if (box.x < from) box.x = from; }
    if (hang) hangOn();
    if (drop) { drop.v += 30 * size * dt; it.y += drop.v * dt; if (it.y >= F) { it.y = F; drop = null; it.sv += 8; sound.land(); } }
    if (fall) fallOn(dt);
    cord();
    if (fall?.hangs && sheet.s >= FAR && !swing) land();
    if (swing) {
      const t = swing.t += dt; sheet.up = t < .2 ? Math.sin(Math.PI * t / .2) * 8 * unit : 0;
      if (swing.held) { sheet.a *= Math.exp(-dt * 26); if (Math.abs(sheet.a) < 2e-5) sheet.a = 0; } else sheet.a = -.8 * Math.PI / 180 * Math.sin(TURN * t / .62) * Math.exp(-1.5 * t);
    }
    if (loose) { loose.v += 5200 * dt; line.gone += loose.v * dt; }
    if (watch) watch();
    for (const [d, side] of [[-1, 'l'], [1, 'r']]) if (hand[side]) { const h = hand[side]; h.w = Math.min(1, h.w + dt * 9); h.t = Math.min(1, h.t + dt * 13); guy.grasp(d, h.spot(), smooth(h.w)); }
    if (tail.way === 'hand') { const { right } = guy.hands(); tail.x = right.x; tail.y = right.y + R * .6; }
  }
  // By one hand. The ring does not move at all, so the rest of him goes where that hand leaves him.
  // Turning, he goes round the ring, and what is beside him comes in front of him or behind him.
  function hangOn() {
    const { limp, pull } = hang, co = Math.cos(angle), flat = Math.abs(co), tip = TIPPED * limp, tuck = TUCKED * limp * 22;
    it.low = want.low = TUCKED * limp; it.lean = want.lean = (Math.sin((clock - hang.from) * 3.1) * .028 * limp - tip) * co;
    const deep = AWAY * Math.sin(tip) + (TALL - tuck - HEAVE * pull) * Math.cos(tip), x = AWAY * flat, y = 230 - tuck - (deep - x * Math.sin(tip * flat)) / Math.cos(tip * flat);
    it.r[0] = 100 - x; it.r[1] = y;
    const at = guy.spot(100 + (co < 0 ? -x : x), y); it.x = ring.x - slim() * (at.x - it.x); it.y += ring.y + Q - at.y;
  }
  // Over the end of the board, and down on the cord.
  function fallOn(dt) {
    const f = fall; f.t += dt;
    if (!f.hangs) {
      f.w += (2.5 + 17 * Math.sin(Math.min(1.3, f.a + .06))) * dt; f.a += f.w * dt; box.a = f.a;
      const bx = f.x; box.x = E + bx * Math.cos(f.a); box.y = F + bx * Math.sin(f.a);
      const at = onLid(); f.vy = (at.y - (f.last ?? at.y)) / dt; f.last = at.y;
      if (Math.hypot(at.x - C, at.y - HOOK) < WHOLE) return;
      f.hangs = true; f.s = Math.hypot(at.x - C, at.y - HOOK) - WHOLE; f.x0 = at.x; f.v = Math.max(0, f.vy * .5); f.g = 2 * (FAR - f.s - f.v * f.long) / f.long ** 2; sound.snap(); sound.rise(f.long);
      it.sv += 2; return;
    }
    // From here on the cord decides: s is how long it has become.
    f.v += f.g * dt; f.s = Math.min(FAR, f.s + f.v * dt);
    f.w += (-90 * f.a - 7 * f.w) * dt; f.a += f.w * dt; box.a = f.a;
    const x = mix(f.x0, C + 1.0 * size, smooth(clamp(f.s / (.6 * size), 0, 1))) - C, y = Math.sqrt((WHOLE + f.s) ** 2 - x ** 2);
    const dx = HOLD * Math.cos(f.a) + HIGH * Math.sin(f.a), dy = HOLD * Math.sin(f.a) - HIGH * Math.cos(f.a);
    box.x = C + x - dx; box.y = HOOK + y - dy;
  }
  // The box is down. So is everybody's patience.
  function land() {
    swing = { t: 0, held: false }; fall = null; sound.thud(); stage.shake(5); it.sv += 3.4;
    stage.dust({ x: V.left + V.width / 2, y: Math.max(HEAD, V.top), rx: V.width * .48, ry: 3 }, 22, 150); landed();
  }

  /* Drawing. */
  function board(down) {
    const c = pen, y = F + down, edge = [[E, y - 5], [E + 2, y + 1], [E - 1, y + 8]], low = V.bottom + down + 4; for (let i = 1, n = 9; i <= n; i++) edge.push([E + (i % 2 ? 1.6 : -1.4), mix(y + 8, low, i / n)]);
    const path = (from, to) => { c.beginPath(); c.moveTo(V.left - 2, from); for (const [X, Y] of edge) if (Y >= from && Y <= to) c.lineTo(X, Y); c.lineTo(V.left - 2, to); c.closePath(); };
    let f = c.createLinearGradient(0, y, 0, low); f.addColorStop(0, '#bcc6dc'); f.addColorStop(.25, '#a9b5cf'); f.addColorStop(1, '#8793b2');
    c.fillStyle = f; path(y - 5, low); c.fill();
    c.strokeStyle = '#7985a655'; c.lineWidth = 1.2; c.lineCap = 'round'; // The grain.
    for (const [x0, x1, at] of [[.03, .42, .36], [.2, .8, .52], [.02, .3, .7], [.52, .96, .74], [.36, .66, .86]]) { const Y = mix(y + 8, low, at), a = mix(V.left, E, x0), b = mix(V.left, E, x1); c.beginPath(); c.moveTo(a, Y); c.bezierCurveTo(mix(a, b, .3), Y - 3, mix(a, b, .7), Y + 3, b, Y); c.stroke(); }
    f = c.createLinearGradient(0, y - 5, 0, y + 8); f.addColorStop(0, '#d9e0ef'); f.addColorStop(1, '#ccd5e8'); c.fillStyle = f; path(y - 5, y + 8); c.fill();
    c.fillStyle = '#eef2fa'; c.fillRect(V.left, y + 7, E - V.left - 1, 1.4); // Sawn off here, pale and rough.
    c.save(); c.beginPath(); c.moveTo(E - 7, y + 8); for (const [X, Y] of edge) if (Y >= y + 8) c.lineTo(X, Y); c.lineTo(E - 7, low); c.closePath(); c.clip(); c.fillStyle = '#e4e9f4'; c.fillRect(E - 7, y + 8, 12, low - y); c.strokeStyle = '#a7b2cc'; c.lineWidth = 1; for (let Y = y + 12; Y < low; Y += 6) { c.beginPath(); c.moveTo(E - 7, Y + 2); c.lineTo(E + 3, Y - 1); c.stroke(); } c.restore();
  }
  const strand = draw => { for (const [w, s] of [[5, '#070d2a90'], [3, '#aab6d4'], [1, '#eef2fb']]) { pen.strokeStyle = s; pen.lineWidth = w; pen.beginPath(); draw(pen); pen.stroke(); } };
  function hook(x) { const c = pen; c.lineCap = 'round'; for (const [w, s] of [[6, '#070d2a90'], [4, '#dfe7f7']]) { c.lineWidth = w; c.strokeStyle = s; c.beginPath(); c.moveTo(x, V.top - 4); c.lineTo(x, HOOK - 7); c.arc(x, HOOK - 1, 6, -Math.PI / 2, Math.PI * .85); c.stroke(); } }
  // The cord above his side: from the page, over both hooks, down to the ring, and on to the lid.
  function ropes() {
    const c = pen; c.lineCap = c.lineJoin = 'round';
    const left = turned(P, HEAD), knot = turned(P, KNOT), topAt = x => left.y + (x - P) * Math.tan(sheet.a);
    if (floorShown === false && left.y > V.top - 8) { // The page comes up over the hooks.
      c.save(); c.beginPath(); c.moveTo(V.left, V.top - 9); c.lineTo(V.right, V.top - 9); c.lineTo(V.right, topAt(V.right)); c.lineTo(V.left, topAt(V.left)); c.closePath(); c.clip();
      strand(c => { c.moveTo(P, Math.max(HOOK, left.y)); c.lineTo(P, HOOK); c.lineTo(C, HOOK); }); hook(P); hook(C); c.restore();
    }
    const end = knot.y - line.gone; // The end that is tied to the page.
    if (end > V.top - 8 && knot.y < V.bottom + 20) { strand(c => { c.moveTo(P, Math.min(HOOK, left.y)); c.lineTo(knot.x, end); }); c.fillStyle = '#aab6d4'; c.strokeStyle = '#070d2a70'; c.lineWidth = 1; c.beginPath(); c.ellipse(knot.x, end, 5.5, 4.5, 0, 0, TURN); c.fill(); c.stroke(); c.strokeStyle = '#eef2fb'; c.beginPath(); c.moveTo(knot.x - 3, end - 1.5); c.lineTo(knot.x + 3, end + 1); c.stroke(); }
    else if (knot.y >= V.bottom + 20) strand(c => { c.moveTo(P, HOOK); c.lineTo(P, V.bottom + 8); });
  }
  // His side. Once it has slipped off the page, its other end follows over the top and down.
  function tether() {
    const c = pen, topAt = x => turned(P, HEAD).y + (x - P) * Math.tan(sheet.a); c.lineCap = c.lineJoin = 'round';
    const over = Math.max(0, line.gone - (C - P) - (KNOT - HEAD)), top = Math.min(HOOK, sheet.home ? V.top - 4 : topAt(C));
    const span = Math.hypot(ring.x - C, ring.y - HOOK) || 1, ux = (ring.x - C) / span, uy = (ring.y - HOOK) / span, y0 = top + over;
    if (y0 < V.bottom + 10) {
      const gap = Math.hypot(tail.x - ring.x, tail.y - ring.y), bulge = Math.sqrt(Math.max(0, 3 * gap * (LONG - gap) / 8)) * 2;
      if (y0 < ring.y - Q) strand(c => { c.moveTo(C + (y0 - HOOK) * ux / uy, y0); c.lineTo(ring.x - ux * Q, ring.y - uy * Q); });
      if (ring.y < V.bottom + 20) {
        strand(c => { c.moveTo(ring.x + (tail.x - ring.x) * Q / gap, ring.y + (tail.y - ring.y) * Q / gap); c.quadraticCurveTo((ring.x + tail.x) / 2 + bulge * (tail.y - ring.y) / gap, (ring.y + tail.y) / 2 - bulge * (tail.x - ring.x) / gap, tail.x, tail.y); });
      }
    }
    const turn = Math.max(.25, Math.abs(Math.cos(angle * (hang ? 1 : 0)))); // It turns with him.
    if (ring.y < V.bottom + 20) { c.lineWidth = Q / 2; c.strokeStyle = '#dfe7f7'; c.beginPath(); c.ellipse(ring.x, ring.y, Q * turn, Q, 0, 0, TURN); c.stroke(); c.lineWidth = 1.5; c.strokeStyle = '#7f8cb0'; c.beginPath(); c.ellipse(ring.x, ring.y, .76 * Q * turn, .76 * Q, 0, 0, TURN); c.stroke(); }
  }
  function crate() {
    if (!box.shown || box.y - size * 1.5 > V.bottom) return;
    const c = pen, w = WIDE, h = HIGH; c.save(); c.translate(box.x, box.y); c.rotate(box.a);
    if (!fall && !swing) { c.fillStyle = 'rgba(2,5,20,.5)'; c.save(); c.beginPath(); c.rect(-size * 2, -2, size * 2 + E - box.x, 20); c.clip(); c.beginPath(); c.ellipse(0, 1, w * .56, size * .07, 0, 0, TURN); c.fill(); c.restore(); }
    c.fillStyle = '#8c9cc4'; c.beginPath(); c.roundRect(-w / 2, -h, w, h, size * .05); c.fill(); c.fillStyle = '#a9b7da'; c.beginPath(); c.roundRect(-w / 2 - size * .03, -h, w + size * .06, h * .24, size * .04); c.fill();
    c.fillStyle = '#dfe6f6'; c.fillRect(-size * .09, -h, size * .18, h * .5); c.fillStyle = '#5f6f9c'; c.beginPath(); c.roundRect(-w * .4, -h * .52, w * .17, h * .14, h * .07); c.fill(); c.restore();
  }
  function patch() { // A small scrap of tape over the end of the cord, on the lid.
    if (!box.patch || box.y - size * 1.5 > V.bottom) return;
    const c = pen, at = onLid(HOLD, -HIGH); c.save(); c.translate(at.x, at.y); c.rotate(box.a - .06); c.fillStyle = '#e9eefa'; c.strokeStyle = '#7f8cb080'; c.lineWidth = 1;
    const w = .17 * size, h = .1 * size; c.beginPath(); c.moveTo(-w * .6, -h * .35); c.lineTo(w * .95, -h * .5); c.lineTo(w * 1.06, h * .2); c.lineTo(w * .96, h); c.lineTo(-w * .57, h * .9); c.lineTo(-w * .67, h * .3); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  // Turned away from us, his hands come nearer to his middle, and the one on the ring changes sides.
  function seen(f) {
    if (!angle) return f();
    const co = Math.cos(angle), flat = Math.abs(co), { l, r, bendL, bendR, held } = it, near = ([x, y]) => [mix(100, x, Math.max(.3, flat)), y];
    if (!hang) Object.assign(it, { l: near(l), r: near(r) });
    else { const free = near(l), grip = bendR * flat; Object.assign(it, co < 0 ? { l: r, r: free, bendL: grip, bendR: bendL, held: 1 } : { l: free, bendR: grip, held: 1 }); } // held: no longer arm while it is straight.
    f(); Object.assign(it, { l, r, bendL, bendR, held });
  }
  const slim = () => mix(.86, 1, Math.abs(Math.cos(angle)));
  const slimmed = (c, f) => { c.save(); c.translate(it.x, 0); c.scale(slim(), 1); c.translate(-it.x, 0); f(); c.restore(); };
  // Him, turned round his own middle. He is drawn as he always is; only what sits on the
  // outside of a round head moves along with it: his eyes, the band and the two cups.
  function figure(c) {
    if (!angle) return guy.drawBody(c);
    const co = Math.cos(angle), si = Math.sin(angle), proto = CanvasRenderingContext2D.prototype;
    let fills = 0;
    const cup = (d, back) => { // Seen from the side a cup is as wide as it is high.
      const near = -d * si; if (near < -.02 !== back) return false;
      const w = mix(30, 44, Math.abs(si)), x = 100 + d * 65 * co; proto.roundRect.call(c, x - w / 2, 76, w, 52, mix(14, 21, Math.abs(si))); return true;
    };
    c.ellipse = (x, y, rx, ry, ...rest) => { const at = Math.asin(clamp((x - 100) / 62, -1, 1)) + angle, front = Math.cos(at); if (front > .12) proto.ellipse.call(c, 100 + 62 * Math.sin(at), y, rx * Math.max(.35, front / .87), ry, ...rest); };
    c.roundRect = x => { cup(x < 100 ? -1 : 1, false); };
    c.fill = path => {
      if (!path) return proto.fill.call(c);
      if (++fills === 2) { for (const [w, colour] of [[14, '#b9c8ec'], [10.5, '#f7f9ff']]) { c.save(); c.lineWidth = w; c.strokeStyle = colour; band(BAND, -near); c.restore(); } for (const d of [-1, 1]) { c.save(); c.fillStyle = '#dfe6f6'; c.strokeStyle = '#b9c8ec'; c.lineWidth = 2; c.beginPath(); if (cup(d, true)) { proto.fill.call(c); c.stroke(); } c.restore(); } }
      proto.fill.call(c, path);
    };
    // One half of the band is on our side of his head, the other behind it.
    const thin = Math.max(.04, Math.abs(co)), near = -Math.sign(si * co) || 1, over = 100 * clamp(1 - Math.abs(si) * 1.5, 0, 1) ** 2, band = (path, side) => {
      const m = new Path2D(); m.addPath(path, new DOMMatrix([thin, 0, 0, 1, 100 - 100 * thin, 0]));
      c.save(); c.beginPath(); c.rect(side > 0 ? 100 : 0, 0, 100, 240); if (side === near) { c.arc(100, 29, 7.5, 0, TURN); c.rect(near > 0 ? 100 - over : 100, 0, over, 240); } c.clip(); proto.stroke.call(c, m); c.restore();
    };
    c.stroke = path => { if (path) band(path, near); else proto.stroke.call(c); };
    // So do his shoulders: an arm starts nearer to his middle.
    const inward = 16 * (1 - Math.abs(co)), from = (x, y) => (x === 84 && y === 158 ? x + inward : x);
    c.moveTo = (x, y) => proto.moveTo.call(c, from(x, y), y); c.arc = (x, y, ...rest) => proto.arc.call(c, from(x, y), y, ...rest); c.quadraticCurveTo = (x, y, ...rest) => proto.quadraticCurveTo.call(c, x + inward / 2, y, ...rest);
    slimmed(c, () => guy.drawBody(c));
    for (const name of ['ellipse', 'roundRect', 'fill', 'stroke', 'moveTo', 'arc', 'quadraticCurveTo']) delete c[name];
  }
  let floorShown = false;
  function draw() {
    blind.style.transform = `translateY(${-hem}px)`; placePage(); fresh();
    const c = pen; ropes();
    board(floorDown); crate(); patch();
    const behind = hang && Math.sin(angle) > .3, side = Math.cos(angle) < 0 ? -1 : 1; if (behind) tether();
    c.save(); c.translate(0, floorDown);
    if (inside) { c.beginPath(); c.rect(V.left, V.top + SHUT - hem, V.width, V.height); c.clip(); }
    c.save(); c.beginPath(); c.rect(V.left, V.top, E - V.left, V.height); c.clip(); guy.drawShadow(c); c.restore(); // No shadow on thin air.
    seen(() => {
      figure(c);
      if (behind) { const arm = side < 0 ? 'l' : 'r', was = it[arm]; it[arm] = [84, 158]; figure(c); it[arm] = was; } // Once more without that arm: now it is behind him.
    });
    c.restore();
    if (!behind) tether(); if (onTop || (hang && !behind)) seen(() => slimmed(c, () => guy.drawFist(c, side)));
    guy.drawBubble(c);
  }
  let trouble = null; // An error while drawing ends the show, and the page comes back the usual way.
  const stop = loop(dt => {
    try { for (let left = dt; left > 1e-6;) { const d = Math.min(.02, left); left -= d; step(d * PACE); } draw(); } catch (error) { trouble = error; stop(); giveUp(); }
  }, signal);
  const wait = guy.wait, look = (x, y) => { want.lx = x; want.ly = y; };

  /* The story. */
  try {
    // Out from under the curtain, and past his box.
    hemTo = 1.66 * size; look(.5, 0); await wait(170);
    inside = false; await guy.walkTo(box.x - .88 * size, { speed: size * 4.4 }); hemTo = 0;
    look(.6, .5); let lift = 0; hold(1, () => ({ x: box.x - .4 * size, y: F - HIGH - R - lift })); lift = .2 * size; await wait(110);
    await tween(70, t => { lift = (1 - t) * .2 * size; }); sound.pat(); await wait(30); await tween(90, t => { lift = Math.sin(Math.PI * t) * .12 * size; }, t => t); sound.pat(); await wait(30); hold(1, null);
    await guy.walkTo(C - AWAY * K, { speed: size * 5.4 });
    // Up, across, and down: what is on the other end of this?
    look(0, -1); await wait(190); look(-.85, -.75); await wait(150); look(-1, .7); want.lean = -.13; await wait(250);
    want.lean = 0; look(0, 0); await wait(270);
    // His arm is too short for the ring. So he jumps.
    look(.3, -.9); guy.pose('reach', { face: 1 }); await wait(260); want.low = .5; await wait(110); want.low = 0;
    hold(1, () => ({ x: ring.x, y: ring.y + Q })); sound.step(); await tween(150, t => { it.y = F - JUMP * K * t; }, t => t * (2 - t));
    // He pulls. Nothing comes down. He goes up.
    hold(1, null); hang = { pull: 0, limp: 0, from: clock }; sound.creak(); guy.pose('tug'); look(-.6, .35); await wait(90);
    const pull = (ms, to) => { const was = hang.pull; return tween(ms, t => { hang.pull = mix(was, to, t); }); };
    want.strain = 1; await pull(170, .5); await wait(70); want.strain = 0; await pull(110, 0);
    want.strain = 1; want.lift = 1; await pull(240, 1); await wait(150); want.strain = 0; want.lift = 0;
    // All of his weight. Still nothing.
    guy.pose('reach'); look(-.3, -.3); hang.from = clock; sound.creak(); pull(230, 0); await tween(230, t => { hang.limp = t; }); await wait(260);
    look(0, 0); await tween(740, t => { angle = Math.PI * t; }); await wait(190); await tween(700, t => { angle = Math.PI * (1 + t); }); angle = 0;
    await wait(130); await guy.blink(); await wait(250);
    hang = null; want.lean = want.low = 0; drop = { v: 0 }; guy.pose('idle');
    const from = it.x; tween(170, t => { it.x = mix(from, C - AWAY * K, t); }); await wait(230); // Back beside the ring.
    want.cross = .5; look(-.95, .35); await wait(210); look(0, -.95); await wait(210); look(-.95, .35); await wait(250);
    // So it has to be the box.
    const PUSH = SIDE + R + .57 * size; // From him to the box, with a straight arm.
    await guy.walkTo(box.x - PUSH, { speed: size * 6.4 }); look(.7, .7); guy.pose('push', { face: 1 }); await wait(80);
    hold(1, () => ({ x: box.x - SIDE - R, y: F - .5 * size })); await wait(90);
    const heave = async (to, speed) => { want.strain = 1; want.lean = .14; sound.scrape(); pushing = box.x - it.x; const walk = guy.walkTo(to - pushing, { speed: size * speed, look: false }); want.lean = .14; await walk; pushing = null; want.strain = 0; want.lean = .12; };
    look(.5, 1); const under0 = C - HOLD; await heave(mix(box.x, under0, .52), 5.4); await wait(90); await heave(under0, 5.4);
    // The loose end of the cord, flat on the lid. Pat.
    look(.2, -.2); const grip = { x: tail.x, y: tail.y - R }; hold(1, () => grip); await wait(50); // The hand goes first, then his feet: or his arm folds up between him and the box.
    guy.walkTo(box.x - .72 * size, { speed: size * 3.4, look: false }); want.lean = .06; await wait(120); tail.way = 'hand'; onTop = true; const follow = { x: grip.x, y: grip.y };
    await tween(100, t => { grip.y = follow.y - Math.sin(Math.PI * .5 * t) * .06 * size; });
    await tween(80, t => { const to = onLid(); grip.x = mix(follow.x, to.x, t); grip.y = mix(follow.y - .06 * size, to.y - R, t); }, t => t * t);
    tail.way = 'stuck'; box.patch = true; sound.pat(); look(.8, .5); await wait(60); const flat = grip.y; await tween(110, t => { grip.y = flat - Math.sin(Math.PI * t) * .08 * size; }, t => t); sound.pat(); await wait(50);
    look(.5, 1); const back = guy.walkTo(box.x - PUSH, { speed: size * 4, face: 1, look: false }); await wait(70); // And here his feet go first.
    onTop = false; hold(1, () => ({ x: box.x - SIDE - R, y: F - .5 * size })); await back;
    await heave(E - .05 * size, 3.2);
    // It rocks on the end of the board. And stays.
    hold(1, null); const near = -.05 * size, tip = a => { box.a = a; box.x = E + near * Math.cos(a); box.y = F + near * Math.sin(a); };
    const rock = tween(480, t => { tip(Math.abs(Math.sin(t * Math.PI * 3)) * .13 * (1 - t) ** 1.3); }, t => t);
    guy.pose('nudge', { face: 1 }); await guy.walkTo(box.x - 1.48 * size, { speed: size * 3.4, face: 1, look: false }); look(.9, .3); await rock; await wait(190);
    // Just a small push, then.
    await guy.walkTo(box.x - 1.06 * size, { speed: size * 4, look: false });
    const palm = { x: it.x + .42 * size, y: F - .46 * size }, near0 = palm.x; hold(1, () => palm); await tween(130, t => { palm.x = mix(near0, box.x - SIDE - R, t); });
    await tween(70, t => { box.x = E + near + t * .03 * size; palm.x = box.x - SIDE - R; });
    fall = { t: 0, a: 0, w: 1.8, x: box.x - E, hangs: false, long: 1.34 };
    sound.step(); wait(140).then(() => { hold(1, null); guy.pose('idle'); }, () => {}); look(.9, .7);
    // Up comes the page. He watches the title, all the way.
    wait(430).then(() => { watch = () => { const at = turned(title.x, title.y), dx = at.x - it.x, dy = Math.min(at.y, V.bottom) - (it.y - 1.15 * size), far = Math.max(size, Math.hypot(dx, dy)); look(dx / far, dy / far); }; }, () => {});
    await landing; await wait(60);
    watch = () => { look(clamp(-sheet.a * 130, -1, 1), -.45); };
    await wait(330); watch = null; look(0, 0); sound.step();
    await tween(190, t => { angle = Math.PI * t; }); angle = Math.PI;
    // Both palms on the page, and the swinging stops because of them.
    guy.pose('palms'); const spots = [-1, 1].map(d => ({ x: it.x + d * .51 * size, y: F - .5 * size }));
    [-1, 1].forEach((d, i) => hold(d, () => (sheet.home ? spots[i] : turned(spots[i].x, spots[i].y)))); await wait(100);
    swing.held = true; sound.pat(); it.sv += 1; await wait(200); settle();
    await wait(50); stage.showFloor(); floorShown = true; room.remove(); loose = { v: 0 }; sound.slip();
    await wait(300); hold(1, null); POSES.palm = { arms: ['out', 'down'] }; guy.pose('palm', { face: 1 }); await wait(240); hold(-1, null); guy.pose('idle'); await wait(130);
    await tween(170, t => { angle = Math.PI * (1 + t); }); angle = 0; await wait(150);
    // Oh.
    box.shown = false; it.blink = 1; it.sv -= 3; look(.8, .2); await wait(130);
    await guy.walkTo(E - .4 * size, { speed: size * 4.2 }); guy.pose('peer', { face: 1 }); look(.75, 1); await wait(200);
    want.cross = 1; guy.say('no.', { keep: true }); await wait(580); guy.hush();
    guy.pose('idle', { face: -1 }); want.lean = -.07; const away = guy.walkTo(it.x - 2.2 * size, { speed: size * 2, look: false }); want.lean = -.07; look(-.6, .9); away.catch(() => {}); await wait(130);
    await tween(310, t => { floorDown = t * (sill + 1.75 * size); }, t => t * t); sound.knock();
  } catch (error) { if (!signal.aborted) throw trouble ?? error; }
  finally { stop(); guy.stop(); sound.end(!signal.aborted); canvas.remove(); copies.remove(); room.remove(); }
}
