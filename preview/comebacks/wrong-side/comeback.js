// Behind it. He only wants his roll of tape back. He gives the tape a tug, the curtain does
// what blinds do when you tug them, and up comes the page, with him on the wrong side of it.
//
// ONE NUMBER, rise, is how far the curtain has shot up. The page hangs on the same tape, so
// it is also how far the page has come up. Hand, tape, hem and page are all worked out in
// step(), from the same numbers, so that whatever touches, touches.
import { littleGuy, loop } from '../little-guy.js';

const TURN = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = t => t * t * (3 - 2 * t), even = t => t, PAPER = 1.5 / 221;
const PACE = 1.3; // How fast the whole thing goes.

/* Sound: a handful of soft noises. Nothing at all when the browser does not allow it. */
function noises() {
  let audio, out, hiss;
  try {
    audio = new (window.AudioContext ?? window.webkitAudioContext)(); out = audio.createGain(); out.gain.value = .4; out.connect(audio.destination);
    hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const data = hiss.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  } catch { audio = null; }
  const ready = () => audio && audio.state === 'running';
  const shape = (loud, long, soft = .005) => { const t = audio.currentTime, v = audio.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(loud, t + soft); v.gain.exponentialRampToValueAtTime(.0001, t + long); v.connect(out); return [t, v]; };
  function tone(from, to, loud, long, type = 'sine') { if (!ready()) return; const [t, v] = shape(loud, long), o = audio.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long); o.connect(v); o.start(t); o.stop(t + long); }
  function rub(from, to, loud, long, sharp = 1.4, soft = .3) { if (!ready()) return; const [t, v] = shape(loud, long, long * soft), n = audio.createBufferSource(), f = audio.createBiquadFilter(); n.buffer = hiss; f.type = 'bandpass'; f.Q.value = sharp; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + long); n.connect(f).connect(v); n.start(t, Math.random() * (1 - Math.min(.9, long)), long); }
  return {
    step: () => tone(300, 170, .05, .05, 'triangle'), pat: () => tone(210, 120, .15, .07, 'triangle'), scrape: () => rub(420, 300, .13, .24), plop: () => tone(170, 80, .22, .13),
    rip: () => rub(1100, 2600, .15, .26, 1.1, .1), rumble: long => rub(110, 190, .22, long, 1, .6), thud: () => { tone(70, 36, .4, .34); rub(900, 500, .045, .5, .7, .4); },
    click: () => { tone(1500, 900, .1, .03, 'square'); tone(320, 200, .16, .05, 'triangle'); }, whirr: long => rub(240, 1500, .13, long, 2.2, .7),
    clap: () => { rub(1500, 420, .5, .16, .6, .02); tone(120, 52, .35, .2); }, stick: () => rub(1800, 900, .04, .06, .8, .05),
    muffled: () => tone(105, 62, .13, .09), knock: () => tone(150, 75, .2, .11, 'triangle'),
    end: wait => { if (!audio || audio.state === 'closed') return; const shut = audio; audio = null; const close = () => shut.close().catch(() => {}); if (wait && shut.state === 'running') { const o = shut.createOscillator(), still = shut.createGain(); still.gain.value = 0; o.connect(still).connect(shut.destination); o.onended = close; o.start(); o.stop(shut.currentTime + .2); } else close(); }
  };
}

const within = (x, y, outline) => { let odd = false; for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) { const [ax, ay] = outline[i], [bx, by] = outline[j]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd; } return odd; };

export async function play(stage) {
  const { layer, under, pieces, tape, signal, unit, reduced } = stage, V = stage.view;
  const size = clamp(Math.min(V.width, V.height) * .095, 40, 74), K = size * PAPER;
  const sill = V.width < 700 && V.height > V.width ? 92 : V.height < 480 ? 54 : 66;
  const F = V.bottom - sill, FEET = F + .35 * sill, EDGE = V.bottom - 10; // Where the curtain meets the floor, where he walks, and where the floor ends.
  const HX = V.left + .42 * V.width, HANG = .48 * size, R = .525 * size, WIDE = .27 * size;
  const room = () => ({ left: V.left + 6, right: V.right - 6, top: V.top + 6 });

  function view(parent) {
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), D = Math.min(2, devicePixelRatio || 1);
    canvas.className = 'wrong-view'; canvas.width = Math.round(V.width * D); canvas.height = Math.round(V.height * D);
    Object.assign(canvas.style, { left: V.left + 'px', top: V.top + 'px', width: V.width + 'px', height: V.height + 'px' }); parent.append(canvas);
    let used = true;
    return { canvas, pen, D, fresh(use = true) { if (!use && !used) return; used = use; pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, canvas.width, canvas.height); pen.setTransform(D, 0, 0, D, -V.left * D, -V.top * D); } };
  }

  const guy = littleGuy({ size, x: HX, y: F, signal, within: room }), { it, want } = guy;
  // Puts one of his hands exactly on a spot of the page: the arm follows from there.
  function grasp(d, to, w = 1) {
    const a = guy.hands().tilt, q = it.squash, k = K * it.k, X = to.x - it.x, Y = to.y - it.y, sway = it.pose === 'idle' && it.walking ? Math.sin(it.step) * 9 : 0;
    let sx = (X * Math.cos(a) + Y * Math.sin(a)) / (k * (1 + q * .28)) + 100; const sy = (Y * Math.cos(a) - X * Math.sin(a)) / (k * (1 - q * .3)) + 230 - it.low * 22;
    sx = d < 0 ? sx - sway : 200 - sx + sway;
    const arm = d < 0 ? it.l : it.r, ex = (sx - arm[4]) * w, ey = (sy - arm[5]) * w;
    arm[4] += ex; arm[5] += ey; arm[2] += ex * .7; arm[3] += ey * .7; arm[0] += ex * .15; arm[1] += ey * .15;
  }

  if (reduced) {
    stage.showFloor(); for (const strip of tape) strip.show();
    if (signal.aborted) return;
    const top = view(layer); guy.y = V.bottom + .54 * size; guy.say('there.', { keep: true }).catch(() => {}); for (let i = 0; i < 3; i++) guy.step(.3);
    top.fresh(); guy.drawBody(top.pen); const c = top.pen; c.strokeStyle = '#5b8df6'; c.lineCap = 'round'; c.lineWidth = 19 * K; // And two hands on the edge.
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(it.x + d * .74 * size, V.bottom + 9); c.lineTo(it.x + d * .74 * size, V.bottom - .08 * size); c.stroke(); }
    guy.drawBubble(top.pen);
    await new Promise(done => { const timer = setTimeout(done, 1800); signal.addEventListener('abort', () => { clearTimeout(timer); done(); }, { once: true }); });
    guy.stop(); top.canvas.remove(); return;
  }

  /* What there is to see. */
  const sound = noises(), closet = document.createElement('div'), blind = document.createElement('div'), word = document.createElement('span');
  closet.className = 'wrong-room'; blind.className = 'wrong-blind'; word.className = 'wrong-closed'; word.textContent = 'CLOSED';
  Object.assign(closet.style, { left: V.left + 'px', top: V.top + 'px', width: V.width + 'px', height: V.height + 'px' });
  blind.style.height = F - V.top + 'px'; blind.append(word, document.createElement('i')); closet.append(blind); under.append(closet);
  const back = view(under), front = view(layer);

  // All the pieces lie still on one sheet, and only that sheet travels: the same to look at as
  // moving each of them, and a sharp screen can keep up with it.
  const whole = pieces[0].element.parentElement; whole.classList.add('wrong-whole');
  const HEAD = Math.min(...pieces.map(({ box }) => box.top)), DEEP = V.bottom - HEAD + 40;
  let rise = 0, above = 0, home = false;
  const placePage = () => { if (!home) whole.style.transform = `translate(0px, ${DEEP - rise - above}px)`; };
  placePage(); for (const piece of pieces) piece.rest();
  const pageTop = () => HEAD + DEEP - rise - above;

  /* The curtain, the roll and the tape. */
  const hem = { h: 0, v: 0, to: 0, dip: 0 }, hemY = () => F - hem.h - rise + hem.dip + shiver() * .35;
  const EX = Math.min(HX + 3 * size, V.right - 132), RX = HX + .78 * size, STUCK = HX + 1.28 * size;
  const roll = { x: STUCK, y: F - 1, turn: 0, shown: true, behind: true, v: 0 };
  const band = { way: 'on', x: 0, y: 0, tight: 0, shake: 0, hand: null, left: 1 }; // way: on the roll, in his hand, stuck to the hem, or gone.
  let clock = 0;
  const shiver = () => Math.sin(clock * 74) * band.shake;
  const hemSpot = () => ({ x: HX, y: hemY() - 7 });
  // The far end of the tape that is in sight: under the roll, or where it goes over the edge.
  const farEnd = () => (roll.y < EDGE ? { x: roll.x, y: roll.y - 1 } : { x: EX, y: EDGE });
  // Where the tight tape is, from 0 at the hem to 1 at the edge.
  const onTape = u => ({ x: mix(HX, EX, u), y: mix(hemY() + 1, EDGE, u) });

  /* Time. */
  const hand = { l: null, r: null }; // While set: () => the spot that hand is on.
  const hold = (d, spot, pace = 11) => {
    const side = d < 0 ? 'l' : 'r', was = hand[side]; hand[side] = spot && { spot, w: was?.w ?? 0, t: 1, pace };
    if (spot && was) { const from = was.spot(); Object.assign(hand[side], { t: 0, spot: () => { const to = spot(), t = smooth(hand[side]?.t ?? 1); return { x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) }; } }); }
  };
  const jobs = new Set(), stopped = () => new DOMException('Stopped', 'AbortError');
  // Calls f with 0 to 1.
  const tween = (ms, f, ease = smooth) => { const p = new Promise((done, fail) => { if (signal.aborted) return fail(stopped()); jobs.add({ t: 0, ms, f, ease, done, fail }); }); p.catch(() => {}); return p; };
  const giveUp = () => { for (const job of jobs) job.fail(stopped()); jobs.clear(); guy.stop(); sound.end(); };
  signal.addEventListener('abort', giveUp, { once: true });
  let along = null; // Things that follow other things, once those have moved.
  function step(dt) {
    clock += dt; guy.step(dt);
    for (const job of [...jobs]) { job.t = Math.min(1, job.t + dt * 1000 / job.ms); job.f(job.ease(job.t)); if (job.t === 1) { jobs.delete(job); job.done(); } }
    hem.v += (420 * (hem.to - hem.h) - 27 * hem.v) * dt; hem.h += hem.v * dt; if (hem.h < 0) { hem.h = 0; hem.v *= -.2; }
    band.shake *= Math.exp(-dt * 4.2);
    along?.(dt);
    for (const [d, side] of [[-1, 'l'], [1, 'r']]) if (hand[side]) { const h = hand[side]; h.w = Math.min(1, h.w + dt * h.pace); h.t = Math.min(1, h.t + dt * h.pace); grasp(d, h.spot(), smooth(h.w)); }
    for (const nudge of nudges.values()) { nudge.w += (nudge.to - nudge.w) * (1 - Math.exp(-dt * 13)); nudge.to = 0; }
    if (bump.on) pushUp();
  }

  /* The bump: him, behind the page. */
  const TALL = 1.5 * size, bump = { on: false, x: 0, high: 0, press: 0, lean: 0, squash: 0, step: 0 }, nudges = new Map();
  const swelling = (() => { // A soft egg, lit from the upper left.
    const D = front.D, w = Math.ceil(1.5 * size * D), h = Math.ceil(2 * size * D), canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const pen = canvas.getContext('2d'), image = pen.createImageData(w, h), tall = (x, y) => { const Y = (y / h - .5) / .46, X = (x / w - .5) / (.44 * (1 - .13 * Y)), r = X * X + Y * Y; return r < 1 ? (1 - r) ** 1.5 : 0; };
    const slope = []; let most = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = -.62 * (tall(x + 1, y) - tall(x - 1, y)) - .78 * (tall(x, y + 1) - tall(x, y - 1)); slope.push(s); most = Math.max(most, Math.abs(s)); }
    slope.forEach((s, i) => { // Light and shade, and a faint dark foot all the way round, or the lit side would be lost on white.
      const h = tall(i % w, Math.floor(i / w)), foot = .12 * Math.min(1, h * 9) * (1 - h) ** 4, lit = Math.sign(s) * (Math.abs(s) / most) ** .7 * .18 * (s < 0 ? Math.min(1, h * 2.2) : 1) + foot;
      image.data.set(lit < 0 ? [255, 255, 255] : [8, 20, 70], i * 4); image.data[i * 4 + 3] = Math.min(.18, Math.abs(lit)) * 255;
    });
    pen.putImageData(image, 0, 0); return canvas;
  })();
  const strips = tape.filter(({ onScreen }) => onScreen);
  const taped = piece => strips.some(({ x, y, long, angle }) => { const a = angle * Math.PI / 180; return [-.5, -.25, 0, .25, .5].some(t => within(x + Math.cos(a) * long * t, y + Math.sin(a) * long * t, piece.outline)); });
  const loosePieces = pieces.filter(piece => piece.onScreen && !taped(piece)); // A strip would not move along.
  function pushUp() {
    const on = loosePieces.find(({ outline }) => within(bump.x, FEET - .8 * size, outline));
    if (on) { if (!nudges.has(on)) nudges.set(on, { w: 0, to: 0 }); nudges.get(on).to = bump.high + bump.press * 1.1; }
  }

  /* The loose piece. He can only look out where his head fits, so that is worked out first. */
  const moved = (piece, [x, y], dx, a) => { const X = x - piece.x, Y = y - piece.y, co = Math.cos(a), si = Math.sin(a); return [piece.x + X * co - Y * si + dx, piece.y + X * si + Y * co]; };
  const flap = (() => {
    const head = [], rest = []; for (let x = 20; x <= 180; x += 20) for (let y = 12; y <= 150; y += 17) if (((x - 100) / 80) ** 2 + ((y - 90) / 74) ** 2 <= 1) head.push([(x - 100) * K, (y - 230) * K]);
    for (let y = 172; y <= 226; y += 18) for (const x of [78, 100, 122]) rest.push([(x - 100) * K, (y - 230) * K]);
    const aim = { x: V.left + .45 * V.width, y: F - .9 * size }, far = ({ x, y }) => Math.hypot(x - aim.x, y - aim.y), end = V.right - 120 - .5 * size;
    const coarse = outline => { const kept = []; for (const p of outline) if (!kept.length || Math.hypot(p[0] - kept.at(-1)[0], p[1] - kept.at(-1)[1]) > .09 * size) kept.push(p); return kept; };
    let best = null;
    for (const piece of loosePieces.filter(({ box, outline }) => box.width >= 1.6 * size && box.top < FEET - size && box.top + box.height > FEET - size).sort((a, b) => far(a) - far(b)).slice(0, 5)) {
      const still = coarse(piece.outline);
      for (const wide of [1.15, 1.3, 1.45, 1.6]) for (const turn of [-7, -3, 3]) {
        const a = turn * Math.PI / 180, away = still.map(point => moved(piece, point, -wide * size, a));
        for (let x = Math.max(piece.box.left, V.left + size); x <= Math.min(piece.box.left + piece.box.width, end); x += size * .12) for (const low of [0, .7]) {
          const open = dots => dots.filter(([X, Y]) => { const px = x + X, py = FEET + Y + low * 22 * K; return within(px, py, still) && !within(px, py, away); }).length / dots.length, free = open(head);
          if (free < (best?.free ?? 0) - .1) continue;
          const worth = free - .07 * open(rest) - .02 * wide - .01 * low - .0004 * far(piece) / unit; // Of the rest of him we need not see much.
          if (!best || worth > best.worth) best = { piece, wide, a, x, low, free, worth };
        }
      }
    }
    // On a very odd window there may be no such piece: then the nearest one will have to do.
    return Object.assign(best ?? { piece: [...pieces].sort((a, b) => far(a) - far(b))[0], wide: 1.3, a: 0, x: aim.x, low: 0 }, { open: 0 });
  })();
  flap.at = point => moved(flap.piece, point, -flap.open * flap.wide * size, flap.open * flap.a);
  // The right edge of the loose piece at some height, wherever it is now.
  function flapEdge(y) {
    const outline = flap.piece.outline.map(flap.at); let x = -Infinity;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) { const [ax, ay] = outline[i], [bx, by] = outline[j]; if (ay > y !== by > y) x = Math.max(x, (bx - ax) * (y - ay) / (by - ay) + ax); }
    return Number.isFinite(x) ? x : flap.at([flap.piece.box.left + flap.piece.box.width, y])[0];
  }
  function placePieces() {
    for (const [piece, { w }] of nudges) if (piece !== flap.piece || !flap.open) piece.element.style.transform = w > .004 ? `translate(0px, ${-3 * unit * w}px) rotate(${(bump.x < piece.x ? -1 : 1) * Math.min(.5, .3 * w)}deg)` : '';
    if (flap.open) flap.piece.element.style.transform = `translate(${-flap.open * flap.wide * size}px, 0px) rotate(${flap.open * flap.a}rad)`;
  }

  /* Drawing. */
  const TAPE = '#c4cee2', RIM = '#8592b6';
  function floor(c) {
    let f = c.createLinearGradient(0, F, 0, EDGE); f.addColorStop(0, '#8d9abb'); f.addColorStop(.3, '#b1bdd6'); f.addColorStop(1, '#c6d0e4');
    c.fillStyle = f; c.fillRect(V.left, F, V.width, EDGE - F);
    c.strokeStyle = '#7985a660'; c.lineWidth = 1.2; c.beginPath(); // Boards, coming towards us.
    const middle = V.left + V.width / 2, gap = Math.max(92, V.width / 9); for (let i = -6; i <= 6; i++) { const x = middle + (i + .5) * gap; c.moveTo(middle + (x - middle) * .93, F); c.lineTo(x, EDGE); } c.stroke();
    c.fillStyle = '#eef2fa'; c.fillRect(V.left, EDGE - 2, V.width, 2); f = c.createLinearGradient(0, EDGE, 0, V.bottom); f.addColorStop(0, '#56648c'); f.addColorStop(.5, '#1b2549'); f.addColorStop(1, '#060b20'); c.fillStyle = f; c.fillRect(V.left, EDGE, V.width, V.bottom - EDGE);
    const low = clamp(1 - (hem.h + rise) / (1.5 * size), 0, 1); f = c.createLinearGradient(0, F, 0, F + 15); f.addColorStop(0, `rgba(4,8,28,${.5 * low})`); f.addColorStop(1, 'rgba(4,8,28,0)'); c.fillStyle = f; c.fillRect(V.left, F, V.width, 15);
  }
  const ribbon = (c, path) => { c.lineCap = 'butt'; c.lineJoin = 'round'; for (const [w, colour] of [[WIDE, RIM], [WIDE - 2.6, TAPE]]) { c.lineWidth = w; c.strokeStyle = colour; c.beginPath(); path(c); c.stroke(); } };
  function drawTape(c) {
    if (band.way === 'on' || band.way === 'gone') return;
    if (band.way === 'hand' || !rise) {
      const a = band.way === 'hand' ? { x: band.x, y: band.y + WIDE * .1 } : { x: HX, y: hemY() }, b = farEnd(), t = band.tight, s = shiver();
      ribbon(c, c => {
        if (band.way === 'hand') c.moveTo(a.x - WIDE * .2, a.y - WIDE * .7); else c.moveTo(HX, a.y - 14);
        c.lineTo(a.x, a.y);
        if (band.hand) { const h = band.hand(); c.lineTo(h.x, h.y); c.lineTo(b.x, b.y); }
        else { const low = F + 9, y1 = Math.max(a.y, Math.min(b.y, low)); c.bezierCurveTo(mix(a.x, mix(a.x, b.x, .33), t), mix(y1, mix(a.y, b.y, .33), t) + s * 2, mix(mix(a.x, b.x, .2), mix(a.x, b.x, .67), t), mix(y1 + (b.y - y1) * .25, mix(a.y, b.y, .67), t) - s * 1.4, b.x, b.y); }
        if (roll.y >= EDGE) c.lineTo(EX, V.bottom + 30);
      });
      return;
    }
    // On its way up: from the hem, or straight from the edge as long as the page is still below it.
    const top = pageTop(), y = hemY(); c.fillStyle = '#b9c8ec8c'; c.fillRect(V.left, top - 1, V.width, 2); // Its upper edge, or a dark page is lost in the dark.
    ribbon(c, c => { if (y > V.top - 40 - V.height) { c.moveTo(HX, y - 14); c.lineTo(HX, y); } if (top > EDGE) c.lineTo(EX, EDGE); c.lineTo(EX, top); c.lineTo(EX, top + 8); });
    onPage(c, top);
  }
  // What is stuck to the front of the page, all the way down to the roll, which is nearly empty now.
  const LONG = Math.min(.4 * V.height, 5 * size), core = { y: 0, v: 0, falls: false };
  function onPage(c, top) { if (band.left > 0) ribbon(c, c => { c.moveTo(EX, top - 2); c.lineTo(EX, top + LONG * band.left); }); if (!core.falls) ring(c, EX, top + LONG, .3 * size, .7); }
  function ring(c, x, y, r, a) {
    c.save(); c.translate(x, y); c.beginPath(); c.arc(0, 0, r, 0, TURN); c.arc(0, 0, .46 * size * .5, 0, TURN, true); c.fillStyle = RIM; c.fill();
    c.beginPath(); c.arc(0, 0, r - 1.5, 0, TURN); c.arc(0, 0, .245 * size, 0, TURN, true); c.fillStyle = TAPE; c.fill(); c.lineWidth = .05 * size; c.strokeStyle = '#66749b'; c.beginPath(); c.arc(0, 0, .225 * size, 0, TURN); c.stroke(); c.rotate(a); c.restore();
  }
  function drawRoll(c) {
    if (!roll.shown) return;
    const y = roll.y - R;
    if (roll.y <= EDGE) { c.fillStyle = 'rgba(2,5,20,.42)'; c.beginPath(); c.ellipse(roll.x + .05 * size, roll.y, R * .8, size * .07, 0, 0, TURN); c.fill(); }
    c.save(); c.translate(roll.x, y);
    const deep = [.13 * size, -.05 * size]; // Its side, just in sight.
    c.fillStyle = '#8b98b9'; c.beginPath(); c.arc(deep[0], deep[1], R * .985, 0, TURN); c.arc(deep[0], deep[1], .225 * size, 0, TURN, true); c.fill();
    c.beginPath(); c.arc(0, 0, .25 * size, 0, TURN); c.fillStyle = '#33406b'; c.fill();
    c.save(); c.beginPath(); c.arc(0, 0, .25 * size, 0, TURN); c.clip(); c.beginPath(); c.arc(deep[0], deep[1], .225 * size, 0, TURN); c.fillStyle = '#0b1538'; c.fill(); c.restore();
    c.beginPath(); c.arc(0, 0, R, 0, TURN); c.arc(0, 0, .25 * size, 0, TURN, true); c.fillStyle = TAPE; c.fill(); c.lineWidth = 1.3; c.strokeStyle = RIM; c.beginPath(); c.arc(0, 0, R - .6, 0, TURN); c.stroke();
    c.rotate(roll.turn); c.lineWidth = 1; c.strokeStyle = '#a3b0cc'; for (const [r, from, to] of [[.46, .2, 2.5], [.41, 2.9, 5.6], [.36, 1.1, 3.6], [.325, 4, 6.5]]) { c.beginPath(); c.arc(0, 0, r * size, from, to); c.stroke(); }
    c.lineWidth = .055 * size; c.strokeStyle = '#66749b'; c.beginPath(); c.arc(0, 0, .25 * size, .12, TURN - .12); c.stroke(); // The core has a seam, so that it can be seen to turn.
    c.restore();
  }
  // He has had a page against his head: the curl is flat (0) and one cup sits too high (1).
  const look2 = { curl: 1, cup: 0 };
  function figure(c) {
    if (look2.curl > .995 && !look2.cup) return guy.drawBody(c);
    const own = CanvasRenderingContext2D.prototype; let fills = 0;
    c.fill = path => { if (!path) return own.fill.call(c); if (++fills !== 2) return own.fill.call(c, path); c.save(); c.translate(100, 38); c.transform(1, 0, (1 - look2.curl) * -.9, look2.curl, 0, 0); c.translate(-100, -38); own.fill.call(c, path); c.restore(); };
    c.roundRect = (x, y, ...rest) => own.roundRect.call(c, x, y - (x > 100 ? 15 * look2.cup : 0), ...rest);
    guy.drawBody(c); delete c.fill; delete c.roundRect;
  }
  let inside = true, seen = true, grip = null;
  const unders = (c, hidden, draw) => { c.save(); if (hidden) { c.beginPath(); c.rect(V.left, hemY(), V.width, V.height); c.clip(); } draw(); c.restore(); };
  function draw() {
    blind.style.transform = `translateY(${hemY() - F}px)`; placePage(); placePieces();
    back.fresh(seen);
    if (seen) {
      const c = back.pen; floor(c);
      const tapeFirst = () => { if (!rise) drawTape(c); };
      if (roll.y < EDGE) { tapeFirst(); unders(c, roll.behind, () => drawRoll(c)); unders(c, inside, () => { guy.drawShadow(c); figure(c); }); }
      else { tapeFirst(); guy.drawShadow(c); figure(c); drawRoll(c); }
    }
    const c = front.pen, busy = rise && band.way !== 'gone' || bump.on || core.falls || grip || seen && flap.open; front.fresh(Boolean(busy)); if (!busy) return;
    if (rise && band.way !== 'gone') { if (home) onPage(c, HEAD); else drawTape(c); }
    if (core.falls && core.y < V.bottom + size) ring(c, EX, core.y, .3 * size, 0);
    if (bump.on && bump.high > .004) {
      const s = Math.sin(bump.step), q = bump.squash, big = 1 + .07 * bump.press; c.save(); c.globalAlpha = Math.min(1, bump.high * (1 + .25 * bump.press));
      c.translate(bump.x, FEET); c.rotate(bump.lean + s * .035); c.scale(big * (1 - q * .22), big * (1 + q * .08) * (1 - .025 * Math.abs(s))); c.drawImage(swelling, -.75 * size, -.75 * size * 1 - size, 1.5 * size, 2 * size); c.restore();
    }
    if (grip) { const g = grip(); c.fillStyle = c.strokeStyle = '#5b8df6'; c.lineCap = 'round'; c.lineWidth = 19 * K; c.beginPath(); c.moveTo(g.x + 2 * K, g.y); c.lineTo(g.x - 11 * K, g.y + 1 * K); c.stroke(); }
    guy.drawBubble(c);
  }

  let trouble = null; // An error while drawing ends the show, and the page comes back the usual way.
  const stop = loop(dt => {
    try { for (let left = Math.min(dt, .1); left > 1e-6;) { const d = Math.min(.02, left); left -= d; step(d * PACE); } draw(); } catch (error) { trouble = error; stop(); giveUp(); }
  }, signal);
  const wait = guy.wait, look = (x, y) => { want.lx = x; want.ly = y; };
  // A spot on the left of the roll, `high` above its foot.
  const rim = high => { const y = R - high; return { x: roll.x - Math.sqrt(Math.max(0, R * R - y * y)) - 5 * K, y: roll.y - high }; };
  const STAND = 1.14 * size; // How far from the middle of the roll he stands.

  /* The story. */
  try {
    // Out under the curtain, backwards, and after him the roll. It is too fat.
    it.x = STUCK - .75 * size; it.y = F - 2; it.face = 1; guy.pose('push', { face: 1 }); look(.8, .5); want.low = .8; want.lean = .1; it.low = .8;
    hold(-1, () => rim(.34 * size), 99); hold(1, () => rim(.2 * size), 99);
    hem.to = HANG; await wait(220);
    hem.to = 1.5 * size; sound.step(); it.walking = true; const x0 = it.x, x1 = STUCK - STAND;
    await tween(400, t => { it.x = mix(x0, x1, t); it.y = mix(F - 2, FEET, t); guy.ground = it.y; it.step = t * Math.PI * 3; if (t > .5) inside = false; }, even);
    it.walking = false; it.step = 0; sound.step(); hem.to = HANG; await wait(170);
    // One tug, two tugs.
    const tug = async (far, ms) => {
      want.strain = 1; want.lean = -.2; sound.scrape();
      await tween(ms, t => { const s = Math.sin(Math.PI * Math.min(1, t * 1.25) * .5); roll.x = STUCK - far * s; it.x = x1 - far * s; hem.dip = -far * .7 * s; });
    };
    const slack = ms => { want.strain = 0; want.lean = .1; const a = STUCK - roll.x; return tween(ms, t => { roll.x = STUCK - a * (1 - t); it.x = x1 - a * (1 - t); hem.dip = -a * .7 * (1 - t); }); };
    await tug(.07 * size, 190); await slack(130); await wait(60); await tug(.13 * size, 270);
    // Pop.
    hem.dip = 0; hem.h += .09 * size; hem.to = HANG + .62 * size; sound.plop(); want.strain = 0;
    const from = roll.x, g0 = it.x, G = HX - .42 * size; hold(-1, null); hold(1, null); guy.pose('up', { face: 1 }); want.low = .9; want.lean = -.24; look(0, -.4);
    await tween(210, t => { roll.x = mix(from, RX, t); roll.y = mix(F - 1, FEET + 2, t); roll.turn = (roll.x - from) / R; if (t > .25) roll.behind = false; it.x = mix(g0, G - .16 * size, t); });
    it.sv += 7; sound.plop(); guy.pose('idle'); want.low = .95; want.lean = -.16; hem.to = HANG; look(0, 0); await wait(260); it.blink = 1; await wait(200);

    // Up. And the loose end, krrt.
    want.low = 0; want.lean = 0; it.sv -= 3; look(.8, .1); await tween(170, t => { it.x = mix(G - .16 * size, G, t); });
    hold(1, () => rim(.5 * size), 14); await wait(100);
    const from1 = rim(.5 * size), high = { x: G + .66 * size, y: FEET - .6 * size }; Object.assign(band, from1); band.way = 'hand'; hold(1, () => ({ x: band.x, y: band.y })); sound.rip(); look(.5, -.1);
    await tween(190, t => { band.x = mix(from1.x, high.x, t); band.y = mix(from1.y, high.y, t); roll.turn -= .004; });
    await wait(120); look(-.95, 0); await wait(220); look(.95, -.05); await wait(210);
    // The nearest thing will do.
    look(.5, -.15); const from2 = { x: band.x, y: band.y };
    it.step = 0; it.walking = true; await tween(200, t => { it.x = G - .32 * size * t; it.step = t * Math.PI; const to = hemSpot(); band.x = mix(from2.x, to.x, t); band.y = mix(from2.y, to.y, t); });
    it.walking = false; it.step = 0; band.way = 'stuck'; sound.pat(); hem.v -= 30; let off = 0; hold(1, () => { const s = hemSpot(); return { x: s.x - off * .6, y: s.y - off }; }, 99);
    for (let i = 0; i < 2; i++) { await tween(110, t => { off = Math.sin(Math.PI * t) * .15 * size; }, even); sound.pat(); hem.v -= 24; } await wait(40);

    // And now the roll, out of the way.
    hold(-1, () => rim(.62 * size), 9); hold(1, () => rim(.42 * size), 9); guy.pose('push', { face: 1 }); look(.8, .3);
    await tween(150, t => { it.x = mix(G - .32 * size, roll.x - STAND, t); }); want.lean = .2; want.strain = 1; await wait(100);
    const LIP = EDGE - 1, start = { x: roll.x, y: roll.y }, long = 930; let far = 0; sound.rumble(long / 1000);
    it.walking = true; wait(360).then(() => { want.lean = -.26; want.strain = 1; look(.3, .1); }, () => {});
    await tween(long, t => {
      const e = .25 * t + .75 * t * t, x = mix(start.x, EX, e); roll.x = x; roll.y = mix(start.y, LIP, e); guy.y = FEET + .62 * (roll.y - start.y); roll.turn += (x - start.x - far) / R; far = x - start.x;
      it.x = x - STAND; it.step = Math.min(e, .3) * 5 * Math.PI; if (e > .3) { it.walking = false; it.step = 0; } // From here on his heels are in the floor.
    }, even);
    // Gone. His arms have not heard yet.
    hold(-1, null); hold(1, null); want.strain = 0; want.lean = 0; roll.v = 60; roll.y = EDGE; look(.6, .6);
    along = dt => { roll.v += 1700 * dt; roll.y += roll.v * dt; roll.turn += 7 * dt; if (roll.y > V.bottom + 3 * R) { roll.shown = false; along = null; } };
    await wait(310); look(0, 0); await wait(140); it.blink = 1; await wait(130);

    // It has landed in the pieces.
    sound.thud(); band.shake = 3.4; tween(90, t => { band.tight = t; }); guy.hop(it.x, it.y, { high: .13 * size, ms: 210, soft: 4 }).catch(() => {}); look(.3, 1); await wait(230);
    guy.pose('peer', { face: 1 }); look(.9, 1); await wait(270);
    guy.pose('idle', { face: -1 }); look(-.9, .2); await wait(180); look(0, 0); await wait(230);
    // He wants it back. One small tug.
    const AT = .07, near = () => onTape(AT); const y0 = it.y; tween(300, t => { guy.y = mix(y0, FEET, t); }); await guy.walkTo(near().x - .78 * size, { speed: size * 5 }); guy.pose('idle', { face: 1 }); look(.6, 0); band.shake = 0; hold(1, near, 11); await wait(150);
    const pull = { x: 0, y: 0 }, rest = near(); hold(1, () => ({ x: rest.x + pull.x, y: rest.y + pull.y }), 99); band.hand = hand.r.spot; want.strain = .6;
    await tween(150, t => { pull.x = -.1 * size * t; pull.y = .1 * size * t; hem.dip = 6 * t; want.lean = -.07 * t; });
    sound.click(); want.strain = 0; await wait(100); look(.35, -1); await wait(190);

    // Blinds.
    band.hand = null; hold(1, null); guy.pose('up', { face: 1 }); want.lean = 0; sound.whirr(.9); const TOP = DEEP + 8 * unit;
    wait(260).then(() => { look(0, 0); it.blink = 0; }, () => {}); it.sv -= 2;
    hem.to = hem.h;
    // It catches for a moment, as blinds do, when only his eyes still look over the page.
    const EYES = DEEP + HEAD - (FEET - .61 * size); await tween(470, t => { rise = Math.max(.01, EYES * t); }, t => t ** 2.2);
    sound.step(); await tween(230, t => { rise = EYES + .035 * size * t; }, even); const on = rise; await tween(400, t => { rise = mix(on, TOP, t); }, t => t ** 1.9);
    sound.clap(); stage.shake(7); stage.dust({ x: V.left + V.width / 2, y: Math.max(HEAD, V.top), rx: V.width * .48, ry: 3 }, 22, 150);
    core.falls = true; core.y = HEAD + LONG; core.v = -120; along = dt => { core.v += 2600 * dt; core.y += core.v * dt; if (core.y > V.bottom + size) { core.falls = false; along = null; } };
    await tween(150, t => { rise = TOP - 8 * unit * t; }); home = true; whole.style.transform = ''; for (const piece of pieces) piece.rest();
    seen = false; guy.visible = false;
    // The long tape tears, and each bit lands where it belongs.
    for (const strip of tape) if (!strip.onScreen) strip.show();
    const order = [...strips].sort((a, b) => a.y - b.y);
    const landings = order.map(async (strip, i) => {
      await wait(1 + i * 38); band.left = 1 - (i + 1) / order.length; const { style } = strip.element, y = HEAD + LONG * clamp(band.left, .05, 1);
      const fly = t => { const e = 1 - t; style.translate = `${(EX - strip.x) * e}px ${(y - strip.y) * e}px`; style.scale = String(1 + .25 * e); };
      fly(0); strip.show(); await tween(170, fly); style.translate = style.scale = ''; sound.stick();
    });
    await Promise.all(landings); band.way = 'gone';

    // Nothing. And then something.
    await wait(560);
    const most = V.right - 120 - .55 * size, B = it.x, left = Math.max(V.left + .7 * size, B - 1.25 * size), right = Math.min(most, Math.max(flap.x + .9 * size, B + 1.9 * size));
    bump.on = true; bump.x = B; await tween(380, t => { bump.high = t; }); await wait(100);
    const stroll = async (to, pace = 3) => {
      const a = bump.x, way = Math.sign(to - a), gap = Math.abs(to - a), steps = Math.max(1, Math.round(gap / (.42 * size))); let heard = 0;
      await tween(gap / size / pace * 1000, t => { bump.x = mix(a, to, t); bump.step = t * steps * Math.PI; bump.lean = way * .07 * Math.min(1, t * 6, (1 - t) * 6); if (Math.floor(t * steps) > heard) { heard++; if (heard % 2) sound.muffled(); } }, even); bump.step = bump.lean = 0;
    };
    await stroll(left, 3.4); await wait(230); await stroll(right, 4);
    sound.muffled(); tween(260, t => { bump.squash = Math.sin(Math.PI * t) * (1 - t * .4); }); await tween(200, t => { bump.x = right - Math.sin(Math.PI * .5 * t) * .14 * size; }, even);
    await wait(470);
    await stroll(flap.x, 3.6); await wait(100);
    for (let i = 0; i < 2; i++) { sound.muffled(); await tween(180, t => { bump.press = Math.sin(Math.PI * t); }, even); await wait(40); }

    // A loose board. And his head.
    const piece = flap.piece, lowY = flap.low * 22 * K, holdY = clamp(FEET - .66 * size + lowY, piece.box.top + .3 * size, piece.box.top + piece.box.height - .2 * size);
    guy.visible = seen = true; roll.shown = inside = false; it.x = flap.x; guy.y = FEET; rise = Math.max(rise, 1); guy.pose('idle', { face: -1 }); want.low = it.low = flap.low; want.lean = it.lean = 0; it.lx = it.ly = 0; it.squash = it.sv = 0; look(-.3, 0); look2.curl = .22; look2.cup = 1;
    const edge = () => ({ x: flapEdge(holdY) + 3 * K, y: holdY }); hold(-1, edge, 99); grip = edge; piece.element.style.zIndex = '1'; sound.scrape();
    tween(200, t => { bump.high = 1 - t; }).then(() => { bump.on = false; }, () => {});
    await tween(350, t => { flap.open = t; }, t => 1 - (1 - t) ** 2.4); await wait(60);
    tween(420, t => { look2.curl = .22 + .78 * (1 - Math.cos(t * 9) * (1 - t) ** 2); }, even); await wait(90); look(0, -1); await wait(600); await tween(330, t => { look(-.15 * t, mix(-1, .9, t)); }); await wait(60); look(0, 0); await wait(230); await guy.blink(); await wait(60);
    guy.say('there.', { keep: true }).catch(() => {}); await wait(780); guy.hush();
    // Back in.
    look(.1, .5); hold(-1, edge, 99); want.low = flap.low + 1.1; await wait(110);
    await tween(300, t => { flap.open = 1 - t; if (t > .6) grip = null; }, t => t * t);
    sound.knock(); flap.open = 0; seen = false; guy.visible = false; nudges.clear(); piece.element.style.zIndex = ''; for (const piece of pieces) piece.rest();
    await wait(30); closet.remove(); back.canvas.remove(); stage.shake(2); stage.showFloor(); await wait(380);
  } catch (error) { if (!signal.aborted) throw trouble ?? error; }
  finally { stop(); guy.stop(); sound.end(!signal.aborted); back.canvas.remove(); front.canvas.remove(); closet.remove(); }
}
