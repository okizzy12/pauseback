// Solid, glossy things without WebGL. A thing is a stack of rounded layers. Each
// pixel keeps the direction its surface faces; the light in the room is applied
// afterwards, for whatever angle the thing is at, so highlights, shaded sides and
// bounce light stay where the room puts them while the thing turns.
export const STEPS = 48;
const LUT = 256;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

// How much light comes back from a surface that faces (x, y), for each material.
// 0 glossy, 1 matte, 2 satin.
const MATERIAL = [[1, 1], [0, .1], [.3, .45]];
let table;
function lights() {
  if (table) return table;
  table = MATERIAL.map(([gloss, sheen]) => {
    const t = new Float32Array(LUT * LUT * 6);
    for (let j = 0; j < LUT; j++) for (let i = 0; i < LUT; i++) {
      let x = (i + .5) / LUT * 2 - 1, y = (j + .5) / LUT * 2 - 1;
      const far = Math.hypot(x, y);
      if (far > .998) { x *= .998 / far; y *= .998 / far; }
      const z = Math.sqrt(1 - x * x - y * y);
      const facing = clamp((-.74 * y + .67 * z + .2) / 1.2, 0, 1), sky = .5 - .5 * y, low = clamp(.9 * y + .12 * z, 0, 1);
      // What a mirror here would show: a broad lamp above, its glow, and light off the floor.
      const ry = 2 * z * y, rx = 2 * z * x, rz = 2 * z * z - 1;
      const lamp = -.80 * ry + .60 * rz, floor = .86 * ry + .42 * rz + .12 * rx;
      const shine = gloss * (.92 * smooth(.915, .972, lamp) + .2 * smooth(.45, 1, lamp)) + sheen * .16 * smooth(.2, 1, lamp);
      const under = gloss * .3 * smooth(.86, .97, floor), edge = (.1 + .3 * gloss) * (1 - z) ** 3;
      const o = (j * LUT + i) * 6;
      t[o] = .28 * sky + .07 + .86 * facing + .06 * low;
      t[o + 1] = .32 * sky + .12 + .82 * facing + .17 * low;
      t[o + 2] = .36 * sky + .28 + .66 * facing + .44 * low;
      t[o + 3] = 255 * (shine + .35 * under + edge * sky * .5);
      t[o + 4] = 255 * (shine + .62 * under + edge * sky * .7);
      t[o + 5] = 255 * (shine + under + edge * sky);
    }
    return t;
  });
  return table;
}

const surface = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// Distance from every pixel inside a shape to its edge.
function depths(alpha, w, h) {
  const big = 1e9, grid = new Float64Array(w * h), n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < grid.length; i++) grid[i] = alpha[i] > .5 ? big : 0;
  const line = (from, step, count) => {
    for (let q = 0; q < count; q++) f[q] = grid[from + q * step];
    let k = 0; v[0] = 0; z[0] = -big; z[1] = big;
    for (let q = 1; q < count; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = big;
    }
    k = 0;
    for (let q = 0; q < count; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
    for (let q = 0; q < count; q++) grid[from + q * step] = d[q];
  };
  for (let x = 0; x < w; x++) line(x, w, h);
  for (let y = 0; y < h; y++) line(y * w, 1, w);
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = grid[i] ? Math.max(0, Math.sqrt(grid[i]) - 1 + alpha[i]) : 0;
  return out;
}
function soften(a, w, h, r, times = 2) {
  r = Math.max(1, Math.round(r));
  const line = new Float32Array(Math.max(w, h));
  const run = (from, step, count) => {
    let sum = 0;
    for (let q = -r; q <= r; q++) sum += q >= 0 && q < count ? a[from + q * step] : 0;
    for (let q = 0; q < count; q++) {
      line[q] = sum / (2 * r + 1);
      sum += (q + r + 1 < count ? a[from + (q + r + 1) * step] : 0) - (q - r >= 0 ? a[from + (q - r) * step] : 0);
    }
    for (let q = 0; q < count; q++) a[from + q * step] = line[q];
  };
  while (times--) { for (let y = 0; y < h; y++) run(y * w, 1, w); for (let x = 0; x < w; x++) run(x, w, h); }
  return a;
}

const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif';
function trace(g, layer) {
  g.lineJoin = g.lineCap = 'round';
  if (layer.text) {
    const [text, size, x = 0, y = 0, weight = 800] = layer.text;
    g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const m = g.measureText(text);
    g.fillText(text, x + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    return;
  }
  for (const one of [layer.d].flat()) {
    const { d, line, solid } = one.d ? one : { ...layer, d: one }, path = new Path2D(d);
    if (line) { g.lineWidth = line; g.stroke(path); }
    if (!line || solid) g.fill(path, 'evenodd');
  }
}

function hullOf(alpha, w, h, px, pad, cx, cy) {
  const points = [];
  for (let y = 0; y < h; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < w; x++) if (alpha[y * w + x] > .5) { if (a < 0) a = x; b = x; }
    if (a >= 0) points.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]);
  }
  points.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = list => { const out = []; for (const p of list) { while (out.length > 1 && (out.at(-1)[0] - out.at(-2)[0]) * (p[1] - out.at(-2)[1]) - (out.at(-1)[1] - out.at(-2)[1]) * (p[0] - out.at(-2)[0]) <= 0) out.pop(); out.push(p); } out.pop(); return out; };
  const hull = [...half(points), ...half(points.reverse())];
  // Drop the corner that matters least until few enough are left.
  const size = Math.max(w, h);
  for (;;) {
    let least = Infinity, at = 0;
    hull.forEach((p, i) => { const a = hull.at(i - 1), b = hull[(i + 1) % hull.length], area = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])); if (area < least) { least = area; at = i; } });
    if (hull.length <= 4 || (hull.length <= 16 && least > size * size * .0022)) break;
    hull.splice(at, 1);
  }
  return hull.map(([x, y]) => [x / px - pad - cx, y / px - pad - cy]);
}

const rgb = hex => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

// spec: { w, h, layers }, with layers in units around the middle. px: pixels a unit.
export function solid(spec, px) {
  const pad = 3, W = Math.ceil((spec.w + pad * 2) * px), H = Math.ceil((spec.h + pad * 2) * px), size = W * H;
  const canvas = surface(W, H), g = canvas.getContext('2d', { willReadFrequently: true });
  const place = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(px, 0, 0, px, (spec.w / 2 + pad) * px, (spec.h / 2 + pad) * px); g.fillStyle = g.strokeStyle = '#000'; };
  const read = () => { const data = g.getImageData(0, 0, W, H).data, a = new Float32Array(size); for (let i = 0; i < size; i++) a[i] = data[i * 4 + 3] / 255; return a; };
  const sx = new Float32Array(size), sy = new Float32Array(size), color = new Float32Array(size * 3), kind = new Uint8Array(size);
  let base, rim;
  for (const layer of spec.layers) {
    if (layer.paint) { // Flat colour: a printed label, a stripe of tape.
      place(); layer.paint(g, FONT);
      const data = g.getImageData(0, 0, W, H).data;
      for (let i = 0; i < size; i++) { const a = data[i * 4 + 3] / 255; if (a) for (let c = 0; c < 3; c++) color[i * 3 + c] += (data[i * 4 + c] - color[i * 3 + c]) * a; }
      continue;
    }
    place(); trace(g, layer);
    const alpha = read();
    if (base) for (let i = 0; i < size; i++) alpha[i] = Math.min(alpha[i], base[i]);
    const d = depths(alpha, W, H), r = Math.max(1, layer.r * px), hill = new Float32Array(size);
    for (let i = 0; i < size; i++) if (d[i]) { const t = Math.min(1, d[i] / r); hill[i] = r * Math.sqrt(1 - (1 - t) ** 2); }
    soften(hill, W, H, Math.max(1, px * (layer.soft ?? clamp(layer.r * .16, .8, 2.6))));
    const [red, green, blue] = rgb(layer.c), mat = layer.m ?? spec.m ?? 0, crown = layer.crown ?? spec.crown ?? .16, way = layer.sink ? -1 : 1;
    if (!base) {
      base = alpha; rim = d;
    } else {
      const dark = soften(alpha.slice(), W, H, (layer.up ?? 2.4) * px, 2), much = layer.sink ? 0 : .5;
      for (let i = 0; i < size; i++) if (dark[i] > .01 && alpha[i] < 1) { const k = 1 - much * dark[i] * (1 - alpha[i]); color[i * 3] *= k * k; color[i * 3 + 1] *= k; color[i * 3 + 2] *= 1 - (1 - k) * .7; }
    }
    const shade = layer.sink ? soften(alpha.slice(), W, H, 2.2 * px, 2) : null;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, a = alpha[i];
      if (!a) continue;
      if (a > .4) {
        sx[i] = way * -(hill[i + 1] - hill[i - 1]) * .5 + way * crown * ((x / W) * 2 - 1);
        sy[i] = way * -(hill[i + W] - hill[i - W]) * .5 + way * crown * ((y / H) * 2 - 1);
        kind[i] = mat;
      }
      const k = shade ? .55 + .45 * Math.min(1, shade[i]) ** 2 : 1;
      color[i * 3] += (red * k - color[i * 3]) * a;
      color[i * 3 + 1] += (green * k - color[i * 3 + 1]) * a;
      color[i * 3 + 2] += (blue * k - color[i * 3 + 2]) * a;
    }
  }
  // Keep only the pixels that are there, with their directions ready to turn.
  const list = []; for (let i = 0; i < size; i++) if (base[i] > .004) list.push(i);
  const count = list.length, at = Int32Array.from(list), nx = new Float32Array(count), ny = new Float32Array(count), ex = new Float32Array(count), ey = new Float32Array(count), edge = new Uint8Array(count);
  const wide = 9 * px, side = spec.side ? rgb(spec.side) : null, slope = soften(rim.slice(), W, H, px, 2);
  for (let k = 0; k < count; k++) {
    const i = at[k], long = Math.hypot(sx[i], sy[i], 1);
    nx[k] = sx[i] / long; ny[k] = sy[i] / long;
    if (rim[i] < wide) {
      edge[k] = 1;
      const x = -((slope[i + 1] || 0) - (slope[i - 1] || 0)), y = -((slope[i + W] || 0) - (slope[i - W] || 0)), l = Math.hypot(x, y) || 1;
      ex[k] = x / l * .96; ey[k] = y / l * .96;
    }
  }
  const outer = rgb(spec.side || spec.layers[0].c);
  const cache = new Map();
  const made = {
    w: W / px, h: H / px, px, spec, cache, hull: hullOf(base, W, H, px, pad, spec.w / 2, spec.h / 2),
    shadow: null, count,
    // The picture of it with the light coming from step/STEPS of a turn.
    light(step) {
      let pair = cache.get(step);
      if (pair) return pair;
      const tables = lights(), turn = step / STEPS * Math.PI * 2, cos = Math.cos(turn), sin = Math.sin(turn);
      const front = new ImageData(W, H), back = new ImageData(W, H), f = front.data, b = back.data;
      for (let k = 0; k < count; k++) {
        const i = at[k], o = i * 4, c = i * 3, t = tables[kind[i]], alpha = base[i] * 255;
        let x = nx[k], y = ny[k];
        let u = ((y * cos + x * sin + 1) * 127.99 | 0) * LUT + ((x * cos - y * sin + 1) * 127.99 | 0); u *= 6;
        f[o] = color[c] * t[u] + t[u + 3]; f[o + 1] = color[c + 1] * t[u + 1] + t[u + 4]; f[o + 2] = color[c + 2] * t[u + 2] + t[u + 5]; f[o + 3] = alpha;
        if (edge[k]) {
          x = ex[k]; y = ey[k];
          u = ((y * cos + x * sin + 1) * 127.99 | 0) * LUT + ((x * cos - y * sin + 1) * 127.99 | 0); u *= 6;
          b[o] = (outer[0] * t[u] + t[u + 3] * .3) * .86; b[o + 1] = (outer[1] * t[u + 1] + t[u + 4] * .3) * .88; b[o + 2] = (outer[2] * t[u + 2] + t[u + 5] * .3) * .93;
        } else { b[o] = outer[0] * .4; b[o + 1] = outer[1] * .45; b[o + 2] = outer[2] * .55; }
        b[o + 3] = alpha;
      }
      pair = { front: surface(W, H), back: surface(W, H) };
      pair.front.getContext('2d').putImageData(front, 0, 0);
      pair.back.getContext('2d').putImageData(back, 0, 0);
      cache.set(step, pair);
      return pair;
    }
  };
  // A soft, dark copy for shadows, at a quarter of the size.
  const q = .5, grow = 14, sw = Math.ceil((spec.w + grow * 2) * q), sh = Math.ceil((spec.h + grow * 2) * q), small = surface(sw, sh), s = small.getContext('2d', { willReadFrequently: true });
  s.drawImage((() => { place(); trace(g, spec.layers[0]); return canvas; })(), (grow - pad) * q, (grow - pad) * q, W / px * q, H / px * q);
  const pixels = s.getImageData(0, 0, sw, sh), a = new Float32Array(sw * sh);
  for (let i = 0; i < a.length; i++) a[i] = pixels.data[i * 4 + 3];
  soften(a, sw, sh, 2, 3);
  for (let i = 0; i < a.length; i++) { pixels.data[i * 4] = 4; pixels.data[i * 4 + 1] = 10; pixels.data[i * 4 + 2] = 38; pixels.data[i * 4 + 3] = a[i]; }
  s.putImageData(pixels, 0, 0);
  made.shadow = { canvas: small, w: spec.w + grow * 2, h: spec.h + grow * 2 };
  return made;
}
