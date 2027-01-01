// Something lives behind the small door, and it wants you out. All there is to see is
// a corner, and the light from behind it. A very deep voice shouts from there, and very
// heavy footsteps come. Then someone very small walks round the corner, in a hood
// and headphones, with two eyes and nothing else, and pulls the curtain.
const TURN = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* Its voice: the computer's own, far too deep, and then not deep at all. */
function pick(deep) {
  const all = (window.speechSynthesis?.getVoices() ?? []).filter(v => /^en/i.test(v.lang) && v.localService), by = names => names.map(n => all.find(v => v.name.startsWith(n))).find(Boolean);
  return by(deep ? ['Daniel', 'Alex', 'Fred', 'Ralph', 'Microsoft David', 'Microsoft Mark', 'Arthur'] : ['Samantha', 'Karen', 'Microsoft Zira', 'Tessa', 'Moira']) ?? all[0];
}
function speak(words, deep) {
  return new Promise(done => {
    const engine = window.speechSynthesis, voice = pick(deep);
    if (!engine || !voice) return done(false);
    const line = new SpeechSynthesisUtterance(words); line.voice = voice; line.lang = voice.lang; line.pitch = deep ? 0 : 2; line.rate = deep ? .86 : 1.25; line.volume = deep ? 1 : .8;
    line.onend = () => done(true); line.onerror = () => done(false); setTimeout(() => done(true), 5000); engine.speak(line);
  });
}

export function visit(stage, api) {
  const { later, still, sound } = api;
  const canvas = document.createElement('canvas'), says = document.createElement('p'), blind = document.createElement('button');
  canvas.className = 'cl-guest'; says.className = 'cl-shout'; says.setAttribute('role', 'status');
  blind.className = 'cl-blind'; blind.type = 'button'; blind.hidden = true; blind.setAttribute('aria-label', 'Curtain. Pull it up'); blind.innerHTML = '<span class="cl-closed">CLOSED</span><i></i>';
  stage.append(canvas, blind, says);
  const c = canvas.getContext('2d');
  let gone = false, frame = 0, before = 0, W, H, D, hole, floor, size;
  // Behind the door: how hard the one round the corner is shouting, and the jolt of its steps.
  const corner = { on: false, rage: 0, bob: 0 };
  const it = { on: false, x: 0, y: 0, squash: 0, sv: 0, lid: 1, want: 1, blink: 0, tx: 0, ty: 0, lx: 0, ly: 0, cross: 0, wantCross: 0, turn: 0, jump: null, inside: false, k: 1, wantK: 1, hang: false, pose: 'idle', l: .25, r: .25, long: .3, lift: 0, wantLift: 0, walk: null, step: 0 };
  const cord = { on: false, drop: 0, x: 0, swing: 0, v: 0 }, curtain = { at: 0, v: 0, lift: 0 };
  const wait = ms => new Promise(done => later(ms, () => { if (!gone) done(); }));

  function measure() {
    W = stage.clientWidth; H = stage.clientHeight; D = Math.min(2, devicePixelRatio || 1); canvas.width = W * D; canvas.height = H * D;
    ({ hole, floor } = api.place()); size = clamp(Math.min(W, H) * .078, 34, 60); cord.x = W * (W < 700 ? .3 : .34);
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
  function eye(x, y, r, { lid, cross, tx, ty, side }) {
    if (lid < .04) { c.strokeStyle = '#0a1030'; c.lineWidth = Math.max(1.5, r * .16); c.lineCap = 'round'; c.beginPath(); c.moveTo(x - r * .75, y + r * .1); c.quadraticCurveTo(x, y + r * .32, x + r * .75, y + r * .1); c.stroke(); return; }
    c.save(); c.beginPath(); c.ellipse(x, y, r, r * 1.08, 0, 0, TURN); c.clip();
    c.fillStyle = '#fff'; c.fillRect(x - r, y - r * 1.1, r * 2, r * 2.2);
    const px = x + tx * r * .3, py = y + ty * r * .3, p = r * .7; c.fillStyle = '#0b1233'; c.beginPath(); c.arc(px, py, p, 0, TURN); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(px - p * .34, py - p * .4, p * .32, 0, TURN); c.arc(px + p * .38, py + p * .34, p * .14, 0, TURN); c.fill();
    // The lid comes down level when it blinks, and slopes to the middle when it is cross.
    const top = y - r * 1.1 + (1 - lid) * r * 2.3, slope = cross * r * .78; c.fillStyle = '#e3ebfe';
    c.beginPath(); c.moveTo(x - r * 1.2, y - r * 1.4); c.lineTo(x + r * 1.2, y - r * 1.4); c.lineTo(x + r * 1.2, top + (side < 0 ? slope : -slope * .1)); c.lineTo(x - r * 1.2, top + (side < 0 ? -slope * .1 : slope)); c.closePath(); c.fill();
    if (lid < .97 || cross > .1) { c.strokeStyle = '#1a2c70'; c.lineWidth = r * .26; c.beginPath(); c.moveTo(x - r * 1.2, top + (side < 0 ? -slope * .1 : slope)); c.lineTo(x + r * 1.2, top + (side < 0 ? slope : -slope * .1)); c.stroke(); }
    c.restore();
  }
  // A small toy of a person in a blue suit with the hood up, and headphones. An enormous
  // head, a round middle, short arms and legs. `it.y` is the ground under its feet.
  const POSE = { idle: [.28, .28, .3], hips: [.95, .95, .26], point: [.3, 1.62, .36], up: [2.42, 2.42, .84], hang: [3.29, 3.29, 1.03] };
  function limb(x0, y0, x1, y1, w, fill, edge) { c.lineCap = 'round'; c.strokeStyle = edge; c.lineWidth = w * 1.14; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.strokeStyle = fill; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function body() {
    const s = size * it.k, q = it.squash, stride = it.walk ? Math.sin(it.step) : 0;
    if (!it.hang && !it.inside) { const far = clamp((floor - 6 - it.y) / (s * 5), 0, 1); c.fillStyle = `rgba(2,5,20,${.55 * (1 - far)})`; c.beginPath(); c.ellipse(it.x, floor - 5, s * .42 * (1 - far * .5), s * .09, 0, 0, TURN); c.fill(); }
    c.save(); c.translate(it.x, it.y); c.rotate(it.turn + stride * .09); c.scale(1 + q * .3, 1 - q * .32);
    const blue = '#3d6df2', edge = '#1b3aa6', deep = '#2950cf', ball = (x, y, r, a, b, d) => { const f = c.createRadialGradient(x - r * .35, y - r * .45, r * .1, x, y, r * 1.08); f.addColorStop(0, a); f.addColorStop(.55, b); f.addColorStop(1, d); return f; };
    // Legs, with round feet.
    for (const d of [-1, 1]) { const up = Math.max(0, d * stride) * .1 + (d < 0 ? it.lift * .2 : 0), swing = it.hang ? Math.sin(before / 260 + d) * .05 : 0, fx = d * .13 * s + swing * s, fy = (-.05 - up) * s; limb(d * .11 * s, -.3 * s, fx, fy - .03 * s, .17 * s, deep, edge); c.fillStyle = ball(fx + d * .02 * s, fy, .12 * s, '#ffffff', '#dfe8fc', '#93a9dc'); c.beginPath(); c.ellipse(fx + d * .025 * s, fy, .125 * s, .08 * s, 0, 0, TURN); c.fill(); }
    const arms = front => { for (const d of [-1, 1]) {
      const a = (d < 0 ? it.l : it.r) + (it.walk ? d * stride * .5 : 0), raised = a > 2; if (front === raised) continue;
      const x0 = d * .2 * s, y0 = -.53 * s, x1 = x0 + Math.sin(a) * d * it.long * s, y1 = y0 + Math.cos(a) * it.long * s; limb(x0, y0, x1, y1, .14 * s, blue, edge);
      c.fillStyle = ball(x1, y1, .09 * s, '#ffffff', '#e3ebfd', '#9db1e0'); c.beginPath(); c.arc(x1, y1, .088 * s, 0, TURN); c.fill();
    } };
    arms(false);
    // Middle.
    c.fillStyle = ball(0, -.42 * s, .3 * s, '#86aaff', blue, edge); c.beginPath(); c.ellipse(0, -.4 * s, .27 * s, .26 * s, 0, 0, TURN); c.fill(); c.fillStyle = '#ffffff2e'; c.beginPath(); c.ellipse(0, -.36 * s, .15 * s, .16 * s, 0, 0, TURN); c.fill();
    arms(true);
    // The head, hood up.
    c.save(); c.translate(0, -1.02 * s + Math.max(0, q) * .05 * s); c.rotate(-stride * .05);
    c.fillStyle = ball(0, 0, .52 * s, '#8fb1ff', blue, edge); c.beginPath(); c.ellipse(0, 0, .52 * s, .45 * s, 0, 0, TURN); c.fill();
    c.fillStyle = ball(0, .05 * s, .4 * s, '#ffffff', '#e9effe', '#b9c9f0'); c.beginPath(); c.ellipse(0, .055 * s, .4 * s, .33 * s, 0, 0, TURN); c.fill(); c.strokeStyle = '#1b3aa655'; c.lineWidth = .02 * s; c.stroke();
    c.fillStyle = '#b3bcf8a0'; for (const d of [-1, 1]) { c.beginPath(); c.ellipse(d * .27 * s, .2 * s, .07 * s, .04 * s, 0, 0, TURN); c.fill(); }
    const lid = Math.min(it.lid, 1 - it.blink); for (const d of [-1, 1]) eye(d * .165 * s, .06 * s, .125 * s, { lid, cross: it.cross, tx: it.lx, ty: it.ly, side: d });
    // Headphones, rather large on it.
    c.lineCap = 'butt'; for (const [w, k] of [[.085, '#8da4dc'], [.062, '#f4f7ff']]) { c.strokeStyle = k; c.lineWidth = w * s; c.beginPath(); c.ellipse(0, -.01 * s, .535 * s, .475 * s, 0, Math.PI * 1.04, Math.PI * 1.96); c.stroke(); }
    for (const d of [-1, 1]) { c.fillStyle = ball(d * .53 * s, .03 * s, .16 * s, '#ffffff', '#e6edfd', '#8fa6de'); c.beginPath(); c.roundRect(d * .53 * s - .075 * s, -.11 * s, .15 * s, .29 * s, .075 * s); c.fill(); }
    c.restore(); c.restore();
  }
  function rope() {
    const top = curtain.at > 0 ? curtain.at * floor - 4 : -8, low = top + cord.drop, ex = cord.x + Math.sin(cord.swing) * cord.drop, ey = top + Math.cos(cord.swing) * cord.drop;
    for (const [w, s] of [[5, '#070d2a90'], [3, '#aab6d4'], [1, '#eef2fb']]) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.moveTo(cord.x, top); c.lineTo(ex, ey); c.stroke(); }
    c.lineWidth = 5; c.strokeStyle = '#dfe7f7'; c.beginPath(); c.arc(ex, ey + 10, 10, 0, TURN); c.stroke(); c.lineWidth = 1.5; c.strokeStyle = '#7f8cb0'; c.beginPath(); c.arc(ex, ey + 10, 7.6, 0, TURN); c.stroke();
    cord.ex = ex; cord.ey = ey + 20; return low;
  }
  function draw() {
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H);
    const hidden = it.on && it.inside;
    if (corner.on) { c.save(); c.beginPath(); c.rect(hole.x, hole.y, hole.size, hole.size); c.clip(); c.translate(0, corner.bob * 4); passage(before); if (hidden) body(); nearWall(); c.restore(); }
    if (cord.on) rope();
    if (it.on && !hidden) { if (it.hang) { it.x = cord.ex; it.y = cord.ey - 10 + size * 1.58; it.turn = -cord.swing * .8; } body(); }
  }
  const ease = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-dt * k));
  function tick(now) {
    frame = 0; if (gone) return;
    let left = before ? Math.min(.5, (now - before) / 1000) : 1 / 60; before = now;
    while (left > 0) { const dt = Math.min(.02, left); left -= dt; move(dt, now); }
    blind.style.transform = `translateY(${(curtain.at - 1) * floor - curtain.lift}px)`;
    draw(); frame = requestAnimationFrame(tick);
  }
  function move(dt, now) {
    corner.rage = Math.max(0, corner.rage - dt * 1.3); corner.bob = ease(corner.bob, 0, 9, dt); it.k = ease(it.k, it.wantK, 9, dt);
    const [l, r, long] = POSE[it.pose], quick = it.pose === 'hang' ? 40 : 15; it.l = ease(it.l, l, quick, dt); it.r = ease(it.r, r, quick, dt); it.long = ease(it.long, long, quick, dt); it.lift = ease(it.lift, it.wantLift, 26, dt);
    if (it.walk) { const go = it.walk, was = Math.floor(it.step / Math.PI); it.x += Math.sign(go.to - it.x) * Math.min(Math.abs(go.to - it.x), go.fast * dt); it.step += dt * 15; if (Math.floor(it.step / Math.PI) !== was) sound.pip(0); if (Math.abs(go.to - it.x) < .5) { it.walk = null; go.done(); } }
    it.lid = ease(it.lid, it.want, 20, dt); it.cross = ease(it.cross, it.wantCross, 12, dt); it.lx = ease(it.lx, it.tx, 14, dt); it.ly = ease(it.ly, it.ty, 14, dt); it.blink = Math.max(0, it.blink - dt * 7);
    it.sv += (-420 * it.squash - 17 * it.sv) * dt; it.squash = clamp(it.squash + it.sv * dt, -.45, .9);
    if (it.jump) { const j = it.jump; j.t += dt * 1000 / j.ms; const t = Math.min(1, j.t); it.x = mix(j.x0, j.x1, t); it.y = mix(j.y0, j.y1, t) - Math.sin(Math.PI * t) * j.high; it.turn = (j.x1 - j.x0) / 900 * Math.cos(Math.PI * t); if (t === 1) { it.jump = null; it.turn = 0; it.sv += j.soft ?? 7; j.done(); } }
    cord.v += (-26 * cord.swing - .9 * cord.v) * dt; cord.swing += cord.v * dt;
    if (curtain.lift || curtain.want) { curtain.lift = ease(curtain.lift, curtain.want ?? 0, curtain.want ? 11 : 20, dt); if (curtain.lift < .4 && !curtain.want) curtain.lift = 0; }
  }
  const jump = (x1, y1, high, ms, soft) => new Promise(done => { if (still) { it.x = x1; it.y = y1; return done(); } it.sv -= 6; sound.pip(high); it.jump = { x0: it.x, y0: it.y, x1, y1, high, ms, t: 0, soft, done: () => { if (!gone) done(); } }; });
  const walk = (to, fast = size * 2.6) => new Promise(done => { if (still) { it.x = to; return done(); } it.tx = Math.sign(to - it.x) * .9; it.ty = 0; it.walk = { to, fast, done: () => { if (!gone) done(); } }; });
  async function stamp(times) { for (let i = 0; i < times; i++) { it.wantLift = 1; await wait(110); it.wantLift = 0; await wait(70); sound.pip(0); it.sv += 2.5; await wait(70); } }

  /* What it says. Big words shake the room, small ones do not. */
  async function shout(words, { deep = true, power = 0, hold = 500, large = false } = {}) {
    says.className = `cl-shout ${deep ? 'cl-deep' : 'cl-small'}${large ? ' cl-large' : ''}`; says.textContent = words;
    if (deep) { says.style.left = clamp(hole.x + hole.size / 2, says.offsetWidth / 2 + 10, W - says.offsetWidth / 2 - 10) + 'px'; says.style.top = Math.max(6, hole.y - says.offsetHeight - (large ? 34 : 50)) + 'px'; corner.rage = Math.max(.3, power); corner.bob = power; } else { says.style.left = clamp(it.x, 90, W - 90) + 'px'; says.style.top = it.y - size * it.k * 1.56 - 46 + 'px'; }
    if (!still) says.animate(deep ? [0, 7, -6, 5, -3, 2, 0].map((x, i) => ({ transform: `translate(-50%, ${x * .6 * (1 + power)}px) rotate(${-2 + x * .18 * (1 + power)}deg) scale(${i ? 1 + .05 * power : .5})` })) : [{ transform: 'translate(-50%, 6px) scale(.6)' }, { transform: 'translate(-50%, 0) scale(1)' }], { duration: deep ? 420 : 160 });
    if (power) api.jolt(power);
    if (deep) sound.growl(words.length * 62, power); else sound.squeak();
    await Promise.all([speak(words.toLowerCase(), deep), wait(480 + words.length * 46)]);
    await wait(hold);
  }
  const quiet = () => { says.textContent = ''; };

  async function act() {
    measure(); corner.on = true; frame = requestAnimationFrame(tick);
    sound.creak(); await wait(1500);
    await shout('HEY!', { power: .8, hold: 250, large: true });
    await shout('HOW’D YOU GET IN HERE?', { power: .35, hold: 300 });
    await shout('GET OUT!', { power: 1, large: true, hold: 200 });
    // It waits for you to go.
    quiet(); sound.breath(); await wait(2500);
    await shout('OH. SO YOU’RE NOT GETTING OUT?', { power: .1, hold: 550 });
    await shout('FINE.', { power: .5, hold: 400, large: true });
    await shout('I’LL KICK YOU OUT MYSELF!', { power: 1, hold: 250 });
    quiet(); await wait(700);
    // Here it comes.
    for (let i = 0; i < 5; i++) { sound.stomp(.45 + i * .13); api.jolt(.25 + i * .16); corner.bob = .6 + i * .2; await wait(560 - i * 25); }
    await wait(1100);
    const sill = hole.y + hole.size, mx = hole.x + hole.size / 2, [edge, ground] = inside(.66, .95), small = Math.min(1, hole.size * .4 / size), s = size * small;
    // One eye round the corner. Then back. Then all of it.
    Object.assign(it, { on: true, inside: true, x: edge + s * .75, y: ground, k: small, wantK: small, lid: 1, want: 1, tx: -.5, lx: -.5 });
    await walk(edge + s * .12, s * 1.6); it.tx = -.6; await wait(650); it.blink = 1; await wait(350); await walk(edge + s * .75, s * 3.4); await wait(600);
    await walk(edge - s * .72, s * 1.9); it.tx = 0; await wait(700); it.blink = 1; await wait(450);
    it.inside = false; it.wantK = 1; it.pose = 'up';
    await jump(mx, sill, size * .6, 300); await wait(260);
    await jump(mx - size * 1.1, floor - 6, size * .9, 460, 13); it.pose = 'idle'; sound.squeak(); await wait(1000);
    it.blink = 1; await wait(420); it.wantCross = 1; it.want = .86; it.pose = 'hips'; await wait(450); await stamp(2); it.pose = 'point'; await wait(160);
    await shout('out.', { deep: false, hold: 750 }); quiet(); it.pose = 'hips'; await wait(300);
    // The cord is a long way up.
    cord.on = true; const reach = floor - size * 3.3 - 2; for (let i = 0; i <= 18; i++) { cord.drop = mix(0, reach, (i / 18) ** .6); await wait(18); } cord.v = .9;
    it.wantCross = .5; it.pose = 'idle'; await wait(200); await walk(cord.x); it.tx = 0; it.ty = -1; await wait(520);
    it.pose = 'up'; await wait(160); await jump(cord.x, floor - 6, size * .6, 330); await wait(360);
    await jump(cord.x, floor - 6, size * 1.25, 460); cord.v += .5; await wait(260); it.pose = 'idle';
    it.ty = 0; it.wantCross = 0; it.want = 1; await wait(750); it.blink = 1; await wait(260); it.tx = .9; it.ty = .3; await wait(620); // It hopes you did not see that.
    await walk(cord.x + size * 3); it.wantCross = 1; it.pose = 'hips'; it.want = .9; it.tx = -.9; it.ty = -.5; it.squash = .25; await wait(620);
    it.pose = 'idle'; await walk(cord.x + size * 1.3, size * 7); it.pose = 'up'; await jump(cord.x, floor - size * 1.72, size * .8, 360, 0);
    it.hang = true; it.pose = 'hang'; it.tx = it.ty = 0; cord.v = W < 700 ? -1 : -2; sound.pip(90); await wait(1150);
    it.wantCross = 0; it.want = 1; await wait(650); it.ty = 1; await wait(450); it.ty = 0; await wait(380); // Nothing happens.
    // Everything happens.
    blind.hidden = false; sound.zip();
    const from = performance.now(), ms = still ? 1 : 560;
    await new Promise(done => { const fall = () => { if (gone) return; const t = Math.min(1, (performance.now() - from) / ms); curtain.at = t * t; cord.drop = Math.min(reach, Math.max(0, floor - curtain.at * floor - size * 1.58 - 14)); if (t < 1) later(8, fall); else done(); }; fall(); });
    curtain.at = 1; cord.on = false; it.on = false; corner.on = false; api.jolt(.3); sound.stomp(.35); api.hide();
    await wait(900); await peek('and stay out.');
    blind.disabled = false; api.done();
  }
  // Under the hem of the curtain: two eyes, and an opinion.
  async function peek(words, cross = 1) {
    curtain.want = size * 1.2; Object.assign(it, { on: true, hang: false, x: cord.x, y: floor - 3, pose: 'up', l: 2.42, r: 2.42, long: .84, turn: 0, k: 1, lid: 0, want: .85, cross, wantCross: cross, tx: 0, ty: 0 }); await wait(260);
    await shout(words, { deep: false, hold: 700 }); quiet(); it.blink = 1; await wait(240); curtain.want = 0; await wait(120); it.on = false; sound.pip(0); await wait(160);
  }
  const ANSWERS = ['no.', 'still no.', 'i can do this all day.', 'NO.', 'there is a button. down there.'];
  let pulls = 0, busy = false;
  blind.disabled = true;
  blind.addEventListener('click', async () => { if (busy || gone) return; busy = true; await peek(ANSWERS[Math.min(pulls++, ANSWERS.length - 1)]); if (pulls >= ANSWERS.length) pulls = 0; busy = false; });
  act();
  return {
    get covers() { return curtain.at === 1 && !curtain.lift && !curtain.want; },
    resize() { const at = it.x / W; measure(); it.x = at * W; if (!it.hang && !it.jump) it.y = floor - 6; },
    hush() { window.speechSynthesis?.cancel(); },
    stop() { gone = true; cancelAnimationFrame(frame); window.speechSynthesis?.cancel(); canvas.remove(); says.remove(); blind.remove(); }
  };
}
