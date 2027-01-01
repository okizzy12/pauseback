/* ---- Shared starter, copied into every rough room ---- */
const P = 'sh';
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
// Shadows: a string of scraps and one lamp. From one spot the shadows add up
// to something. Then the shadow stops taking orders from the scraps.
let lamp, spot, things, solved, dance, paused, grab;
const scene = {
  label: 'Lamp. Move it with the arrow keys while holding Space.',
  start: () => ({ x: lamp.x, y: lamp.y }),
  bind() { solved = 0; dance = 0; paused = false; grab = false; say('Drag the lamp until the shadows line up.'); },
  setup() {
    const s = Math.min(W * .34, H * .25), cx = W * .5, cy = H * .36; spot = { x: W * (slim ? .24 : .3), y: H * .74 };
    lamp = solved ? { ...spot } : { x: W * (slim ? .78 : .76), y: H * .7 };
    things = [];
    const add = (x, y, kind, more, k) => things.push({ tx: cx + x * s, ty: cy + y * s, k, kind, s, ...more, ox: spot.x + (cx + x * s - spot.x) / k, oy: spot.y + (cy + y * s - spot.y) / k });
    const deep = [1.35, 2.1, 1.6, 2.5, 1.45, 1.9, 2.3, 1.7, 2.6, 1.5, 2];
    for (let i = 0; i < 5; i++) { const a = Math.PI + (i + .5) / 5 * Math.PI; add(Math.cos(a) * .72, Math.sin(a) * .72 - .08, 'arc', { turn: a }, deep[i]); }
    for (const side of [-1, 1]) for (let j = 0; j < 3; j++) add(side * .74, .06 + j * .27, 'cup', { j, side }, deep[5 + j + (side > 0 ? 3 : 0)] || 1.8);
  },
  grabs: (x, y) => Math.hypot(x - lamp.x, y - lamp.y) < 80,
  down(x, y) { if (solved) { if (dance) { paused = !paused; say(paused ? 'The shadow is paused. Tap to go on.' : 'Tap to pause the shadow.'); tone(paused ? 300 : 440, paused ? 200 : 660, .1, .3, 'triangle'); } return; } grab = true; scene.move(x, y, true); },
  move(x, y, down) { if (!down || !grab || solved) return; lamp.x = clamp(x, 40, W - 40); lamp.y = clamp(y, H * .5, H * .84); if (Math.hypot(lamp.x - spot.x, lamp.y - spot.y) < (slim ? 26 : 34)) { lamp = { ...spot }; solved = .001; grab = false; [0, 4, 7, 12].forEach((n, i) => tone(330 * 2 ** (n / 12), 330 * 2 ** (n / 12), .5, .25, 'triangle', i * .09)); say('Headphones.'); } },
  up() { grab = false; },
  tick(dt) {
    if (!solved) return false;
    solved += dt;
    if (solved > 1.6 && !dance) { dance = .001; say('Tap to pause the shadow.'); }
    if (!dance || paused) return solved < 1.7;
    const before = Math.floor(dance * 2.2); dance += dt; const beat = Math.floor(dance * 2.2);
    if (beat !== before) { const n = [0, 7, 3, 10, 5, 12, 7, 3][beat % 8]; tone(147 * 2 ** (n / 12), 147 * 2 ** (n / 12), .35, .3, 'triangle'); if (beat % 2) hiss(4000, .04, .25); }
    if (still) return true;
    return true;
  },
  draw() {
    const g = c.createRadialGradient(lamp.x, lamp.y, 10, lamp.x, lamp.y - H * .2, Math.max(W, H) * .8); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#dcebff'); g.addColorStop(.75, '#7ba6f5'); g.addColorStop(1, '#3563cf'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (const t of things) {
      let x = lamp.x + (t.ox - lamp.x) * t.k, y = lamp.y + (t.oy - lamp.y) * t.k, turn = 0;
      if (dance && !still) { const b = dance * 2.2, in1 = Math.min(1, dance); if (t.kind === 'cup') { const up = Math.max(0, Math.sin(b * Math.PI + (t.side > 0 ? Math.PI : 0))); y -= up * t.s * .34 * in1; x += Math.sin(b * Math.PI / 2) * t.s * .2 * in1; } else { y -= Math.abs(Math.sin(b * Math.PI)) * t.s * .16 * in1; x += Math.sin(b * Math.PI / 2 + .3) * t.s * .26 * in1; turn = Math.sin(b * Math.PI / 2) * .1 * in1; } }
      form(t, x, y, t.s, '#163f9f', turn);
    }
    c.fillStyle = blend(0, H * .83, 0, H, '#8fb4f8', '#3f72e0'); c.fillRect(0, H * .86, W, H); c.fillStyle = '#ffffff99'; c.fillRect(0, H * .86, W, 3);
    for (const t of things) { line([[t.ox, 0], [t.ox, t.oy]], '#0a2a9c40', 1.3); }
    for (const t of things) form(t, t.ox, t.oy, t.s / t.k, null, 0);
    const { x, y } = lamp; shade(x + 8, H * .89, 60, 9, .3); line([[x, y + 20], [x, H * .885]], '#0a2a9c', 7); slab(x - 42, H * .875, 84, 15, 7, 'd'); const glow = c.createRadialGradient(x, y, 4, x, y, 90); glow.addColorStop(0, '#fff'); glow.addColorStop(1, '#fff0'); c.fillStyle = glow; c.fillRect(x - 90, y - 90, 180, 180); ball(x, y, 24, 'w'); slab(x - 15, y + 17, 30, 16, 5, 'b');
    if (!solved) { c.strokeStyle = '#0a45f5'; c.lineWidth = 3; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * 40, y - 7); c.lineTo(x + d * 48, y); c.lineTo(x + d * 40, y + 7); c.stroke(); } }
  }
};
function form(t, x, y, s, flat, turn) {
  c.save(); c.translate(x, y); c.rotate(turn);
  if (t.kind === 'arc') { const r = s * .72, a = t.turn; c.translate(-Math.cos(a) * r, -Math.sin(a) * r); c.lineCap = 'butt'; c.lineWidth = s * .25; c.strokeStyle = flat || blend(-r, -r, r, r, '#8fd0ff', '#1663ff', '#0722a0'); c.beginPath(); c.arc(0, 0, r, a - .34, a + .34); c.stroke(); } else { const w = s * .5, h = s * .36, r = s * .24, radii = t.j === 0 ? [r, r, 0, 0] : t.j === 2 ? [0, 0, r, r] : 0; c.fillStyle = flat || blend(-w / 2, -h / 2, w / 2, h / 2, '#fff', '#dce8ff', '#86a8ee'); c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, radii); c.fill(); }
  c.restore();
}
