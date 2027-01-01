/* ---- Shared starter, copied into every rough room ---- */
const P = 'rn';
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
// Rain: the pointer is an umbrella. Press and hold and the rain hangs where
// it is; push the drops about, let go, and each one falls on from there.
let drops, pads, top, fall, splashes, holds, up, tuneBus;
const scene = {
  label: 'Umbrella. Move it with the arrow keys, hold Space to stop the rain.', hover: true,
  start: () => ({ x: top.x, y: top.y }),
  bind() { fall = 1; holds = 0; up = false; splashes = []; say(still ? 'The rain is stopped. Hold to push the drops.' : 'Hold to stop the rain.'); },
  setup() { top = { x: W / 2, y: H * .58, tx: W / 2, ty: H * .58 }; drops = Array.from({ length: slim ? 80 : 170 }, () => ({ x: rand(0, W), y: rand(0, H), v: rand(520, 800), r: rand(3, 6.5), sx: 0 })); const n = slim ? 6 : 10; pads = Array.from({ length: n }, (_, i) => ({ x: W * (i + .5) / n, w: W / n * .78, hit: 9 })); },
  grabs: () => true,
  down(x, y) { top.tx = x; top.ty = y; holds++; say(`${drops.length} drops held`); tone(up ? 300 : 620, up ? 520 : 240, .25, .35, 'triangle'); },
  move(x, y) { top.tx = x; top.ty = y; },
  up() { if (holds % 4 === 0) up = !up; say(up ? 'The rain goes back up.' : 'Hold to stop the rain.'); tone(240, up ? 900 : 620, .3, .3, 'triangle'); },
  tick(dt) {
    const k = 1 - Math.exp(-dt * 16), bx = top.x, by = top.y; top.x += (top.tx - top.x) * k; top.y += (top.ty - top.y) * k;
    const mx = top.x - bx, my = top.y - by, goal = held || still ? 0 : 1; fall = goal ? Math.min(1, fall + dt * 2.2) : 0;
    const floor = H - 106, R = slim ? 62 : 100, dir = up ? -1 : 1;
    for (const d of drops) {
      const dx = d.x - top.x, dy = d.y - top.y;
      if (!goal) { const near = Math.hypot(dx, dy); if (near < R && near > 0) { const p = (R - near) * .5; d.x += dx / near * p + mx * .4; d.y += dy / near * p + my * .4; } continue; }
      d.y += d.v * fall * dir * dt; d.x += d.sx * dt; d.sx *= Math.exp(-dt * 2);
      const dome = top.y - Math.sqrt(Math.max(0, R * R - dx * dx)) * .8;
      if (!up && Math.abs(dx) < R && d.y > dome && d.y < top.y + 6) { d.y = dome - 1; d.sx = Math.sign(dx || 1) * 320; d.x += Math.sign(dx || 1) * 320 * dt; if (Math.random() < .06) hiss(3200, .03, .16); }
      if (!up && d.y > floor) { const pad = pads[clamp(Math.floor(d.x / W * pads.length), 0, pads.length - 1)]; if (Math.abs(d.x - pad.x) < pad.w / 2) { if (pad.hit > .3 && Math.random() < .3) { const f = 330 * 2 ** ([0, 3, 5, 7, 10, 12, 15, 17, 19, 22][pads.indexOf(pad)] / 12); tone(f, f, .5, .13, 'sine'); pad.hit = 0; } } if (splashes.length < 70) splashes.push({ x: d.x, y: floor, t: 0 }); Object.assign(d, { x: rand(0, W), y: rand(-80, -6), sx: 0 }); }
      if (up && d.y < -10) Object.assign(d, { x: rand(0, W), y: floor - 2, sx: 0 });
    }
    for (const p of pads) p.hit += dt * (goal ? 1 : 0); for (const s of splashes) s.t += dt * 3.4 * (goal ? 1 : 0); splashes = splashes.filter(s => s.t < 1);
    return !still || held || Math.hypot(top.tx - top.x, top.ty - top.y) > .5;
  },
  draw() {
    const floor = H - 106, long = 20 * fall, R = slim ? 62 : 100, { x, y } = top;
    for (const p of pads) { const k = Math.exp(-p.hit * 6); slab(p.x - p.w / 2, floor + k * 5, p.w, 16, 8, 'w'); if (k > .05) { c.fillStyle = `rgb(95 176 255 / ${k * .7})`; c.beginPath(); c.roundRect(p.x - p.w / 2, floor + k * 5, p.w, 16, 8); c.fill(); } }
    for (const d of drops) { if (fall > .2) line([[d.x, d.y], [d.x - d.sx * .02, d.y - long * (up ? -1 : 1)]], '#8fc8ff73', d.r * .8); ball(d.x, d.y, d.r * (1.35 - fall * .35), 'n'); }
    c.lineWidth = 2; for (const s of splashes) { c.strokeStyle = `rgb(200 228 255 / ${1 - s.t})`; c.beginPath(); c.ellipse(s.x, s.y, 4 + s.t * 15, 2 + s.t * 5, 0, Math.PI, TAU); c.stroke(); }
    line([[x, y], [x, y + R * 1.15]], '#dce8ff', 6); c.strokeStyle = '#1663ff'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.arc(x - 13, y + R * 1.15, 13, 0, Math.PI); c.stroke();
    c.save(); c.translate(x, y); c.fillStyle = blend(-R, -R, R, 0, '#8fd0ff', '#1663ff', '#0722a0'); c.beginPath(); c.ellipse(0, 0, R, R * .8, 0, Math.PI, TAU); for (let i = 3; i >= 0; i--) c.quadraticCurveTo(-R + (i + .5) * R / 2, -R * .2, -R + i * R / 2, 0); c.fill(); c.strokeStyle = '#ffffff66'; c.lineWidth = 2; for (const k of [-.5, 0, .5]) { c.beginPath(); c.moveTo(0, -R * .8); c.quadraticCurveTo(k * R * 1.1, -R * .6, k * R, 0); c.stroke(); } ball(0, -R * .82, 6, 'w'); c.restore();
  }
};
