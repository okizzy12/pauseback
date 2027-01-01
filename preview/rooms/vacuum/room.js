/* ---- Shared starter, copied into every rough room ---- */
const P = 'vc';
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
// Vacuum: the broken bits of the page are all over the floor. So is the
// instruction. The bag holds everything, until it doesn't.
let bits, nose, gulps, bag, burst, sound;
const scene = {
  label: 'Vacuum. Aim with the arrow keys, hold Space to run it.', hover: true,
  bind() { nose = null; gulps = []; bag = 0; burst = 0; sound = null; say('Bag empty'); },
  setup() {
    const size = slim ? 44 : 76, text = [...'Holdtovacuum'], at = slim ? [[0, 4, .36], [4, 2, .44], [6, 6, .52]] : [[0, 4, .45], [4, 2, .45], [6, 6, .45]];
    bits = [];
    c.font = `800 ${size}px ui-rounded, system-ui, sans-serif`;
    const widths = text.map(t => c.measureText(t).width + 2), words = at.map(([from, n]) => widths.slice(from, from + n).reduce((a, b) => a + b, 0)), space = size * .3;
    let x = W / 2 - (words.reduce((a, b) => a + b, 0) + 2 * space) / 2;
    at.forEach(([from, n, y], w) => { if (slim) x = W / 2 - words[w] / 2; for (let i = from; i < from + n; i++) { bits.push({ text: text[i], x: x + widths[i] / 2, y: y * H, s: size, a: 0 }); x += widths[i]; } x += space; });
    const kinds = ['card', 'button', 'arrow', 'toggle', 'pause', 'play', 'shard', 'shard', 'shard', 'bar', 'shard', 'knob', 'phones', 'shard'];
    for (let i = 0; i < (slim ? 34 : 64); i++) { const y = rand(.1, .86) * H, mid = Math.abs(y - H * .43) < H * (slim ? .14 : .1); bits.push({ kind: kinds[i % kinds.length], x: rand(.03, .97) * W, y: mid ? (i % 2 ? rand(.1, .26) : rand(.6, .84)) * H : y, s: rand(.7, 1.15) * (slim ? 46 : 74), a: rand(0, TAU), n: i }); }
    for (const b of bits) Object.assign(b, { vx: 0, vy: 0, spin: 0, home: [b.x, b.y, b.a] });
    scene.box = { x: W - (slim ? 62 : 120), y: H - (slim ? 150 : 150) };
    nose = { x: W * (slim ? .5 : .7), y: H * .72, tx: W * (slim ? .5 : .7), ty: H * .72 };
  },
  grabs: () => true,
  down(x, y) { nose.tx = x; nose.ty = y; if (burst) return; hum(true); },
  move(x, y) { nose.tx = x; nose.ty = y; },
  up() { hum(false); },
  tick(dt) {
    const quick = 1 - Math.exp(-dt * 18); nose.x += (nose.tx - nose.x) * quick; nose.y += (nose.ty - nose.y) * quick;
    const reach = slim ? 150 : 250; let moving = Math.hypot(nose.tx - nose.x, nose.ty - nose.y) > .4;
    for (const b of bits) {
      if (b.gone) continue;
      if (held && !burst) { const dx = nose.x - b.x, dy = nose.y - b.y, d = Math.hypot(dx, dy) || 1; if (d < reach) { const pull = (1 - d / reach) ** 1.4 * 5200 / (b.s / 50); b.vx += dx / d * pull * dt - dy / d * pull * .2 * dt; b.vy += dy / d * pull * dt + dx / d * pull * .2 * dt; b.spin += pull * .0016 * dt * (b.n % 2 ? 1 : -1); if (d < 26) { b.gone = true; gulps.push({ t: 0, s: b.s }); tone(rand(300, 420), 1100, .09, .4, 'triangle'); } } }
      const drag = Math.exp(-dt * (b.flying ? 1.7 : 4)); b.vx *= drag; b.vy *= drag; b.spin *= drag; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.spin * dt;
      if (b.x < 20 || b.x > W - 20) { b.vx *= -.7; b.x = clamp(b.x, 20, W - 20); } if (b.y < 20 || b.y > H - 20) { b.vy *= -.7; b.y = clamp(b.y, 20, H - 20); }
      if (Math.hypot(b.vx, b.vy) > 4) moving = true;
    }
    for (const g of gulps) { g.t += dt * 2.6; if (g.t >= 1) { bag += 1; hiss(300, .07, .5); } }
    gulps = gulps.filter(g => g.t < 1);
    const full = Math.round(bag / bits.length * 100);
    if (!burst) { say(full ? `Bag ${full}% full` : 'Bag empty'); if (full >= 75) { burst = .001; hum(false); say('Bag too full'); } } else {
      burst += dt;
      if (burst > (still ? .2 : 1.5) && bag) { bag = 0; hiss(700, .6, 1.4, 0, .5); tone(160, 40, .5, 1, 'triangle'); say('Bag empty'); for (const b of bits) { if (still) { b.gone = false; [b.x, b.y, b.a] = b.home; b.vx = b.vy = 0; continue; } const a = rand(Math.PI * .95, Math.PI * 1.6), v = rand(.3, 1) * Math.hypot(W, H) * 1.9; Object.assign(b, { gone: false, flying: true, x: scene.box.x, y: scene.box.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, spin: rand(-9, 9) }); } }
      if (burst > 2.6) { burst = 0; for (const b of bits) b.flying = false; }
    }
    return moving || held || gulps.length || burst > 0;
  },
  draw() {
    for (const b of bits) if (!b.gone) { const d = Math.hypot(nose.x - b.x, nose.y - b.y), k = held && !burst ? clamp(d / 110, .25, 1) : 1; c.save(); c.translate(b.x + 5, b.y + 7); c.rotate(b.a); c.scale(k, k); c.globalAlpha = .16; c.fillStyle = '#03104f'; if (!b.text) { c.beginPath(); c.roundRect(-b.s * .38, -b.s * .3, b.s * .76, b.s * .6, 8); c.fill(); } c.restore(); c.save(); c.translate(b.x, b.y); c.rotate(b.a); c.scale(k, k); if (b.text) write(b.text, 0, b.s * .28, b.s, '#0b1b3f', 'center', 800); else if (b.kind === 'shard') shard(b); else PARTS[b.kind](b.s); c.restore(); }
    const { x, y } = scene.box, r = (slim ? 34 : 56) * (1 + bag / bits.length * .9), jig = burst && bag ? rand(-4, 4) * burst : 0, puff = burst && bag ? 1 + burst * .18 : 1;
    const nx = nose.x, ny = nose.y, mx = (nx + x) / 2, my = Math.max(ny, y) + 60, at = t => [(1 - t) ** 2 * nx + 2 * t * (1 - t) * mx + t * t * x, (1 - t) ** 2 * (ny + 30) + 2 * t * (1 - t) * my + t * t * y];
    const hose = Array.from({ length: 41 }, (_, i) => at(i / 40)), wide = slim ? 17 : 24;
    line(hose.map(([a, b]) => [a + 8, b + 12]), '#03104f26', wide); line(hose, '#0722a0', wide); line(hose, '#2f74ff', wide * .78); c.setLineDash([2, 9]); line(hose, '#0a2aa8', wide * .78); c.setLineDash([]); line(hose.map(([a, b]) => [a - wide * .18, b - wide * .18]), '#a9d6ff99', wide * .12);
    for (const g of gulps) { const [a, b] = at(g.t); ball(a, b, wide * .6 + g.s * .12, 'b'); }
    shade(x + 10, y + r * .9, r * 1.1, 16, .2); c.save(); c.translate(x + jig, y + jig); c.scale(puff, puff * (1 + (burst ? Math.sin(burst * 30) * .04 : 0))); ball(0, 0, r, 'w'); slab(-r * .42, -r * 1.16, r * .84, r * .34, 9, 'b'); c.restore();
    c.save(); c.translate(nx, ny); const s = slim ? .7 : 1; c.scale(s, s); shade(8, 34, 60, 12, .18); slab(-12, 4, 24, 42, 8, 'd'); c.fillStyle = blend(-60, -20, 60, 20, '#fff', '#dce8ff', '#86a8ee'); c.beginPath(); c.moveTo(-58, -16); c.lineTo(58, -16); c.quadraticCurveTo(40, 22, 14, 24); c.lineTo(-14, 24); c.quadraticCurveTo(-40, 22, -58, -16); c.fill(); slab(-60, -22, 120, 11, 5, 'd'); c.restore();
  }
};
function shard(b) { const k = b.s * .5, p = [0, 1, 2, 3].map(i => { const a = i / 4 * TAU + (b.n * 7 + i * 3) % 5 * .16, r = k * (.55 + (b.n * 3 + i * 5) % 7 * .08); return [Math.cos(a) * r, Math.sin(a) * r]; }); c.beginPath(); p.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fillStyle = b.n % 3 ? blend(-k, -k, k, k, '#fff', '#c9dbff') : blend(-k, -k, k, k, '#4fa6ff', '#0a36d8'); c.fill(); c.strokeStyle = '#9db9f4'; c.lineWidth = 1.5; c.stroke(); }
function hum(on) {
  if (!audio) return;
  if (sound) { sound.gain.gain.setTargetAtTime(.0001, audio.currentTime, .1); sound.src.stop(audio.currentTime + .6); sound = null; }
  if (!on) return;
  const src = audio.createBufferSource(), band = audio.createBiquadFilter(), gain = audio.createGain();
  src.buffer = noise; src.loop = true; band.type = 'bandpass'; band.Q.value = 2; band.frequency.setValueAtTime(200, audio.currentTime); band.frequency.exponentialRampToValueAtTime(900, audio.currentTime + .5); gain.gain.setValueAtTime(.0001, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.5, audio.currentTime + .25);
  src.connect(band).connect(gain).connect(out); src.start(); sound = { src, gain };
}
