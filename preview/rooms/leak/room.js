/* ---- Shared starter, copied into every rough room ---- */
const P = 'lk';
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
// Leak: the progress bar is a trough with a hundred drops in it, so each one
// is exactly one percent. One is on the floor, and the bar tips.
const N = 100;
let drops, bar, grab, tilt, done, floorY;
const scene = {
  label: 'Progress bar. Aim with the arrow keys, hold Space to carry a drop or tip the bar.',
  start: () => { const d = drops.find(d => !inside(d)) || drops[0]; return { x: d.x, y: d.y }; },
  bind() { grab = null; done = 0; say(''); },
  setup() {
    floorY = H - 92; const long = Math.min(W * .8, 860), r = slim ? 9.5 : 15.5; bar = { x: W / 2, y: H * (slim ? .47 : .5), long, deep: slim ? 142 : 128, r, a: 0, v: 0, free: false }; drops = [];
    let x = -long / 2 + r + 8, y = -r - 7; for (let i = 0; i < N - 1; i++) { drops.push(drop(bar.x + x, bar.y + y, r)); x += 2 * r + .2; if (x > long / 2 - r - 6) { x = -long / 2 + r + 8 + r * (Math.round(-y / r) % 2); y -= r * 1.75; } }
    drops.push(drop(W * (slim ? .78 : .8), floorY - r, r));
    for (const d of drops) d.tone = 'b'; for (let k = 0; k < 60; k++) solve(.01, true);
  },
  grabs: (x, y) => Boolean(near(x, y)) || Math.abs(y - bar.y) < 130,
  down(x, y) { if (done) return; grab = near(x, y); if (grab) { grab.held = true; tone(500, 800, .06, .3); } else if (Math.abs(x - bar.x) < bar.long / 2 + 40) tilt = { x, y, a: bar.a }; scene.px = x; scene.py = y; },
  move(x, y) { scene.px = x; scene.py = y; if (tilt) { bar.free = true; bar.goal = clamp(tilt.a + (y - tilt.y) * Math.sign(tilt.x - bar.x || 1) / 260, -.5, .5); } },
  up() { if (grab) { grab.held = false; bar.free = true; } grab = null; tilt = null; bar.goal = undefined; },
  tick(dt) {
    solve(dt, false);
    const n = drops.filter(inside).length;
    if (!done) { say(n === N ? '100%' : n === N - 1 ? '99%. One drop is on the floor.' : `${n}%`); if (n === N && !grab) { scene.full = (scene.full || 0) + dt; if (scene.full > .7) { done = .001; [0, 4, 7, 12].forEach((k, i) => tone(392 * 2 ** (k / 12), 392 * 2 ** (k / 12), .35, .3, 'triangle', i * .1)); } } else scene.full = 0; } else {
      done += dt; if (done > 1.3 && !bar.open) { bar.open = true; hiss(500, .5, 1); tone(300, 50, .5, .7, 'triangle'); } if (done > 1.3) say(`${n}%. Starting again.`);
      if (done > 4) { done = 0; bar.open = false; scene.full = 0; scene.setup(); }
    }
    // A heap never lies perfectly still: call it settled after a calm second.
    scene.calm = held || done || Math.abs(bar.v) > .06 || drops.some(d => Math.hypot(d.vx, d.vy) > 90) ? 0 : (scene.calm || 0) + dt;
    scene.rest = held || done ? 0 : (scene.rest || 0) + dt;
    return scene.calm < 1 && scene.rest < 5 || scene.full > 0;
  },
  draw() {
    c.fillStyle = blend(0, floorY, 0, H, '#c9dcff', '#8fb4f8'); c.fillRect(0, floorY, W, H); c.fillStyle = '#fff'; c.fillRect(0, floorY, W, 3);
    write(`${drops.filter(inside).length}%`, W / 2, H * (slim ? .25 : .27), slim ? 84 : 132, '#0a2fc4', 'center', 800);
    c.fillStyle = blend(bar.x - 50, bar.y, bar.x + 50, bar.y, '#fff', '#a9c4f8'); c.beginPath(); c.moveTo(bar.x - 13, bar.y + 12); c.lineTo(bar.x + 13, bar.y + 12); c.lineTo(bar.x + 48, floorY); c.lineTo(bar.x - 48, floorY); c.fill(); shade(bar.x + 12, floorY + 4, 80, 8, .2);
    c.save(); c.translate(bar.x, bar.y); c.rotate(bar.a); c.fillStyle = '#ffffff59'; c.fillRect(-bar.long / 2, -bar.deep, bar.long, bar.deep); c.restore();
    for (const d of drops) { if (!inside(d)) shade(d.x + 4, floorY + 3, d.r * .9, 4, .15); ball(d.x, d.y, d.r * 1.03, 'b'); }
    c.save(); c.translate(bar.x, bar.y); c.rotate(bar.a); const L = bar.long / 2; line([[-L, -bar.deep + 6], [-L, -2]], '#9dbcf5', 13); line([[L, -bar.deep + 6], [L, -2]], '#9dbcf5', 13); line([[-L, -bar.deep + 6], [-L, -2]], '#fff', 8); line([[L, -bar.deep + 6], [L, -2]], '#fff', 8);
    if (bar.open) { for (const s of [-1, 1]) { c.save(); c.translate(s * L, 0); c.rotate(-s * 1.25); slab(s > 0 ? -L : 0, -4, L, 15, 7, 'w'); c.restore(); } } else slab(-L - 6, -4, bar.long + 12, 17, 8, 'w'); c.restore(); ball(bar.x, bar.y + 14, 13, 'b');
  }
};
const drop = (x, y, r) => ({ x, y, r, vx: 0, vy: 0 });
const near = (x, y) => drops.filter(d => Math.hypot(d.x - x, d.y - y) < d.r + 18 && !inside(d)).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
function inBar(d) { const k = Math.cos(bar.a), s = Math.sin(bar.a), x = d.x - bar.x, y = d.y - bar.y; return [x * k + y * s, -x * s + y * k]; }
function inside(d) { const [x, y] = inBar(d); return !d.held && Math.abs(x) < bar.long / 2 && y < 6 && y > -bar.deep - bar.r * 2; }
function solve(dt, settle) {
  if (!settle && bar.free && !done) { let load = 0; for (const d of drops) if (inside(d)) load += inBar(d)[0] / bar.long; bar.v += ((bar.goal === undefined ? load * 1.5 - bar.a * 24 : (bar.goal - bar.a) * 130) - bar.v * (bar.goal === undefined ? 3 : 16)) * dt; bar.a = clamp(bar.a + bar.v * dt, -.5, .5); } else if (done) { bar.a *= Math.exp(-dt * 8); bar.v = 0; }
  const steps = 3, h = dt / steps, k = Math.cos(bar.a), s = Math.sin(bar.a), L = bar.long / 2;
  for (let n = 0; n < steps; n++) {
    for (const d of drops) {
      if (d.held) { d.vx = (scene.px - d.x) * 20; d.vy = (scene.py - d.y) * 20; } else d.vy += 1500 * h;
      d.x += d.vx * h; d.y += d.vy * h;
      let [x, y] = inBar(d); const was = Math.abs(x) < L;
      if (!d.held) {
        const push = (nx, ny, gap) => { const wx = nx * k - ny * s, wy = nx * s + ny * k; d.x += wx * gap; d.y += wy * gap; const v = d.vx * wx + d.vy * wy; if (v < 0) { d.vx -= wx * v * 1.15; d.vy -= wy * v * 1.15; } };
        if (!bar.open && Math.abs(x) < L && y > -d.r - 4 && y < 16) push(0, -1, y + d.r + 4);
        if (!bar.open && y > -bar.deep && y < 8) { const e = L - 6; if (was && Math.abs(x) > e - d.r) push(-Math.sign(x), 0, Math.abs(x) - e + d.r); else if (!was && Math.abs(x) < L + 7 + d.r) push(Math.sign(x), 0, L + 7 + d.r - Math.abs(x)); }
      }
      if (d.y > floorY - d.r) { d.y = floorY - d.r; d.vy = Math.abs(d.vy) < 60 ? 0 : -d.vy * .32; d.vx *= .985; } if (d.x < d.r) { d.x = d.r; d.vx = Math.abs(d.vx) * .5; } if (d.x > W - d.r) { d.x = W - d.r; d.vx = -Math.abs(d.vx) * .5; }
    }
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const a = drops[i], b = drops[j], dx = b.x - a.x, dy = b.y - a.y, sum = a.r + b.r; if (!b || dx > sum || dx < -sum || dy > sum || dy < -sum) continue; const d = Math.hypot(dx, dy) || 1, gap = sum - d; if (gap <= 0) continue; const nx = dx / d, ny = dy / d; a.x -= nx * gap * .48; a.y -= ny * gap * .48; b.x += nx * gap * .48; b.y += ny * gap * .48; const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rel < 0) { const p = rel * .52; a.vx += nx * p; a.vy += ny * p; b.vx -= nx * p; b.vy -= ny * p; } }
    for (const d of drops) { d.vx *= .997; d.vy *= .997; if (settle) { d.vx *= .9; d.vy *= .9; } }
  }
}
