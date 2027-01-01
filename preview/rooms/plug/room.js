/* ---- Shared starter, copied into every rough room ---- */
const P = 'pl';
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
// Plug: a rope hangs out of the ceiling. Keep pulling and the page's parts
// come with it, tied on one after another. The last thing on it was a plug.
const TIED = ['button', 'arrow', 'card', 'toggle', 'play', 'phones', 'knob', 'pause', 'bar', 'card', 'arrow', 'phones'];
const SEG = 20;
let rope, feed, pulled, from, flood, waves, grip, floorY;
const scene = {
  label: 'Rope. Hold Space to pull it.',
  start: () => ({ x: W / 2, y: H * .4 }),
  bind() { flood = 0; from = null; grip = null; say('Pull the rope.'); },
  setup() {
    floorY = H - 86; rope = []; feed = 0; pulled = 0; flood = 0; waves = Array.from({ length: 50 }, () => ({ y: 0, v: 0 }));
    const n = Math.round(H * .42 / SEG);
    for (let i = 0; i < n; i++) rope.push(node(W / 2, H * .42 - i * SEG));
    rope[0].tie = 'grip';
  },
  grabs: (x, y) => Math.abs(x - W / 2) < 110 || flood > 0,
  down(x, y) { if (flood) { splash(x, 260); return; } from = y; grip = { x, y }; },
  move(x, y, down) { if (!down) return; if (flood) { splash(x, 50); return; } if (grip) { const dy = y - from; if (dy > 0) feed += dy; from = y; grip = { x, y }; } },
  up() { grip = null; },
  tick(dt) {
    if (grip && !flood) feed += 260 * dt;
    let pull = Math.min(feed, 1500 * dt); feed = Math.min(feed - pull, 500); pulled += pull;
    while (pulled > SEG && !flood) {
      pulled -= SEG; const n = rope.length + 1 - Math.round(H * .42 / SEG), top = node(W / 2, -8);
      if (n % 8 === 0) { const i = n / 8 - 1; if (i < TIED.length) { top.tie = TIED[i]; tone(rand(260, 420), 620, .12, .4, 'triangle'); say(`${i + 1} tied on so far. Keep pulling.`); } else { top.tie = 'plug'; flood = .001; say('That was the plug.'); tone(600, 70, .35, .9, 'triangle'); } } else if (n % 2) tone(150, 120, .03, .25, 'square');
      rope.push(top);
    }
    const level = water(), n = rope.length;
    for (let k = 0; k < 2; k++) {
      const h = dt / 2;
      rope.forEach((p, i) => { if (i === n - 1 && !flood) { p.x = W / 2; p.y = -8 + pulled; p.px = p.x; p.py = p.y; return; } const wet = p.y > level, vx = (p.x - p.px) * (wet ? .965 : .992), vy = (p.y - p.py) * (wet ? .93 : .992); p.px = p.x; p.py = p.y; p.x += vx + (wet && p.tie && !still ? Math.sin(flood * 1.7 + i) * 3 * h * h * 60 * clamp(9 - flood, 0, 1) : 0); p.y += vy + (wet ? (p.tie ? -900 * clamp((p.y - level) / 30, 0, 1) : 0) : 1900) * h * h; });
      for (let pass = 0; pass < 7; pass++) {
        for (let i = 0; i < n - 1; i++) { const a = rope[i], b = rope[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, top = i + 1 === n - 1 && !flood, off = (d - SEG) / d * (top ? 1 : .5); a.x += dx * off; a.y += dy * off; if (!top) { b.x -= dx * off; b.y -= dy * off; } }
        for (const p of rope) { const r = p.tie ? 24 : 4; if (p.y > floorY - r) { p.y = floorY - r; p.px += (p.x - p.px) * .5; if (pass === 0 && p.soft === undefined) p.soft = rand(-1, 1); p.x += (p.soft || 0) * (p.tie ? 1.4 : .7) * (flood ? 0 : 1); } p.x = clamp(p.x, 20, W - 20); }
      }
      // Parts do not lie inside each other.
      const tied = rope.filter(p => p.tie); for (let i = 0; i < tied.length; i++) for (let j = i + 1; j < tied.length; j++) { const a = tied[i], b = tied[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, gap = (slim ? 46 : 66) - d; if (gap > 0) { const s = gap / d * .18; a.x -= dx * s; a.y -= dy * s; b.x += dx * s; b.y += dy * s; } }
    }
    if (flood) { flood += dt; if (flood < 7 && Math.random() < dt * 20) { hiss(rand(500, 1100), .16, .3); splash(W / 2 + rand(-20, 20), 50); } if (flood > 7.2 && flood - dt <= 7.2) say('Tap the water.'); waves.forEach((w, i) => { const l = waves[i - 1] || w, r = waves[i + 1] || w; w.v += ((l.y + r.y - 2 * w.y) * 90 - w.y * 14 - w.v * 1.2) * dt; }); for (const w of waves) w.y += w.v * dt; if (flood < 9 || held) return true; return waves.some(w => Math.abs(w.v) > 3) || rope.some(p => Math.hypot(p.x - p.px, p.y - p.py) > .25); }
    return Boolean(grip) || rope.some((p, i) => i < n - 1 && Math.hypot(p.x - p.px, p.y - p.py) > .12);
  },
  draw() {
    c.fillStyle = blend(0, floorY, 0, H, '#dfeaff', '#9dbdf8'); c.fillRect(0, floorY, W, H); c.fillStyle = '#7d9fe6'; c.fillRect(0, floorY, W, 3);
    shade(W / 2, 0, 74, 20, .9); c.strokeStyle = '#fff'; c.lineWidth = 9; c.beginPath(); c.ellipse(W / 2, 0, 76, 21, 0, 0, TAU); c.stroke();
    const level = water(), step = W / (waves.length - 1);
    if (flood && flood < 7) { c.fillStyle = blend(W / 2 - 34, 0, W / 2 + 34, 0, '#8fd0ffd9', '#1f78ffd9', '#0a45f5d9'); const wob = Math.sin(flood * 21) * 4, wide = 34 * clamp((7 - flood), 0, 1); c.beginPath(); c.moveTo(W / 2 - wide, 0); c.quadraticCurveTo(W / 2 - wide * .6 + wob, level / 2, W / 2 - wide * .9, level + 10); c.lineTo(W / 2 + wide * .9, level + 10); c.quadraticCurveTo(W / 2 + wide * .6 - wob, level / 2, W / 2 + wide, 0); c.fill(); }
    const pts = rope.map(p => [p.x, p.y]); line(pts.map(([x, y]) => [x + 3, y + 5]), '#03104f26', 7); line(pts, '#1b46c4', 8); c.setLineDash([5, 7]); line(pts, '#9fc4ff', 5); c.setLineDash([]);
    rope.forEach((p, i) => { if (!p.tie) return; const next = rope[i + 1] || rope[i - 1], lean = clamp((next.x - p.x) * .03, -.5, .5) + (p.soft || 0) * .4; if (p.tie === 'grip') slab(p.x - 34, p.y - 9, 68, 20, 10, 'b'); else if (p.tie === 'plug') { slab(p.x - 30, p.y - 16, 60, 32, 9, 'd'); ball(p.x, p.y - 20, 9, 'w'); } else { shade(p.x + 6, p.y + 10, 24, 20, .12); part(p.tie, p.x, p.y, slim ? 56 : 78, lean); } });
    if (flood) { c.fillStyle = blend(0, level, 0, H, '#2f8dffb3', '#0a45f5cc', '#0722a0e0'); c.beginPath(); c.moveTo(0, H); waves.forEach((w, i) => c.lineTo(i * step, level + w.y)); c.lineTo(W, H); c.fill(); line(waves.map((w, i) => [i * step, level + w.y]), '#e3f2ff', 4); }
  }
};
const node = (x, y) => ({ x, y, px: x, py: y });
const water = () => flood ? H - (H * .56) * (1 - (1 - clamp(flood / 7, 0, 1)) ** 1.6) : H * 2;
function splash(x, v) { const i = clamp(Math.round(x / W * (waves.length - 1)), 0, waves.length - 1); for (const d of [-2, -1, 0, 1, 2]) if (waves[i + d]) waves[i + d].v += v * (1 - Math.abs(d) * .3); if (v > 100) { hiss(900, .2, .6); tone(300, 130, .16, .4); for (const p of rope) if (Math.abs(p.x - x) < 120) p.py = p.y - 7; } }
