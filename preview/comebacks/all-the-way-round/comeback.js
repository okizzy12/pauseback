// The deep has no bottom. Whatever fell far enough comes round again from above,
// past the viewer, and lands the way the title always has. The roll of tape is
// just the last thing to fall.
//
// One clock drives everything. Heights are measured in camera heights: 0 is the
// floor, 1 is where the viewer is. Something at height h looks 1 / (1 - h) times
// its size, and its shadow lies h times LIGHT away from it.

const TAU = Math.PI * 2, RAD = Math.PI / 180, STOP = Symbol('stop');
const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
// How much of the fall is already speed when a piece passes the viewer.
const RUSH = .2;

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
  const { section, layer, under, tape, signal, unit } = stage;
  const random = dice(5), around = size => (random() - .5) * 2 * size;
  const view = stage.view, small = stage.width < 680;
  const eye = { x: view.left + view.width / 2, y: view.top + view.height / 2 };
  const dark = () => document.documentElement.dataset.theme === 'dark';
  const LIGHT = { x: 110 * unit, y: 190 * unit }, CAMERA = 600 * unit;
  const TOP = 1 - 1 / (small ? 2.3 : 3.2);

  // ---- The clock -----------------------------------------------------------
  let t = 0, last = 0, frame = 0, over = false;
  const jobs = new Set(), waiting = new Set();
  const until = test => new Promise((done, fail) => waiting.add({ test, done, fail }));
  const pause = seconds => { const end = t + seconds; return until(() => t >= end); };
  // Calls `step(0…1, seconds)` every frame for that long.
  const during = (seconds, step) => new Promise((done, fail) => {
    const start = t;
    const job = { run() {
      const p = Math.min(1, (t - start) / seconds);
      step(p, t - start);
      if (p === 1) { jobs.delete(job); done(); }
    }, fail };
    jobs.add(job);
  });
  function stop() {
    over = true;
    cancelAnimationFrame(frame);
    for (const { fail } of [...waiting, ...jobs]) fail(STOP);
    waiting.clear();
    jobs.clear();
  }
  signal.addEventListener('abort', stop, { once: true });
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = clamp((now - last) / 1000, 0, .05);
    last = now;
    t += dt;
    // Scrolled away: nobody is watching any more.
    if (stage.view.height < 1) return stop();
    for (const job of [...jobs]) job.run(dt);
    move(dt);
    paintShadows();
    for (const wait of [...waiting]) if (wait.test()) { waiting.delete(wait); wait.done(); }
  }

  // ---- The pieces ----------------------------------------------------------
  const shards = stage.pieces[0].element.parentElement;
  // What is above the floor may stick out of the section, and lies over the shadows.
  shards.style.isolation = 'isolate';
  shards.style.overflow = layer.style.overflow = 'visible';
  section.style.touchAction = 'manipulation';
  section.style.userSelect = section.style.webkitUserSelect = 'none';

  const parts = stage.pieces.map(piece => {
    const path = new Path2D();
    let area = 0;
    piece.outline.forEach(([x, y], i) => {
      const [nx, ny] = piece.outline[(i + 1) % piece.outline.length];
      area += (x * ny - nx * y) / 2;
      path[i ? 'lineTo' : 'moveTo'](x - piece.x, y - piece.y);
    });
    path.closePath();
    return { piece, x: piece.x, y: piece.y, path, area: Math.abs(area), near: new Set(), state: 'away', ring: -1, dx: 0, dy: 0, ds: 0, vx: 0, vy: 0, vs: 0, flight: null };
  });
  // Every piece holds a copy of the whole section. What lies outside the piece need
  // not be painted, which is most of the work.
  {
    const home = section.getBoundingClientRect(), spots = section.querySelector('.slab'), what = 'h2, .shot, h3, p';
    const boxes = [...spots.querySelectorAll(what)].map(element => {
      const box = element.getBoundingClientRect();
      return [box.left - home.left - 70, box.top - home.top - 70, box.right - home.left + 70, box.bottom - home.top + 90];
    });
    for (const { piece: { box, element } } of parts) element.querySelectorAll(what).forEach((copy, i) => {
      const [l, u, r, d] = boxes[i] ?? [-1e9, -1e9, 1e9, 1e9];
      if (l > box.left + box.width || r < box.left || u > box.top + box.height || d < box.top) copy.style.visibility = 'hidden';
    });
  }
  const shown = parts.filter(({ piece }) => piece.onScreen);
  const usual = [...shown].sort((a, b) => a.area - b.area)[shown.length >> 1].area;
  // Neighbours share the points of the crack between them.
  const owners = new Map();
  for (const part of parts) for (const [x, y] of part.piece.outline) {
    const key = `${Math.round(x)},${Math.round(y)}`;
    if (!owners.has(key)) owners.set(key, new Set());
    owners.get(key).add(part);
  }
  for (const all of owners.values()) for (const a of all) for (const b of all) if (a !== b) a.near.add(b);

  const last1 = chooseLast();
  const crooked = { turn: 97, x: small ? -9 : 9, y: small ? -11 : -8, lift: .04, rock: 0, axis: 30 * RAD };

  function inside(outline, x, y) {
    let hit = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [ax, ay] = outline[i], [bx, by] = outline[j];
      if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
    }
    return hit;
  }
  // Medium size, near the middle, no text or popup on it, and not a long sliver.
  function chooseLast() {
    const home = section.getBoundingClientRect();
    const busy = [...section.querySelectorAll('.slab h2, .slab .shot, .slab h3, .slab p')].map(element => {
      const box = element.getBoundingClientRect();
      return { l: box.left - home.left - 6, r: box.right - home.left + 6, t: box.top - home.top - 4, b: box.bottom - home.top + 4 };
    });
    const score = ({ piece, area }) => {
      const { left, top, width, height } = piece.box;
      let all = 0, covered = 0, xx = 0, yy = 0, xy = 0;
      for (let i = .5; i < 12; i++) for (let j = .5; j < 12; j++) {
        const x = left + width * i / 12, y = top + height * j / 12;
        if (!inside(piece.outline, x, y)) continue;
        all++;
        xx += (x - piece.x) ** 2; yy += (y - piece.y) ** 2; xy += (x - piece.x) * (y - piece.y);
        if (busy.some(box => x > box.l && x < box.r && y > box.t && y < box.b)) covered++;
      }
      const middle = (xx + yy) / 2, spread = Math.hypot((xx - yy) / 2, xy);
      const sliver = Math.sqrt((middle + spread) / Math.max(1e-6, middle - spread));
      const outside = left < view.left + 12 || top < view.top + 12 || left + width > view.right - 12 || top + height > view.bottom - 12;
      return Math.hypot(piece.x - eye.x, piece.y - eye.y) / Math.hypot(view.width, view.height) * 2.4 + covered / Math.max(1, all) * 4
        + Math.abs(Math.log(area / usual)) * .5 + Math.max(0, sliver - 1.35) * .8 + (outside ? 3 : 0);
    };
    return shown.map(part => [score(part), part]).sort((a, b) => a[0] - b[0])[0][1];
  }

  // From the rim of the view inwards, and in every ring the big ones last.
  function inOrder() {
    const rim = part => {
      const { left, top, width, height } = part.piece.box;
      return left < view.left + 2 || top < view.top + 2 || left + width > view.right - 2 || top + height > view.bottom - 2 || [...part.near].some(other => !other.piece.onScreen);
    };
    let ring = shown.filter(part => part !== last1 && rim(part));
    const order = [];
    for (let n = 0; ring.length; n++) {
      for (const part of ring) part.ring = n;
      order.push(...ring.sort((a, b) => a.area - b.area));
      ring = [...new Set(ring.flatMap(part => [...part.near]))].filter(part => part.piece.onScreen && part !== last1 && part.ring < 0);
    }
    return [...order, ...shown.filter(part => part !== last1 && part.ring < 0)];
  }
  const queue = inOrder();
  // Three good ones to begin with, each on another side.
  const openers = [];
  for (const want of [small ? -100 : -125, small ? 20 : 5, small ? 150 : 120]) {
    const fit = part => Math.abs(wrap(Math.atan2((part.y - eye.y) / view.height, (part.x - eye.x) / view.width) - want * RAD)) + Math.abs(Math.log(part.area / (usual * 1.25))) * .5;
    const pick = queue.filter(part => part.ring === 0 && !openers.includes(part)).sort((a, b) => fit(a) - fit(b))[0];
    if (!pick) break;
    openers.push(pick);
    queue.splice(queue.indexOf(pick), 1);
  }

  let order = 10, flying = 0;
  // `lead` is how long only its shadow can be seen.
  function launch(part, { time = .46, lead = .12, drift, spin, soft = false, shade = 1, power = 0, land = seat, turn = 0, to = { x: 0, y: 0 }, from, far: low = { x: 0, y: 0 } } = {}) {
    const out = { x: part.x - eye.x, y: part.y - eye.y }, far = Math.hypot(out.x, out.y) || 1;
    // Out in the middle any side will do.
    const way = far < 90 * unit ? random() * TAU : Math.atan2(out.y, out.x) + around(.5);
    const reach = (drift ?? 95 + 60 * random()) * unit;
    part.state = 'falling';
    flying++;
    part.flight = {
      start: t + lead, time, lead, soft, shade, power, land, turn, to, low,
      x: from ? from.x * unit : Math.cos(way) * reach, y: from ? from.y * unit : Math.sin(way) * reach,
      spin: spin ?? (random() < .5 ? -1 : 1) * (14 + 34 * random()) * clamp(1.5 - .5 * part.area / usual, .5, 1.3)
    };
    part.piece.element.style.zIndex = order++;
  }
  function fly(part) {
    const { piece, flight } = part;
    const p = (t - flight.start) / flight.time;
    if (p >= 1) {
      flying--;
      flight.land(part, flight);
      part.flight = null;
      return;
    }
    const left = 1 - p;
    const high = TOP * (p < 0 ? 1 - RUSH * p : 1 - RUSH * p - (1 - RUSH) * p * p);
    flight.high = high;
    flight.gx = flight.x * left + flight.to.x;
    flight.gy = flight.y * left + flight.to.y;
    // How far off its shadow is on top of that, for one that comes in low.
    flight.sx = flight.low.x * left ** 1.25;
    flight.sy = flight.low.y * left ** 1.25;
    flight.angle = flight.turn + flight.spin * left;
    if (p < 0) return;
    const scale = 1 / (1 - high);
    const x = flight.x * left * scale + flight.to.x + (part.x - eye.x) * .3 * (scale - 1), y = flight.y * left * scale + flight.to.y + (part.y - eye.y) * .3 * (scale - 1);
    piece.element.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(4)}) rotate(${flight.angle.toFixed(2)}deg)`;
    piece.element.style.opacity = clamp(p / .15).toFixed(3);
  }

  const SPRING = 38, DAMP = 24;
  function seat(part, { power }) {
    const heft = clamp(part.area / usual, .3, 2.2);
    part.state = 'seated';
    part.piece.rest();
    part.piece.element.style.zIndex = '';
    part.vs = -.02 * SPRING * clamp(1.2 - .25 * heft, .6, 1.1);
    shove(part, mix(1, 3, clamp((heft - .3) / 1.5)) * (power > 4 ? 1.3 : 1));
    const { width, height } = part.piece.box;
    stage.dust({ x: part.x, y: part.y, rx: width * .42, ry: height * .42 }, Math.round((power > 4 ? 22 : 5) + 7 * heft), (130 + 80 * heft) * unit + (power > 4 ? 90 : 0));
    knock(power || clamp(1.4 + 1.3 * heft, 1.5, 3.6));
    settle(part);
  }
  // Whatever it lands beside is pushed aside a little, and springs back.
  function shove(part, far) {
    for (const other of part.near) {
      if (other.state !== 'seated') continue;
      const dx = other.x - part.x, dy = other.y - part.y, away = Math.hypot(dx, dy) || 1;
      const push = far * SPRING * 1.5 / clamp(other.area / usual, .8, 1.6);
      other.vx += dx / away * push;
      other.vy += dy / away * push;
      other.vs += .004 * SPRING;
    }
  }
  let shaken = -1, shakenBy = 0;
  function knock(power) {
    // In the hail, one shake at a time.
    if (t - shaken < .17 && power < shakenBy * 1.4) return;
    shaken = t;
    shakenBy = power;
    stage.shake(power * (small ? .8 : 1));
  }
  function move(dt) {
    for (const part of parts) {
      if (part.state === 'falling') { fly(part); continue; }
      if (part.state !== 'seated' || !(part.vx || part.vy || part.vs || part.dx || part.dy || part.ds)) continue;
      for (let i = 0, step = dt / 6; i < 6; i++) {
        for (const [at, speed] of [['dx', 'vx'], ['dy', 'vy'], ['ds', 'vs']]) {
          part[speed] += (-SPRING * SPRING * part[at] - DAMP * part[speed]) * step;
          part[at] += part[speed] * step;
        }
      }
      if (Math.abs(part.dx) + Math.abs(part.dy) + 90 * Math.abs(part.ds) < .03 && Math.abs(part.vx) + Math.abs(part.vy) + 90 * Math.abs(part.vs) < 1.5) {
        part.dx = part.dy = part.ds = part.vx = part.vy = part.vs = 0;
        part.piece.element.style.transform = '';
      } else part.piece.element.style.transform = `translate(${part.dx.toFixed(2)}px, ${part.dy.toFixed(2)}px) scale(${(1 + part.ds).toFixed(4)})`;
    }
  }

  // ---- Shadows -------------------------------------------------------------
  // One sheet on the floor for all shadows, and one below it for the thickness of
  // the floor and its own shadow on the room. Both only cover what can be seen.
  const spare = 130, area = { top: 0, height: 0 };
  const sheet = (name, place) => {
    const canvas = document.createElement('canvas');
    canvas.className = `round-sheet ${name}`;
    canvas.setAttribute('aria-hidden', 'true');
    place.append(canvas);
    return canvas.getContext('2d');
  };
  const floor = sheet('round-floor', shards), below = sheet('round-under', under);
  const fine = Math.min(devicePixelRatio || 1, small ? 2 : 1.5);
  function cover(now) {
    // The edges of the floor are only painted once, so again when the theme changes.
    if (now.top >= area.top && now.bottom <= area.top + area.height && area.dark === dark()) return;
    area.dark = dark();
    area.top = Math.max(0, Math.floor(now.top - spare));
    area.height = Math.ceil(Math.min(stage.height, now.bottom + spare)) - area.top;
    for (const [pen, ratio] of [[floor, 1], [below, fine]]) {
      const { canvas } = pen;
      canvas.width = Math.ceil(stage.width * ratio);
      canvas.height = Math.ceil(area.height * ratio);
      Object.assign(canvas.style, { left: '0px', top: `${area.top}px`, width: `${stage.width}px`, height: `${area.height}px` });
    }
    for (const part of parts) if (part.state === 'seated') settle(part);
  }
  function settle(part) {
    if (!area.height || part.y + part.piece.box.height < area.top || part.y - part.piece.box.height > area.top + area.height) return;
    const shape = (pen, scale, x = 0, y = 0) => pen.setTransform(fine * scale, 0, 0, fine * scale, fine * (eye.x + (part.x - eye.x) * scale + x), fine * (eye.y + (part.y - eye.y) * scale + y - area.top));
    // The shadow goes under every edge that is there already.
    below.globalCompositeOperation = 'destination-over';
    // Its sides lean towards the middle, where we look from.
    for (let i = 0; i < 6; i++) {
      shape(below, 1 - .004 * i);
      below.fillStyle = dark() ? '#2a3d78' : ['#dfe7f8', '#cdd9f2', '#c3d0ec', '#b8c7e6', '#adbde0', '#a2b3d9'][i];
      below.fill(part.path);
    }
    below.globalAlpha = .1;
    below.fillStyle = '#020b45';
    for (let i = 0; i < 5; i++) { shape(below, .98 + .006 * i, 11 * unit, 20 * unit); below.fill(part.path); }
    below.globalAlpha = 1;
    below.globalCompositeOperation = 'source-over';
  }

  // Blurred without `filter`, which not every browser has on a canvas: only the
  // shadow of something far off to the side is drawn.
  function blurred(pen, blur, color, draw) {
    pen.save();
    pen.shadowColor = color;
    pen.shadowBlur = blur * 2;
    pen.shadowOffsetX = 8000;
    pen.fillStyle = '#000';
    draw(-8000);
    pen.restore();
  }
  const ink = alpha => (dark() ? `rgb(0 2 14 / ${Math.min(.9, alpha * 2.1)})` : `rgb(4 16 84 / ${alpha})`);
  function castPart(part, { high, gx, gy, angle, soft, strength = 1, sx = 0, sy = 0 }) {
    const px = part.x + gx + LIGHT.x * high + sx, py = part.y + gy + LIGHT.y * high + sy - area.top;
    const place = (scale, aside = 0) => {
      const a = angle * RAD, c = Math.cos(a) * scale, s = Math.sin(a) * scale;
      floor.setTransform(c, s, -s, c, px + aside, py);
    };
    const near = 1 - clamp(high / (TOP * 1.15));
    const alpha = strength * mix(.13, .36, near ** 1.5);
    if (soft) blurred(floor, 3 + 40 * Math.min(1, high) * unit, ink(alpha), aside => { place(1 + .55 * high, aside); floor.fill(part.path); });
    else {
      floor.fillStyle = ink(alpha * .42);
      for (const wide of [0, .5, 1]) { place(1 + high * (.2 + .34 * wide)); floor.fill(part.path); }
    }
  }
  function paintShadows() {
    cover(stage.view);
    floor.setTransform(1, 0, 0, 1, 0, 0);
    floor.clearRect(0, 0, floor.canvas.width, floor.canvas.height);
    for (const part of parts) {
      const { flight } = part;
      if (part.state === 'falling' && flight?.high !== undefined) {
        const since = (t - flight.start + flight.lead) / Math.max(.05, Math.min(.25, flight.lead + .05));
        castPart(part, { ...flight, strength: flight.shade * clamp(since) });
      } else if (part.state === 'crooked') {
        const tip = Math.sin(crooked.rock * RAD) * part.piece.box.width * .5;
        castPart(part, { high: crooked.lift + Math.abs(tip) / CAMERA * 1.5, gx: crooked.x, gy: crooked.y, angle: crooked.turn, soft: true, sx: Math.cos(crooked.axis) * tip * .25, sy: Math.sin(crooked.axis) * tip * .25 });
        // It lies proud of the floor, so two of its sides can be seen.
        const a = crooked.turn * RAD, c = Math.cos(a) * (1 + crooked.lift), s = Math.sin(a) * (1 + crooked.lift);
        for (let i = 4; i >= 0; i--) {
          const off = crooked.lift / .04 * (1 + i * .9) * unit;
          floor.setTransform(c, s, -s, c, part.x + crooked.x + off * .6, part.y + crooked.y + off - area.top);
          floor.fillStyle = dark() ? '#33488a' : `rgb(${150 + i * 9} ${168 + i * 8} ${212 + i * 4})`;
          floor.fill(part.path);
        }
        // And the light catches the edge on the other side.
        floor.setTransform(c, s, -s, c, part.x + crooked.x - 1.3, part.y + crooked.y - 1.3 - area.top);
        floor.fillStyle = dark() ? '#6f8ad6' : '#b4c3e6';
        floor.fill(part.path);
      }
    }
    if (roll.shadow) castRoll();
  }

  // ---- The room lets go ----------------------------------------------------
  function emptyRoom() {
    const room = section.querySelector('.backroom'), home = section.getBoundingClientRect();
    const button = room.querySelector('.mend'), from = button.getBoundingClientRect();
    const middle = box => ({ x: box.left + box.width / 2 - home.left, y: box.top + box.height / 2 - home.top });
    const press = middle(from);
    const things = [...room.querySelectorAll('h2, p, .listen, .chip, .rack i, .mend')].map(element => {
      for (const animation of element.getAnimations()) animation.cancel();
      const at = middle(element.getBoundingClientRect());
      element.style.willChange = 'transform, opacity';
      // It runs through the room from the button that was pressed.
      const wait = element === button ? .09 : .11 + Math.hypot(at.x - press.x, at.y - press.y) / (2600 * (small ? .9 : 1)) + .03 * random();
      return { element, at, wait, turn: around(element.matches('i') ? 60 : 26) };
    });
    return during(Math.max(...things.map(({ wait }) => wait)) + .43, (_, now) => {
      for (const { element, at, wait, turn } of things) {
        const p = (now - wait) / .42;
        if (p < 0) {
          if (element === button) element.style.transform = `scale(${1 - .1 * Math.sin(clamp(now / wait) * Math.PI / 2)})`;
          continue;
        }
        if (p >= 1) { element.style.visibility = 'hidden'; continue; }
        const deep = 15 * p * p, scale = (element === button ? .9 : 1) / (1 + deep), sunk = 1 - 1 / (1 + deep);
        element.style.transform = `translate(${(eye.x - at.x) * sunk}px, ${(eye.y - at.y) * sunk}px) scale(${scale}) rotate(${turn * p}deg)`;
        element.style.opacity = clamp((1 - p) / .35);
      }
    });
  }

  // ---- The roll of tape ----------------------------------------------------
  const size = small ? 42 : mix(50, 60, clamp((stage.width - 680) / 500));
  const WIDE = tape[0]?.wide ?? 27 * unit;
  const roll = {
    x: 0, y: 0, z: 0, big: size, core: size * .62, now: size, heading: 0, spin: 0,
    // 90° is flat on the floor, 0 is upright on its rim.
    lean: Math.PI / 2, grip: 0, seen: 0, shadow: 0, scale: 0
  };
  roll.least = roll.core + 2.5 * unit;
  const spriteSize = Math.ceil(size * 2 + WIDE + 40), spriteRatio = Math.min(2.5, (devicePixelRatio || 1) * 1.35);
  const sprite = document.createElement('canvas');
  sprite.className = 'round-roll';
  sprite.width = sprite.height = Math.ceil(spriteSize * spriteRatio);
  sprite.style.width = sprite.style.height = `${spriteSize}px`;
  sprite.style.opacity = '0';
  const pen = sprite.getContext('2d');

  // Seen from straight above, whichever way it is tipped. x runs along its heading,
  // y to the right of it.
  function drawRoll() {
    const { now: R, core, lean, heading } = roll;
    const c = Math.abs(Math.cos(lean)), q = Math.abs(Math.sin(lean)), side = Math.sin(lean) >= 0 ? 1 : -1;
    const half = c * WIDE / 2, upper = side * half, night = dark();
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, sprite.width, sprite.height);
    pen.setTransform(spriteRatio, 0, 0, spriteRatio, sprite.width / 2, sprite.height / 2);
    pen.rotate(heading);
    const oval = (y, r, squash = q) => { pen.beginPath(); pen.ellipse(0, y, r, Math.max(.01, r * squash), 0, 0, TAU); };
    // The light comes from the top left of the screen.
    const along = Math.cos(heading) * -.5 + Math.sin(heading) * -.866;
    // The core sticks out a little on both sides.
    if (c > .2) {
      const stub = pen.createLinearGradient(-core, 0, core, 0);
      stub.addColorStop(0, '#0528b4');
      stub.addColorStop(clamp(.5 + along * .25), '#3f86ff');
      stub.addColorStop(1, '#0528b4');
      pen.fillStyle = stub;
      pen.beginPath();
      pen.roundRect(-core * .82, -half - 4 * c * unit, core * 1.64, 2 * half + 8 * c * unit, 3 * unit);
      pen.fill();
    }
    // The wound tape.
    const bright = clamp(.5 + along * .24, .15, .85), body = pen.createLinearGradient(-R, 0, R, 0);
    const tones = night ? ['#62739f', '#dbe3f4', '#a3b1d0'] : ['#7183b0', '#e4ebf8', '#abbad9'];
    body.addColorStop(0, tones[0]);
    body.addColorStop(bright * .45, tones[2]);
    body.addColorStop(bright, tones[1]);
    body.addColorStop(bright + (1 - bright) * .5, tones[2]);
    body.addColorStop(1, tones[0]);
    pen.fillStyle = body;
    oval(-upper, R);
    pen.fill();
    pen.beginPath();
    pen.roundRect(-R, -half, 2 * R, 2 * half, Math.min(half, 5 * unit));
    pen.fill();
    if (c > .25) {
      // The loose end and the seams of the tape come round as it rolls.
      for (let i = 0; i < 4; i++) {
        const a = roll.spin + i * TAU / 4, up = Math.cos(a);
        if (up <= .05) continue;
        pen.fillStyle = `rgb(38 62 138 / ${(i ? .16 : .5) * up * c})`;
        const x = R * Math.sin(a), thick = (i ? 5 : 2.4) * up * unit;
        pen.fillRect(x - thick / 2, -half + 1, thick, 2 * half - 2);
      }
      pen.fillStyle = `rgb(60 84 150 / ${.28 * c})`;
      pen.fillRect(-R + 4 * unit, half - 1.6 * unit, 2 * R - 8 * unit, 1.1 * unit);
      pen.fillRect(-R + 4 * unit, -half + .5 * unit, 2 * R - 8 * unit, 1.1 * unit);
    }
    if (q < .02) return;
    // The side that faces up.
    const face = pen.createLinearGradient(-R * .6 * Math.cos(heading + 1), -R * .6, R * .6, R * .6);
    face.addColorStop(0, '#c9d4ea');
    face.addColorStop(1, '#8c9dc4');
    pen.fillStyle = face;
    oval(upper, R);
    pen.fill();
    pen.lineWidth = 1 * unit;
    pen.strokeStyle = 'rgb(70 92 152 / .5)';
    oval(upper, R - .5 * unit);
    pen.stroke();
    pen.strokeStyle = 'rgb(48 70 134 / .3)';
    for (let r = core + 5 * unit; r < R - 3 * unit; r += 3.6 * unit) { oval(upper, r); pen.stroke(); }
    // The loose end stands off a little. That is where the tape comes from.
    if (q > .35) {
      pen.save();
      pen.translate(0, upper);
      pen.scale(1, q);
      pen.rotate(roll.spin + .6);
      pen.beginPath();
      pen.moveTo(R - 1.2 * unit, 0);
      pen.bezierCurveTo(R - .5 * unit, 9 * unit, R + 2 * unit, 17 * unit, R + 9 * unit, 25 * unit);
      pen.lineWidth = 2.6 * unit;
      pen.lineCap = 'round';
      pen.strokeStyle = '#8c9dc4';
      pen.stroke();
      pen.restore();
    }
    const hole = core - 9 * unit;
    const blue = pen.createLinearGradient(-core, -core, core, core);
    blue.addColorStop(0, '#3b83ff');
    blue.addColorStop(1, '#0a3fe8');
    pen.fillStyle = blue;
    oval(upper, core);
    pen.fill();
    pen.fillStyle = '#fff';
    oval(upper, hole + 2.6 * unit);
    pen.fill();
    pen.fillStyle = '#0726a0';
    oval(upper, hole);
    pen.fill();
    // Through the middle of it, the floor.
    pen.save();
    oval(upper, hole);
    pen.clip();
    pen.globalCompositeOperation = 'destination-out';
    oval(-upper, hole);
    pen.fill();
    pen.restore();
    // Three spokes: without them it looks like an eye on the dark page.
    pen.save();
    pen.translate(0, upper);
    pen.scale(1, Math.max(.01, q));
    pen.rotate(roll.spin + .4);
    pen.lineWidth = 6.5 * unit;
    pen.lineJoin = 'round';
    for (const [color, off] of [['#0726a0', 1.6 * unit], ['#4f90ff', 0]]) {
      pen.strokeStyle = color;
      pen.beginPath();
      for (let i = 0; i < 3; i++) { pen.moveTo(off, off); pen.lineTo(off + (hole + 3 * unit) * Math.cos(i * TAU / 3), off + (hole + 3 * unit) * Math.sin(i * TAU / 3)); }
      pen.stroke();
    }
    pen.restore();
  }
  // How far its middle is above whatever it stands on.
  const middleHeight = () => roll.now * Math.abs(Math.cos(roll.lean)) + WIDE / 2 * Math.abs(Math.sin(roll.lean));
  const center = () => {
    const aside = -roll.now * Math.sin(roll.lean) * roll.grip;
    return { x: roll.x - Math.sin(roll.heading) * aside, y: roll.y + Math.cos(roll.heading) * aside };
  };
  function placeRoll(x = 0, y = 0) {
    drawRoll();
    const at = center(), high = (roll.z + middleHeight() - WIDE / 2) / CAMERA, scale = roll.scale || 1 / (1 - Math.min(high, TOP));
    sprite.style.transform = `translate(${(at.x + x - spriteSize / 2).toFixed(2)}px, ${(at.y + y - spriteSize / 2).toFixed(2)}px) scale(${scale.toFixed(4)})`;
    sprite.style.opacity = roll.seen.toFixed(3);
  }
  function castRoll() {
    const { now: R, lean, heading } = roll, at = center(), high = roll.z + middleHeight();
    const sin = Math.sin(lean), cos = Math.cos(lean), f = [Math.cos(heading), Math.sin(heading)], r = [-f[1], f[0]];
    const slope = [LIGHT.x / CAMERA, LIGHT.y / CAMERA], lift = roll.z / CAMERA, path = new Path2D();
    const ring = (radius, off, back) => {
      for (let i = 0; i <= 28; i++) {
        const a = (back ? -i : i) / 28 * TAU, across = -Math.sin(a) * sin * radius + off * cos;
        const z = high + Math.sin(a) * cos * radius + off * sin, along = Math.cos(a) * radius * (1 + .5 * lift);
        path[i ? 'lineTo' : 'moveTo'](at.x + f[0] * along + r[0] * across * (1 + .5 * lift) + slope[0] * z, at.y - area.top + f[1] * along + r[1] * across * (1 + .5 * lift) + slope[1] * z);
      }
      path.closePath();
    };
    if (Math.abs(sin) > .9) { ring(R, 0); ring(roll.core - 9 * unit, 0, true); }
    else for (const off of [-.5, -.25, 0, .25, .5]) ring(R, off * WIDE);
    floor.setTransform(1, 0, 0, 1, 0, 0);
    const alpha = roll.shadow * mix(.34, .17, clamp(lift / TOP));
    blurred(floor, 3.5 + 46 * lift * unit, ink(alpha), aside => { floor.translate(aside, 0); floor.fill(path); });
    // Dark right where it touches.
    if (lift < .06 && Math.abs(sin) < .8) blurred(floor, 3, ink(alpha * 1.2 * (1 - lift / .06)), aside => {
      floor.translate(roll.x + aside, roll.y - area.top);
      floor.rotate(heading);
      floor.fillRect(-R * .34, -WIDE * .5, R * .68, WIDE);
    });
  }
  function dropRoll(x, y, floorHeight) {
    layer.append(sprite);
    const time = .44, lead = .2, drift = { x: -150 * unit, y: 210 * unit };
    return during(lead + time, (_, now) => {
      const p = (now - lead) / time, left = 1 - p;
      const high = TOP * (p < 0 ? 1 - RUSH * p : 1 - RUSH * p - (1 - RUSH) * p * p);
      roll.z = mix(floorHeight, high * CAMERA, clamp(high / TOP * 1.5));
      roll.shadow = clamp(now / .2);
      roll.x = x + drift.x * left;
      roll.y = y + drift.y * left;
      roll.heading = -1.6 * left;
      roll.seen = clamp(p / .12);
      const scale = 1 / (1 - clamp(high, 0, TOP));
      placeRoll(drift.x * left * (scale - 1) + (x - eye.x) * .3 * (scale - 1), drift.y * left * (scale - 1) + (y - eye.y) * .3 * (scale - 1));
    });
  }

  // ---- Its way over the page -----------------------------------------------
  // It runs lengthwise over every strip that can be seen, and then off the side.
  // Tries every order and keeps the one that is shortest and bends the least.
  function planRun(from) {
    const strips = tape.filter(strip => strip.onScreen && strip.x > view.left - 8 && strip.x < view.right + 8 && strip.y > view.top - 8 && strip.y < view.bottom + 8).slice(0, 12);
    const ends = strips.flatMap(strip => [0, Math.PI].map(back => {
      const a = strip.angle * RAD + back, hx = Math.cos(a), hy = Math.sin(a), half = strip.long / 2;
      return { strip, a, hx, hy, back: back > 0, x0: strip.x - hx * half, y0: strip.y - hy * half, x1: strip.x + hx * half, y1: strip.y + hy * half };
    }));
    const tight = 62 * unit, margin = 26 * unit;
    const link = (x0, y0, a0, x1, y1, a1, leaving = false) => {
      const gap = Math.hypot(x1 - x0, y1 - y0);
      let best = null;
      for (const pull of [.32, .45, .62, .85, 1.2, 1.7]) {
        const reach = Math.max(34 * unit, gap * pull), points = [], n = 26;
        const ax = x0 + Math.cos(a0) * reach, ay = y0 + Math.sin(a0) * reach, bx = x1 - Math.cos(a1) * reach, by = y1 - Math.sin(a1) * reach;
        let long = 0, cost = 0, before = a0;
        for (let i = 0; i <= n; i++) {
          const u = i / n, v = 1 - u;
          const x = v * v * v * x0 + 3 * v * v * u * ax + 3 * v * u * u * bx + u * u * u * x1, y = v * v * v * y0 + 3 * v * v * u * ay + 3 * v * u * u * by + u * u * u * y1;
          if (i) {
            const [px, py] = points[i - 1], step = Math.hypot(x - px, y - py), a = Math.atan2(y - py, x - px), bend = Math.abs(wrap(a - before));
            long += step;
            cost += step + 34 * unit * bend + 260 * unit * Math.max(0, bend - step / tight);
            before = a;
            const out = Math.max(view.top + margin - y, y - view.bottom + margin, leaving ? 0 : Math.max(view.left + margin - x, x - view.right + margin));
            if (out > 0) cost += out * 1.6;
          }
          points.push([x, y]);
        }
        if (!best || cost < best.cost) best = { cost, points, long };
      }
      return best;
    };
    const start = ends.map(end => {
      let best = null;
      for (let i = 0; i < 16; i++) {
        const way = link(from.x, from.y, i / 16 * TAU, end.x0, end.y0, end.a);
        // It needs some room to come down on its rim first.
        way.cost += Math.max(0, 190 * unit - way.long) * 6;
        if (!best || way.cost < best.cost) best = way;
      }
      return best;
    });
    const leave = (x, y, a) => {
      let best = null;
      for (const right of [false, true]) for (const shift of [-240, -130, -50, 0, 50, 130, 240]) {
        const edge = right ? stage.width : 0, to = clamp(y + shift * unit, view.top + 70 * unit, view.bottom - 110 * unit);
        const way = link(x, y, a, edge, to, right ? 0 : Math.PI, true);
        way.cost += Math.max(0, 200 * unit - way.long) * 4;
        if (!best || way.cost < best.cost) best = way;
      }
      return best;
    };
    const pieces = [], n = ends.length, count = strips.length;
    if (!n) pieces.push({ points: leave(from.x, from.y, from.x < eye.x ? Math.PI : 0).points });
    else {
      const finish = ends.map(end => leave(end.x1, end.y1, end.a));
      const links = ends.map(a => ends.map(b => (a.strip === b.strip ? null : link(a.x1, a.y1, a.a, b.x0, b.y0, b.a))));
      const all = 1 << count, cost = new Float64Array(all * n).fill(Infinity), came = new Int16Array(all * n).fill(-1);
      for (let i = 0; i < n; i++) cost[(1 << (i >> 1)) * n + i] = start[i].cost;
      for (let set = 1; set < all; set++) for (let i = 0; i < n; i++) {
        const so = cost[set * n + i];
        if (so === Infinity) continue;
        for (let j = 0; j < n; j++) {
          if (set & (1 << (j >> 1))) continue;
          const next = (set | (1 << (j >> 1))) * n + j, total = so + links[i][j].cost;
          if (total < cost[next]) { cost[next] = total; came[next] = i; }
        }
      }
      let set = all - 1, at = 0;
      for (let i = 1; i < n; i++) if (cost[set * n + i] + finish[i].cost < cost[set * n + at] + finish[at].cost) at = i;
      const way = [];
      while (at >= 0) { way.unshift(at); const before = came[set * n + at]; set ^= 1 << (at >> 1); at = before; }
      pieces.push({ points: start[way[0]].points });
      way.forEach((i, k) => {
        const { x0, y0, x1, y1 } = ends[i];
        pieces.push({ end: ends[i], points: Array.from({ length: 9 }, (_, j) => [mix(x0, x1, j / 8), mix(y0, y1, j / 8)]) });
        pieces.push({ points: (k + 1 < way.length ? links[i][way[k + 1]] : finish[i]).points });
      });
    }
    // One line, measured along its length.
    const line = [], stops = [];
    let s = 0;
    for (const { points, end } of pieces) {
      const begin = s;
      points.forEach(([x, y], i) => {
        const before = line.at(-1);
        if (before) { const step = Math.hypot(x - before.x, y - before.y); if (step < .01) return; s += step; }
        line.push({ x, y, s });
      });
      if (end) stops.push({ ...end, from: begin, to: s });
    }
    line.forEach((point, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
      point.a = Math.atan2(b.y - a.y, b.x - a.x);
    });
    let hint = 1;
    const at = where => {
      while (hint < line.length - 1 && line[hint].s < where) hint++;
      while (hint > 1 && line[hint - 1].s > where) hint--;
      const a = line[hint - 1], b = line[hint], p = (where - a.s) / (b.s - a.s), turn = wrap(b.a - a.a);
      return { x: mix(a.x, b.x, p), y: mix(a.y, b.y, p), a: a.a + turn * clamp(p), bend: turn / (b.s - a.s) };
    };
    return { at, stops, long: s };
  }

  // A strip comes off the roll lengthwise. Its torn ends are cut out with clip-path
  // already, so a copy in a box of its own is uncovered instead.
  function unroll({ strip, back }) {
    const { element } = strip, box = document.createElement('span'), copy = element.cloneNode(false);
    box.className = 'round-strip';
    for (const side of ['left', 'top', 'width', 'height', 'rotate']) box.style[side] = element.style[side];
    for (const side of ['left', 'top', 'rotate', 'visibility']) copy.style[side] = '';
    box.append(copy);
    element.after(box);
    const upTo = part => { const rest = `${((1 - part) * 100).toFixed(2)}%`; box.style.clipPath = back ? `inset(-3px -3px -3px ${rest})` : `inset(-3px ${rest} -3px -3px)`; };
    upTo(0);
    return { upTo, done() { strip.show(); box.remove(); } };
  }

  async function run(way) {
    const { stops } = way, end = way.long - 13 * unit, lastStop = stops.at(-1)?.to ?? way.long * .3;
    const all = stops.reduce((sum, stop) => sum + stop.to - stop.from, 0) || 1, small2 = roll.least ** 2, big2 = roll.big ** 2;
    // Off it goes, and a little slower after every strip.
    const first = clamp(way.long / 1.95, 620 * unit, 2200 * unit), slowest = 240 * unit;
    const pace = s => {
      const steady = first * mix(1, .62, clamp(s / lastStop));
      return s <= lastStop ? steady : Math.max(slowest, steady * Math.sqrt(clamp((end - s) / (end - lastStop))));
    };
    const floorLean = { at: Math.PI / 2, speed: 0 }, air = .44, up = 92 * unit;
    let s = 0, speed = first * .34, begun = t, landed = false, current = null, next = 0, laid = 0, hop = -1, hopHigh = 0;
    // The snap of the piece throws it up. In the air it turns on to its rim.
    await new Promise((done, fail) => {
      const job = { fail, run(dt) {
        const now = t - begun;
        if (now < air) {
          const p = now / air;
          roll.z = 4 * up * p * (1 - p);
          floorLean.at = mix(Math.PI / 2, -.2, smooth(clamp(p * 1.08)));
          floorLean.speed = -1.4;
        } else {
          if (!landed) {
            landed = true;
            knock(4);
            stage.dust({ x: roll.x, y: roll.y, rx: roll.now * .5, ry: WIDE * .5 }, 10, 120 * unit);
            hop = t; hopHigh = 13 * unit;
          }
          // Its spin takes hold of the floor.
          speed += (pace(s) - speed) * (1 - Math.exp(-(s > lastStop ? 40 : 11) * dt));
          const p = (t - hop) / .17;
          roll.z = hop >= 0 && p < 1 ? 4 * hopHigh * p * (1 - p) : 0;
        }
        s = Math.min(end, s + speed * dt);
        const here = way.at(s);
        if (landed) {
          // It leans into the bends, and wobbles until it has found its balance.
          const want = clamp(-here.bend * speed * speed / (5200 * unit), -.27, .27);
          for (let i = 0; i < 4; i++) {
            floorLean.speed += ((want - floorLean.at) * 330 - floorLean.speed * 13) * dt / 4;
            floorLean.at += floorLean.speed * dt / 4;
          }
        }
        roll.lean = floorLean.at;
        roll.grip = landed ? Math.min(1, roll.grip + dt * 5) : 0;
        roll.x = here.x;
        roll.y = here.y;
        roll.heading = here.a + (landed ? 0 : (1 - now / air) * -1.9);
        roll.spin += speed * dt / roll.now * (landed ? 1 : 2.4);
        while (next < stops.length && s >= stops[next].from) {
          const stop = stops[next];
          current ??= unroll(stop);
          const part = clamp((s - stop.from) / (stop.to - stop.from));
          current.upTo(part);
          const gone = (laid + part * (stop.to - stop.from)) / all;
          roll.now = Math.sqrt(mix(big2, small2, gone));
          if (part < 1) break;
          // It tears, and the roll jumps free.
          current.done();
          current = null;
          laid += stop.to - stop.from;
          next++;
          hop = t;
          hopHigh = mix(9, 15, laid / all) * unit;
          speed *= .9;
        }
        placeRoll();
        if (s >= end) { jobs.delete(job); done(); }
      } };
      jobs.add(job);
    });
    // It only just got there. Once back, once more, and over.
    const edge = way.at(end), ahead = { x: Math.cos(edge.a), y: Math.sin(edge.a) }, spin = roll.spin, lean = roll.lean;
    const shift = far => {
      roll.x = edge.x + ahead.x * far;
      roll.y = edge.y + ahead.y * far;
      roll.spin = spin + far / roll.now;
    };
    await during(.46, p => {
      shift(unit * (9 * Math.sin(p * TAU * 1.25) * (1 - .45 * p) + 3 * p));
      roll.lean = lean * (1 - p) + .16 * Math.sin(p * TAU * 2) * p * (1 - p) * 2;
      placeRoll();
    });
    const from = (roll.x - edge.x) * ahead.x;
    await during(.42, (p, now) => {
      shift(from + unit * (30 * p + 150 * p * p));
      roll.z = 0;
      roll.scale = (1 / (1 - (middleHeight() - WIDE / 2) / CAMERA)) / (1 + 7 * p * p);
      roll.heading = edge.a + .7 * p * p;
      roll.seen = clamp((1 - p) / .3);
      roll.shadow = clamp(1 - now / .08);
      placeRoll();
    });
    roll.shadow = 0;
    sprite.remove();
    return ahead.x;
  }

  // ---- The crooked one -----------------------------------------------------
  function placeCrooked() {
    const { x, y, turn, lift, rock, axis } = crooked;
    last1.piece.element.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) perspective(${Math.round(700 * unit)}px) rotate3d(${(-Math.sin(axis)).toFixed(3)}, ${Math.cos(axis).toFixed(3)}, 0, ${rock.toFixed(2)}deg) scale(${(1 + lift).toFixed(4)}) rotate(${turn.toFixed(2)}deg)`;
  }
  let rocking = 0;
  function rock(far, seconds = .62) {
    const mine = ++rocking;
    return during(seconds, p => {
      if (mine !== rocking || last1.state !== 'crooked') return;
      crooked.rock = far * Math.sin(p * TAU * 2) * (1 - p) ** 1.5;
      placeCrooked();
    });
  }
  // Round it goes and into the hole, and that shuts the cracks as well.
  async function snapIn(seconds, also) {
    const { turn, x, y, lift } = crooked;
    rocking++;
    await during(seconds, p => {
      const go = p * p * (1.6 - .6 * p), rest = 1 - go;
      Object.assign(crooked, { turn: turn * rest, x: x * rest, y: y * rest, lift: lift * (1 - p ** 5), rock: 7 * Math.sin(p * Math.PI) });
      placeCrooked();
      also?.(go);
    });
    last1.state = 'seated';
    for (const part of parts) {
      Object.assign(part, { state: 'seated', dx: 0, dy: 0, ds: 0, vx: 0, vy: 0, vs: 0 });
      part.piece.rest();
    }
    stage.dust({ x: last1.x, y: last1.y, rx: last1.piece.box.width / 2, ry: last1.piece.box.height / 2 }, 46, 420 * unit);
    stage.shake(small ? 11 : 15);
    shaken = t;
    shakenBy = 15;
    // The sheet with the shadows outlives the pieces. Theirs must be gone from it.
    layer.prepend(floor.canvas);
    paintShadows();
    below.canvas.remove();
    stage.showFloor();
    for (const strip of tape) if (!strip.onScreen) strip.show();
    for (const thing of section.querySelectorAll('.slab h2, .slab .shot')) {
      const box = thing.getBoundingClientRect(), home = section.getBoundingClientRect();
      const far = Math.hypot(box.left + box.width / 2 - home.left - last1.x, box.top + box.height / 2 - home.top - last1.y);
      const high = thing.matches('h2') ? .022 : .03;
      // Not with animate(): a skip halfway would leave its layer blurred for good.
      const wait = Math.min(.11, far * .00011);
      during(wait + .43, (_, now) => {
        const p = clamp((now - wait) / .43), up = p < .62 ? Math.sin(p / .62 * Math.PI) : .22 * Math.sin((p - .62) / .38 * Math.PI);
        thing.style.scale = p > 0 && p < 1 ? (1 + high * up).toFixed(4) : '';
      }).catch(() => {});
    }
  }

  // ---- The visitor ---------------------------------------------------------
  // A tap calls down what belongs there.
  let phase = 'pause', pushed = 0, patience = 0;
  function tap(event) {
    if (over || event.target.closest?.('.comeback-skip, a, button')) return;
    const home = section.getBoundingClientRect(), x = event.clientX - home.left, y = event.clientY - home.top;
    if (phase === 'pause') { phase = 'early'; return; }
    if (phase === 'hail') {
      queue.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
      for (const part of queue.splice(0, 3)) launch(part, { time: .36 + .07 * random(), lead: .05 * random() });
      // The rest carry on from the rim.
      queue.sort((a, b) => a.ring - b.ring || a.area - b.area);
      return;
    }
    if (phase !== 'crooked') return;
    const dx = x - last1.x, dy = y - last1.y;
    if (Math.hypot(dx, dy) > Math.max(last1.piece.box.width, last1.piece.box.height) * .62) return;
    patience = t + 1.5;
    if (++pushed > 2) { phase = 'fits'; return; }
    crooked.axis = Math.atan2(dy, dx);
    const from = crooked.turn, to = from - 31;
    rock(9, .5);
    knock(2.5);
    during(.16, p => { if (phase === 'crooked') crooked.turn = mix(from, to, 1 - (1 - p) ** 3); }).catch(() => {});
  }
  let touch = null;
  section.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse') { if (event.button === 0) tap(event); } else touch = { x: event.clientX, y: event.clientY, id: event.pointerId };
  }, { signal });
  section.addEventListener('pointerup', event => {
    // Not when it was a swipe to scroll.
    if (touch?.id === event.pointerId && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 12) tap(event);
  }, { signal });

  // ---- The show ------------------------------------------------------------
  // What cannot be seen is simply there.
  for (const part of parts) if (!part.piece.onScreen) { part.state = 'seated'; part.piece.rest(); }
  // The others wait in their places, too faint to be seen. That way the browser draws
  // them once, at their real size, and not again and again in the thick of the hail.
  for (const { piece } of shown) Object.assign(piece.element.style, { transform: 'none', opacity: '.003' });
  const landed = part => () => part.state !== 'falling';
  last = performance.now();
  frame = requestAnimationFrame(tick);

  async function show() {
    await emptyRoom();
    if (phase === 'pause') { const quiet = t + .1; await until(() => t >= quiet || phase === 'early'); }
    phase = 'first';
    const [one, two, three] = openers;
    launch(one, { time: .46, lead: .48, from: { x: -130, y: -150 }, far: { x: view.width * .42, y: view.height * .22 }, spin: -24, soft: true, shade: 2.1, power: 6 });
    await until(landed(one));
    phase = 'hail';
    if (two) launch(two, { time: .45, lead: .12, drift: 130, soft: true, shade: 1.1, power: 5 });
    await pause(.17);
    if (three) launch(three, { time: .45, lead: .12, drift: 130, soft: true, shade: 1.1, power: 5 });

    // The hail: every gap a little shorter than the one before.
    const count = queue.length, gaps = Array.from({ length: count }, (_, i) => .2 * (.035 / .2) ** (i / Math.max(1, count - 1)));
    const wanted = small ? 1.6 : 1.8, total = gaps.reduce((a, b) => a + b, 0), squeeze = Math.min(1, wanted / total);
    let next = t + .6;
    while (queue.length) {
      const part = queue[0], time = mix(.4, .5, clamp(part.area / usual - .4));
      if (t >= next - time - .1) {
        queue.shift();
        launch(part, { time, lead: .1 });
        next += Math.max(.03, gaps[Math.min(count - 1, count - queue.length - 1)] * squeeze);
      } else await until(() => !queue.includes(part) || t >= next - time - .1);
    }
    await until(() => !flying);

    // One is still missing. It comes, and does not fit.
    phase = 'last';
    await pause(.12);
    launch(last1, {
      time: .46, lead: .2, drift: 130, spin: 50, soft: true, shade: 1.15, turn: crooked.turn, to: { x: crooked.x, y: crooked.y },
      land(part) {
        part.state = 'crooked';
        part.piece.element.style.opacity = '';
        placeCrooked();
        shove(part, 1.6);
        knock(5);
        stage.dust({ x: part.x, y: part.y, rx: part.piece.box.width * .5, ry: part.piece.box.height * .5 }, 20, 220 * unit);
      }
    });
    await until(landed(last1));
    phase = 'crooked';
    patience = t + .68;
    rock(10).catch(() => {});
    const way = planRun(last1);
    await until(() => phase === 'fits' || t >= patience);

    const byHand = phase === 'fits';
    if (byHand) { await snapIn(.13); await pause(.3); }
    phase = 'roll';
    const lift = byHand ? 0 : crooked.lift * CAMERA;
    // It comes down a little off the middle, which is what turns the piece.
    const hit = byHand ? { x: 0, y: 0 } : { x: 14 * unit, y: -12 * unit };
    await dropRoll(last1.x + hit.x, last1.y + hit.y, lift);
    if (byHand) {
      stage.shake(small ? 7 : 9);
      stage.dust({ x: last1.x, y: last1.y, rx: size, ry: size }, 26, 260 * unit);
    } else {
      knock(6);
      await snapIn(.11, go => {
        roll.x = last1.x + hit.x * (1 - go);
        roll.y = last1.y + hit.y * (1 - go);
        roll.z = lift * (1 - go);
        roll.heading = -1.7 * go;
        placeRoll();
      });
    }
    const side = await run(way);

    // And round again. Somewhere up there it goes past once more.
    await pause(.35);
    Object.assign(roll, { now: size * 1.6, core: size * .7, lean: Math.PI / 2, grip: 0, z: CAMERA * .62 });
    const from = eye.x + side * (view.width / 2 + 190 * unit), to = eye.x - side * (view.width / 2 + 190 * unit);
    await during(small ? .8 : 1.05, p => {
      roll.x = mix(from, to, p) - LIGHT.x * .62;
      roll.y = mix(view.top + view.height * .3, view.top + view.height * .5, p) - LIGHT.y * .62;
      roll.shadow = .9;
    });
    roll.shadow = 0;
  }

  // Can run twice, and from anywhere.
  function finish() {
    stop();
    if (signal.aborted) return;
    sprite.remove();
    for (const box of section.querySelectorAll('.round-strip')) box.remove();
    for (const { piece } of parts) piece.rest();
    stage.showFloor();
    for (const strip of tape) strip.show();
    floor.canvas.remove();
    below.canvas.remove();
  }
  try { await show(); } catch (error) { if (error !== STOP) { stop(); throw error; } }
  finish();
}
