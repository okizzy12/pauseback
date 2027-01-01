/* ---- Shared starter, copied into every rough room ---- */
const P = 'wn';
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
// Windows: every window asks whether to close it, and every answer opens
// more. When there are too many they give up and bounce off the page.
let open_, count, falling, z, drag;
const ASK = ['Close this window?', 'That window is closed. Close this one too?', 'Two more opened. Close them?', 'Keep this window open?', 'Show fewer windows?', 'Closing one opens two. Continue?', 'Stop asking?', 'Ask again later?'];
const LIMIT = 15;
const scene = {
  label: 'Trails of windows', keeps: true, html: '<div class="wn-desk"></div>',
  bind(listen) {
    open_ = []; count = 0; falling = []; z = 1; drag = null;
    listen($('desk'), 'click', event => { const b = event.target.closest('[data-do]'); if (b && !falling.length) answer(b.closest('.wn-win'), b.dataset.do); });
    listen($('desk'), 'pointerdown', event => { const win = event.target.closest('.wn-win'); if (!win) return; win.style.zIndex = ++z; if (event.target.closest('button')) return; const w = open_.find(o => o.win === win); drag = { w, dx: event.clientX - w.x, dy: event.clientY - w.y }; win.setPointerCapture(event.pointerId); });
    listen($('desk'), 'pointermove', event => { if (!drag) return; const { w } = drag; w.x = clamp(event.clientX - drag.dx, 4, Math.max(4, W - w.win.offsetWidth - 4)); w.y = clamp(event.clientY - drag.dy, 4, H - 190); place(w); });
    for (const type of ['pointerup', 'pointercancel']) listen($('desk'), type, () => { drag = null; });
  },
  setup() { scene.ww = slim ? 262 : 330; if (!open_.length && !falling.length) spawn(W / 2 - scene.ww / 2, H * .36, ASK[0]); for (const w of open_) { w.x = clamp(w.x, 4, W - scene.ww - 4); w.y = clamp(w.y, 4, H - 190); place(w); } c.clearRect(0, 0, W, H); },
  tick(dt) {
    if (!falling.length) return false;
    for (let k = 0; k < 2; k++) for (const f of falling) { if ((f.wait -= dt / 2) > 0) continue; f.win?.remove(); f.win = null; f.vy += 1500 * dt / 2; f.x += f.vx * dt / 2; f.y += f.vy * dt / 2; if (f.y > H - f.h) { f.y = H - f.h; f.vy *= -.78; tone(rand(190, 300), 120, .06, .35, 'triangle'); } f.trail = (f.trail || 0) + 1; if (f.trail % 4 === 1) picture(f); }
    falling = falling.filter(f => f.x > -scene.ww - 10 && f.x < W + 10);
    if (!falling.length) { say('All windows are closed.'); later(still ? 300 : 1500, () => { const w = spawn(W / 2 - scene.ww / 2, H * .36, 'All windows are closed. Close this one?'); w.win.querySelector('button').focus({ preventScroll: true }); }); }
    return falling.length > 0;
  },
  draw() {}
};
function place(w) { w.win.style.transform = `translate(${w.x}px, ${w.y}px)`; }
function spawn(x, y, text) {
  const win = document.createElement('div'); win.className = 'wn-win wn-solid'; win.style.cssText = `width:${scene.ww}px;z-index:${++z}`; win.setAttribute('role', 'group'); win.setAttribute('aria-label', text);
  win.innerHTML = `<div class="wn-bar"><button type="button" data-do="x" aria-label="Close"></button></div><p></p><div class="wn-row"><button type="button" data-do="no">No</button><button type="button" data-do="yes">Yes</button></div>`; win.querySelector('p').textContent = text;
  const w = { win, x: clamp(x, 4, W - scene.ww - 4), y: clamp(y, 66, H - 250) }; $('desk').append(win); open_.push(w); place(w);
  if (!still) win.animate([{ scale: '.6', opacity: 0 }, { scale: '1.04', opacity: 1, offset: .7 }, { scale: '1' }], { duration: 200 });
  say(`${open_.length} ${open_.length === 1 ? 'window' : 'windows'} open`); return w;
}
function answer(win, what) {
  wake(); const at = open_.findIndex(o => o.win === win), w = open_[at]; count++;
  if (what === 'no') { win.animate(still ? [] : [{ translate: '0' }, { translate: '-9px' }, { translate: '8px' }, { translate: '0' }], 220); } else { open_.splice(at, 1); win.remove(); }
  tone(what === 'no' ? 240 : 520, what === 'no' ? 180 : 700, .09, .4, 'triangle');
  const more = what === 'yes' ? 2 : what === 'x' ? 3 : 1;
  for (let i = 0; i < more; i++) { const n = spawn(w.x + rand(-1, 1) * W * .3, w.y + rand(-1, 1) * H * .26, count === 1 && i === 0 ? ASK[1] : ASK[1 + (count + i) % (ASK.length - 1)]); tone(440 + i * 110, 600 + i * 110, .07, .25, 'sine', .06 + i * .07); if (!i) n.win.querySelector('[data-do=yes]').focus({ preventScroll: true }); }
  if (open_.length >= LIMIT) later(420, giveUp);
}
function giveUp() {
  if (falling.length) return; say('Too many windows'); c.clearRect(0, 0, W, H); const order = open_; open_ = [];
  if (still) { for (const w of order) w.win.remove(); say('All windows are closed.'); later(600, () => spawn(W / 2 - scene.ww / 2, H * .36, 'All windows are closed. Close this one?')); return; }
  falling = order.map((w, i) => ({ win: w.win, x: w.x, y: w.y, h: w.win.offsetHeight, text: w.win.querySelector('p').textContent, vx: rand(150, 330) * (i % 2 ? 1 : -1), vy: rand(-320, 60), wait: i * .24 })); run();
}
function picture(f) {
  const w = scene.ww, { x, y, h } = f; c.fillStyle = blend(x, y, x + w, y + h, '#fff', '#dfeaff'); c.strokeStyle = '#6f97ee'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(x, y, w, h, 16); c.fill(); c.stroke(); c.fillStyle = blend(x, y, x + w, y, '#2f8dff', '#0a36d8'); c.beginPath(); c.roundRect(x, y, w, 36, [16, 16, 0, 0]); c.fill(); ball(x + 21, y + 18, 8, 'w');
  c.fillStyle = '#9db9f4'; c.beginPath(); c.roundRect(x + 20, y + 58, w * .7, 9, 5); c.roundRect(x + 20, y + 78, w * .45, 9, 5); c.fill(); slab(x + w - 96, y + h - 54, 78, 36, 18, 'b');
}
