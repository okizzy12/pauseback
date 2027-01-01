/* ---- Shared starter, copied into every rough room ---- */
const P = 'hn';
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
// Horn: three balls play a tune on twelve bars. Squeeze the horn and they
// hang in the air; when it is quiet they go on from the same spot.
// The whole machine is a function of one clock, so a pause is exact.
const NOTE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
const LEAD = [5, 7, 8, 7, 9, 8, 7, 5, 4, 5, 7, 5, 4, 3, 4, 2, 5, 7, 8, 10, 9, 8, 9, 7, 8, 7, 5, 4, 5, 3, 4, 7];
const MID = [3, 5, 4, 6, 2, 4, 3, 1, 3, 5, 6, 4, 5, 3, 2, 4], LOW = [0, 2, 1, 0, 0, 3, 1, 2];
const VOICES = [{ path: LEAD, beat: .4, high: .17, r: 13, tone: 'w' }, { path: MID, beat: .8, high: .3, r: 18, tone: 'n' }, { path: LOW, beat: 1.6, high: .44, r: 24, tone: 'w' }];
let clock, bars, rings, squeeze, bend, tuneBus, horn, honks, resumeId, paused, big, voice, left;
const scene = {
  label: 'Horn. Hold Space to squeeze it.', hover: false,
  audio() { tuneBus = audio.createGain(); tuneBus.connect(out); },
  start: () => ({ x: horn.x, y: horn.y }),
  bind() { clock = 0; honks = 0; squeeze = { a: 0, v: 0 }; bend = { x: 0, y: 0 }; rings = []; paused = still; big = null; voice = null; left = 0; say(still ? 'The tune is paused. Squeeze the horn and let go to play it.' : 'Playing. Squeeze the horn.'); },
  setup() {
    const n = NOTE.length, wide = Math.min(W * .94, 1120), step = wide / n;
    bars = NOTE.map((_, i) => ({ x: W / 2 - wide / 2 + step * (i + .5), y: H * (slim ? .5 : .55) - Math.sin(i / (n - 1) * Math.PI) * H * .05, w: step * .8, hit: 9 }));
    horn = { x: W / 2 - (slim ? 70 : 130), y: H * .78, s: slim ? .62 : 1 };
  },
  grabs: (x, y) => y > H * .62,
  down(x, y) {
    if (big) return;
    scene.from = [x, y]; honks++; paused = true; clearTimeout(resumeId); timers.delete(resumeId);
    tuneBus.gain.setTargetAtTime(0, audio.currentTime, .012);
    honk(200); say(`Paused at ${clock.toFixed(1)} s`);
    if (honks % 6 === 0) later(380, giant);
  },
  move(x, y, down) { if (!down || !scene.from || big) return; bend = { x: clamp(x - scene.from[0], -150, 150), y: clamp(y - scene.from[1], -110, 90) }; if (voice) voice.osc.forEach((o, i) => o.frequency.setTargetAtTime(200 * (i ? 1.262 : 1) * 2 ** (-bend.y / 130), audio.currentTime, .03)); },
  up() { if (big) return; quiet(); scene.from = null; soon(); },
  tick(dt) {
    const target = held && !big || big && left ? 1 : 0;
    if (!(big && left)) { squeeze.v += ((target - squeeze.a) * 420 - squeeze.v * 17) * dt; squeeze.a += squeeze.v * dt; if (!held) { bend.x *= Math.exp(-dt * 11); bend.y *= Math.exp(-dt * 11); } }
    if (!paused) { const before = clock; clock += dt; VOICES.forEach((v, i) => { const n = Math.floor(clock / v.beat); if (n !== Math.floor(before / v.beat)) strike(v.path[n % v.path.length], i); }); }
    for (const b of bars) if (!paused) b.hit += dt;
    if (held && !big && !still && Math.random() < dt * 14) rings.push(0);
    rings = rings.map(r => r + dt * 2).filter(r => r < 1);
    if (big) { big.t += dt; big.y += ((big.t < 2.6 ? 0 : -1.3) - big.y) * (1 - Math.exp(-dt * 7)); if (big.t > .7 && big.t < 2 && !big.loud) { big.loud = true; tone(92, 104, 1.3, .8, 'sawtooth'); tone(116, 131, 1.3, .6, 'sawtooth'); tone(46, 52, 1.3, .9, 'triangle'); } if (big.t > 3.3) { big = null; if (left) { honk(200); say('Your horn goes on'); later(380, () => { quiet(); left = 0; soon(); }); } } }
    return !paused || held || big || left || rings.length || Math.abs(squeeze.v) > .01 || Math.abs(bend.x) > .5;
  },
  draw() {
    const shake = big?.t > .7 && big.t < 2 && !still ? 5 : 0;
    c.translate(rand(-shake, shake), rand(-shake, shake));
    for (const b of bars) { line([[b.x, 0], [b.x, b.y]], '#ffffff38', 2); }
    bars.forEach((b, i) => { const k = Math.exp(-b.hit * 7), dip = still ? 0 : Math.sin(b.hit * 38) * 9 * k; shade(b.x + 9, b.y + 30, b.w * .5, 9, .22); slab(b.x - b.w / 2, b.y + dip, b.w, 20, 10, 'w'); if (k > .05) { c.fillStyle = `rgb(95 176 255 / ${k * .8})`; c.beginPath(); c.roundRect(b.x - b.w / 2, b.y + dip, b.w, 20, 10); c.fill(); } });
    for (const v of VOICES) {
      const n = Math.floor(clock / v.beat), t = still ? 0 : clock / v.beat - n, a = bars[v.path[n % v.path.length]], b = bars[v.path[(n + 1) % v.path.length]];
      const where = u => [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - 4 * u * (1 - u) * H * v.high - v.r];
      if (paused && !still) for (let u = t + .05; u < 1; u += .07) { const [x, y] = where(u); c.fillStyle = '#ffffff99'; c.beginPath(); c.arc(x, y, 2.4, 0, TAU); c.fill(); }
      const [x, y] = where(t); ball(x, y, v.r * (slim ? .8 : 1), v.tone);
      if (paused) { c.strokeStyle = '#ffffffb3'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, v.r + 7, 0, TAU); c.stroke(); }
    }
    drawHorn(horn.x, horn.y, horn.s, squeeze.a, bend, 1);
    if (big) { c.save(); c.translate(W / 2, H * (.3 + big.y * .8)); c.rotate(Math.PI / 2); drawHorn(-230, 0, slim ? 1.15 : 2, big.t > .7 && big.t < 2 ? 1 : 0, { x: 0, y: 0 }, 0); c.restore(); }
  }
};
function strike(i, v) { bars[i].hit = 0; const f = 220 * 2 ** (NOTE[i] / 12) * [1, 1, .5][v]; tone(f, f, [.5, .8, 1.5][v], [.34, .26, .4][v], v === 2 ? 'sine' : 'triangle', 0, tuneBus); }
function honk(f) {
  quiet();
  const gain = audio.createGain(), band = audio.createBiquadFilter();
  band.type = 'lowpass'; band.frequency.value = 1500; band.Q.value = 5; gain.gain.setValueAtTime(.0001, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.34, audio.currentTime + .03);
  const osc = [1, 1.262].map(k => { const o = audio.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * k * .7, audio.currentTime); o.frequency.exponentialRampToValueAtTime(f * k, audio.currentTime + .06); o.connect(band); o.start(); return o; });
  band.connect(gain).connect(out); voice = { osc, gain };
}
function quiet() { if (!voice) return; const now = audio.currentTime; voice.gain.gain.setTargetAtTime(.0001, now, .03); voice.osc.forEach(o => { o.frequency.setTargetAtTime(90, now, .09); o.stop(now + .3); }); voice = null; }
function soon() { clearTimeout(resumeId); resumeId = later(1300, () => { if (held || big || !root) return; paused = false; tuneBus.gain.setTargetAtTime(1, audio.currentTime, .25); say('Playing from the same spot'); run(); }); }
// Somebody else's horn interrupts yours: yours holds, then finishes.
function giant() { left = 1; quiet(); held = false; scene.from = null; big = { t: 0, y: -1.3 }; say('Your horn is paused'); run(); }
function drawHorn(x, y, s, a, b, loose) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const ex = 250 + b.x * .6, ey = -18 + b.y * .7, tip = Math.atan2(ey + 10, 190 + b.x) * loose;
  if (loose) shade(120, 92, 190, 12, .25);
  c.lineCap = 'butt'; c.strokeStyle = '#0a2aa8'; c.lineWidth = 34; const tube = o => { c.beginPath(); c.moveTo(40, o); c.quadraticCurveTo(150, o - 6, ex - 40 * Math.cos(tip), ey + o - 40 * Math.sin(tip)); };
  tube(3); c.stroke(); c.strokeStyle = blend(0, -20, 0, 20, '#fff', '#dce8ff', '#86a8ee'); c.lineWidth = 29; tube(0); c.stroke();
  c.save(); c.translate(ex, ey); c.rotate(tip); const f = 1 + a * .16;
  c.fillStyle = blend(0, -75, 0, 75, '#fff', '#dce8ff', '#7e9fe6'); c.beginPath(); c.moveTo(-50, -15); c.quadraticCurveTo(10, -20, 46, -78 * f); c.lineTo(46, 78 * f); c.quadraticCurveTo(10, 20, -50, 15); c.fill();
  c.fillStyle = '#a9c4f8'; c.beginPath(); c.ellipse(46, 0, 24, 78 * f, 0, 0, TAU); c.fill(); c.fillStyle = blend(30, -60, 60, 60, '#041050', '#1448d8'); c.beginPath(); c.ellipse(48, 0, 17, 68 * f, 0, 0, TAU); c.fill();
  if (loose) for (const r of rings) { c.strokeStyle = `rgb(255 255 255 / ${1 - r})`; c.lineWidth = 5; c.beginPath(); c.arc(30, 0, 70 + r * 170, -.55, .55); c.stroke(); }
  c.restore();
  const bx = 70 * (1 - a * .3), by = 56 * (1 + a * .12);
  c.fillStyle = '#061c84'; c.beginPath(); c.ellipse(-24, 6, bx, by, 0, 0, TAU); c.fill();
  const g = c.createRadialGradient(-52, -26, 4, -28, 0, 78); g.addColorStop(0, '#8fd0ff'); g.addColorStop(.45, '#1663ff'); g.addColorStop(1, '#0722a0'); c.fillStyle = g; c.beginPath(); c.ellipse(-28, 0, bx, by, 0, 0, TAU); c.fill();
  c.fillStyle = '#ffffffa6'; c.beginPath(); c.ellipse(-52, -28, 20, 8, -.5, 0, TAU); c.fill(); slab(30, -20, 16, 40, 6, 'd');
  c.restore();
}
