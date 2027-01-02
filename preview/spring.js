// The page stands on a spring. Keep pulling after the end and it stretches; let go
// and it flings you back up, further the harder you pulled. Simply arriving at the end,
// however fast, does nothing. Any input during the flight stops it. Not with reduced motion.
const ENOUGH = 400; // How far to pull past the end before it flings at all.
const calm = matchMedia('(prefers-reduced-motion: reduce)'), page = document.scrollingElement, TURN = Math.PI * 2;
const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
canvas.className = 'page-spring'; canvas.setAttribute('aria-hidden', 'true');
let pull = 0, shown = 0, frame = 0, before = 0, flight = null, lastWheel = 0, mine = false, letGo = 0, since = 0, glide = 0, finger = null, shaking = 0;

const atEnd = () => page.scrollHeight - innerHeight - page.scrollTop < 2;
const room = () => page.scrollHeight > innerHeight + 200;
const stretched = () => Math.min(190, innerHeight * .26) * (1 - Math.exp(-pull / 620));

function draw(tall) {
  const wide = 150, D = Math.min(2, devicePixelRatio || 1), h = Math.ceil(tall) + 12;
  if (canvas.width !== wide * D || canvas.height !== h * D) { canvas.width = wide * D; canvas.height = h * D; canvas.style.height = h + 'px'; }
  pen.setTransform(D, 0, 0, D, 0, 0); pen.clearRect(0, 0, wide, h); pen.lineCap = 'round';
  // The far side of each coil first, then the near side over it.
  const coils = 5, steps = 26, at = a => [wide / 2 + Math.cos(a) * 50, 6 + (a / TURN + .25) / (coils + .5) * tall + Math.sin(a) * Math.min(9, tall * .06)];
  for (const near of [false, true]) for (let i = 0; i < coils; i++) {
    const from = i * TURN + (near ? 0 : Math.PI); const path = new Path2D(); for (let s = 0; s <= steps; s++) path.lineTo(...at(from + Math.PI * s / steps));
    for (const [w, c] of near ? [[13, '#0a2cf0'], [10, '#2f7bff'], [3, '#b9dcff']] : [[11, '#0a2aa8']]) { pen.lineWidth = w; pen.strokeStyle = c; pen.stroke(path); }
  }
}
function show(amount) {
  shown = amount;
  if (amount < .5) { shown = 0; document.body.style.translate = ''; canvas.remove(); return; }
  if (!canvas.isConnected) document.documentElement.append(canvas);
  document.body.style.translate = `${shaking ? Math.sin(performance.now() / 9) * shaking : 0}px ${-amount}px`;
  draw(amount);
}
function run() { if (!frame) { before = performance.now(); frame = requestAnimationFrame(tick); } }
function tick(now) {
  frame = 0; const dt = Math.min(.05, (now - before) / 1000); before = now;
  if (flight) {
    const t = Math.min(1, (now - flight.at) / flight.long);
    show(flight.stretch * Math.max(0, 1 - (now - flight.at) / 90));
    page.scrollTop = flight.from - flight.far * (1 - (1 - t) ** 3);
    if (t === 1) flight = null;
  } else {
    if (pull && !finger && now > letGo) { const pulled = pull; pull = 0; shaking = 0; mine = false; since = 0; if (pulled > ENOUGH) { fling(pulled); run(); return; } }
    shaking = pull > ENOUGH ? Math.min(2.2, (pull - ENOUGH) / 800) : 0;
    const to = stretched(); show(shown + (to - shown) * (1 - Math.exp(-dt * (to > shown ? 22 : 15))));
  }
  if (flight || pull || shown) run();
}
function fling(pulled) {
  // A hopeless amount of pulling gets you all the way to the top.
  const from = page.scrollTop, part = 1 - Math.exp(-(pulled - ENOUGH) / 950), far = part > .93 ? from : Math.min(from, Math.max(260, from * part));
  flight = { at: performance.now(), from, far, long: 420 + 15 * Math.sqrt(far), stretch: shown };
}
function stop() { if (flight) { flight = null; show(0); } }

addEventListener('wheel', event => {
  const now = performance.now(), fresh = now - lastWheel > 130; lastWheel = now;
  if (flight) { if (fresh) stop(); else { event.preventDefault(); return; } }
  if (calm.matches || event.ctrlKey || !room()) return;
  const size = event.deltaY * (event.deltaMode === 1 ? 24 : 1);
  if (!atEnd() && !pull) { since = 0; mine = false; glide = size; return; }
  since ||= now;
  // The rest of the push that got you here does not count: a trackpad glides on for a
  // while, ever slower. A new push does, and so does one that simply never lets up.
  if (!pull && !mine) mine = size > 0 && (fresh || size > glide * 1.35 + 3 || (now - since > 260 && size > 24 && size >= glide * .97));
  glide = fresh ? size : glide * .6 + size * .4;
  if (!mine) return;
  if (event.deltaY < 0) { pull = Math.max(0, pull + event.deltaY * 2); if (!pull) { mine = false; since = 0; return; } } else pull += Math.min(160, size);
  event.preventDefault(); letGo = now + 170; run();
}, { passive: false });

addEventListener('touchstart', event => { stop(); finger = !calm.matches && event.touches.length === 1 && atEnd() && room() ? { y: event.touches[0].clientY, x: event.touches[0].clientX, on: false } : null; }, { passive: true });
addEventListener('touchmove', event => {
  if (!finger || event.touches.length !== 1) return;
  const up = finger.y - event.touches[0].clientY, side = Math.abs(finger.x - event.touches[0].clientX);
  if (!finger.on) { if (up < -4 || side > 12) { finger = null; return; } if (up < 6 || event.defaultPrevented) return; finger.on = true; }
  pull = Math.max(0, up) * 4; if (event.cancelable) event.preventDefault(); run();
}, { passive: false });
for (const type of ['touchend', 'touchcancel']) addEventListener(type, () => { if (finger?.on) { finger = null; letGo = 0; run(); } finger = null; });
addEventListener('keydown', stop); addEventListener('pointerdown', event => { if (event.pointerType === 'mouse') stop(); });
