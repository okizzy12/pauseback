// A gantry crane, seen from above, lowers a magnet into the deep and hauls the
// page up in two loads. Then the magnet grabs the roll of tape by mistake, and the
// crane drags it all the way home, over everything that happened to need tape.
//
// Nothing here follows a timeline of positions: the beam and the trolley are driven
// with limited acceleration, and the magnet is a pendulum that hangs from them.

const TAU = Math.PI * 2, STEP = 1 / 120;
const DEEP = .3, CARRY = 1.1, HIGH = 1.16;
const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const out3 = t => 1 - (1 - t) ** 3;
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
// The same show every time.
function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function play(stage) {
  if (stage.reduced) return;
  const { section, layer, under, tape, signal } = stage;
  const random = dice(21), around = size => (random() - .5) * 2 * size;
  const view = stage.view;
  const dark = () => document.documentElement.dataset.theme === 'dark';
  // From a phone to a desk.
  const wide = clamp((stage.width - 375) / 725), size = (small, large) => mix(small, large, wide);
  const S = {
    beam: size(30, 46), trolley: size(50, 74), magnet: size(39, 60), roll: size(25, 37), rail: size(7, 10),
    edge: size(13, 24), carriageW: size(24, 38), carriageH: size(58, 88), reach: size(74, 150)
  };
  // The cable comes off a short arm on the trolley, so that the beam is never in
  // front of the magnet. Everything is steered by the tip of that arm.
  const ARM = S.beam / 2 + S.magnet * .96;
  const left = S.edge, right = stage.width - S.edge;
  // Everything deep down lies towards this point.
  const V = { x: view.left + view.width / 2, y: view.top + view.height / 2 };
  const sink = (x, y, s, to = V) => ({ x: to.x + (x - to.x) * s, y: to.y + (y - to.y) * s });
  // And the magnet goes down towards this one, always through the hole.
  const eye = { ...V };

  // ---- What it is drawn on ------------------------------------------------
  const spare = 110;
  const area = { left: 0, top: Math.max(0, view.top - spare), width: stage.width };
  area.height = Math.min(stage.height, view.bottom + spare) - area.top;
  const ratio = Math.min(2, devicePixelRatio || 1, Math.sqrt(4.6e6 / (area.width * area.height)));
  const sheet = (scale, place) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(area.width * scale);
    canvas.height = Math.ceil(area.height * scale);
    const pen = canvas.getContext('2d');
    if (place) {
      canvas.className = 'crane-sheet';
      Object.assign(canvas.style, { left: `${area.left}px`, top: `${area.top}px`, width: `${area.width}px`, height: `${area.height}px` });
      place.append(canvas);
    }
    const aim = () => pen.setTransform(scale, 0, 0, scale, -area.left * scale, -area.top * scale);
    aim();
    return {
      canvas, pen, aim,
      clear() { pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, canvas.width, canvas.height); aim(); },
      // Another sheet of the same area, whatever its scale.
      lay(other) { pen.drawImage(other.canvas, area.left, area.top, area.width, area.height); }
    };
  };
  const pit = sheet(1 / 6, under);
  const rails = [-1, 1].map(side => {
    const rail = document.createElement('div');
    rail.className = 'crane-rail';
    rail.style.setProperty('--crane-rail', `${S.rail}px`);
    rail.style.left = `${(side < 0 ? left : right) - S.rail / 2}px`;
    rail.style.transform = `translateX(${side * 90}px)`;
    layer.append(rail);
    return rail;
  });
  const shade = sheet(ratio, layer), top = sheet(ratio, layer);
  // The floor that is back in place, for shadows to fall on.
  const floor = sheet(ratio), floorSmall = sheet(1 / 6), soft = sheet(1 / 7);

  // ---- The parts, each drawn once. The light comes from the top left. ------
  const sprite = (w, h, draw) => {
    const canvas = document.createElement('canvas'), fine = ratio * 1.25;
    canvas.width = Math.ceil(w * fine);
    canvas.height = Math.ceil(h * fine);
    const pen = canvas.getContext('2d');
    pen.scale(fine, fine);
    pen.translate(w / 2, h / 2);
    draw(pen);
    return (on, x, y, scale = 1, angle = 0) => {
      on.save();
      on.translate(x, y);
      if (angle) on.rotate(angle);
      on.scale(scale, scale);
      on.drawImage(canvas, -w / 2, -h / 2, w, h);
      on.restore();
    };
  };
  const ramp = (pen, x0, y0, x1, y1, ...stops) => {
    const fade = pen.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([at, color]) => fade.addColorStop(at, color));
    return fade;
  };
  const glow = (pen, x, y, r0, r1, ...stops) => {
    const fade = pen.createRadialGradient(x, y, r0, x, y, r1);
    stops.forEach(([at, color]) => fade.addColorStop(at, color));
    return fade;
  };
  const box = (pen, x, y, w, h, r) => { pen.beginPath(); pen.roundRect(x - w / 2, y - h / 2, w, h, r); };
  const disc = (pen, x, y, r) => { pen.beginPath(); pen.arc(x, y, r, 0, TAU); };
  const withShadow = (pen, color, blur, x, y, draw) => {
    pen.save();
    Object.assign(pen, { shadowColor: color, shadowBlur: blur * ratio * 1.25, shadowOffsetX: x * ratio * 1.25, shadowOffsetY: y * ratio * 1.25 });
    draw();
    pen.restore();
  };

  const M = S.magnet;
  const drawMagnet = sprite(M * 2 + 12, M * 2 + 12, pen => {
    disc(pen, 0, 0, M);
    pen.fillStyle = ramp(pen, -M * .7, -M * .7, M * .7, M * .7, [0, '#ffffff'], [.5, '#eaf1ff'], [1, '#a9bde6']);
    pen.fill();
    pen.lineWidth = 1;
    pen.strokeStyle = '#5d72a866';
    pen.stroke();
    // The steel body, set into the rim.
    disc(pen, 0, 0, M * .865);
    pen.fillStyle = '#050e2b';
    pen.fill();
    disc(pen, .6, .9, M * .845);
    pen.fillStyle = ramp(pen, -M * .6, -M * .6, M * .6, M * .6, [0, '#33509f'], [.32, '#142a66'], [1, '#081540']);
    pen.fill();
    // Blue winding in the middle.
    disc(pen, 0, 0, M * .5);
    pen.fillStyle = '#04102f';
    pen.fill();
    disc(pen, 0, 0, M * .465);
    pen.fillStyle = ramp(pen, -M * .35, -M * .35, M * .35, M * .35, [0, '#5fa6ff'], [.45, '#1664ff'], [1, '#0637cf']);
    pen.fill();
  });
  // Three arms carry it. They show how it turns on its cable.
  const drawYoke = sprite(M * 2, M * 2, pen => {
    const arms = (w, color) => {
      pen.beginPath();
      for (let i = 0; i < 3; i++) { pen.moveTo(0, 0); pen.lineTo(Math.cos(i / 3 * TAU - .5) * M * .84, Math.sin(i / 3 * TAU - .5) * M * .84); }
      Object.assign(pen, { lineWidth: w, lineCap: 'round', lineJoin: 'round', strokeStyle: color });
      pen.stroke();
    };
    withShadow(pen, '#01061ab3', 4, 1.5, 3, () => arms(M * .17, '#7685a6'));
    arms(M * .17, '#6f7ea0');
    arms(M * .115, '#cfd8e9');
    pen.translate(-.7, -.9);
    arms(M * .035, '#ffffff');
    pen.translate(.7, .9);
    for (let i = 0; i < 3; i++) {
      const x = Math.cos(i / 3 * TAU - .5) * M * .84, y = Math.sin(i / 3 * TAU - .5) * M * .84;
      disc(pen, x, y, M * .1);
      pen.fillStyle = ramp(pen, x - 4, y - 4, x + 4, y + 4, [0, '#f5f8ff'], [1, '#8796b6']);
      pen.fill();
    }
    box(pen, 0, 0, M * .36, M * .36, M * .11);
    pen.fillStyle = ramp(pen, -M * .18, -M * .18, M * .18, M * .18, [0, '#ffffff'], [1, '#93a2c2']);
    pen.fill();
  });

  const T = S.trolley;
  const drawTrolley = sprite(T * 1.7, T * 1.7, pen => {
    withShadow(pen, '#03104f80', 9, 4, 7, () => { box(pen, 0, 0, T, T, T * .26); pen.fillStyle = '#0637cf'; pen.fill(); });
    // Rollers that grip the beam.
    for (const x of [-.27, .27]) for (const y of [-.52, .52]) {
      box(pen, x * T, y * T, T * .24, T * .15, T * .06);
      pen.fillStyle = ramp(pen, x * T - T * .12, 0, x * T + T * .12, 0, [0, '#07122f'], [.4, '#3b4f86'], [1, '#050d26']);
      pen.fill();
    }
    box(pen, 0, 0, T, T, T * .26);
    pen.fillStyle = '#052a9f';
    pen.fill();
    box(pen, -.4, -1.4, T - 1, T - 3, T * .25);
    pen.fillStyle = ramp(pen, -T * .4, -T * .5, T * .35, T * .5, [0, '#57a4ff'], [.3, '#1f72ff'], [1, '#0843ee']);
    pen.fill();
    box(pen, -.4, -1.4, T - 5, T - 7, T * .22);
    pen.lineWidth = 1.5;
    pen.strokeStyle = ramp(pen, 0, -T / 2, 0, T * .3, [0, '#ffffffc4'], [.5, '#ffffff1f'], [1, '#ffffff00']);
    pen.stroke();
    // The well the drum turns in.
    disc(pen, 0, -.5, T * .345);
    pen.fillStyle = ramp(pen, 0, -T * .35, 0, T * .35, [0, '#031d74'], [1, '#0c46d8']);
    pen.fill();
  });
  const drawArm = sprite(T, ARM * 2 + T, pen => {
    const w = T * .36, tip = T * .2;
    withShadow(pen, '#03104f73', 7, 4, 7, () => { box(pen, 0, ARM / 2, w, ARM + tip, w * .4); pen.fillStyle = '#7f90b6'; pen.fill(); });
    box(pen, 0, ARM / 2, w, ARM + tip, w * .4);
    pen.fillStyle = '#2b3f78';
    pen.fill();
    box(pen, -.5, ARM / 2 - 1.2, w - 1.4, ARM + tip - 2, w * .38);
    pen.fillStyle = ramp(pen, -w / 2, 0, w / 2, 0, [0, '#dfe8f9'], [.25, '#ffffff'], [.6, '#eaf0fc'], [1, '#a9bbdf']);
    pen.fill();
    // The wheel the cable runs over, seen on its edge.
    box(pen, 0, ARM, w * .5, T * .3, w * .14);
    pen.fillStyle = ramp(pen, 0, ARM - T * .15, 0, ARM + T * .15, [0, '#0b1b3f'], [.45, '#5f76b4'], [1, '#07122f']);
    pen.fill();
  });
  const D = T * .3;
  const drawDrum = sprite(D * 2 + 10, D * 2 + 10, pen => {
    withShadow(pen, '#010a3a99', 4, 1.5, 2.5, () => { disc(pen, 0, 0, D); pen.fillStyle = '#c4d2ef'; pen.fill(); });
    disc(pen, 0, 0, D);
    pen.fillStyle = ramp(pen, -D * .7, -D * .7, D * .7, D * .7, [0, '#ffffff'], [.55, '#eef4ff'], [1, '#b4c6ea']);
    pen.fill();
  });
  const drawSlots = sprite(D * 2, D * 2, pen => {
    for (let i = 0; i < 5; i++) {
      pen.save();
      pen.rotate(i / 5 * TAU);
      box(pen, 0, -D * .58, D * .24, D * .42, D * .12);
      pen.fillStyle = '#8a9cc4';
      pen.fill();
      box(pen, .4, -D * .55, D * .2, D * .38, D * .1);
      pen.fillStyle = '#44588c';
      pen.fill();
      pen.restore();
    }
    disc(pen, 0, 0, D * .17);
    pen.fillStyle = '#0a45f5';
    pen.fill();
  });

  const CW = S.carriageW, CH = S.carriageH;
  const drawCarriage = sprite(CW + 30, CH + 34, pen => {
    withShadow(pen, '#020a3080', 7, 4, 7, () => { box(pen, 0, 0, CW, CH, CW * .36); pen.fillStyle = '#0637cf'; pen.fill(); });
    for (const y of [-1, 1]) {
      box(pen, 0, y * CH * .47, CW * .46, CH * .2, CW * .14);
      pen.fillStyle = ramp(pen, -CW * .23, 0, CW * .23, 0, [0, '#050d26'], [.35, '#42568e'], [1, '#050d26']);
      pen.fill();
    }
    box(pen, 0, 0, CW, CH * .9, CW * .36);
    pen.fillStyle = '#052a9f';
    pen.fill();
    box(pen, -.3, -1.2, CW - 1, CH * .9 - 3, CW * .35);
    pen.fillStyle = ramp(pen, -CW * .5, 0, CW * .5, 0, [0, '#3f92ff'], [.4, '#1663ff'], [1, '#0a3fe0']);
    pen.fill();
    box(pen, -CW * .24, 0, CW * .09, CH * .62, CW * .05);
    pen.fillStyle = '#ffffff73';
    pen.fill();
  });

  const R = S.roll, cradle = { x: left + size(34, 56), y: ARM };
  // A round dish on an arm from the left carriage.
  const drawCradle = sprite(R * 6, R * 6, pen => {
    const arm = () => { pen.beginPath(); pen.moveTo(left - cradle.x, -cradle.y * .45); pen.lineTo(0, 0); };
    for (const [w, color] of [[R * .56, '#7485ab'], [R * .46, '#d3deF2'], [R * .1, '#ffffff']]) { arm(); Object.assign(pen, { lineWidth: w, strokeStyle: color, lineCap: 'round' }); pen.stroke(); }
    // Open towards the middle, where the roll goes in. And out.
    const grip = (r, w, color) => { pen.beginPath(); pen.arc(0, 0, r, .62, TAU - .62); Object.assign(pen, { lineWidth: w, strokeStyle: color, lineCap: 'round' }); pen.stroke(); };
    disc(pen, 0, 0, R * 1.06);
    pen.fillStyle = ramp(pen, -R, -R, R, R, [0, '#8697bd'], [1, '#c6d2ea']);
    pen.fill();
    withShadow(pen, '#020a3073', 6, 3, 5, () => grip(R * 1.16, R * .24, '#8ea0c6'));
    grip(R * 1.16, R * .24, '#7d8eb4');
    grip(R * 1.15, R * .19, ramp(pen, -R, -R, R, R, [0, '#ffffff'], [.6, '#e6edfa'], [1, '#a9badc']));
  });
  const tapeColor = dark() ? ['#e6ecf8', '#d2dbec', '#a9b6d2'] : ['#dfe6f4', '#c6d0e4', '#98a6c6'];
  const drawRoll = sprite(R * 2 + 14, R * 2 + 14, pen => {
    const ring = (r, hole) => { pen.beginPath(); pen.arc(0, 0, r, 0, TAU); pen.arc(0, 0, hole, 0, TAU, true); };
    withShadow(pen, '#020a3066', 4, 1.5, 3, () => { ring(R, R * .45); pen.fillStyle = tapeColor[2]; pen.fill(); });
    ring(R, R * .45);
    pen.fillStyle = ramp(pen, -R * .7, -R * .7, R * .7, R * .7, [0, tapeColor[0]], [.5, tapeColor[1]], [1, tapeColor[2]]);
    pen.fill();
    // The windings.
    pen.lineWidth = .7;
    for (let r = R * .64; r < R - 1; r += R * .085) { disc(pen, 0, 0, r); pen.strokeStyle = '#6376a038'; pen.stroke(); }
    disc(pen, 0, 0, R - .5);
    pen.lineWidth = 1;
    pen.strokeStyle = '#5b6c9680';
    pen.stroke();
    // Its steel core: this is what the magnet likes.
    ring(R * .58, R * .4);
    pen.fillStyle = ramp(pen, -R * .5, -R * .5, R * .5, R * .5, [0, '#f2f5fa'], [.3, '#8d99ae'], [.55, '#c9d1de'], [1, '#56627b']);
    pen.fill();
    pen.lineWidth = 1;
    pen.strokeStyle = '#3c4862a6';
    pen.stroke();
  });
  // The loose end of the tape, so that the roll can be seen turning.
  const drawFlap = sprite(R * 2.9, R * 2.9, pen => {
    pen.beginPath();
    pen.moveTo(0, -R + .5);
    pen.quadraticCurveTo(R * .62, -R * 1.04, R * .98, -R * .84);
    pen.lineTo(R * .9, -R * .64);
    pen.quadraticCurveTo(R * .5, -R * .86, 0, -R + 3.5);
    pen.closePath();
    pen.fillStyle = tapeColor[0];
    pen.strokeStyle = '#5b6c9699';
    pen.lineWidth = .9;
    pen.fill();
    pen.stroke();
    // A pen mark across the windings.
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(0, -R * .93);
    pen.lineTo(0, -R * .68);
    pen.lineWidth = R * .075;
    pen.strokeStyle = '#0a45f5b3';
    pen.stroke();
  });
  // Only the shadow of something: the thing itself is drawn out of the picture.
  const shadowOf = (x0, y0, w, h, draw) => {
    const pad = 60, blurry = document.createElement('canvas');
    blurry.width = Math.ceil((w + 2 * pad) / 2);
    blurry.height = Math.ceil((h + 2 * pad) / 2);
    const pen = blurry.getContext('2d');
    Object.assign(pen, { shadowColor: '#020a30', shadowBlur: size(13, 20), shadowOffsetX: 9000 });
    pen.scale(.5, .5);
    pen.translate(pad - 18000 - x0, pad - y0);
    draw(pen);
    return (on, x, y, strong) => { on.globalAlpha = strong; on.drawImage(blurry, x + x0 - pad, y + y0 - pad, w + 2 * pad, h + 2 * pad); on.globalAlpha = 1; };
  };
  const beamShadow = shadowOf(0, -S.beam / 2, right - left, S.beam, pen => { pen.beginPath(); pen.roundRect(0, -S.beam / 2, right - left, S.beam, S.beam / 2); pen.fill(); });
  const trolleyShadow = shadowOf(-T / 2, -T / 2, T, T + ARM, pen => {
    pen.beginPath();
    pen.roundRect(-T / 2, S.beam / 2, T, Math.max(1, T / 2 - S.beam / 2), T * .1);
    pen.roundRect(-T / 2, -T / 2, T, Math.max(1, T / 2 - S.beam / 2), T * .1);
    pen.roundRect(-T * .18, T / 2, T * .36, ARM - T * .38, T * .14);
    pen.fill();
  });

  // ---- The moving parts ----------------------------------------------------
  let now = 0;
  const beam = { at: area.top - 130, v: 0, a: 0, goal: 0, k: 62, c: 13.5, a0: 9000, v0: 2600, bow: 0, bowV: 0 };
  const trolley = { at: mix(left, right, .84), v: 0, a: 0, goal: 0, k: 74, c: 9.6, a0: 9000, v0: 2400 };
  const swing = { x: 0, y: 0, vx: 0, vy: 0, damp: .13 };
  const magnet = { s: CARRY, hop: 0, hopV: 0, turn: .25, turnV: 0, on: false, hum: 0, x: 0, y: 0, drum: 0, free: true };
  const load = { weight: 0 };
  const roll = { state: 'parked', free: false, x: 0, y: 0, s: 1, r: 1, angle: -.7, arm: 0, armV: 0, jitter: 0 };
  const reachOut = S.magnet * .98;
  let railsOut = 1, pitDark = 0;
  // The lights in the room go down while the crane is at work.
  section.querySelector('.stage')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 480, easing: 'ease-in-out', fill: 'forwards' });
  const limits = { x: [left + CW * .5 + T * .55, right - CW * .5 - T * .55], y: [view.top + ARM + S.beam * .6, view.bottom - size(40, 60)] };
  const aim = (x, y) => { trolley.goal = clamp(x, ...limits.x); beam.goal = clamp(y, ...limits.y); };
  const tune = (part, k, c, v0 = 2600) => Object.assign(part, { k, c, v0 });
  function drive(part) {
    const before = part.v;
    part.v = clamp(part.v + clamp(part.k * (part.goal - part.at) - part.c * part.v, -part.a0, part.a0) * STEP, -part.v0, part.v0);
    part.a = (part.v - before) / STEP;
    part.at += part.v * STEP;
  }
  const height = () => magnet.s + magnet.hop;
  function physics() {
    drive(beam);
    drive(trolley);
    if (magnet.free) {
      // A longer cable swings more slowly.
      const pull = mix(4.6, 7.6, clamp((magnet.s - DEEP) / (1 - DEEP))), drag = 2 * swing.damp * pull;
      swing.vx += (-pull * pull * swing.x - drag * swing.vx - trolley.a) * STEP;
      swing.vy += (-pull * pull * swing.y - drag * swing.vy - beam.a) * STEP;
      swing.x += swing.vx * STEP;
      swing.y += swing.vy * STEP;
      const far = Math.hypot(swing.x, swing.y), most = size(95, 170);
      if (far > most) { swing.x *= most / far; swing.y *= most / far; swing.vx *= .97; swing.vy *= .97; }
    }
    magnet.hopV += (-420 * magnet.hop - 13 * magnet.hopV) * STEP;
    magnet.hop += magnet.hopV * STEP;
    magnet.turnV += (-7 * magnet.turn - 1.5 * magnet.turnV - trolley.a * .0005) * STEP;
    magnet.turn += magnet.turnV * STEP;
    magnet.hum += ((magnet.on ? 1 : 0) - magnet.hum) * STEP * (magnet.on ? 18 : 1.1);
    beam.bowV += (900 * (load.weight * size(3.4, 5.2) - beam.bow) - 11 * beam.bowV) * STEP;
    beam.bow += beam.bowV * STEP;
    if (magnet.free) {
      // Nearly straight up through the hole, and only then out to where the arm is.
      const up = clamp((magnet.s - DEEP) / (1 - DEEP)), at = sink(trolley.at + swing.x, beam.at + swing.y, mix(DEEP, 1, up * up), eye);
      magnet.x = at.x;
      magnet.y = at.y;
    }
  }

  // ---- The pieces ----------------------------------------------------------
  const shards = stage.pieces[0]?.element.parentElement;
  if (shards) shards.style.isolation = 'isolate';
  const trace = (points, x, y) => {
    const path = new Path2D();
    points.forEach((p, i) => (i ? path.lineTo(p[0] - x, p[1] - y) : path.moveTo(p[0] - x, p[1] - y)));
    path.closePath();
    return path;
  };
  const seat = piece => {
    piece.state = 'home';
    piece.rest();
    piece.element.style.zIndex = 1000;
    piece.edge?.remove();
    for (const { pen } of [floor, floorSmall]) {
      pen.fill(piece.path);
      pen.lineWidth = 1.5;
      pen.stroke(piece.path);
    }
  };
  // Fewer points, but never cutting off a corner.
  const coarse = points => points.filter((p, i) => i % 3 === 0 || [points.at(i - 1), points[(i + 1) % points.length]].some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) > 9));
  const pieces = stage.pieces.map(piece => ({
    ...piece, path: trace(piece.outline, 0, 0), local: trace(piece.outline, piece.x, piece.y), plain: trace(coarse(piece.outline), piece.x, piece.y),
    area: piece.box.width * piece.box.height
  }));
  for (const piece of pieces) {
    if (!piece.onScreen) { seat(piece); continue; }
    const s = DEEP * mix(.86, 1.02, random()), at = sink(piece.x + around(70), piece.y + around(60), .44);
    Object.assign(piece, { state: 'deep', deep: { ...at, s, turn: around(1.15), phase: random() * TAU }, cx: at.x, cy: at.y, s, squash: 1, turn: 0 });
    piece.element.style.zIndex = 1 + Math.floor(random() * 6);
    const { width, height, left: x, top: y } = piece.box;
    const edge = piece.edge = document.createElement('canvas');
    edge.className = 'crane-edge';
    edge.width = width;
    edge.height = height;
    const pen = edge.getContext('2d');
    pen.translate(-x, -y);
    pen.lineJoin = 'round';
    for (const [dx, dy, w, color] of dark() ? [[.6, .9, 5, '#5f86ff45'], [.5, .7, 2.6, '#9db8ffb3']] : [[-1.2, -1.8, 7, '#20356f2e'], [-.8, -1.2, 3.6, '#3c528e80']]) {
      pen.save();
      pen.translate(dx, dy);
      pen.lineWidth = w;
      pen.strokeStyle = color;
      pen.stroke(piece.path);
      pen.restore();
    }
    piece.element.append(edge);
  }
  const mine = pieces.filter(piece => piece.onScreen), resting = () => mine.filter(piece => piece.state === 'deep');
  let order = 0, stack = [];
  // Whether the magnet has come up through the hole, and is above the floor.
  const out = () => magnet.s > .66;
  let wasOut = true;

  function launch(piece, quick) {
    const dx = piece.cx - magnet.x, dy = piece.cy - magnet.y, far = Math.hypot(dx, dy) || 1;
    // It sticks where it comes from, more or less, and further out the fuller it gets.
    const way = Math.atan2(dy, dx) + around(.5), gone = S.reach * mix(.25, 1, Math.sqrt(stack.length / (mine.length * .6)));
    Object.assign(piece, {
      state: 'jump', from: { x: piece.cx, y: piece.cy, s: piece.s, turn: piece.turn }, start: now, shiver: quick ? .05 : .11, flight: quick ? .1 : .15,
      off: { x: Math.cos(way - magnet.turn) * gone, y: Math.sin(way - magnet.turn) * gone }, lean: piece.turn * .35 + around(.3), hit: { x: dx / far, y: dy / far }
    });
    piece.order = ++order;
    piece.element.style.zIndex = 400 - order;
    stack.push(piece);
  }
  // Where it hangs on the magnet.
  function held(piece) {
    const s = height(), c = Math.cos(magnet.turn), n = Math.sin(magnet.turn);
    return { x: magnet.x + (piece.off.x * c - piece.off.y * n) * s, y: magnet.y + (piece.off.x * n + piece.off.y * c) * s, s, turn: magnet.turn + piece.lean };
  }
  // The point that is furthest from any floor.
  function openest() {
    // Count what is still on its way down as floor.
    const plan = sheet(1 / 6), { canvas, pen } = plan;
    for (const piece of pieces) if (piece.state !== 'deep') pen.fill(piece.path);
    const { width: w, height: h } = canvas; const { data } = pen.getImageData(0, 0, w, h), solid = [], grid = 5;
    const inView = y => Math.abs(y * 6 + area.top - V.y) < view.height * size(.43, .24);
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (data[(y * w + x) * 4 + 3] > 120) solid.push([x, y]);
    let best = { ...V }, most = -1;
    for (let y = grid; y < h; y += grid) for (let x = grid; x < w; x += grid) {
      if (!inView(y)) continue;
      const py = y * 6 + area.top;
      // The ends of the rails and the edge of the screen count half.
      let room = Math.min(x + 3, w - x + 3, (py - view.top) / 6 + 12, (view.bottom - py) / 6 + 12);
      for (const [a, b] of solid) { const d = Math.hypot(a - x, b - y); if (d < room) { room = d; if (room <= most) break; } }
      if (room > most) { most = room; best = { x: x * 6, y: py }; }
    }
    return best;
  }
  let landed = 0;
  const puff = (piece, count, force) => stage.dust({ x: piece.x, y: piece.y, rx: piece.box.width * .42, ry: piece.box.height * .42 }, count, force);
  function hop(around) {
    const near = mine.filter(piece => piece.state === 'home' && piece !== around)
      .sort((a, b) => Math.hypot(a.x - around.x, a.y - around.y) - Math.hypot(b.x - around.x, b.y - around.y)).slice(0, 7);
    for (const piece of near) Object.assign(piece, { state: 'hop', start: now + Math.hypot(piece.x - around.x, piece.y - around.y) * .00012 });
  }
  function movePieces() {
    for (const piece of mine) {
      if (piece.state === 'home') continue;
      const t = now - (piece.start ?? 0);
      if (piece.state === 'deep') {
        const { x, y, s, turn, phase } = piece.deep, rise = out3(clamp(now / .75));
        piece.cx = x + Math.sin(now * .9 + phase) * 2.2;
        piece.cy = y + Math.cos(now * .7 + phase) * 2.2;
        piece.s = s * mix(.62, 1, rise);
        piece.turn = turn + Math.sin(now * .5 + phase) * .03;
        // The pull can be felt before it is strong enough.
        const near = magnet.on ? clamp(1 - Math.hypot(piece.cx - magnet.x, piece.cy - magnet.y) / (S.reach * 1.2)) * magnet.hum : 0;
        if (near) { piece.cx += around(1.3) * near; piece.cy += around(1.3) * near; piece.turn += around(.03) * near; }
      } else if (piece.state === 'jump') {
        const { from, shiver, flight } = piece;
        if (t < shiver) {
          const p = t / shiver;
          piece.cx = from.x + around(1.8) * p;
          piece.cy = from.y + around(1.8) * p;
          piece.squash = mix(1, .62, p * p);
          piece.turn = from.turn + around(.05) * p;
        } else {
          const p = clamp((t - shiver) / flight), e = p * p, to = held(piece);
          piece.cx = mix(from.x, to.x, e);
          piece.cy = mix(from.y, to.y, e);
          piece.s = mix(from.s, to.s, e) * (1 + .2 * Math.sin(p * Math.PI));
          piece.turn = from.turn + turnTo(from.turn, to.turn) * e;
          piece.squash = p < .5 ? mix(.62, .3, p * 2) : mix(.3, 1, (p * 2 - 1) ** 2);
          if (p === 1) {
            piece.state = 'held';
            piece.squash = 1;
            swing.vx -= piece.hit.x * 46;
            swing.vy -= piece.hit.y * 46;
            magnet.hopV -= .07;
            magnet.turnV += around(.22);
            load.weight = Math.min(1, load.weight + .2 / mine.length);
          }
        }
      } else if (piece.state === 'held') {
        const to = held(piece);
        piece.cx = to.x; piece.cy = to.y; piece.s = to.s; piece.turn = to.turn;
      } else if (piece.state === 'fall') {
        const { from, drop, slide, wait } = piece, p = clamp(t / drop), e = clamp((t - wait) / slide), go = piece.big ? e * e : out3(e);
        piece.s = t < 0 ? from.s : mix(from.s, 1, p * p);
        piece.cx = mix(from.x, piece.x, go);
        piece.cy = mix(from.y, piece.y, go);
        piece.turn = from.turn * (1 - go);
        if (p === 1 && !piece.down) {
          piece.down = true;
          if (!landed++) stage.shake(piece.heavy ? 5 : 4);
        }
        if (p === 1 && e === 1) {
          seat(piece);
          if (piece.big) {
            puff(piece, 34, 330);
            stage.shake(piece.final ? 9 : 7);
            if (piece.final) hop(piece);
          } else puff(piece, 4, 90);
          continue;
        }
      } else if (piece.state === 'hop') {
        const p = clamp(t / .2);
        piece.cx = piece.x;
        piece.cy = piece.y - 2.4 * Math.sin(p * Math.PI);
        piece.s = 1 + .008 * Math.sin(p * Math.PI);
        piece.turn = 0;
        if (p === 1) { piece.state = 'home'; piece.rest(); continue; }
      }
      piece.moved = true;
    }
  }
  function placePieces() {
    const seen = clamp(now / .5);
    if (out() !== wasOut) {
      wasOut = out();
      for (const piece of stack) piece.element.style.zIndex = (wasOut ? 2000 : 400) - piece.order;
    }
    for (const piece of mine) {
      if (piece.state === 'home' || !piece.moved) continue;
      piece.element.style.transform = `translate(${(piece.cx - piece.x).toFixed(2)}px, ${(piece.cy - piece.y).toFixed(2)}px) rotate(${piece.turn.toFixed(4)}rad) scale(${(piece.s * piece.squash).toFixed(4)}, ${piece.s.toFixed(4)})`;
      piece.element.style.opacity = seen === 1 ? '' : seen;
    }
  }
  const matrix = (piece, dx = 0, dy = 0) => {
    const c = Math.cos(piece.turn), n = Math.sin(piece.turn), w = piece.s * piece.squash, h = piece.s;
    return { a: c * w, b: n * w, c: -n * h, d: c * h, e: piece.cx + dx, f: piece.cy + dy };
  };
  function outlines(list, shape = 'local', dx = 0, dy = 0) {
    const all = new Path2D();
    for (const piece of list) all.addPath(piece[shape], matrix(piece, dx, dy));
    return all;
  }

  // ---- Steering -------------------------------------------------------------
  const hand = { x: 0, y: 0, at: -9, from: null, open: false, early: false };
  const steered = () => hand.open && now - hand.at < .9;
  const point = event => {
    const rect = section.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const inSkip = event => event.target.closest?.('.comeback-skip');
  section.style.touchAction = 'pan-y';
  section.addEventListener('pointermove', event => {
    const to = point(event);
    hand.from ??= to;
    // A mouse that only trembles is not steering.
    if (inSkip(event) || (hand.at < 0 && Math.hypot(to.x - hand.from.x, to.y - hand.from.y) < 8)) return;
    Object.assign(hand, to, { at: now });
  }, { signal, passive: true });
  section.addEventListener('pointerdown', event => { if (!inSkip(event)) Object.assign(hand, point(event), { at: now }); }, { signal, passive: true });
  section.addEventListener('click', event => { if (!inSkip(event) && stack.length) hand.early = true; }, { signal });
  // `reach`: how far from there it can be steered.
  function follow(x, y, reach = 9999) {
    if (steered()) {
      tune(trolley, 26, 8.4, 1700);
      tune(beam, 26, 9, 1500);
      aim(clamp(hand.x, x - reach, x + reach), clamp(hand.y, y - reach, y + reach));
      return true;
    }
    aim(x, y);
    return false;
  }

  // ---- The way home, over all the tape --------------------------------------
  const strips = tape.filter(({ x, y, onScreen }) => onScreen && x > 4 && x < stage.width - 4 && y > view.top + 6 && y < view.bottom - 4);
  const ends = ({ x, y, angle, long }, flip) => {
    const a = angle * Math.PI / 180 + (flip ? Math.PI : 0), c = Math.cos(a), n = Math.sin(a);
    return { ax: x - c * long / 2, ay: y - n * long / 2, bx: x + c * long / 2, by: y + n * long / 2, c, n };
  };
  // The shortest drive that crosses every strip from end to end and comes out at
  // the top, without turns that are too sharp.
  function route(x, y) {
    const n = strips.length, way = strips.flatMap(strip => [ends(strip, false), ends(strip, true)]);
    const bend = (c, s, dx, dy) => { const d = Math.hypot(dx, dy); return d < 1 ? 0 : Math.acos(clamp((c * dx + s * dy) / d, -1, 1)) * 48; };
    const hopTo = (px, py, c, s, to) => Math.hypot(to.ax - px, to.ay - py) + (c === null ? 0 : bend(c, s, to.ax - px, to.ay - py)) + bend(to.c, to.n, to.ax - px, to.ay - py);
    // costs[set * 2n + i]: the cheapest way to have done `set`, ending with i.
    const m = 2 * n, full = (1 << n) - 1, costs = new Float32Array((full + 1) * m).fill(Infinity), before = new Int8Array((full + 1) * m).fill(-1);
    const between = way.map(from => way.map(to => hopTo(from.bx, from.by, from.c, from.n, to)));
    way.forEach((to, i) => { costs[(1 << (i >> 1)) * m + i] = hopTo(x, y, null, 0, to); });
    for (let set = 1; set <= full; set++) for (let i = 0; i < m; i++) {
      const cost = costs[set * m + i];
      if (cost === Infinity) continue;
      for (let j = 0; j < m; j++) {
        if (set & (1 << (j >> 1))) continue;
        const at = (set | (1 << (j >> 1))) * m + j, sum = cost + between[i][j];
        if (sum < costs[at]) { costs[at] = sum; before[at] = i; }
      }
    }
    let best = 0, least = Infinity;
    way.forEach((to, i) => {
      const cost = costs[full * m + i] + (to.by - view.top) * .9;
      if (cost < least) { least = cost; best = i; }
    });
    const found = [];
    for (let set = full, i = best; i >= 0;) {
      found.unshift({ strip: strips[i >> 1], flip: i % 2 === 1, ...way[i] });
      const from = before[set * m + i];
      set ^= 1 << (i >> 1);
      i = from;
    }
    return found;
  }
  function layPath(x, y, stops) {
    const points = [{ x, y, q: 0 }];
    const go = (px, py) => {
      const last = points.at(-1), d = Math.hypot(px - last.x, py - last.y);
      if (d > .01) points.push({ x: px, y: py, q: last.q + d });
    };
    let c = null, s = 0;
    for (const stop of stops) {
      const { x: px, y: py } = points.at(-1), far = Math.hypot(stop.ax - px, stop.ay - py);
      if (c === null) { c = (stop.ax - px) / (far || 1); s = (stop.ay - py) / (far || 1); }
      const m = far * .85;
      for (let i = 1; i <= 24; i++) {
        const t = i / 24, h1 = t ** 3 - 2 * t * t + t, h2 = -2 * t ** 3 + 3 * t * t, h3 = t ** 3 - t * t;
        go(px * (1 - h2) + h1 * c * m + h2 * stop.ax + h3 * stop.c * m, py * (1 - h2) + h1 * s * m + h2 * stop.ay + h3 * stop.n * m);
      }
      stop.start = points.at(-1).q;
      go(stop.bx, stop.by);
      stop.end = points.at(-1).q;
      ({ c, n: s } = stop);
    }
    const total = points.at(-1).q;
    return {
      total,
      at(q) {
        // Past the end it goes straight on.
        if (q >= total) return { x: points.at(-1).x + c * (q - total), y: points.at(-1).y + s * (q - total) };
        let low = 0, high = points.length - 1;
        while (high - low > 1) { const middle = (low + high) >> 1; if (points[middle].q > q) high = middle; else low = middle; }
        const a = points[low], b = points[high], t = clamp((q - a.q) / (b.q - a.q || 1));
        return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
      }
    };
  }
  // The strip itself keeps its torn ends; a window around it opens lengthwise.
  function unroll(stop) {
    const { element, long, wide: across, angle } = stop.strip, hide = document.createElement('span');
    hide.className = 'crane-wipe';
    Object.assign(hide.style, { left: element.style.left, top: element.style.top, width: `${long}px`, height: `${across}px`, rotate: `${angle}deg` });
    hide.append(element.cloneNode(true));
    element.parentElement.append(hide);
    stop.hide = hide;
    stop.open = p => { hide.style.clipPath = stop.flip ? `inset(-3px -3px -3px ${(1 - p) * long}px)` : `inset(-3px ${(1 - p) * long}px -3px -3px)`; };
    stop.open(0);
  }
  function stickDown(stop) {
    stop.strip.show();
    stop.hide?.remove();
    stop.stuck = true;
  }

  // ---- The show ---------------------------------------------------------------
  function* during(seconds, each) {
    const start = now;
    for (;;) {
      const p = clamp((now - start) / seconds);
      each?.(p);
      if (p === 1) return;
      yield;
    }
  }
  const winch = (from, to) => p => { magnet.s = from * (to / from) ** p; };

  function* fetch(second, spot) {
    // Down it goes.
    hand.open = true;
    hand.early = false;
    // By the second time the hole is small, and the cable has to go through it.
    const reach = second ? size(50, 130) : 9999;
    const down = winch(magnet.s, DEEP);
    yield* during(second ? .34 : .5, p => { follow(spot.x, spot.y, reach); down(second ? smooth(p) : p * p * (2.2 - 1.2 * p)); });
    magnet.hopV -= .25;
    magnet.on = true;
    // The pieces under the magnet jump up to it, or the nearest ones if nobody steers.
    const first = now, limit = Math.min(1.6, (second ? 4.4 : 2.25) - now), all = resting().length, share = second ? all : Math.round(all * .6), span = second ? .25 : .4;
    let auto = 0, rest = 0;
    for (;;) {
      const left = resting().sort((a, b) => Math.hypot(a.cx - magnet.x, a.cy - magnet.y) - Math.hypot(b.cx - magnet.x, b.cy - magnet.y));
      if (!left.length || (!second && all - left.length >= share)) break;
      const gone = all - left.length, late = now - first > limit;
      if (follow(spot.x, spot.y, reach) && !late) {
        if (now > rest && Math.hypot(left[0].cx - magnet.x, left[0].cy - magnet.y) < S.magnet * DEEP + size(26, 44)) { launch(left[0]); rest = now + .03; }
      } else if (late && !second && gone >= all * .3) break;
      else {
        auto += STEP;
        // The later ones come faster.
        if (auto >= span * (gone / share) ** .66 || late) launch(left[0], gone > share * .4);
      }
      yield;
    }
    while (stack.some(piece => piece.state === 'jump')) { follow(spot.x, spot.y, reach); yield; }
    yield* during(second ? .03 : .09, () => follow(spot.x, spot.y, reach));
    // Up, slowly at first: it is heavy.
    const from = magnet.s, up = winch(from, HIGH), lift = second ? .5 : .8, heavy = clamp(stack.length / (mine.length * .6), .45, 1);
    swing.damp = second ? .07 : .12;
    tune(trolley, second ? 34 : 14, second ? 6.5 : 7);
    tune(beam, second ? 34 : 14, second ? 7.5 : 7);
    let p = 0;
    while (p < 1) {
      p = Math.min(1, p + STEP / lift * (hand.early ? 2 : 1));
      follow(spot.toX, spot.toY, magnet.s > .9 ? 9999 : reach);
      up(second ? p * p * (1.6 - .6 * p) : p * p * (1.8 - .8 * p));
      load.weight = Math.max(load.weight, heavy * smooth(clamp(p * 2.2)));
      if (hand.early && magnet.s > 1.03) break;
      yield;
    }
    release(second);
    swing.damp = .13;
    const high = magnet.s;
    yield* during(.2, p => { follow(spot.toX, spot.toY); magnet.s = mix(high, CARRY, smooth(p)); });
  }
  function release(second) {
    magnet.on = false;
    load.weight = 0;
    magnet.hopV += 1.5;
    landed = 0;
    const big = stack.reduce((a, b) => (b.area > a.area ? b : a));
    const list = stack.sort((a, b) => Math.hypot(a.x - a.cx, a.y - a.cy) - Math.hypot(b.x - b.cx, b.y - b.cy)).filter(piece => piece !== big);
    const span = second ? .16 : .2, final = !resting().length;
    list.push(big);
    list.forEach((piece, i) => {
      const last = piece === big, far = Math.hypot(piece.x - piece.cx, piece.y - piece.cy);
      Object.assign(piece, {
        state: 'fall', big: last, final: last && final, heavy: second, start: now + (last ? span + .2 : 0), from: { x: piece.cx, y: piece.cy, s: piece.s, turn: Math.atan2(Math.sin(piece.turn), Math.cos(piece.turn)) },
        drop: last ? .2 : .13 + .05 * random(), wait: last ? 0 : .07 + span * i / list.length, slide: last ? .2 : .2 + Math.min(.12, far * .0003)
      });
      piece.element.style.zIndex = 2500 + i;
    });
    stack = [];
  }

  let stops = [], popups = [];
  function* show() {
    // The rails slide in, and the beam rolls in on them.
    const one = { x: V.x - view.width * size(.1, .17), y: mix(view.top, view.bottom, .42) };
    Object.assign(one, { toX: V.x - view.width * .02, toY: mix(view.top, view.bottom, .46) });
    aim(one.x, one.y);
    beam.at = view.top - 130;
    yield* during(.66, p => { railsOut = 1 - out3(clamp(p * 2.2)); pitDark = smooth(p); });
    railsOut = 0;
    tune(trolley, 60, 14);
    yield* fetch(false, one);
    // The second one goes where the rest lies, and is in more of a hurry.
    const rest = resting();
    if (rest.length) {
      // Right over the widest part of the hole.
      const hole = openest();
      const two = { x: clamp(hole.x - size(16, 46), ...limits.x), y: clamp(hole.y - size(30, 62), ...limits.y) };
      Object.assign(two, { toX: mix(two.x, V.x, .35), toY: mix(two.y, V.y, .3) });
      const from = { ...eye };
      yield* during(.14, p => { aim(two.x, two.y); eye.x = mix(from.x, hole.x, p); eye.y = mix(from.y, hole.y, p); });
      tune(trolley, 70, 12);
      tune(beam, 70, 13);
      yield* fetch(true, two);
    }
    hand.open = false;
    while (mine.some(piece => piece.state !== 'home')) yield;
    // Not before the floor lies still: text that shows up while it shakes stays blurred.
    const shaking = () => section.getAnimations().some(({ playState }) => playState === 'running');
    for (const since = now; shaking() && now - since < .5;) yield;
    // Whole again. Almost.
    section.style.touchAction = '';
    for (const strip of tape) if (!strips.includes(strip)) strip.show();
    const origin = section.getBoundingClientRect();
    popups = [...section.querySelectorAll(':scope > .slab .shot')].map(element => {
      const rect = element.getBoundingClientRect();
      return { element, left: rect.left - origin.left, top: rect.top - origin.top, right: rect.right - origin.left, bottom: rect.bottom - origin.top, on: false };
    });
    stage.showFloor();
    if (!strips.length) { yield* leave(); return; }

    // Time to park on the left. The magnet has not quite gone off yet.
    yield* during(.08);
    tune(trolley, 90, 13.5, 2800);
    tune(beam, 40, 12);
    // It brakes early enough for the magnet to swing up to the roll, and not past it.
    const touch = S.magnet + R * 1.25;
    trolley.goal = cradle.x + touch + clamp((trolley.at - cradle.x - touch) * .35, 2, size(108, 186));
    beam.goal = clamp(beam.at, view.top + view.height * .3, view.top + view.height * size(.68, .5));
    const home = () => ({ x: cradle.x, y: beam.at });
    const gap = () => Math.hypot(magnet.x - home().x, magnet.y - home().y);
    // The closer it gets, the more the roll rattles. At the end of the swing it lets go.
    const wait = now, speed = () => swing.vx + trolley.v;
    for (let near = 0; near < .17 && now - wait < 1.3;) {
      magnet.hum = Math.max(magnet.hum, .8);
      roll.jitter = 3.2 * clamp(1 - (gap() - touch) / size(70, 120)) ** 1.5;
      if (magnet.x < cradle.x + touch && speed() < 0) swing.vx -= speed() * .2;
      if (now - wait > .2 && (gap() < touch + 30 || (speed() > -60 && Math.abs(trolley.at - trolley.goal) < 40 && (Math.abs(swing.vy + beam.v) < 130 || now - wait > .5)))) near += STEP;
      yield;
    }
    roll.jitter = 0;
    Object.assign(roll, { state: 'fly', ...home() });
    const from = { x: roll.x, y: roll.y }, side = Math.atan2(from.y - magnet.y, from.x - magnet.x);
    roll.arm = side;
    yield* during(.13, p => {
      const e = p * p;
      roll.x = mix(from.x, magnet.x + Math.cos(roll.arm) * reachOut, e);
      roll.y = mix(from.y, magnet.y + Math.sin(roll.arm) * reachOut, e);
      roll.s = 1 + .22 * Math.sin(p * Math.PI);
      roll.angle += 9 * STEP;
    });
    // Clack.
    roll.state = 'stuck';
    roll.s = 1;
    magnet.on = true;
    magnet.hopV -= 1.1;
    magnet.turnV += 3;
    swing.vx += size(240, 400);
    swing.vy -= 150;
    trolley.v += size(330, 520);
    trolley.goal += size(14, 26);
    roll.armV = 5;
    yield* during(.16);
    // It tries to shake it off. Twice.
    const still = trolley.goal, jerk = size(26, 46);
    tune(trolley, 520, 24, 2600);
    for (const way of [1, -1, 1, -1]) { trolley.goal = still + way * jerk; yield* during(.08); }
    trolley.goal = still;
    tune(trolley, 120, 17);
    yield* during(.08);
    yield* driveHome();
    yield* leave();
  }

  function* driveHome() {
    // Down to the floor, roll first.
    const high = magnet.s;
    yield* during(.12, p => { magnet.s = mix(high, 1, p * p); });
    magnet.hopV = -.35;
    stage.dust({ x: roll.x, y: roll.y, rx: R * .8, ry: R * .8 }, 8, 90);
    stops = route(roll.x, roll.y);
    const path = layPath(roll.x, roll.y, stops);
    magnet.free = false;
    roll.state = 'drag';
    roll.q = roll.v = 0;
    // After a lot of steering it is in more of a hurry.
    const hurry = clamp(2.1 / Math.max(.1, 8.8 - now), 1, 1.5), speed = Math.max(path.total * hurry, 420), began = now;
    let lead = 0, pace = 0, next = 0;
    tune(trolley, 260, 27, 4200);
    tune(beam, 220, 25, 4200);
    trolley.a0 = beam.a0 = 16000;
    while (next < stops.length) {
      const stop = stops[next], on = roll.q >= stop.start, far = lead - roll.q;
      // The crane keeps driving, whatever the roll does.
      pace = Math.min(speed, pace + 6500 * STEP);
      lead = Math.min(lead + pace * (far > size(95, 165) ? .25 : 1) * STEP, path.total + size(50, 90));
      const pull = 135 * hurry * Math.max(0, lead - roll.q - size(14, 24)) - roll.v * (on ? 10.5 : 6);
      roll.v = clamp(roll.v + pull * STEP, 0, 3400);
      let to = roll.q + roll.v * STEP;
      if (to >= stop.start && !stop.hide) {
        // The loose end catches.
        unroll(stop);
        roll.v *= .3;
        to = stop.start + .01;
        roll.armV += around(3);
      }
      if (stop.hide && to >= stop.end) {
        // It holds on, until the strip tears and everything lurches forward.
        to = stop.end;
        stop.taut ??= now;
        if (now - stop.taut < .025 || (far < size(34, 58) && now - stop.taut < .09)) roll.v = 0;
        else {
          next++;
          roll.v = speed * .55;
          roll.r *= .975;
          roll.armV += around(7);
          if (next < stops.length) stickDown(stop);
        }
      }
      if (stop.hide && !stop.stuck) stop.open(clamp((to - stop.start) / (stop.end - stop.start)));
      roll.angle += (to - roll.q) / (R * roll.r);
      roll.q = to;
      const before = { x: magnet.x, y: magnet.y };
      Object.assign(roll, path.at(roll.q));
      const ahead = path.at(lead);
      trolley.goal = clamp(ahead.x, ...limits.x);
      beam.goal = clamp(ahead.y, ...limits.y);
      // The roll trails behind the magnet.
      const back = Math.atan2(roll.y - beam.at, roll.x - trolley.at);
      if (Math.hypot(roll.y - beam.at, roll.x - trolley.at) > 12) roll.armV += (130 * turnTo(roll.arm, back) - 15 * roll.armV) * STEP;
      roll.arm += roll.armV * STEP;
      magnet.x = roll.x - Math.cos(roll.arm) * reachOut;
      magnet.y = roll.y - Math.sin(roll.arm) * reachOut;
      swing.vx = mix(swing.vx, (magnet.x - before.x) / STEP - trolley.v, .2);
      swing.vy = mix(swing.vy, (magnet.y - before.y) / STEP - beam.v, .2);
      for (const popup of popups) {
        const in_ = roll.x > popup.left - 4 && roll.x < popup.right + 4 && roll.y > popup.top - 4 && roll.y < popup.bottom + 4;
        if (in_ !== popup.on) {
          popup.on = in_;
          magnet.hopV += .35;
          const dx = clamp((roll.x - (popup.left + popup.right) / 2) / (popup.right - popup.left), -.5, .5), dy = clamp((roll.y - (popup.top + popup.bottom) / 2) / (popup.bottom - popup.top), -.5, .5);
          popup.element.animate([{ scale: '1', translate: '0 0' }, { scale: '.986', translate: `${dx * 3}px ${dy * 5}px`, offset: .3 }, { scale: '1.003', offset: .7 }, { scale: '1', translate: '0 0' }], { duration: 260, easing: 'ease-out' });
        }
      }
      if (now - began > 3.4) { for (const late of stops.slice(next)) stickDown(late); break; }
      yield;
    }
    // The beam brakes. The magnet does not.
    const last = stops.at(-1);
    roll.state = 'stuck';
    roll.armV = 0;
    magnet.free = true;
    swing.x = magnet.x - trolley.at;
    swing.y = magnet.y - beam.at;
    swing.damp = .09;
    swing.vx += last.c * size(260, 420);
    swing.vy += last.n * size(260, 420);
    trolley.a0 = beam.a0 = 9000;
    const ox = Math.cos(roll.arm) * reachOut * .5, oy = Math.sin(roll.arm) * reachOut * .5, lean = size(30, 46);
    tune(trolley, 150, 23);
    tune(beam, 150, 23);
    trolley.goal = clamp(last.strip.x - ox + last.c * lean, ...limits.x);
    beam.goal = Math.max(limits.y[0], last.strip.y - oy + last.n * lean);
    const along = () => swing.vx * last.c + swing.vy * last.n;
    if (!last.stuck) {
      // The end of the last strip did not stick.
      last.hide.style.transformOrigin = last.flip ? '100% 50%' : '0 50%';
      last.hide.animate([{ transform: 'none' }, { transform: 'rotate(-11deg) scale(1.08)' }, { transform: 'rotate(-7deg) scale(1.06)' }], { duration: 200, easing: 'ease-out', fill: 'forwards' });
      const since = now;
      let went = false;
      yield* during(.1, p => { magnet.s = mix(1, 1.09, smooth(p)); });
      while (now - since < .55) {
        if (along() > 20) went = true;
        if (went && along() < 0 && swing.x * last.c + swing.y * last.n < -lean * .55) break;
        yield;
      }
      // Pat.
      const at = magnet.s;
      yield* during(.06, p => { magnet.s = mix(at, .985, p); });
      for (const animation of last.hide.getAnimations()) animation.cancel();
      stickDown(last);
      last.strip.element.animate([{ scale: '1.05 .9' }, { scale: '.985 1.02' }, { scale: '1' }], { duration: 170, easing: 'ease-out' });
      stage.shake(3);
      stage.dust({ x: last.strip.x, y: last.strip.y, rx: 34, ry: 20 }, 6, 170);
      magnet.hopV += .6;
      yield* during(.16, p => { magnet.s = mix(.985, CARRY, smooth(p)); });
    }
  }
  function* leave() {
    // Off it goes, with everything trailing behind it.
    beam.goal = view.top - 1600;
    Object.assign(beam, { k: 4, c: 0, a0: 5200, v0: 2400 });
    const since = now;
    while ((Math.max(beam.at + R * 1.5, magnet.y + S.magnet + R * 2) > view.top - 30) && now - since < 1) yield;
    yield* during(.24, p => { railsOut = p * p; });
  }

  // ---- Drawing ---------------------------------------------------------------
  const night = dark() ? '#1c49dc' : '#0a27a8';
  const haze = s => .52 * clamp((1 - s) / (1 - DEEP));
  function drawPit() {
    const { pen } = pit;
    pit.clear();
    if (mine.every(piece => piece.state === 'home')) return;
    pen.globalAlpha = pitDark;
    pen.fillStyle = glow(pen, V.x, V.y, 0, Math.max(view.width, view.height) * .62, [0, '#04105cd9'], [.5, '#061a86a6'], [1, '#0a2bc026']);
    pen.fillRect(area.left, area.top, area.width, area.height);
    pen.globalAlpha = 1;
    // What the floor above keeps the light from.
    pen.save();
    pen.globalAlpha = .5;
    pen.translate(V.x + size(8, 14), V.y + size(14, 24));
    pen.scale(.9, .9);
    pen.translate(-V.x, -V.y);
    pit.lay(floorSmall);
    pen.restore();
    const at = sink(trolley.at + swing.x, beam.at + swing.y, .2, eye), r = (stack.length ? S.reach * 1.5 : S.magnet) * .3;
    pen.fillStyle = glow(pen, at.x + 9, at.y + 15, 0, r * 1.5, [0, '#010833b3'], [.5, '#01083366'], [1, '#01083300']);
    pen.globalAlpha = pitDark;
    pen.fillRect(at.x - 200, at.y - 200, 420, 430);
    pen.globalAlpha = 1;
  }
  const discShadow = (pen, x, y, r, high, strong) => {
    const blur = 5 + high * 130, cx = x + 3 + high * 95, cy = y + 5 + high * 165;
    pen.fillStyle = glow(pen, cx, cy, Math.max(0, r - blur), r + blur, [0, `rgb(2 10 48 / ${strong})`], [.5, `rgb(2 10 48 / ${strong * .5})`], [1, 'rgb(2 10 48 / 0)']);
    pen.fillRect(cx - r - blur, cy - r - blur, 2 * (r + blur), 2 * (r + blur));
  };
  function drawShade(airborne, above) {
    const { pen } = shade, strong = dark() ? .46 : .3, s = height();
    shade.clear();
    if (airborne.length) {
      // Soft because it is drawn small.
      soft.clear();
      soft.pen.fillStyle = '#020a30';
      const lifted = airborne.filter(piece => piece.s > .97);
      if (lifted.length) {
        const all = new Path2D();
        for (const piece of lifted) { const high = clamp(piece.s - 1, 0, .3); all.addPath(piece.plain, matrix(piece, 4 + high * 95, 6 + high * 165)); }
        soft.pen.fill(all);
        pen.globalAlpha = strong * .85;
        shade.lay(soft);
        pen.globalAlpha = 1;
      }
    }
    if (s > .97) discShadow(pen, magnet.x, magnet.y, S.magnet, clamp(s - 1, 0, .3), strong * 1.05);
    if (s > .97 && roll.state !== 'parked') discShadow(pen, roll.x, roll.y, R * roll.r, clamp(s - 1, 0, .3), strong);
    const park = { x: cradle.x + 15, y: beam.at + 26 };
    discShadow(pen, park.x, park.y, R * 1.2, .06, strong * .8);
    beamShadow(pen, left + 16, beam.at - ARM + size(24, 34), strong);
    trolleyShadow(pen, trolley.at + 16, beam.at - ARM + size(24, 34), strong);
    if (mine.some(piece => piece.state !== 'home' && piece.state !== 'hop')) {
      pen.globalCompositeOperation = 'destination-in';
      shade.lay(floor);
      pen.globalCompositeOperation = 'source-over';
    }
    if (above) {
      pen.globalCompositeOperation = 'destination-out';
      pen.fillStyle = '#000';
      pen.fill(above);
      pen.globalCompositeOperation = 'source-over';
      pen.save();
      pen.clip(above);
      discShadow(pen, magnet.x, magnet.y, S.magnet * Math.min(1, s), .02, .5);
      if (s > .7) beamShadow(pen, left + 12, beam.at - ARM + size(15, 21), .34 * clamp((s - .7) / .3));
      pen.restore();
    }
  }
  function drawBeam(pen) {
    const y = beam.at - ARM, h = S.beam, x0 = left + h * .5, x1 = right - h * .5, mid = clamp(trolley.at, x0 + 20, x1 - 20);
    const line = (dy, w, color, inset = 0) => {
      pen.beginPath();
      pen.moveTo(x0 + inset, y + dy);
      pen.quadraticCurveTo(mid, y + dy + beam.bow * 2, x1 - inset, y + dy);
      pen.lineWidth = w;
      pen.strokeStyle = color;
      pen.stroke();
    };
    pen.lineCap = 'round';
    line(h * .075, h, '#0b1b3f');
    line(h * .03, h * .96, '#3c5391');
    line(-h * .035, h * .97, '#8fa3d0');
    line(-h * .03, h * .93, ramp(pen, 0, y - h / 2, 0, y + h / 2, [0, '#b9c9ea'], [.07, '#e3ebfb'], [.2, '#ffffff'], [.5, '#edf3ff'], [.78, '#cfdcf5'], [1, '#a8badf']));
    // The groove the trolley runs in.
    line(h * .05, h * .2, '#8193ba', h * .3);
    line(h * .075, h * .13, '#4d5f8c', h * .3);
    line(h * .11, h * .03, '#c9d6f1', h * .3);
    line(-h * .3, h * .07, '#ffffff', h * .2);
  }
  function drawWheels(pen, x) {
    // Treads that run past as it rolls.
    const gap = 7;
    pen.fillStyle = '#9fb2dd66';
    for (const side of [-1, 1]) {
      const cy = beam.at - ARM + side * CH * .53, half = CH * .045;
      for (let t = ((beam.at % gap) + gap) % gap - gap; t < 2 * half; t += gap) if (t > 0) pen.fillRect(x - CW * .2, cy - half + t, CW * .4, 1.6);
    }
  }
  function drawCable(pen) {
    const x0 = trolley.at, y0 = beam.at + beam.bow, s = Math.min(1, height()), x1 = magnet.x, y1 = magnet.y, far = Math.hypot(x1 - x0, y1 - y0);
    if (far < 2) return;
    // Slack when nothing hangs on it and it is being let out.
    const slack = magnet.free ? (1 - clamp(load.weight * 3)) * clamp(1 - Math.hypot(trolley.a, beam.a) / 4000) * Math.min(far * .1, 15) : 0;
    const bx = (x0 + x1) / 2 - (y1 - y0) / far * slack, by = (y0 + y1) / 2 + (x1 - x0) / far * slack;
    pen.lineCap = 'butt';
    for (const [grow, color] of [[1, '#33477c'], [.56, '#f4f8ff']]) {
      // It gets thinner on the way down.
      const a = size(4, 5.4) * grow / 2, b = a * mix(.45, 1, s), nx = -(y1 - y0) / far, ny = (x1 - x0) / far;
      pen.beginPath();
      pen.moveTo(x0 + nx * a, y0 + ny * a);
      pen.quadraticCurveTo(bx + nx * (a + b) / 2, by + ny * (a + b) / 2, x1 + nx * b, y1 + ny * b);
      pen.lineTo(x1 - nx * b, y1 - ny * b);
      pen.quadraticCurveTo(bx - nx * (a + b) / 2, by - ny * (a + b) / 2, x0 - nx * a, y0 - ny * a);
      pen.fillStyle = color;
      pen.fill();
    }
  }
  // From the arm the cable runs over the floor, up to where it goes into the hole.
  function drawCableAbove(pen) {
    const x0 = trolley.at, y0 = beam.at + beam.bow, dx = magnet.x - x0, dy = magnet.y - y0, far = Math.hypot(dx, dy), seated = mine.filter(piece => piece.state === 'home');
    if (far < 2 || !seated.length) return;
    pen.save();
    pen.setTransform(1, 0, 0, 1, 0, 0);
    const onFloor = t => seated.some(piece => pen.isPointInPath(piece.path, x0 + dx * t, y0 + dy * t));
    let t = 0;
    while (t < 1 && onFloor(t)) t += .03;
    pen.restore();
    if (t === 0 || t >= 1) return;
    pen.save();
    pen.translate(x0, y0);
    pen.rotate(Math.atan2(dy, dx));
    pen.beginPath();
    pen.rect(-20, -40, 20 + far * t, 80);
    pen.rotate(-Math.atan2(dy, dx));
    pen.translate(-x0, -y0);
    pen.clip();
    drawCable(pen);
    pen.restore();
  }
  function drawRollAt(pen, x, y, s) {
    drawRoll(pen, x, y, s * roll.r);
    drawFlap(pen, x, y, s * roll.r, roll.angle);
  }
  function drawTop(airborne, above) {
    const { pen } = top, s = height();
    top.clear();
    const seen = clamp(now / .5), deep = resting();
    if (deep.length) {
      // The further down, the more of the dark is in between.
      pen.globalAlpha = .52 * seen;
      pen.fillStyle = night;
      pen.fill(outlines(deep, 'plain'));
      pen.globalAlpha = 1;
      pen.globalCompositeOperation = 'destination-out';
      top.lay(floor);
      if (above) pen.fill(above);
      pen.globalCompositeOperation = 'source-over';
    }
    if (above && s < 1) {
      const low = airborne.filter(piece => piece.state !== 'fall');
      if (low.length) {
        pen.globalAlpha = haze(s);
        pen.fillStyle = night;
        pen.fill(low.length === airborne.length ? above : outlines(low));
        pen.globalAlpha = 1;
      }
    }
    // On its way out of the holder the roll is still above it.
    if (roll.state !== 'parked' && Math.hypot(roll.x - cradle.x, roll.y - beam.at) > R * 2.5) roll.free = true;
    const loose = roll.state !== 'parked' && !roll.free;
    if (loose) drawCradle(pen, cradle.x, beam.at);
    if (roll.state !== 'parked') drawRollAt(pen, roll.x, roll.y, roll.s * (roll.state === 'fly' ? 1.06 : s));
    const buzz = magnet.hum > .5 ? .5 : 0, mx = magnet.x + around(buzz), my = magnet.y + around(buzz);
    drawMagnet(pen, mx, my, s);
    if (magnet.hum > .02) {
      pen.globalAlpha = magnet.hum * .85;
      pen.fillStyle = glow(pen, mx, my, 0, S.magnet * .47 * s, [0, '#d8f0ff'], [.6, '#6cc0ff'], [1, '#2d86ff']);
      disc(pen, mx, my, S.magnet * .465 * s);
      pen.fill();
      pen.globalAlpha = 1;
    }
    drawYoke(pen, mx, my, s, magnet.turn);
    drawCable(pen);
    if (s < 1) {
      pen.globalAlpha = haze(s) * .75;
      pen.fillStyle = night;
      disc(pen, mx, my, S.magnet * s);
      pen.fill();
      pen.globalAlpha = 1;
    }
    if (!out()) {
      // Under the floor that is already back.
      pen.globalCompositeOperation = 'destination-out';
      top.lay(floor);
      pen.globalCompositeOperation = 'source-over';
      drawCableAbove(pen);
    }
    if (!loose) drawCradle(pen, cradle.x, beam.at);
    if (roll.state === 'parked') drawRollAt(pen, cradle.x + around(roll.jitter), beam.at + around(roll.jitter), 1 + roll.jitter * .012);
    drawBeam(pen);
    for (const x of [left, right]) { drawCarriage(pen, x, beam.at - ARM); drawWheels(pen, x); }
    const ty = beam.at - ARM + beam.bow;
    drawArm(pen, trolley.at, ty);
    drawTrolley(pen, trolley.at, ty);
    drawDrum(pen, trolley.at, ty - .5);
    drawSlots(pen, trolley.at, ty - .5, 1, magnet.drum);
  }
  function draw() {
    placePieces();
    const airborne = mine.filter(({ state }) => state === 'jump' || state === 'held' || state === 'fall'), above = airborne.length ? outlines(airborne) : null;
    drawPit();
    const free = airborne.filter(({ state }) => state === 'fall' || out());
    drawShade(free, free.length === airborne.length ? above : free.length ? outlines(free) : null);
    drawTop(airborne, above);
    rails.forEach((rail, i) => { rail.style.transform = `translateX(${(i ? 1 : -1) * railsOut * (S.edge + 30)}px)`; });
  }

  // ---- Running it --------------------------------------------------------------
  const script = show();
  let wound = magnet.s;
  function step() {
    now += STEP;
    physics();
    const more = !script.next().done;
    if (roll.state === 'stuck') {
      roll.armV += -6 * roll.armV * STEP;
      roll.arm += roll.armV * STEP;
      roll.x = magnet.x + Math.cos(roll.arm) * reachOut * height();
      roll.y = magnet.y + Math.sin(roll.arm) * reachOut * height();
    }
    // The drum turns as cable runs off it.
    magnet.drum += (1 / wound - 1 / magnet.s) * -7;
    wound = magnet.s;
    movePieces();
    return more;
  }
  const inSight = () => {
    const rect = section.getBoundingClientRect();
    return rect.top + view.bottom > 40 && rect.top + view.top < innerHeight - 40;
  };
  await new Promise((done, fail) => {
    let request = 0, last = 0, count = 0, owed = 0;
    signal.addEventListener('abort', () => { cancelAnimationFrame(request); done(); }, { once: true });
    const tick = time => {
      if (signal.aborted) return;
      try {
        owed += Math.min(.1, last ? (time - last) / 1000 : STEP);
        last = time;
        for (; owed >= STEP; owed -= STEP) if (!step()) return done();
        // Nobody is watching any more.
        if (++count % 12 === 0 && !inSight()) return done();
        draw();
        request = requestAnimationFrame(tick);
      } catch (error) { fail(error); }
    };
    request = requestAnimationFrame(tick);
  });
  if (signal.aborted) return;
  // The same end, however far it got.
  for (const piece of pieces) piece.rest();
  for (const strip of tape) strip.show();
}
