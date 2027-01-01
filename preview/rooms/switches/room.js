/* ---- Shared starter, copied into every rough room ---- */
const P = 'sw';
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
// Switchboard: what holds the page up, one switch each. Everything in here
// obeys, and the whole thing turns out to run on one small battery.
const NAMES = ['Gravity', 'Level', 'Corners', 'Blue', 'Light', 'Time', 'Sound', 'Screws'];
let on, live, balls, tags, grab, tilt, boxR;
const scene = {
  label: 'Loose balls. Aim with the arrow keys, hold Space to carry one.',
  html: `<div class="sw-drain"></div><button class="sw-cell" type="button" aria-label="Take out the battery"><i></i></button><div class="sw-swing"><div class="sw-panel">${NAMES.map(n => `<div class="sw-unit"><button type="button" role="switch" aria-checked="true" aria-label="${n}"><i></i></button><b>${n}</b></div>`).join('')}</div></div>`,
  bind(listen) {
    on = Object.fromEntries(NAMES.map(n => [n, true])); live = { ...on }; tilt = { a: 0, v: 0 }; balls = null; scene.dead = false;
    root.querySelectorAll('[role=switch]').forEach((b, i) => listen(b, 'click', () => { if (!scene.dead) flip(NAMES[i]); }));
    listen($('cell'), 'click', power);
    say('Switch something off.');
  },
  setup() {
    const r = slim ? 17 : 25;
    balls = Array.from({ length: slim ? 16 : 24 }, (_, i) => ({ x: rand(40, W - 40), y: H - 130 - rand(0, 160), vx: 0, vy: 0, a: rand(0, 6), w: 0, r: r * [1, 1.35, .75, 1.1][i % 4], tone: i % 3 ? 'b' : 'w' }));
    tags = NAMES.map(() => ({ a: 0, v: 0 }));
  },
  grabs: (x, y) => balls.some(b => Math.hypot(b.x - x, b.y - y) < b.r + 14),
  down(x, y) { [x, y] = local(x, y); grab = balls.filter(b => Math.hypot(b.x - x, b.y - y) < b.r + 16).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] || null; if (grab) Object.assign(grab, { tx: x, ty: y }); },
  move(x, y) { if (grab) [grab.tx, grab.ty] = local(x, y); },
  up() { grab = null; },
  tick(dt) {
    if (grab && !live.Time) { grab.x = grab.tx; grab.y = grab.ty; }
    if (!live.Time) return Boolean(grab);
    const goal = live.Level ? 0 : .13;
    if (still) tilt.a = goal; else { tilt.v += ((goal - tilt.a) * 60 - tilt.v * 7) * dt; tilt.a += tilt.v * dt; }
    $('swing').style.rotate = tilt.a + 'rad';
    const g = live.Gravity ? 1700 : 0, gx = Math.sin(tilt.a) * g, gy = Math.cos(tilt.a) * g, floor = H - 92;
    let busy = Math.abs(tilt.v) > .002 || Boolean(grab);
    for (let pass = 0; pass < 3; pass++) {
      const h = dt / 3;
      for (const b of balls) {
        if (b === grab) { b.vx = (b.tx - b.x) * 16; b.vy = (b.ty - b.y) * 16; } else { b.vx += gx * h; b.vy += gy * h; }
        b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
        const e = live.Gravity ? .36 : still ? 0 : .94, hit = (v, freq) => { if (v > 190 && live.Sound) { tone(freq, freq * .6, .07, Math.min(.5, v / 1800), 'triangle'); } };
        if (b.y > floor - b.r) { hit(b.vy, 260 + 2400 / b.r); b.y = floor - b.r; b.vy = -Math.abs(b.vy) * e; if (Math.abs(b.vy) < 30 && g) b.vy = 0; b.vx *= live.Corners ? .9985 : .93; b.w = live.Corners ? b.vx / b.r : b.w * .8; if (!live.Corners) b.a += (Math.round(b.a / (TAU / 4)) * TAU / 4 - b.a) * .2; }
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * e; }
        if (b.x < b.r) { hit(-b.vx, 400); b.x = b.r; b.vx = Math.abs(b.vx) * e; }
        if (b.x > W - b.r) { hit(b.vx, 400); b.x = W - b.r; b.vx = -Math.abs(b.vx) * e; }
      }
      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, gap = a.r + b.r - d;
        if (gap <= 0) continue;
        const nx = dx / d, ny = dy / d, ma = a.r ** 2, mb = b.r ** 2, m = ma + mb, rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        a.x -= nx * gap * mb / m; a.y -= ny * gap * mb / m; b.x += nx * gap * ma / m; b.y += ny * gap * ma / m;
        if (rel < 0) { const p = -(rel < -40 ? 1.4 : 1) * rel / m; a.vx -= nx * p * mb; a.vy -= ny * p * mb; b.vx += nx * p * ma; b.vy += ny * p * ma; }
      }
    }
    for (const b of balls) if (Math.hypot(b.vx, b.vy) > (live.Gravity ? 45 : 7)) busy = true;
    const all = root.querySelectorAll('.sw-unit b');
    tags.forEach((t, i) => {
      t.v += (live.Gravity ? -34 * Math.sin(t.a + tilt.a) - 2.2 * t.v : 0) * dt; t.a += t.v * dt;
      if (still) t.a = live.Gravity ? -tilt.a : [2.4, -2, 1.5, -2.7][i % 4];
      all[i].style.transform = `rotate(${t.a}rad)`;
      if (Math.abs(t.v) > .03) busy = true;
    });
    return busy;
  },
  draw() {
    const dark = !live.Light, grey = !live.Blue, floor = H - 92;
    c.save(); c.translate(W / 2, H / 2); c.rotate(tilt.a); c.translate(-W / 2, -H / 2);
    c.fillStyle = dark ? '#071447' : grey ? '#a3a8b3' : blend(0, floor, 0, H, '#3a78f5', '#0a36d8'); c.fillRect(-W, floor, 3 * W, H);
    c.fillStyle = dark ? '#122a7a' : '#ffffff80'; c.fillRect(-W, floor, 3 * W, 3);
    for (const b of balls) {
      const tone = dark ? 'n' : grey ? (b.tone === 'w' ? 'g' : 'k') : b.tone;
      if (!dark && live.Gravity) shade(b.x + 5, floor + 5, b.r * .9, 5, .16);
      if (dark) { c.fillStyle = '#5fb0ff24'; c.beginPath(); c.arc(b.x, b.y, b.r * 1.7, 0, TAU); c.fill(); }
      if (live.Corners) ball(b.x, b.y, b.r, tone); else { c.save(); c.translate(b.x, b.y); c.rotate(b.a); slab(-b.r * .92, -b.r * .92, b.r * 1.84, b.r * 1.84, 0, tone); c.restore(); }
    }
    c.restore();
  }
};
function local(x, y) { const s = Math.sin(-tilt.a), k = Math.cos(tilt.a), dx = x - W / 2, dy = y - H / 2; return [W / 2 + dx * k - dy * s, H / 2 + dx * s + dy * k]; }
function flip(name, to = !on[name]) {
  wake(); on[name] = to;
  root.querySelectorAll('[role=switch]')[NAMES.indexOf(name)].setAttribute('aria-checked', String(to));
  if (live.Sound || name === 'Sound') { tone(to ? 330 : 210, 90, .06, .7, 'square'); hiss(2600, .03, .5); }
  // With time off, every other change has to wait.
  if (!live.Time && name !== 'Time') { say('Time is off. Changes wait.'); return; }
  apply();
}
function apply() {
  const was = { ...live };
  live = { ...on };
  root.classList.toggle('sw-dark', !live.Light); root.classList.toggle('sw-grey', !live.Blue); root.classList.toggle('sw-square', !live.Corners); root.classList.toggle('sw-loose', !live.Screws);
  if (was.Gravity && !live.Gravity) { for (const b of balls) { if (still) { b.x = rand(40, W - 40); b.y = rand(40, H - 130); b.vx = b.vy = b.w = 0; continue; } b.vx += rand(-60, 60); b.vy -= rand(30, 150); b.w = rand(-1.5, 1.5); } tags.forEach(t => { t.v += rand(1, 2.4) * (Math.random() < .5 ? -1 : 1); }); }
  if (was.Screws && !live.Screws && live.Sound) { tone(120, 45, .4, 1, 'triangle', .35); hiss(500, .25, .8, .35); }
  const off = NAMES.filter(n => !on[n]);
  say(scene.dead ? 'The battery is out. Put it back.' : !live.Time ? 'Time is off.' : !live.Screws ? 'Everything runs on one battery. Take it out.' : off.length ? 'Off: ' + off.join(', ').toLowerCase() + '.' : 'Switch something off.');
  run();
}
function power() {
  wake(); scene.dead = !scene.dead;
  root.classList.toggle('sw-dead', scene.dead);
  $('cell').setAttribute('aria-label', scene.dead ? 'Put the battery back' : 'Take out the battery');
  tone(scene.dead ? 420 : 90, scene.dead ? 40 : 460, .7, .6, 'triangle');
  live.Time = true;
  if (scene.dead) { for (const n of NAMES) { on[n] = n === 'Time' || n === 'Screws' ? n === 'Time' : false; } root.querySelectorAll('[role=switch]').forEach(b => b.setAttribute('aria-checked', 'false')); apply(); } else NAMES.forEach((n, i) => later(still ? 0 : 150 + i * 120, () => { if (!scene.dead) flip(n, true); }));
}
