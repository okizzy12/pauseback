// A small rigid-body world: convex outlines and circles, impulses with memory so
// stacks stand still, and groups that fall asleep together.
const STEP = 1 / 120, SLOP = .5, ROUNDS = 12;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let serial = 1;

function outline(points) {
  let area = 0, x = 0, y = 0, turn = 0;
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length], c = ax * by - bx * ay;
    area += c / 2; x += (ax + bx) * c / 6; y += (ay + by) * c / 6; turn += c * (ax * ax + ax * bx + bx * bx + ay * ay + ay * by + by * by) / 12;
  });
  return { area, x: x / area, y: y / area, turn };
}
// shapes: outlines [[x, y], ...] or circles { x, y, r }, around the middle of the picture.
export function body(shapes, { x = 0, y = 0, a = 0, layer = 1, dense = 1, grip = .55, still = false } = {}) {
  let area = 0, cx = 0, cy = 0, turn = 0;
  const parts = shapes.map(s => {
    if (s.r) { const m = Math.PI * s.r * s.r; return { s, area: m, x: s.x, y: s.y, turn: m * (s.r * s.r / 2 + s.x * s.x + s.y * s.y) }; }
    let o = outline(s);
    if (o.area < 0) { s = [...s].reverse(); o = outline(s); }
    return { s, ...o };
  });
  for (const p of parts) { area += p.area; cx += p.x * p.area; cy += p.y * p.area; turn += p.turn; }
  cx /= area; cy /= area;
  const mass = area * dense, inertia = (turn - area * (cx * cx + cy * cy)) * dense;
  const b = {
    id: serial++, layer, grip, still, cx, cy, mass, im: still ? 0 : 1 / mass, ii: still ? 0 : 1 / inertia, inertia,
    vx: 0, vy: 0, w: 0, rest: 0, asleep: false, pass: null, held: false, round: shapes.length === 1 && !!shapes[0].r,
    parts: parts.map(({ s }) => s.r ? { r: s.r, lx: s.x - cx, ly: s.y - cy, x: 0, y: 0 } : { l: s.map(([px, py]) => [px - cx, py - cy]), v: s.map(() => [0, 0]), n: s.map(() => [0, 0]) })
  };
  const c = Math.cos(a), s = Math.sin(a);
  b.x = x + cx * c - cy * s; b.y = y + cx * s + cy * c; b.a = a;
  settle(b);
  return b;
}
function settle(b) {
  const c = Math.cos(b.a), s = Math.sin(b.a);
  let l = Infinity, t = Infinity, r = -Infinity, d = -Infinity;
  for (const p of b.parts) {
    if (p.r) { p.x = b.x + p.lx * c - p.ly * s; p.y = b.y + p.lx * s + p.ly * c; l = Math.min(l, p.x - p.r); r = Math.max(r, p.x + p.r); t = Math.min(t, p.y - p.r); d = Math.max(d, p.y + p.r); continue; }
    for (let i = 0; i < p.l.length; i++) { const x = b.x + p.l[i][0] * c - p.l[i][1] * s, y = b.y + p.l[i][0] * s + p.l[i][1] * c; p.v[i][0] = x; p.v[i][1] = y; if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > d) d = y; }
    for (let i = 0; i < p.v.length; i++) { const q = p.v[i], e = p.v[(i + 1) % p.v.length], x = e[1] - q[1], y = q[0] - e[0], k = Math.hypot(x, y) || 1; p.n[i][0] = x / k; p.n[i][1] = y / k; }
  }
  b.l = l; b.t = t; b.r = r; b.d = d;
}
export { settle };
// Where the middle of the picture is.
export function spot(b) { const c = Math.cos(b.a), s = Math.sin(b.a); return [b.x - b.cx * c + b.cy * s, b.y - b.cx * s - b.cy * c]; }
export function inside(b, x, y, spare = 0) {
  if (x < b.l - spare || x > b.r + spare || y < b.t - spare || y > b.d + spare) return false;
  return b.parts.some(p => p.r ? Math.hypot(x - p.x, y - p.y) < p.r + spare : p.v.every((v, i) => (x - v[0]) * p.n[i][0] + (y - v[1]) * p.n[i][1] < spare));
}

const gap = (p, q) => { // The side of p that q is furthest out from.
  let best = -Infinity, side = 0;
  for (let i = 0; i < p.v.length; i++) {
    const n = p.n[i], v = p.v[i];
    let low = Infinity;
    for (const u of q.v) { const k = (u[0] - v[0]) * n[0] + (u[1] - v[1]) * n[1]; if (k < low) low = k; }
    if (low > best) { best = low; side = i; }
  }
  return [best, side];
};
function touch(p, q, out) { // Contacts with the normal from p to q.
  if (p.r && q.r) {
    const x = q.x - p.x, y = q.y - p.y, d = Math.hypot(x, y) || 1e-6;
    if (d < p.r + q.r) out.push({ x: p.x + x / d * p.r, y: p.y + y / d * p.r, nx: x / d, ny: y / d, deep: p.r + q.r - d, id: 0 });
    return;
  }
  if (p.r || q.r) {
    const flip = !!p.r, c = flip ? p : q, o = flip ? q : p;
    let best = -Infinity, side = 0;
    for (let i = 0; i < o.v.length; i++) { const k = (c.x - o.v[i][0]) * o.n[i][0] + (c.y - o.v[i][1]) * o.n[i][1]; if (k > best) { best = k; side = i; } }
    if (best > c.r) return;
    const a = o.v[side], b = o.v[(side + 1) % o.v.length], t = ((c.x - a[0]) * (b[0] - a[0]) + (c.y - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
    let nx = o.n[side][0], ny = o.n[side][1], deep = c.r - best;
    if (best > 0 && (t < 0 || t > 1)) { const e = t < 0 ? a : b, x = c.x - e[0], y = c.y - e[1], d = Math.hypot(x, y) || 1e-6; if (d > c.r) return; nx = x / d; ny = y / d; deep = c.r - d; }
    out.push({ x: c.x - nx * c.r, y: c.y - ny * c.r, nx: flip ? -nx : nx, ny: flip ? -ny : ny, deep, id: 0 });
    return;
  }
  const [a, i] = gap(p, q); if (a > 0) return;
  const [b, j] = gap(q, p); if (b > 0) return;
  const flip = b > a * .95 + .1, [one, two, side] = flip ? [q, p, j] : [p, q, i];
  const n = one.n[side], v1 = one.v[side], v2 = one.v[(side + 1) % one.v.length];
  let other = 0, low = Infinity;
  for (let k = 0; k < two.n.length; k++) { const d = two.n[k][0] * n[0] + two.n[k][1] * n[1]; if (d < low) { low = d; other = k; } }
  let u1 = two.v[other], u2 = two.v[(other + 1) % two.v.length];
  const tx = -n[1], ty = n[0], from = v1[0] * tx + v1[1] * ty, to = v2[0] * tx + v2[1] * ty, lo = Math.min(from, to), hi = Math.max(from, to);
  const cut = (a, b, limit, sign) => { const da = sign * (a[0] * tx + a[1] * ty - limit), db = sign * (b[0] * tx + b[1] * ty - limit); if (da <= 0 && db <= 0) return [a, b]; if (da > 0 && db > 0) return null; const t = da / (da - db), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return da > 0 ? [m, b] : [a, m]; };
  let c = cut(u1, u2, hi, 1); if (!c) return;
  c = cut(c[0], c[1], lo, -1); if (!c) return;
  c.forEach((u, k) => {
    const deep = -((u[0] - v1[0]) * n[0] + (u[1] - v1[1]) * n[1]);
    if (deep >= 0) out.push({ x: u[0] + n[0] * deep / 2, y: u[1] + n[1] * deep / 2, nx: flip ? -n[0] : n[0], ny: flip ? -n[1] : n[1], deep, id: 1 + k + 2 * side + 64 * other + (flip ? 4096 : 0) });
  });
}

export function world() {
  const all = [], memory = new Map(), hits = [];
  let pairs = [], stamp = 0;
  const w = {
    all, hits, memory, gravity: 1900, joints: [], pairs: () => pairs,
    add(b) { all.push(b); return b; },
    remove(b) { const i = all.indexOf(b); if (i >= 0) all.splice(i, 1); for (const [k, m] of memory) if (m.a === b || m.b === b) memory.delete(k); },
    wake(b) { if (!b.still) { b.asleep = false; b.rest = b.tired = 0; } },
    wakeNear(b, far = 6) { for (const o of all) if (!o.still && o.l < b.r + far && o.r > b.l - far && o.t < b.d + far && o.d > b.t - far) w.wake(o); },
    awake: () => all.some(b => !b.still && !b.asleep),
    step
  };
  function find(now) {
    pairs = [];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if ((a.still || a.asleep) && (b.still || b.asleep)) continue;
      if (!a.still && !b.still && a.layer !== b.layer) continue;
      const key = a.id * 65536 + b.id;
      if (a.l > b.r || a.r < b.l || a.t > b.d || a.d < b.t) { a.pass?.delete(b); b.pass?.delete(a); continue; }
      if ((a.board && b.held) || (b.board && a.held)) continue;
      let any = false;
      const ghost = a.pass?.has(b) || b.pass?.has(a);
      for (let p = 0; p < a.parts.length; p++) for (let q = 0; q < b.parts.length; q++) {
        const found = [];
        touch(a.parts[p], b.parts[q], found);
        if (!found.length) continue;
        any = true;
        if (ghost) continue;
        const k = key * 64 + p * 8 + q, old = memory.get(k), points = found.map(c => {
          const was = old?.points.find(o => o.id === c.id);
          return { ...c, pn: was ? was.pn : 0, pt: was ? was.pt : 0, fresh: !was };
        });
        const m = { a, b, points, stamp: now, grip: Math.sqrt(a.grip * b.grip) };
        memory.set(k, m); pairs.push(m);
      }
      if (ghost && !any) { a.pass?.delete(b); b.pass?.delete(a); }
    }
    for (const [k, m] of memory) if (m.stamp !== now && !((m.a.still || m.a.asleep) && (m.b.still || m.b.asleep))) memory.delete(k);
  }
  function step() {
    stamp++;
    for (const b of all) if (!b.still && !b.asleep) {
      b.vy += w.gravity * STEP * (b.float ?? 1);
      const fast = Math.hypot(b.vx, b.vy); if (fast > 1900) { b.vx *= 1900 / fast; b.vy *= 1900 / fast; }
      b.w = clamp(b.w, -22, 22) * (1 - .5 * STEP);
    }
    find(stamp);
    for (const m of pairs) { // A sleeper that is really hit wakes up.
      const { a, b } = m;
      if (a.asleep && (Math.hypot(b.vx, b.vy) > 20 || Math.abs(b.w) > .4)) w.wake(a);
      if (b.asleep && (Math.hypot(a.vx, a.vy) > 20 || Math.abs(a.w) > .4)) w.wake(b);
    }
    for (const { a, b, points, grip } of pairs) {
      const ia = a.asleep ? 0 : a.im, ib = b.asleep ? 0 : b.im, ja = a.asleep ? 0 : a.ii, jb = b.asleep ? 0 : b.ii;
      for (const c of points) {
        c.ax = c.x - a.x; c.ay = c.y - a.y; c.bx = c.x - b.x; c.by = c.y - b.y;
        const an = c.ax * c.ny - c.ay * c.nx, bn = c.bx * c.ny - c.by * c.nx, at = c.ax * c.nx + c.ay * c.ny, bt = c.bx * c.nx + c.by * c.ny;
        c.mn = 1 / (ia + ib + an * an * ja + bn * bn * jb || 1); c.mt = 1 / (ia + ib + at * at * ja + bt * bt * jb || 1);
        const vn = (b.vx - b.w * c.by - a.vx + a.w * c.ay) * c.nx + (b.vy + b.w * c.bx - a.vy - a.w * c.ax) * c.ny;
        c.push = Math.min(140, .16 / STEP * Math.max(0, c.deep - SLOP));
        c.bounce = c.fresh && vn < -170 ? -vn * .16 : 0; c.push = Math.max(c.push, c.bounce);
        if (c.fresh && vn < -60) hits.push({ a, b, x: c.x, y: c.y, v: -vn });
        c.grip = grip;
        apply(a, b, c, c.pn * c.nx - c.pt * c.ny, c.pn * c.ny + c.pt * c.nx, ia, ib, ja, jb);
      }
    }
    const joints = w.joints.filter(j => !j.b.asleep);
    for (const j of joints) ready(j);
    const solve = push => {
      for (const j of joints) pull(j);
      for (const { a, b, points } of pairs) {
        const ia = a.asleep ? 0 : a.im, ib = b.asleep ? 0 : b.im, ja = a.asleep ? 0 : a.ii, jb = b.asleep ? 0 : b.ii;
        for (const c of points) {
          let vx = b.vx - b.w * c.by - a.vx + a.w * c.ay, vy = b.vy + b.w * c.bx - a.vy - a.w * c.ax;
          const most = c.grip * c.pn, was = c.pt;
          c.pt = clamp(was - (-vx * c.ny + vy * c.nx) * c.mt, -most, most);
          apply(a, b, c, -(c.pt - was) * c.ny, (c.pt - was) * c.nx, ia, ib, ja, jb);
          vx = b.vx - b.w * c.by - a.vx + a.w * c.ay; vy = b.vy + b.w * c.bx - a.vy - a.w * c.ax;
          const had = c.pn;
          c.pn = Math.max(0, had + ((push ? c.push : c.bounce) - vx * c.nx - vy * c.ny) * c.mn);
          apply(a, b, c, (c.pn - had) * c.nx, (c.pn - had) * c.ny, ia, ib, ja, jb);
        }
      }
    };
    for (let i = 0; i < ROUNDS; i++) solve(true);
    for (const b of all) if (!b.still && !b.asleep) { b.x += b.vx * STEP; b.y += b.vy * STEP; b.a += b.w * STEP; }
    // Pushing things apart must not leave them with any speed.
    for (let i = 0; i < 5; i++) solve(false);
    for (const { a, b } of pairs) { if (a.round && !a.held) a.w *= .988; if (b.round && !b.held) b.w *= .988; }
    for (const b of all) if (!b.still && !b.asleep) settle(b);
    sunk();
    sleep();
  }
  // Something pressed deep into something else may not fall asleep like that. If a
  // shelf cannot push it out within a moment, it drops past the front of the shelf.
  function sunk() {
    for (const b of all) b.deep = 0;
    for (const { a, b, points } of pairs) for (const c of points) if (c.deep > 4) {
      const one = a.still ? b : a, two = a.still ? a : b;
      one.deep = Math.max(one.deep, c.deep); if (!two.still) two.deep = Math.max(two.deep, c.deep);
      if (two.board && one.sunk > .8 && !one.held) (one.pass ??= new Set()).add(two);
    }
    for (const b of all) if (!b.still && !b.asleep) b.sunk = b.deep ? (b.sunk ?? 0) + STEP : 0;
  }
  function apply(a, b, c, x, y, ia, ib, ja, jb) {
    a.vx -= x * ia; a.vy -= y * ia; a.w -= (c.ax * y - c.ay * x) * ja;
    b.vx += x * ib; b.vy += y * ib; b.w += (c.bx * y - c.by * x) * jb;
  }
  // A joint pulls one spot on a thing towards a target.
  function ready(j) {
    const b = j.b, c = Math.cos(b.a), s = Math.sin(b.a), om = j.tight ?? 34, k = b.mass * om * om, d = 2 * b.mass * .9 * om;
    j.rx = j.lx * c - j.ly * s; j.ry = j.lx * s + j.ly * c;
    j.g = 1 / (STEP * (d + STEP * k)); const beta = STEP * k * j.g;
    const k11 = b.im + b.ii * j.ry * j.ry + j.g, k12 = -b.ii * j.rx * j.ry, k22 = b.im + b.ii * j.rx * j.rx + j.g, det = 1 / (k11 * k22 - k12 * k12);
    j.m = [k22 * det, -k12 * det, k11 * det];
    j.cx = (b.x + j.rx - j.x) * beta; j.cy = (b.y + j.ry - j.y) * beta;
    b.w *= j.calm ?? .985; j.px = j.py = 0;
  }
  function pull(j) {
    const b = j.b, x = -(b.vx - b.w * j.ry + j.cx + j.g * j.px), y = -(b.vy + b.w * j.rx + j.cy + j.g * j.py);
    let ix = j.m[0] * x + j.m[1] * y, iy = j.m[1] * x + j.m[2] * y;
    const ox = j.px, oy = j.py, most = b.mass * (j.force ?? 26000) * STEP;
    j.px += ix; j.py += iy;
    const l = Math.hypot(j.px, j.py); if (l > most) { j.px *= most / l; j.py *= most / l; }
    ix = j.px - ox; iy = j.py - oy;
    b.vx += ix * b.im; b.vy += iy * b.im; b.w += (j.rx * iy - j.ry * ix) * b.ii;
  }
  function sleep() {
    const root = new Map(), up = b => { while (root.get(b) !== b) b = root.get(b); return b; };
    for (const b of all) if (!b.still && !b.asleep) {
      root.set(b, b);
      // Something that has only trembled for a while is calmed down.
      const speed = b.vx * b.vx + b.vy * b.vy;
      if (b.lively > 0) b.lively -= STEP;
      b.tired = b.held || b.lively > 0 && speed > 9 || speed > 2500 || b.w * b.w > 1.4 ? 0 : (b.tired ?? 0) + STEP;
      if (b.tired > 1) { b.vx *= .93; b.vy *= .93; b.w *= .93; }
      b.rest = b.lively > 0 && speed > 9 || b.sunk > 0 && b.sunk < 5 ? 0 : b.tired > 2.4 ? b.rest + STEP : b.held || b.vx * b.vx + b.vy * b.vy > 70 || b.w * b.w > .006 ? 0 : b.rest + STEP;
    }
    for (const { a, b } of pairs) if (root.has(a) && root.has(b)) { const p = up(a), q = up(b); if (p !== q) root.set(p, q); }
    const least = new Map();
    for (const b of root.keys()) { const r = up(b); least.set(r, Math.min(least.get(r) ?? Infinity, b.rest)); }
    for (const b of root.keys()) if (least.get(up(b)) > .35) { b.asleep = true; b.vx = b.vy = b.w = 0; }
  }
  return w;
}
export { STEP };
