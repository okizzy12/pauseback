/* ---- Shared starter, copied into every rough room ---- */
const P = 'vo';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
let host, root, canvas, c, life, timers, still, seen, frame = 0, last = 0, W = 0, H = 0, slim, ratio, audio, out, noise, aim, held = false, sprites;
const $ = name => root.querySelector(`.${P}-${name}`);
function later(ms, go) { const id = setTimeout(() => { timers.delete(id); go(); }, ms); timers.add(id); return id; }
function say(text) { const line = $('say'); if (line.textContent !== text) line.textContent = text; }
// Sound: made on the first click, tap or key inside the scene, never before.
function wake() {
  if (!audio) {
    audio = new AudioContext();
    out = audio.createGain(); out.gain.value = .28;
    const limit = audio.createDynamicsCompressor();
    out.connect(limit).connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    scene.audio?.();
  }
  audio.resume().catch(() => {});
}
function shape(loud, length, delay, bus) {
  const at = audio.currentTime + delay, gain = audio.createGain();
  gain.gain.setValueAtTime(.0001, at);
  gain.gain.exponentialRampToValueAtTime(loud, at + .006);
  gain.gain.exponentialRampToValueAtTime(.0001, at + length);
  gain.connect(bus || out);
  return [at, gain];
}
function tone(from, to, length, loud, type = 'sine', delay = 0, bus) {
  if (!audio || !seen) return;
  const [at, gain] = shape(loud, length, delay, bus), osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  osc.connect(gain); osc.start(at); osc.stop(at + length + .02);
}
function hiss(freq, length, loud, delay = 0, q = 1) {
  if (!audio || !seen) return;
  const [at, gain] = shape(loud, length, delay), src = audio.createBufferSource(), band = audio.createBiquadFilter();
  src.buffer = noise; src.loop = true;
  band.type = 'bandpass'; band.frequency.value = freq; band.Q.value = q;
  src.connect(band).connect(gain); src.start(at, Math.random() * .5); src.stop(at + length + .02);
}
// Drawing. The light is always at the top left.
function blend(x0, y0, x1, y1, ...stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
const TONES = { w: ['#ffffff', '#e3edff', '#8fb0f2'], b: ['#7cc6ff', '#1663ff', '#0722a0'], d: ['#3f6fe0', '#12308f', '#050f45'], g: ['#ffffff', '#c3c7cf', '#6b7180'], k: ['#a9aeb8', '#5f6571', '#2a2e38'], n: ['#dff2ff', '#7fc4ff', '#2f7dff'] };
function ball(x, y, r, tone = 'w') {
  let s = sprites[tone];
  if (!s) {
    s = sprites[tone] = document.createElement('canvas'); s.width = s.height = 128;
    const g = s.getContext('2d'), f = g.createRadialGradient(44, 38, 4, 64, 64, 64), [a, b, d] = TONES[tone];
    f.addColorStop(0, a); f.addColorStop(.5, b); f.addColorStop(1, d);
    g.fillStyle = f; g.beginPath(); g.arc(64, 64, 63, 0, TAU); g.fill();
    g.fillStyle = '#ffffffa6'; g.beginPath(); g.ellipse(42, 32, 15, 8, -.6, 0, TAU); g.fill();
  }
  c.drawImage(s, x - r, y - r, 2 * r, 2 * r);
}
function slab(x, y, w, h, r, tone = 'w') { const [a, b, d] = TONES[tone]; c.fillStyle = blend(x, y, x + w * .6, y + h, a, b, d); c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
function line(points, color, width) { c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = 'round'; c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
function write(text, x, y, size, color, align = 'center', weight = 760) { c.font = `${weight} ${size}px ui-rounded, system-ui, sans-serif`; c.textAlign = align; c.fillStyle = color; c.fillText(text, x, y); }
const PARTS = {
  arrow(s, tone = 'w') { c.beginPath(); for (const [x, y] of [[-.34, -.5], [-.34, .36], [-.13, .17], [.02, .5], [.17, .43], [.03, .11], [.32, .09]]) c.lineTo(x * s, y * s); c.closePath(); c.lineJoin = 'round'; c.lineWidth = s * .08; const [a, b, d] = TONES[tone]; c.strokeStyle = c.fillStyle = blend(-.3 * s, -.5 * s, .3 * s, .5 * s, a, b, d); c.stroke(); c.fill(); },
  play(s, tone = 'b') { const [a, b, d] = TONES[tone]; c.beginPath(); c.moveTo(-.3 * s, -.38 * s); c.lineTo(.38 * s, 0); c.lineTo(-.3 * s, .38 * s); c.closePath(); c.lineJoin = 'round'; c.lineWidth = s * .16; c.strokeStyle = c.fillStyle = blend(-.4 * s, -.4 * s, .3 * s, .4 * s, a, b, d); c.stroke(); c.fill(); },
  pause(s, tone = 'w') { slab(-.38 * s, -.45 * s, .3 * s, .9 * s, .15 * s, tone); slab(.08 * s, -.45 * s, .3 * s, .9 * s, .15 * s, tone); },
  card(s) { slab(-.36 * s, -.5 * s, .72 * s, s, .08 * s, 'w'); c.fillStyle = '#0a45f5'; c.beginPath(); c.roundRect(-.36 * s, -.5 * s, .72 * s, .2 * s, [.08 * s, .08 * s, 0, 0]); c.roundRect(-.27 * s, .24 * s, .54 * s, .15 * s, .075 * s); c.fill(); c.fillStyle = '#bcd0f6'; c.fillRect(-.27 * s, -.2 * s, .5 * s, .06 * s); c.fillRect(-.27 * s, -.05 * s, .38 * s, .06 * s); },
  toggle(s) { slab(-.5 * s, -.27 * s, s, .54 * s, .27 * s, 'b'); ball(.23 * s, 0, .21 * s, 'w'); },
  button(s) { slab(-.5 * s, -.19 * s, s, .38 * s, .19 * s, 'b'); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-.28 * s, -.04 * s, .56 * s, .08 * s, .04 * s); c.fill(); },
  phones(s) { c.lineCap = 'butt'; c.strokeStyle = blend(-.3 * s, -.5 * s, .4 * s, .2 * s, '#8fd0ff', '#1663ff', '#0a2aa8'); c.lineWidth = .13 * s; c.beginPath(); c.arc(0, -.06 * s, .34 * s, Math.PI, TAU); c.lineTo(.34 * s, .1 * s); c.moveTo(-.34 * s, -.06 * s); c.lineTo(-.34 * s, .1 * s); c.stroke(); slab(-.5 * s, -.04 * s, .3 * s, .54 * s, .15 * s); slab(.2 * s, -.04 * s, .3 * s, .54 * s, .15 * s); },
  knob(s) { ball(0, 0, s * .5, 'b'); line([[0, -.12 * s], [0, -.38 * s]], '#fff', s * .08); },
  bar(s) { slab(-.5 * s, -.11 * s, s, .22 * s, .11 * s, 'w'); slab(-.5 * s, -.11 * s, .72 * s, .22 * s, .11 * s, 'b'); }
};
function part(name, x, y, size, turn = 0, tone) { c.save(); c.translate(x, y); c.rotate(turn); PARTS[name](size, tone); c.restore(); }
function shade(x, y, rx, ry, strong = .25) { c.fillStyle = `rgb(3 12 60 / ${strong})`; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }

function run() { if (root && seen && !frame) { last = performance.now(); frame = requestAnimationFrame(step); } }
function step(now) {
  frame = 0;
  const dt = clamp((now - last) / 1000, .004, .034);
  last = now;
  const alive = scene.tick(dt);
  paint();
  if (alive) run();
}
function paint() {
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (!scene.keeps) c.clearRect(0, 0, W, H);
  scene.draw();
  if (aim) { c.setTransform(ratio, 0, 0, ratio, 0, 0); c.lineWidth = 3; c.strokeStyle = '#fff'; c.beginPath(); c.arc(aim.x, aim.y, 20, 0, TAU); c.stroke(); c.strokeStyle = '#0a2fc4'; c.beginPath(); c.arc(aim.x, aim.y, 23, 0, TAU); c.stroke(); }
}
function size() {
  W = root.clientWidth; H = root.clientHeight; slim = W < 700; ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
  scene.setup();
}
export function open(element, mend) {
  if (root) close();
  host = element; life = new AbortController(); timers = new Set(); sprites = {};
  still = calm.matches; seen = true; frame = 0; held = false; aim = null;
  root = document.createElement('div');
  root.className = P + '-stage';
  root.innerHTML = `${scene.html || ''}<canvas class="${P}-view" tabindex="0" role="application" aria-label="${scene.label}"></canvas><p class="${P}-say" role="status"></p><button class="${P}-mend" type="button">Put the page back together</button>`;
  host.append(root);
  canvas = $('view'); c = canvas.getContext('2d');
  const on = (target, type, go, options) => target.addEventListener(type, go, { signal: life.signal, ...options });
  on($('mend'), 'click', () => mend());
  const at = event => { const box = root.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
  const free = event => !event.target.closest('button, .' + P + '-solid');
  on(root, 'pointerdown', event => { if (!free(event) || event.button) return; wake(); aim = null; held = true; root.setPointerCapture(event.pointerId); scene.down?.(...at(event)); run(); });
  on(root, 'pointermove', event => { scene.move?.(...at(event), held, event.pointerType); if (scene.hover || held) run(); });
  const up = () => { if (!held) return; held = false; scene.up?.(); run(); };
  on(root, 'pointerup', up); on(root, 'pointercancel', up);
  // A finger that grabs something in the scene does not scroll the page.
  on(root, 'touchstart', event => { if (free(event) && scene.grabs?.(...at(event.touches[0]))) event.preventDefault(); }, { passive: false });
  on(canvas, 'keydown', event => {
    const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!go && event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    aim ||= scene.start?.() || { x: W / 2, y: H / 2 };
    if (go) { aim = { x: clamp(aim.x + go[0] * 26, 10, W - 10), y: clamp(aim.y + go[1] * 26, 10, H - 10) }; scene.move?.(aim.x, aim.y, held, 'key'); } else if (!event.repeat) { wake(); held = true; scene.down?.(aim.x, aim.y); }
    run();
  });
  on(canvas, 'keyup', event => { if (event.key === ' ' || event.key === 'Enter') up(); });
  on(canvas, 'blur', () => { aim = null; up(); });
  let inView = true;
  const watch = () => { const now = inView && !document.hidden; if (now === seen) return; seen = now; if (!seen) { cancelAnimationFrame(frame); frame = 0; audio?.suspend().catch(() => {}); } else { audio?.resume().catch(() => {}); run(); } };
  on(document, 'visibilitychange', watch);
  const eyes = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; watch(); });
  eyes.observe(root);
  const sized = new ResizeObserver(() => { if (root.clientWidth !== W || Math.abs(root.clientHeight - H) > 90) { size(); run(); } });
  sized.observe(root);
  life.signal.addEventListener('abort', () => { eyes.disconnect(); sized.disconnect(); });
  scene.bind?.(on);
  size(); paint(); run();
}
export function close() {
  if (!root) return;
  life.abort(); cancelAnimationFrame(frame); frame = 0;
  for (const id of timers) clearTimeout(id);
  for (const animation of root.getAnimations({ subtree: true })) animation.cancel();
  scene.end?.();
  audio?.close().catch(() => {}); audio = out = noise = null;
  canvas.width = canvas.height = 0;
  root.remove(); host.textContent = '';
  root = host = canvas = c = sprites = null;
}

/* ---- This room ---- */
// Volume: a knob that goes to 10, then to 11, then keeps going. The speaker
// underneath does what it is told, until the knob comes off.
let value, turn, angle, knob, balls, beat, amp, off, base, tuneBus;
const scene = {
  label: 'Volume knob. Hold Space to turn it up.', start: () => ({ x: knob.x + 20, y: knob.y }),
  audio() { tuneBus = audio.createGain(); tuneBus.gain.value = 0; tuneBus.connect(out); },
  bind() { value = 0; turn = 0; angle = null; beat = 0; amp = 0; off = null; say('Turn the knob.'); },
  setup() { base = H - 150; knob = { x: W / 2, y: H * .37, r: Math.min(slim ? 92 : 128, H * .17) }; balls = Array.from({ length: slim ? 14 : 26 }, (_, i) => ({ x: W * .16 + W * .68 * (i + .5) / (slim ? 14 : 26), y: base - 14, vx: 0, vy: 0, r: [10, 14, 18][i % 3] * (slim ? .8 : 1), tone: i % 2 ? 'b' : 'w' })); },
  grabs: (x, y) => Math.hypot(x - knob.x, y - knob.y) < knob.r * 1.5,
  down(x, y) { if (off) { if (off.t > 1.4) { off = null; value = 0; level(); say('Turn the knob.'); tone(200, 500, .12, .5, 'triangle'); } return; } angle = Math.hypot(x - knob.x, y - knob.y) < knob.r * 1.7 ? Math.atan2(y - knob.y, x - knob.x) : null; scene.key = Boolean(aim); },
  move(x, y, down, type) { if (!down || angle === null || off || type === 'key') return; const now = Math.atan2(y - knob.y, x - knob.x); let d = now - angle; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; angle = now; spin(d * 2); },
  up() { angle = null; scene.key = false; },
  tick(dt) {
    if (scene.key && held) spin(dt * 5);
    amp += ((off ? off.t < .1 ? amp : 0 : Math.min(value, 42)) - amp) * (1 - Math.exp(-dt * 8));
    const before = Math.floor(beat); if (amp > .05) beat += dt * 2.3;
    if (Math.floor(beat) !== before) { const n = Math.floor(beat) % 16, f = 110 * 2 ** ([0, 0, 7, 5, 3, 3, 10, 7, 0, 0, 7, 12, 8, 8, 10, 7][n] / 12); tone(f, f, .36, .5, 'triangle', 0, tuneBus); if (n % 2 === 0) tone(95, 42, .16, .9, 'sine', 0, tuneBus); }
    let moving = false;
    const push = still ? 0 : pulse();
    for (let k = 0; k < 2; k++) { const h = dt / 2; for (const b of balls) { b.vy += 1700 * h; b.x += b.vx * h; b.y += b.vy * h; const f = cone(b.x, push) - b.r; if (b.y > f) { b.y = f; const kick = push * amp * 52; if (b.vy > -kick) { b.vy = kick > 18 ? -kick * rand(.7, 1.2) : -b.vy * .3; b.vx += (W / 2 - b.x) * .02 + rand(-1, 1) * kick * .16; } b.vx *= .96; if (Math.abs(b.vy) < 34) b.vy = 0; } if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); } if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); } if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * .5; } if (Math.hypot(b.vx, b.vy) > 60) moving = true; }
      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) { const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, gap = a.r + b.r - d; if (gap > 0) { const nx = dx / d, ny = dy / d; a.x -= nx * gap / 2; a.y -= ny * gap / 2; b.x += nx * gap / 2; b.y += ny * gap / 2; const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rel < 0) { a.vx += nx * rel * .6; a.vy += ny * rel * .6; b.vx -= nx * rel * .6; b.vy -= ny * rel * .6; } } } }
    if (off) { off.t += dt; if (!still) { off.vy += 1900 * dt; off.x += off.vx * dt; off.y += off.vy * dt; off.a += off.vx * dt / knob.r; const f = base - knob.r * .9; if (off.y > f) { off.y = f; if (off.vy > 120) tone(120, 60, .15, .7, 'triangle'); off.vy *= -.42; off.vx *= .97; } if (off.x < knob.r || off.x > W - knob.r) { off.vx *= -.7; off.x = clamp(off.x, knob.r, W - knob.r); } } else Object.assign(off, { x: W * .2, y: base - knob.r * .9 }); if (off.t < 4) moving = true; }
    return moving || held || amp > .05 || Math.abs((off ? 0 : Math.min(value, 42)) - amp) > .05;
  },
  draw() {
    const push = still ? 0 : pulse(), jolt = still ? 0 : clamp((amp - 10) / 30, 0, 1) * 13 * push;
    c.translate(rand(-jolt, jolt), rand(-jolt, jolt));
    const x0 = W * .06, x1 = W * .94;
    c.fillStyle = blend(0, base, 0, H, '#1b3f9e', '#071a5e'); c.beginPath(); c.roundRect(x0, base - 8, x1 - x0, H, 26); c.fill();
    c.fillStyle = '#030c42'; c.beginPath(); c.ellipse(W / 2, base + 12, (x1 - x0) * .46, 26, 0, 0, TAU); c.fill();
    const top = Array.from({ length: 41 }, (_, i) => { const x = W * .08 + W * .84 * i / 40; return [x, cone(x, push)]; });
    c.fillStyle = blend(0, base - 30, 0, base + 40, '#3f83ff', '#0a2bb4'); c.beginPath(); top.forEach(([x, y]) => c.lineTo(x, y)); c.quadraticCurveTo(W / 2, base + 66, W * .08, base); c.fill(); line(top, '#cfe3ff', 6);
    for (const b of balls) ball(b.x, b.y, b.r, b.tone);
    const { x, y, r } = knob;
    for (let i = 0; i <= 10; i++) { const a = -Math.PI * 1.25 + i / 10 * Math.PI * 1.5, lit = value >= i; line([[x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2], [x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3]], lit ? '#fff' : '#ffffff4d', 5); if (!slim || i % 5 === 0) write(String(i), x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5 + 6, 17, lit ? '#fff' : '#ffffff80'); }
    const wob = value > 22 && !off && !still ? Math.sin(beat * 40) * clamp((value - 22) / 20, 0, 1) * 7 : 0;
    shade(x + 12, y + 18, r * 1.02, r * 1.02, .35); if (off) { ball(x, y, 15, 'd'); drawKnob(off.x, off.y, off.a, r); } else drawKnob(x + wob, y, -Math.PI * .75 + value / 10 * Math.PI * 1.5 + wob * .02, r);
    if (!off) write(String(Math.round(value)), x + wob, y + r * .2, r * .56, '#0a2fc4');
  }
};
const pulse = () => amp < .05 ? 0 : Math.exp(-(beat % 1) * 5) * Math.min(1, (beat % 1) * 20);
const cone = (x, push) => base - Math.min(amp, 42) * 1.1 * push * Math.cos(clamp((x - W / 2) / (W * .42), -1, 1) * Math.PI / 2) - 2;
function drawKnob(x, y, a, r) { ball(x, y, r, 'b'); ball(x, y, r * .72, 'w'); c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-5, -r * .96, 10, r * .2, 5); c.fill(); c.restore(); }
function level() { if (audio) tuneBus.gain.setTargetAtTime(off ? 0 : Math.min(1, value / 10), audio.currentTime, .05); }
function spin(d) { const before = Math.floor(value); value = clamp(value + d * 1.06, 0, 99); if (Math.floor(value) !== before) tone(1500, 900, .02, .3, 'square'); level(); say(value < 10.5 ? `Volume ${Math.round(value)} of 10` : `Volume ${Math.round(value)}`); if (value > 42) { off = { t: 0, x: knob.x, y: knob.y, vx: 260, vy: -420, a: 1 }; held = false; angle = null; level(); tone(700, 80, .4, .8, 'triangle'); say('The knob came off. Tap to fit it again.'); } }
