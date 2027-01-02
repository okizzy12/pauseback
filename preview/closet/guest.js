// Something lives behind the small door, and it wants you out. All there is to see is
// a corner, and the light from behind it. A very deep voice shouts from there, and very
// heavy footsteps come. Then someone very small walks round the corner, blue all
// over but for its headphones, with two black beads for eyes, and pulls the curtain.
const TURN = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Each line is a recording, played the moment its bubble appears.
const LINES = { 'HEY!': 'hey', 'HOW’D YOU GET IN HERE?': 'how', 'GET OUT!': 'get-out', 'FINE.': 'fine', 'I’LL KICK YOU OUT MYSELF!': 'kick',
  'out.': 'small-out', 'and stay out.': 'small-stay', 'no.': 'small-no', 'still no.': 'small-still', 'i can do this all day.': 'small-day', 'NO.': 'small-shout', 'there is a button. down there.': 'small-button' };

export function visit(stage, api) {
  const { still, sound } = api;
  const canvas = document.createElement('canvas'), says = document.createElement('p'), blind = document.createElement('button');
  canvas.className = 'cl-guest'; says.className = 'cl-shout'; says.setAttribute('role', 'status');
  blind.className = 'cl-blind'; blind.type = 'button'; blind.hidden = true; blind.setAttribute('aria-label', 'Curtain. Pull it up'); blind.innerHTML = '<span class="cl-closed">CLOSED</span><i></i>';
  stage.append(canvas, blind, says);
  const own = canvas.getContext('2d'); let c = own;
  let gone = false, frame = 0, before = 0, W, H, D, hole, floor, left, size;
  // Behind the door: how hard the one round the corner is shouting, and the jolt of its steps.
  const corner = { on: false, rage: 0, bob: 0 };
  const it = { on: false, x: 0, y: 0, squash: 0, sv: 0, lid: 1, want: 1, blink: 0, tx: 0, ty: 0, lx: 0, ly: 0, cross: 0, wantCross: 0, turn: 0, jump: null, inside: false, k: 1, wantK: 1, lean: 0, wantLean: 0, grip: false, pose: 'idle', l: null, r: null, lift: 0, wantLift: 0, walk: null, step: 0 };
  const cord = { on: false, drop: 0, x: 0, swing: 0, v: 0, hx: 0, hy: 0 }, curtain = { at: 0, v: 0, lift: 0, falling: null };
  // A box to stand on. Dragged along by its left side, while `held`.
  const crate = { on: false, x: 0, high: 0, held: false, tilt: 0 };
  // Its own clock, so that it stands still while nobody can see it, and then goes on.
  const waits = new Set(); let away = false, acting = true;
  const arm = w => { w.at = performance.now(); w.id = setTimeout(() => { waits.delete(w); if (!gone) w.done(); }, w.left); };
  const round = () => size * .135; // The ring: as big as its hand can hold.
  const hang = () => floor + 3 - crate.high - GRIP * size - round(); // How far down the cord hangs: just within reach from the box.
  const at = () => cord.x - BESIDE * size; // Where it stands to pull the cord: beside it.
  const wait = ms => new Promise(done => { const w = { left: ms, done }; waits.add(w); if (!away) arm(w); });
  function hold(on) {
    if (away === on || gone) return; away = on;
    for (const w of waits) if (on) { clearTimeout(w.id); w.left = Math.max(0, w.left - (performance.now() - w.at)); } else arm(w);
    if (on) { cancelAnimationFrame(frame); frame = 0; } else go();
  }
  function go() { if (!frame && !gone && !away) { before = 0; frame = requestAnimationFrame(tick); } }

  function measure() {
    W = stage.clientWidth; H = stage.clientHeight; D = Math.min(2, devicePixelRatio || 1); canvas.width = W * D; canvas.height = H * D;
    ({ hole, floor, left } = api.place()); size = clamp(Math.min(W, H) * .095, 40, 74); cord.x = W * (W < 700 ? .46 : .36); crate.high = size * .62;
    blind.style.height = floor + 'px';
  }
  // A short passage that turns off to the right, with a light on round there.
  const inside = (x, y) => [hole.x + hole.size * x, hole.y + hole.size * y];
  function shape(fill, ...points) { c.fillStyle = fill; c.beginPath(); points.forEach(([x, y]) => c.lineTo(...inside(x, y))); c.closePath(); c.fill(); }
  function passage(now) {
    const s = hole.size, flare = 1 - (still ? 0 : corner.rage * (.22 + .2 * Math.sin(now / 47))), wall = (x0, x1, ...stops) => { const f = c.createLinearGradient(inside(x0, 0)[0], 0, inside(x1, 0)[0], 0); stops.forEach((t, i) => f.addColorStop(i / (stops.length - 1), t)); return f; };
    shape(wall(0, .7, '#3b4560', '#8c9ab9', '#e6edfb'), [.16, .12], [.72, .12], [.72, .76], [.16, .76]); // The far wall, lit from round the corner.
    shape('#2c3550', [0, 0], [.16, .12], [.16, .76], [0, 1]); shape('#252d45', [0, 0], [1, 0], [.72, .12], [.16, .12]);
    shape(wall(0, .75, '#2b3450', '#6e7c9e', '#c3cfe8'), [0, 1], [.16, .76], [.74, .76], [.66, 1]);
    shape('#1d2540', [.16, .71], [.72, .71], [.72, .76], [.16, .76]);
    const [lx, ly] = inside(.72, .42), f = c.createRadialGradient(lx, ly, 0, lx, ly, s * .62); f.addColorStop(0, `rgba(240,246,255,${.85 * flare})`); f.addColorStop(.4, `rgba(190,210,255,${.32 * flare})`); f.addColorStop(1, 'rgba(190,210,255,0)'); c.fillStyle = f; c.fillRect(hole.x, hole.y, s, s);
    c.fillStyle = `rgba(3,6,20,${.3 + (1 - flare) * .9})`; c.fillRect(hole.x, hole.y, s, s);
  }
  function nearWall() { // The corner itself, in front of whatever is behind it.
    shape('#141b31', [.66, 0], [1, 0], [1, 1], [.66, 1]); shape('#0e1426', [.78, 0], [1, 0], [1, 1], [.78, 1]);
    shape('#f2f6ff', [.655, .06], [.668, .06], [.668, 1], [.655, 1]); shape('#0a1022', [.668, .9], [1, .9], [1, 1], [.668, 1]);
    for (const [x, y, w, h] of [[.74, .2, .1, .09], [.86, .46, .08, .12], [.72, .62, .06, .07]]) shape('#2a3350', [x, y], [x + w, y + .02], [x + w * .8, y + h], [x + .01, y + h * .8]);
  }
  /* Drawing. */
  // One flat blue all over, two black beads for eyes, and white headphones too big for it.
  // Drawn on a sheet of 200 by 240 with its feet at 230, as it was picked.
  const BLUE = '#5b8df6', EDGE = '#3c68cc', PAPER = 1.5 / 221, GRIP = 104 * PAPER, BESIDE = 70 * PAPER; // From its feet up, and sideways, to the hand that takes the cord.
  const HEAD = new Path2D('M100 30C132 30 149 52 158 82C169 120 150 148 100 148C50 148 31 120 42 82C51 52 68 30 100 30Z'), CURL = new Path2D('M93 40C86 26 90 11 103 9C113 8 117 17 111 21C106 24 106 31 110 40Z');
  const MIDDLE = new Path2D('M100 136C118 136 123 148 125 162C127 174 132 182 130 194C128 207 115 211 100 211C85 211 72 207 70 194C68 182 73 174 75 162C77 148 82 136 100 136Z'), BAND = new Path2D('M40 92C42 50 66 29 100 29C134 29 158 50 160 92');
  // Where each hand goes. These are left hands; right ones mirror them. Both arms are
  // always the same length, bend in one soft curve, and go up in front of its face.
  const SHOULDER = [84, 158], LONG = 65, ARM = { down: [50, 210], hip: [70, 201], out: [24, 160], up: [46, 107], grab: [30, 126], tug: [42, 178], across: [143, 166] };
  const POSE = { idle: ['down', 'down'], hips: ['hip', 'hip'], point: ['hip', 'out'], up: ['up', 'up'], reach: ['down', 'grab'], pull: ['hip', 'tug'], drag: ['out', 'across'] };
  function body() {
    const k = size * it.k * PAPER, q = it.squash, stride = it.walk ? Math.sin(it.step) : 0, sulk = it.cross;
    if (!it.inside) { const on = crate.on && Math.abs(it.x - crate.x) < size * .5 && it.y < floor - 6 - crate.high * .9 ? floor - crate.high - 2 : floor - 5, far = clamp((on - it.y) / (size * 5), 0, 1); c.fillStyle = `rgba(2,5,20,${.55 * (1 - far)})`; c.beginPath(); c.ellipse(it.x, on, size * .36 * (1 - far * .5), size * .08, 0, 0, TURN); c.fill(); }
    c.save(); c.translate(it.x, it.y); c.rotate(it.turn + it.lean + stride * .08); c.scale(k * (1 + q * .28), k * (1 - q * .3)); c.translate(-100, -230); c.lineCap = c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = BLUE;
    // Plain round legs.
    for (const d of [-1, 1]) { const up = Math.max(0, d * stride) * 15 + (d < 0 ? it.lift * 24 : 0), swing = stride * d * 3; c.lineWidth = 24; c.beginPath(); c.moveTo(100 + d * 14, 190); c.lineTo(100 + d * 14.5 + swing, 218 - up); c.stroke(); }
    const swing = it.pose === 'idle' ? stride * 9 : 0, hands = [[-1, it.l[0] + swing, it.l[1]], [1, it.r[0] - swing, it.r[1]]], raised = ([, x, y]) => y < 150 || x > 104;
    const arm = ([d, x, y], front) => {
      const [sx, sy] = SHOULDER, dx = x - sx, dy = y - sy, far = Math.hypot(dx, dy) || 1, go = Math.min(far, LONG - .5), hx = sx + dx / far * go, hy = sy + dy / far * go;
      // The nearer the hand, the rounder the curve. It goes away from the body, and down when the hand is up.
      const out = 2 * go * Math.sqrt((LONG / go - 1) * .375); let nx = dy / far, ny = -dx / far; if (nx * 2 - ny > 0) { nx = -nx; ny = -ny; }
      c.save(); if (d > 0) { c.translate(200, 0); c.scale(-1, 1); }
      const line = (w, s) => { c.lineWidth = w; c.strokeStyle = s; c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + (hx - sx) / 2 + nx * out, sy + (hy - sy) / 2 + ny * out, hx, hy); c.stroke(); };
      if (front) { line(19.5, EDGE); c.fillStyle = BLUE; c.beginPath(); c.arc(sx, sy, 11, 0, TURN); c.fill(); } line(16, BLUE); c.restore();
    };
    for (const h of hands) if (!raised(h)) arm(h, false);
    c.fill(MIDDLE);
    // The head hangs forward when it is cross, and looks where the eyes do.
    c.save(); c.translate(100 + it.lx * 3, 148); c.rotate(-stride * .05 + it.lx * .03); c.translate(-100, -148 + sulk * 5 + Math.max(0, q) * 12);
    c.fill(CURL); c.fill(HEAD);
    const open = Math.max(.1, Math.min(it.lid > .5 ? 1 : it.lid * 2, 1 - it.blink)); c.fillStyle = '#05060a'; for (const d of [-1, 1]) { c.beginPath(); c.ellipse(100 + d * 31 + it.lx * 7, 116 + it.ly * 6 + sulk * 3, 8, 8.4 * open, 0, 0, TURN); c.fill(); }
    for (const [w, s] of [[14, '#b9c8ec'], [10.5, '#f7f9ff']]) { c.lineWidth = w; c.strokeStyle = s; c.stroke(BAND); }
    c.fillStyle = '#f7f9ff'; c.strokeStyle = '#b9c8ec'; c.lineWidth = 2; for (const x of [20, 150]) { c.beginPath(); c.roundRect(x, 76, 30, 52, 14); c.fill(); c.stroke(); }
    c.restore();
    for (const h of hands) if (raised(h)) arm(h, true);
    c.restore();
  }
  // Where the ring is: along the cord, which swings from the top or from the hem.
  const top = () => (curtain.at > 0 ? curtain.at * floor - 4 : -8);
  function ring() { const long = cord.drop + round(); cord.hx = cord.x + Math.sin(cord.swing) * long; cord.hy = top() + Math.cos(cord.swing) * long; }
  function rope() {
    const long = cord.drop, ex = cord.x + Math.sin(cord.swing) * long, ey = top() + Math.cos(cord.swing) * long;
    for (const [w, s] of [[5, '#070d2a90'], [3, '#aab6d4'], [1, '#eef2fb']]) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.moveTo(cord.x, top()); c.lineTo(ex, ey); c.stroke(); }
    const r = round(); c.lineWidth = r / 2; c.strokeStyle = '#dfe7f7'; c.beginPath(); c.arc(cord.hx, cord.hy, r, 0, TURN); c.stroke(); c.lineWidth = r * .15; c.strokeStyle = '#7f8cb0'; c.beginPath(); c.arc(cord.hx, cord.hy, r * .76, 0, TURN); c.stroke();
  }
  // Its hand, closed round the ring.
  function fist() { c.fillStyle = BLUE; c.strokeStyle = EDGE; c.lineWidth = 1; c.beginPath(); c.arc(cord.hx, cord.hy, 9 * PAPER * size, 0, TURN); c.fill(); c.stroke(); }
  // What is behind the door belongs to the closet's own picture, so that whatever
  // stands in front of the door stays in front of it.
  function paintInside(closet, scale) {
    if (!corner.on) return;
    c = closet; c.save(); c.setTransform(scale, 0, 0, scale, 0, 0); c.beginPath(); c.rect(hole.x, hole.y, hole.size, hole.size); c.clip(); c.translate(0, corner.bob * 4);
    passage(before); if (it.on && it.inside) body(); nearWall(); c.restore(); c = own;
  }
  function box() {
    const w = size * .98, h = crate.high, x = crate.x - w / 2, y = floor - 5 - h; c.save(); c.translate(crate.x, floor - 5); c.rotate(crate.tilt); c.translate(-crate.x, -(floor - 5));
    c.fillStyle = 'rgba(2,5,20,.5)'; c.beginPath(); c.ellipse(crate.x, floor - 4, w * .56, size * .07, 0, 0, TURN); c.fill();
    c.fillStyle = '#8c9cc4'; c.beginPath(); c.roundRect(x, y, w, h, size * .05); c.fill(); c.fillStyle = '#a9b7da'; c.beginPath(); c.roundRect(x - size * .03, y, w + size * .06, h * .24, size * .04); c.fill();
    c.fillStyle = '#dfe6f6'; c.fillRect(crate.x - size * .09, y, size * .18, h * .5); c.fillStyle = '#5f6f9c'; c.beginPath(); c.roundRect(x + w * .1, y + h * .48, w * .17, h * .14, h * .07); c.fill(); c.restore();
  }
  function draw() {
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H);
    const hidden = it.on && it.inside;
    // The curtain comes down in front of it, and uncovers it again from below.
    const hem = curtain.at * floor - curtain.lift; if (curtain.at > 0) { c.save(); c.beginPath(); c.rect(0, hem - 2, W, H); c.clip(); }
    if (it.beyond) { c.save(); c.beginPath(); c.rect(left, 0, W, H); c.clip(); } // Out through the side of the doorway.
    if (crate.on) box();
    if (it.on && !hidden) body();
    if (cord.on) { rope(); if (it.grip) fist(); } // The cord hangs in front of it.
    if (it.beyond) c.restore();
    if (curtain.at > 0) c.restore();
  }
  const ease = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-dt * k));
  function tick(now) {
    frame = 0; if (gone) return;
    let left = before ? Math.min(.5, (now - before) / 1000) : 1 / 60; before = now;
    while (left > 0) { const dt = Math.min(.02, left); left -= dt; move(dt, now); }
    blind.style.transform = `translateY(${(curtain.at - 1) * floor - curtain.lift}px)`;
    draw(); if (acting || it.on || curtain.lift || curtain.want) frame = requestAnimationFrame(tick);
  }
  function move(dt, now) {
    corner.rage = Math.max(0, corner.rage - dt * 1.3); corner.bob = ease(corner.bob, 0, 9, dt); it.k = ease(it.k, it.wantK, 9, dt);
    const to = POSE[it.pose], quick = it.pose === 'pull' ? 26 : 13; it.l ??= [...ARM.down]; it.r ??= [...ARM.down];
    for (let i = 0; i < 2; i++) { it.l[i] = ease(it.l[i], ARM[to[0]][i], quick, dt); it.r[i] = ease(it.r[i], ARM[to[1]][i], quick, dt); }
    it.lift = ease(it.lift, it.wantLift, 26, dt); it.lean = ease(it.lean, it.wantLean, 14, dt); crate.tilt = ease(crate.tilt, 0, 12, dt); if (crate.held) crate.x = it.x - size * .98;
    if (it.walk) {
      const go = it.walk, was = Math.floor(it.step / Math.PI), d = Math.sign(go.to - it.x) * Math.min(Math.abs(go.to - it.x), go.fast * dt);
      it.x += d; it.step += Math.abs(d) / (size * it.k * .2) * Math.PI / 2; if (Math.floor(it.step / Math.PI) !== was) sound.step();
      if (Math.abs(go.to - it.x) < .5) { it.walk = null; it.step = 0; go.done(); }
    }
    it.lid = ease(it.lid, it.want, 20, dt); it.cross = ease(it.cross, it.wantCross, 12, dt); it.lx = ease(it.lx, it.tx, 14, dt); it.ly = ease(it.ly, it.ty, 14, dt); it.blink = Math.max(0, it.blink - dt * 7);
    it.sv += (-420 * it.squash - 17 * it.sv) * dt; it.squash = clamp(it.squash + it.sv * dt, -.45, .9);
    if (it.jump) { const j = it.jump; j.t += dt * 1000 / j.ms; const t = Math.min(1, j.t); it.x = mix(j.x0, j.x1, t); it.y = mix(j.y0, j.y1, t) - Math.sin(Math.PI * t) * j.high; it.turn = (j.x1 - j.x0) / 900 * Math.cos(Math.PI * t); if (t === 1) { it.jump = null; it.turn = 0; it.sv += j.soft ?? 7; if (j.soft !== 0) sound.step(); j.done(); } }
    cord.v += (-20 * cord.swing - 1.4 * cord.v) * dt; cord.swing += cord.v * dt;
    // In its hand, the ring is where its hand is.
    if (it.grip) { const x = it.x + (100 - it.r[0]) * PAPER * size, long = it.y - (230 - it.r[1]) * PAPER * size * (1 - it.squash * .3) - top(); cord.swing = Math.atan2(x - cord.x, long); cord.v = 0; cord.drop = Math.hypot(x - cord.x, long) - round(); }
    if (curtain.falling) {
      curtain.v += 5.6 * dt; curtain.at = Math.min(1, curtain.at + curtain.v * dt);
      cord.drop = Math.min(cord.drop, Math.max(0, floor - 30 - top()));
      if (curtain.at === 1) { const done = curtain.falling; curtain.falling = null; done(); }
    }
    ring();
    if (curtain.lift || curtain.want) { curtain.lift = ease(curtain.lift, curtain.want ?? 0, curtain.want ? 11 : 20, dt); if (curtain.lift < .4 && !curtain.want) curtain.lift = 0; }
  }
  const jump = (x1, y1, high, ms, soft) => new Promise(done => { if (still) { it.x = x1; it.y = y1; return done(); } it.sv -= 6; sound.pip(high); it.jump = { x0: it.x, y0: it.y, x1, y1, high, ms, t: 0, soft, done: () => { if (!gone) done(); } }; });
  const walk = (to, fast = size * 2.6) => new Promise(done => { if (still) { it.x = to; return done(); } it.tx = Math.sign(to - it.x) * .9; it.ty = 0; it.walk = { to, fast, done: () => { if (!gone) done(); } }; });
  async function stamp(times) { for (let i = 0; i < times; i++) { it.wantLift = 1; await wait(150); it.wantLift = 0; await wait(85); sound.step(1); it.sv += 2.5; api.jolt(.06); await wait(110); } }

  /* What it says. Big words shake the room, small ones do not. */
  let said = null;
  function place() {
    if (!said || !says.textContent) return;
    const { deep, large } = said, w = says.offsetWidth, h = says.offsetHeight;
    says.style.left = clamp(deep ? hole.x + hole.size / 2 : it.x, w / 2 + 10, W - w / 2 - 10) + 'px';
    says.style.top = (deep ? Math.max(6, hole.y - h - (large ? h * .26 + 6 : 60)) : it.y - size * it.k * 1.56 - 46) + 'px';
  }
  async function shout(words, { deep = true, power = 0, hold = 500, large = false } = {}) {
    says.className = `cl-shout ${deep ? 'cl-deep' : 'cl-small'}${large ? ' cl-large' : ''}`; says.textContent = words;
said = { deep, large }; place(); if (deep) { corner.rage = power; corner.bob = power; }
    if (!still) says.animate(deep ? [0, 7, -6, 5, -3, 2, 0].map((x, i) => ({ transform: `translate(-50%, ${x * .6 * (1 + power)}px) rotate(${-2 + x * .18 * (1 + power)}deg) scale(${i ? 1 + .05 * power : .5})` })) : [{ transform: 'translate(-50%, 6px) scale(.6)' }, { transform: 'translate(-50%, 0) scale(1)' }], { duration: deep ? 420 : 160 });
    if (power) { api.jolt(power); api.clear(power); }
    const spoken = LINES[words] ? await api.voice(LINES[words]) : 0; if (gone) return;
    await wait(Math.max(spoken * 1000, 500 + words.length * 46) + hold);
  }
  const quiet = () => { says.textContent = ''; };

  async function act() {
    measure(); corner.on = true; go();
    sound.creak(); await wait(1500);
    await shout('HEY!', { power: .8, hold: 250, large: true });
    await shout('HOW’D YOU GET IN HERE?', { power: .35, hold: 300 });
    await shout('GET OUT!', { power: 1, large: true, hold: 200 });
    // It waits for you to go.
    quiet(); sound.breath(); await wait(2500);
    await shout('...', { hold: 1100 }); quiet(); await wait(350);
    await shout('FINE.', { power: .5, hold: 400, large: true });
    await shout('I’LL KICK YOU OUT MYSELF!', { power: 1, hold: 250 });
    quiet(); await wait(700);
    // Here it comes.
    for (let i = 0; i < 5; i++) { api.clear(.5); sound.stomp(.35 + i * .12); api.jolt(.25 + i * .16); corner.bob = .6 + i * .2; await wait(560 - i * 25); }
    await wait(1100);
    for (let i = 0; i < 9 && api.clear(.5 + i * .25); i++) { sound.stomp(.5); corner.bob = 1; await wait(300); } // Nothing may stand in its way.
    const sill = hole.y + hole.size, mx = hole.x + hole.size / 2, [edge, ground] = inside(.66, .95), small = Math.min(1, hole.size * .4 / size), s = size * small;
    // One eye round the corner. Then back. Then all of it.
    Object.assign(it, { on: true, inside: true, x: edge + s * .75, y: ground, k: small, wantK: small, lid: 1, want: 1, tx: -.5, lx: -.5 });
    await walk(edge + s * .12, s * 1.6); it.tx = -.6; await wait(650); it.blink = 1; await wait(350); await walk(edge + s * .75, s * 3.4); await wait(400);
    await walk(edge - s * .72, s * 1.9); it.tx = 0; await wait(350); it.blink = 1; await wait(250);
    it.inside = false; it.wantK = 1; it.pose = 'up';
    await jump(mx, sill, size * .6, 300); await wait(260);
    await jump(mx - size * 1.1, floor - 6, size * .9, 460, 13); it.pose = 'idle'; await wait(400);
    it.blink = 1; await wait(250); it.wantCross = 1; it.want = .86; it.pose = 'hips'; await wait(450); await stamp(2); it.pose = 'point'; await wait(160);
    await shout('out.', { deep: false, hold: 750 }); quiet(); it.pose = 'hips'; await wait(300);
    // The cord is a little way up. Too far.
    cord.on = true; const low = () => floor - 6, high = () => floor - 5 - crate.high;
    for (let i = 0; i <= 18; i++) { cord.drop = mix(0, hang(), (i / 18) ** .6); await wait(18); } cord.v = .2;
    it.wantCross = .5; it.pose = 'idle'; await wait(250); await walk(at()); it.tx = .6; it.ty = -1; await wait(420);
    it.pose = 'up'; await wait(320); await jump(at(), low(), size * .1, 210, 3); await wait(170); await jump(at(), low(), size * .14, 230, 3); await wait(400);
    it.tx = it.ty = 0; it.wantCross = 0; it.pose = 'idle'; it.sv += 2; await wait(600); it.blink = 1; await wait(320); // It hopes you did not see that.
    // Off it goes, and after a while it is back, with a box.
    it.beyond = true; await walk(left - size * .8, size * 4.4); await wait(450); sound.step(1.6); await wait(220); sound.step(2.2); await wait(480);
    crate.on = crate.held = true; it.pose = 'drag'; it.wantLean = .13; crate.x = it.x - size * .98;
    const goal = () => at() + size * .98, heaves = Math.max(4, Math.round((goal() - it.x) / (size * .85))), rest = heaves >> 1;
    for (let i = 0; i < heaves; i++) { it.wantLean = .2; await wait(90); sound.scrape(); await walk(it.x + (goal() - it.x) / (heaves - i), size * 3.3); it.wantLean = .06; it.tx = .5; await wait(i === rest ? 520 : 90); if (i === rest) { it.tx = 0; it.blink = 1; await wait(280); } }
    it.beyond = crate.held = false; it.wantLean = 0; it.pose = 'idle'; it.tx = 0; it.sv += 2.5; await wait(380);
    // Up.
    it.tx = -.7; it.ty = .5; await wait(300); it.wantLift = 1; await wait(330); it.wantLift = 0; await wait(200); it.pose = 'up'; crate.tilt = -.05;
    await jump(at(), high(), size * .24, 380, 5); crate.tilt = .06; it.pose = 'idle'; await wait(300); it.tx = .6; it.ty = -1; await wait(260);
    it.pose = 'reach'; await wait(340); it.grip = true; await wait(320);
    // One pull. Nothing. It looks at you. Another.
    it.pose = 'pull'; await wait(260); it.pose = 'reach'; await wait(500); it.tx = it.ty = 0; await wait(560); it.blink = 1; await wait(420); it.wantCross = 1; it.tx = .6; it.ty = -.6; await wait(250);
    it.pose = 'pull'; it.sv += 3; await wait(190); it.grip = false;
    blind.hidden = false; sound.zip();
    if (still) curtain.at = 1; else await new Promise(done => { curtain.falling = done; });
    cord.on = it.on = corner.on = false; api.jolt(.3); sound.stomp(.3); api.hide();
    await wait(900); await peek('and stay out.');
    acting = false; blind.disabled = false;
  }
  // Under the hem of the curtain: two eyes, and an opinion.
  async function peek(words, cross = 1) {
    curtain.want = size * 1.52; go(); api.run(); Object.assign(it, { on: true, x: at() + size * 1.05, y: floor - 4, lean: 0, wantLean: 0, pose: 'hips', l: [...ARM.hip], r: [...ARM.hip], turn: 0, k: 1, lid: 0, want: .85, cross, wantCross: cross, tx: 0, ty: 0 }); await wait(260);
    await shout(words, { deep: false, hold: 700 }); quiet(); it.blink = 1; await wait(260); curtain.want = 0; await wait(330); it.on = false; await wait(60);
  }
  const ANSWERS = ['no.', 'still no.', 'i can do this all day.', 'NO.', 'there is a button. down there.'];
  let pulls = 0, busy = false;
  blind.disabled = true;
  blind.addEventListener('click', async () => { if (busy || gone) return; busy = true; await peek(ANSWERS[Math.min(pulls++, ANSWERS.length - 1)]); if (pulls >= ANSWERS.length) pulls = 0; busy = false; });
  act();
  return {
    paintInside, get indoors() { return corner.on && (!it.on || it.inside); },
    get covers() { return curtain.at === 1 && !curtain.lift && !curtain.want; },
resize() {
      const was = { W, floor, size, hole, cord: cord.x }; measure();
      const k = size / was.size, near = x => Math.abs(x - was.cord) < was.size * 1.3, fx = x => (near(x) ? cord.x + (x - was.cord) * k : x * W / was.W), fy = y => floor - (was.floor - y) * k;
      const inX = x => hole.x + (x - was.hole.x) / was.hole.size * hole.size, inY = y => hole.y + (y - was.hole.y) / was.hole.size * hole.size, mx = it.inside ? inX : fx, my = it.inside ? inY : fy;
      it.x = mx(it.x); it.y = my(it.y); if (it.walk) it.walk.to = mx(it.walk.to); if (it.jump) { const j = it.jump; j.x0 = mx(j.x0); j.x1 = mx(j.x1); j.y0 = my(j.y0); j.y1 = my(j.y1); }
      crate.x = fx(crate.x); if (cord.on && !it.grip && !curtain.falling) cord.drop = hang();
      place(); go();
    },
    hold,
    stop() { gone = true; for (const w of waits) clearTimeout(w.id); cancelAnimationFrame(frame); canvas.remove(); says.remove(); blind.remove(); }
  };
}
