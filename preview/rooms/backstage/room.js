// Backstage: the page's letters and parts are caught rehearsing. They freeze,
// hurry back to their marks, and the curtain is pulled. Behind it the visitor
// has a torch: whatever the light touches holds still, the rest carries on.
const LETTERS = [...'Howtouseit'];
// Orders the letters are found in. -1 is a space.
const RIGHT = [0, 1, 2, -1, 3, 4, -1, 5, 6, 7, -1, 8, 9];
const WRONG = [
  [0, 1, 2, -1, 3, 4, -1, 6, 5, 7, -1, 8, 9],
  [2, 0, 1, -1, 3, 4, -1, 5, 6, 7, -1, 8, 9],
  [8, 9, -1, 3, 4, -1, 5, 6, 7, -1, 0, 1, 2]
];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t * t * (3 - 2 * t);
const hop = t => 4 * t * (1 - t);
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

let host, root, life, timers, frame, last, seen, audio, out;
let W, H, s, plan, parts, letters, mode, order, permAt, groupLit, goingHome, light, aim, torchR;
let catches, lastMove, showAt, showTime, showMix, restless, moved, wrongNext, still, prompted;
const $ = name => root.querySelector('.bs-' + name);

const WHITE = '<linearGradient id="bsw" x1="0" y1="0" x2="1" y2="1"><stop offset=".15" stop-color="#fff"/><stop offset=".62" stop-color="#d3e2ff"/><stop offset="1" stop-color="#7ea4f0"/></linearGradient>';
const BLUE = '<linearGradient id="bsb" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6fc0ff"/><stop offset=".45" stop-color="#1663ff"/><stop offset="1" stop-color="#0722a0"/></linearGradient>';
const draw = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

const ART = {
  arrow: [112, 160, '<path d="M14 9v118q0 9 7 3l25-22 20 41q4 7 11 4l13-6q7-4 4-11L75 96l32-2q10-1 3-8L26 5Q14-4 14 9Z" transform="translate(5 5)" fill="#1c43ae"/><path d="M14 9v118q0 9 7 3l25-22 20 41q4 7 11 4l13-6q7-4 4-11L75 96l32-2q10-1 3-8L26 5Q14-4 14 9Z" fill="url(#bsw)"/>'],
  play: [124, 128, '<path d="M20 20q0-16 14-8l74 44q12 8 0 16l-74 44q-14 8-14-8Z" transform="translate(5 6)" fill="#061c84"/><path d="M20 20q0-16 14-8l74 44q12 8 0 16l-74 44q-14 8-14-8Z" fill="url(#bsb)"/><path d="M31 30v36" stroke="#fff" stroke-opacity=".65" stroke-width="7" stroke-linecap="round"/>'],
  bar: [56, 138, '<rect x="5" y="5" width="51" height="133" rx="25" fill="#2f59c9"/><rect width="51" height="133" rx="25" fill="url(#bsw)"/><path d="M14 30v44" stroke="#fff" stroke-width="7" stroke-linecap="round"/>'],
  spool: [96, 96, '<circle cx="48" cy="48" r="47" fill="url(#bsb)"/><circle cx="48" cy="48" r="38" fill="none" stroke="#9fd0ff" stroke-opacity=".45" stroke-width="1.5"/><circle cx="48" cy="48" r="32" fill="none" stroke="#9fd0ff" stroke-opacity=".3" stroke-width="1.5"/><circle cx="48" cy="48" r="24" fill="#dfeaff"/><circle cx="48" cy="48" r="18" fill="#12308f"/><path d="M66 79l11-9" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'],
  dot: [36, 36, '<circle cx="18" cy="18" r="18" fill="url(#bsw)"/><circle cx="12" cy="11" r="4" fill="#fff"/>'],
  phones: [150, 158, '<path d="M28 96V72a47 47 0 0 1 94 0v24" fill="none" stroke="#0a2a9c" stroke-width="19" transform="translate(4 4)"/><path d="M28 96V72a47 47 0 0 1 94 0v24" fill="none" stroke="url(#bsb)" stroke-width="19"/><path d="M34 62q6-27 32-32" fill="none" stroke="#c9e6ff" stroke-width="5" stroke-linecap="round"/><rect x="9" y="76" width="46" height="80" rx="23" fill="#2f59c9"/><rect x="6" y="73" width="45" height="80" rx="22" fill="url(#bsw)"/><rect x="102" y="76" width="46" height="80" rx="23" fill="#2f59c9"/><rect x="99" y="73" width="45" height="80" rx="22" fill="url(#bsw)"/>']
};

// What each part gets up to in the dark, as an offset from its mark.
// All of it is a function of the part's own clock, so freezing it is exact.
const ACTS = {
  arrow(t) {
    t %= 8;
    const reach = plan.ladder.x - plan.home.arrow.x, top = plan.ladder.h * .93, up = plan.home.arrow.y - plan.ladder.y;
    if (t < 1.6) { const u = t / 1.6; return { x: reach * u, y: -up * u - 34 * s * hop(u * 4 % 1), r: 5 * Math.sin(u * 25) }; }
    if (t < 4) { const u = (t - 1.6) / 2.4, n = u * 7, step = (Math.floor(n) + ease(n % 1)) / 7; return { x: reach, y: -up - top * step, r: 7 * Math.sin(n * Math.PI) }; }
    if (t < 5.6) return { x: reach, y: -up - top, r: 11 * Math.sin((t - 4) * 6) * Math.min(1, 5.8 - t) };
    if (t < 6.1) { const u = (t - 5.6) / .5; return { x: reach, y: -up - top * (1 - u * u), r: 0 }; }
    const u = (t - 6.1) / 1.9;
    return { x: reach * (1 - u), y: -up * (1 - u) - 34 * s * hop(Math.min(.999, u) * 4 % 1), r: -5 * Math.sin(u * 25) };
  },
  play: t => ({ x: Math.sin(t * .9) * 46 * s, y: -7 * s, r: Math.sin(t * 2.3) * 9, sx: Math.cos(t * 5.5) }),
  barA(t) { return leap(t, 0); },
  barB(t) { return leap(t, 1); },
  spool(t) { const x = Math.sin(t * .8) * plan.roll; return { x, r: x / (48 * s) * 57.3 }; },
  dot0: t => juggle(t, 0), dot1: t => juggle(t, 1), dot2: t => juggle(t, 2),
  phones: t => ({ y: Math.sin(t * .9) * 34 * s, r: Math.sin(t * 2) * 7 })
};
function leap(t, second) {
  t = t * 1.35 % 4.6;
  const d = 74 * s, [a, b] = second ? [1, 2.3] : [0, 3.3];
  const go = part(t, a, a + .9), back = part(t, b, b + .9), x = (ease(go) - ease(back)) * 2 * d;
  return { x, y: -(hop(go) + hop(back)) * 185 * s, r: (go - back) * 360 * (go < 1 || back > 0 ? 1 : 0) };
}
function juggle(t, i) {
  const u = (t * .95 + i / 3) % 1, side = Math.floor(t * .95 + i / 3) % 2 ? -1 : 1;
  return { x: (1 - i) * 42 * s + side * (u - .5) * 120 * s, y: -hop(u) * 150 * s - 16 * s };
}
// The same parts when they believe nobody is there.
function routine(name, t) {
  const beat = t * 2.15, u = beat % 1, bow = part(t, 11.6, 12.1) * (1 - part(t, 13, 13.4));
  const hopping = hop(u) * (1 - bow);
  switch (name) {
    case 'arrow': return { y: -hop(beat / 2 % 1) * 170 * s * (1 - bow), r: ease(beat / 2 % 1) * 360 + bow * 24 };
    case 'play': return { y: -hopping * 40 * s, sx: bow ? 1 : Math.cos(beat * Math.PI), r: bow * 18 };
    case 'barA': return { y: -(Math.floor(beat) % 2 ? hopping : 0) * 95 * s, r: bow * 16 };
    case 'barB': return { y: -(Math.floor(beat) % 2 ? 0 : hopping) * 95 * s, r: bow * 16 };
    case 'spool': { const x = Math.sin(t * 1.1) * plan.roll * 1.15 * (1 - bow); return { x, r: x / (48 * s) * 57.3 }; }
    case 'phones': return { y: (Math.sin(beat * Math.PI) * 24 + 26 + bow * 40) * s, r: Math.sin(beat * Math.PI / 2) * 9 * (1 - bow) };
    default: {
      if (name.startsWith('dot')) return juggle(t * 1.5, Number(name[3]));
      const i = Number(name);
      const wave = Math.max(0, Math.sin(beat * Math.PI - i * .55));
      return { y: -wave * 62 * s * (1 - bow), r: (i % 2 ? 1 : -1) * 13 * wave * (1 - bow) + bow * 14 };
    }
  }
}

/* Sound, only ever started by a click, tap or key inside the scene. */
function wake() {
  if (!audio) {
    audio = new AudioContext();
    out = audio.createGain();
    out.gain.value = .32;
    out.connect(audio.destination);
  }
  audio.resume().catch(() => {});
}
function tone(freq, length, loud, type = 'sine', slide = 1, delay = 0) {
  if (!audio || audio.state !== 'running' && delay === 0 && audio.currentTime > 0 || !seen) return;
  const at = audio.currentTime + delay, osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(freq * slide, at + length);
  gain.gain.setValueAtTime(loud, at);
  gain.gain.exponentialRampToValueAtTime(.0001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length);
}
function rustle(length, loud, freq) {
  if (!audio || !seen) return;
  const n = Math.floor(audio.sampleRate * length), buffer = audio.createBuffer(1, n, audio.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n) ** 2;
  const src = audio.createBufferSource(), band = audio.createBiquadFilter(), gain = audio.createGain();
  src.buffer = buffer;
  band.type = 'bandpass';
  band.frequency.value = freq;
  gain.gain.value = loud;
  src.connect(band).connect(gain).connect(out);
  src.start();
}
const clunk = () => { tone(150, .13, .9, 'square', .35); tone(900, .03, .25, 'square', .5); };
const tap = i => tone(420 + 60 * (i % 5), .05, .35, 'triangle', .6);

function later(ms, run) {
  const id = setTimeout(() => { timers.delete(id); run(); }, ms);
  timers.add(id);
}
function say(text) {
  const line = $('say');
  if (line.textContent !== text) line.textContent = text;
}

/* The room itself, drawn once per size. */
function makePlan() {
  W = root.clientWidth;
  H = root.clientHeight;
  const slim = W < 700;
  s = slim ? clamp(Math.min(W / 375, H / 760), .8, 1.25) * .62 : clamp(Math.min(W / 1280, H / 800), .55, 1.2);
  torchR = slim ? 118 : 190 * s;
  const at = (x, y) => ({ x: x * W, y: y * H });
  plan = slim ? {
    slim, font: Math.min(W * .25, H * .125), rows: [.335 * H, .475 * H], mid: W / 2, floor: .63 * H, roll: W * .25,
    shelf: [W * .06, W * .94], ladder: { ...at(.86, .7), h: .23 * H }, crate: at(.5, .745),
    home: { phones: at(.175, .225), arrow: at(.66, .76), play: at(.2, .745), barA: at(.17, .885), barB: { x: .17 * W + 74 * s, y: .885 * H }, spool: at(.66, .885) }
  } : {
    slim, font: 150 * s, rows: [.52 * H], mid: W * .485, floor: .71 * H, roll: W * .1,
    shelf: [W * .485 - 500 * s, W * .485 + 500 * s], ladder: { x: W * .905, y: .79 * H, h: 400 * s }, crate: at(.485, .815),
    home: { phones: at(.108, .36), arrow: at(.765, .855), play: at(.625, .83), barA: at(.275, .845), barB: { x: .275 * W + 74 * s, y: .845 * H }, spool: at(.155, .91) }
  };
  const box = plan.crate, top = box.y - 78 * s;
  for (const i of [0, 1, 2]) plan.home['dot' + i] = { x: box.x + (i - 1) * 42 * s, y: top + 4 * s };
}
function scenery() {
  const { floor, rows, shelf, ladder, crate } = plan, out = [];
  const add = text => out.push(text);
  add(`<defs>${WHITE}${BLUE}
    <linearGradient id="bswall" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#2f62d8"/><stop offset=".6" stop-color="#1a3fa6"/><stop offset="1" stop-color="#102c80"/></linearGradient>
    <linearGradient id="bsfloor" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#16348f"/><stop offset=".12" stop-color="#2450bd"/><stop offset="1" stop-color="#3a70e6"/></linearGradient>
    <linearGradient id="bsbeam" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#bcd3ff"/><stop offset=".3" stop-color="#7ea3ee"/><stop offset="1" stop-color="#3c64c4"/></linearGradient>
    <linearGradient id="bspost" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#c3d7ff"/><stop offset=".4" stop-color="#86a8ee"/><stop offset="1" stop-color="#456dcc"/></linearGradient></defs>`);
  add(`<rect width="${W}" height="${floor}" fill="url(#bswall)"/>`);
  for (let x = 0; x < W; x += 92 * s) add(`<path d="M${x} 0V${floor}" stroke="#0c2774" stroke-opacity=".55" stroke-width="2"/><path d="M${x + 2} 0V${floor}" stroke="#6f9bf5" stroke-opacity=".22"/>`);
  // The three popups of the page, from behind: canvas on a frame.
  const wide = plan.slim ? W * .4 : 250 * s, tall = wide * 1.36, base = floor + 6 * s, t = 13 * s;
  for (const [i, x] of (plan.slim ? [.24, .76] : [.235, .485, .735]).entries()) {
    const left = x * W - wide / 2, up = base - tall - (plan.slim ? 60 * s : 0);
    add(`<rect x="${left + 12 * s}" y="${up + 14 * s}" width="${wide}" height="${base - up - 8 * s}" rx="${26 * s}" fill="#081d62" fill-opacity=".5"/>
      <rect x="${left}" y="${up}" width="${wide}" height="${base - up}" rx="${26 * s}" fill="#3b6fe4"/>
      <path d="M${left + 20 * s} ${up + (base - up) * .5}L${left + wide - 20 * s} ${base - 14 * s}" stroke="#2a55bf" stroke-width="${t}"/>
      <path d="M${left + 8 * s} ${up + (base - up) * .5}H${left + wide - 8 * s}" stroke="url(#bsbeam)" stroke-width="${t}"/><path d="M${left + 8 * s} ${up + (base - up) * .5}h${wide - 16 * s}" stroke="#86a8ee" stroke-width="${t}"/>
      <rect x="${left + t / 2}" y="${up + t / 2}" width="${wide - t}" height="${base - up - t}" rx="${20 * s}" fill="none" stroke="#9db9f4" stroke-width="${t}"/>
      <path d="M${left + 24 * s} ${up + 2}h${wide - 48 * s}" stroke="#dbe7ff" stroke-width="2"/>`);
    if (i === 1 || plan.slim) add(`<path d="M${left + wide * .5} ${up + t}v${(base - up) * .5 - t * 1.5}" stroke="#86a8ee" stroke-width="${t * .8}"/>`);
  }
  // Floor boards run to one vanishing point.
  add(`<rect y="${floor}" width="${W}" height="${H - floor}" fill="url(#bsfloor)"/>`);
  for (let i = -16; i <= 16; i++) add(`<path d="M${W / 2 + i * 62 * s} ${floor}L${W / 2 + i * 158 * s} ${H}" stroke="#12308c" stroke-opacity=".6" stroke-width="2"/>`);
  add(`<path d="M0 ${floor}H${W}" stroke="#0a2060" stroke-width="${5 * s}"/>`);
  // Marks taped to the floor: where everything belongs.
  for (const name of ['arrow', 'play', 'barA', 'barB', 'spool']) {
    const { x, y } = plan.home[name], r = (name === 'bar' + name[3] ? 32 : 54) * s;
    add(`<path d="M${x - r} ${y - 7 * s}v${9 * s}h${16 * s}M${x + r} ${y - 7 * s}v${9 * s}h${-16 * s}" fill="none" stroke="#e8f1ff" stroke-width="${4.5 * s}"/><ellipse cx="${x + 6 * s}" cy="${y}" rx="${r * .8}" ry="${6 * s}" fill="#061a5c" fill-opacity=".35"/>`);
  }
  // Shelves for the letters.
  for (const y of rows) {
    for (const x of [shelf[0] + 40 * s, shelf[1] - 52 * s]) add(`<path d="M${x} ${y + 12 * s}h${12 * s}v${42 * s}z" fill="#36a"/><path d="M${x} ${y + 12 * s}h${14 * s}v${44 * s}h${-14 * s}z" fill="#3d66c6"/>`);
    add(`<rect x="${shelf[0] + 8 * s}" y="${y + 18 * s}" width="${shelf[1] - shelf[0]}" height="${18 * s}" fill="#071b5e" fill-opacity=".4"/><rect x="${shelf[0]}" y="${y}" width="${shelf[1] - shelf[0]}" height="${20 * s}" rx="${4 * s}" fill="url(#bsbeam)"/>`);
  }
  // Ladder.
  const lw = 74 * s, lx = ladder.x - lw / 2, ly = ladder.y - ladder.h;
  add(`<ellipse cx="${ladder.x + 10 * s}" cy="${ladder.y}" rx="${lw * .7}" ry="${7 * s}" fill="#061a5c" fill-opacity=".4"/>`);
  for (let i = 1; i <= 7; i++) add(`<rect x="${lx}" y="${ladder.y - ladder.h * i / 7.6}" width="${lw}" height="${10 * s}" rx="${4 * s}" fill="#9dbaf6"/><rect x="${lx}" y="${ladder.y - ladder.h * i / 7.6 + 6 * s}" width="${lw}" height="${4 * s}" fill="#4a71cc"/>`);
  for (const x of [lx - 8 * s, lx + lw - 8 * s]) add(`<rect x="${x}" y="${ly}" width="${16 * s}" height="${ladder.h}" rx="${6 * s}" fill="url(#bspost)"/>`);
  // Crate of spare parts, with the loading dots on its lid.
  const cw = 176 * s, ch = 78 * s, cx = crate.x - cw / 2, cy = crate.y - ch;
  add(`<ellipse cx="${crate.x + 10 * s}" cy="${crate.y}" rx="${cw * .56}" ry="${9 * s}" fill="#061a5c" fill-opacity=".4"/><rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="${7 * s}" fill="#2a56c4"/>`);
  for (const i of [0, 1, 2]) add(`<rect x="${cx + 4 * s}" y="${cy + 3 * s + i * 25 * s}" width="${cw - 8 * s}" height="${21 * s}" rx="${4 * s}" fill="url(#bsbeam)"/>`);
  for (const x of [cx, cx + cw - 20 * s]) add(`<rect x="${x}" y="${cy}" width="${20 * s}" height="${ch}" rx="${5 * s}" fill="url(#bspost)"/>`);
  if (!plan.slim) {
    // A tin of the page's blue, and spare round corners leaning on the wall.
    const px = W * .395, py = .9 * H;
    add(`<path d="M${px + 64 * s} ${py - 4 * s}q${60 * s} ${-14 * s} ${92 * s} ${2 * s}q${10 * s} ${13 * s} ${-26 * s} ${14 * s}h${-66 * s}z" fill="#0a45f5"/><path d="M${px + 84 * s} ${py - 2 * s}q${34 * s} ${-8 * s} ${56 * s} 0" fill="none" stroke="#8cc4ff" stroke-width="${3 * s}" stroke-linecap="round"/>
      <rect x="${px}" y="${py - 72 * s}" width="${76 * s}" height="${80 * s}" rx="${8 * s}" fill="url(#bspost)"/><ellipse cx="${px + 38 * s}" cy="${py - 70 * s}" rx="${38 * s}" ry="${11 * s}" fill="#e7efff"/><ellipse cx="${px + 38 * s}" cy="${py - 69 * s}" rx="${31 * s}" ry="${7.5 * s}" fill="#0a45f5"/><path d="M${px + 50 * s} ${py - 64 * s}v${34 * s}q${5 * s} ${9 * s} ${10 * s} 0v${-38 * s}z" fill="#0a45f5"/>`);
    for (const i of [0, 1, 2]) { const x = W * .06 + i * 20 * s, y = floor + 34 * s, r = (104 - i * 20) * s; add(`<path d="M${x} ${y}V${y - r * .4}a${r * .6} ${r * .6} 0 0 1 ${r * .6} ${-r * .6}h${r * .4}" fill="none" stroke="${['#e9f1ff', '#9dbcf8', '#5f8dea'][i]}" stroke-width="${13 * s}" stroke-linecap="round"/>`); }
  }
  // Lamps on a pipe.
  const pipe = plan.slim ? 8 : 22 * s;
  add(`<rect y="${pipe}" width="${W}" height="${9 * s}" fill="url(#bsbeam)"/>`);
  for (const x of plan.lamps) add(`<path d="M${x} ${pipe + 6 * s}v${16 * s}" stroke="#0b2266" stroke-width="${7 * s}"/><path d="M${x - 20 * s} ${pipe + 20 * s}h${40 * s}l${12 * s} ${46 * s}h${-64 * s}z" fill="#0c2468"/><path d="M${x - 16 * s} ${pipe + 24 * s}l${-8 * s} ${36 * s}" stroke="#7ea5f5" stroke-width="${3 * s}" stroke-linecap="round"/><ellipse class="bs-bulb" cx="${x}" cy="${pipe + 66 * s}" rx="${32 * s}" ry="${8 * s}" fill="#eaf4ff"/>`);
  $('set').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${out.join('')}</svg>`;
  $('beams').innerHTML = plan.lamps.map((x, i) => `<i style="left:${x}px;top:${pipe + 66 * s}px;--lean:${[16, 5, -5, -16][i] ?? 0}deg;--d:${i * .18}s"></i>`).join('');
}

function build() {
  makePlan();
  plan.lamps = (plan.slim ? [.3, .7] : [.17, .385, .6, .8]).map(x => x * W);
  scenery();
  const cast = $('cast');
  const before = parts;
  cast.textContent = '';
  parts = {};
  for (const [name, art] of Object.entries({ phones: 'phones', arrow: 'arrow', play: 'play', barA: 'bar', barB: 'bar', dot0: 'dot', dot1: 'dot', dot2: 'dot', spool: 'spool' })) {
    const [w, h, body] = ART[art], element = document.createElement('div');
    element.className = 'bs-part bs-' + art;
    const rope = art === 'phones' ? `<b style="height:${H}px"></b>` : '';
    element.innerHTML = rope + draw(w, h, body);
    element.style.cssText = `width:${w * s}px;height:${h * s}px`;
    if (art === 'phones') element.style.transformOrigin = `50% ${-plan.home.phones.y}px`;
    else if (art === 'arrow' || art === 'play') element.style.transformOrigin = '50% 82%';
    cast.append(element);
    parts[name] = { name, element, w: w * s, h: h * s, k: 0, clock: { arrow: 4.4, barA: .3, barB: .3, play: .1 }[name] ?? .8, lit: 0, dark: 0, wait: .4 + Math.random() * 1.6, x: 0, y: 0, ...(before?.[name] && { k: before[name].k, clock: before[name].clock }) };
  }
  letters = LETTERS.map((text, i) => {
    const element = document.createElement('span');
    element.className = 'bs-letter';
    element.textContent = text;
    element.style.fontSize = plan.font + 'px';
    cast.append(element);
    return { i, name: String(i), element, w: element.offsetWidth, h: plan.font * .74, p: 1, pause: 0, from: null, to: null, x: 0, y: 0 };
  });
  arrange(order, true);
}
function places(list) {
  const gap = plan.font * .012, space = plan.font * .27, lines = [[]];
  let spaces = 0;
  for (const i of list) {
    if (i < 0 && ++spaces === 2 && plan.rows.length > 1) lines.push([]);
    else lines.at(-1).push(i);
  }
  const spots = [];
  lines.forEach((line, row) => {
    const wide = line.reduce((sum, i) => sum + (i < 0 ? space : letters[i].w + gap), 0);
    let x = plan.mid - wide / 2;
    for (const i of line) {
      if (i < 0) { x += space; continue; }
      spots[i] = { x: x + letters[i].w / 2, y: plan.rows[row] };
      x += letters[i].w + gap;
    }
  });
  return spots;
}
function arrange(list, now = false) {
  order = list;
  const spots = places(list);
  letters.forEach((letter, i) => {
    const far = letter.to && Math.hypot(spots[i].x - letter.x, spots[i].y - letter.baseY);
    letter.from = now || !letter.to ? spots[i] : { x: letter.x, y: letter.baseY };
    letter.to = spots[i];
    letter.p = now || still || far < 1 ? 1 : 0;
    letter.pause = letter.p ? 0 : Math.random() * .25;
    letter.high = Math.min(plan.font * 1.25, (far || 0) * .5 + plan.font * .25) * (i % 2 ? 1 : .55);
  });
}

/* Every frame. */
function lit(thing) {
  return Math.hypot(thing.x - light.x, thing.y - thing.h / 2 - light.y) < torchR * .8 + Math.min(thing.w, thing.h) * .2;
}
function found() {
  catches++;
  tap(catches);
  if (catches === 7) { prompted = true; say('Now hold still'); }
}
function step(now) {
  frame = 0;
  const dt = Math.min(.04, (now - last) / 1000 || .016);
  last = now;
  const glide = still ? 1 : 1 - Math.exp(-dt * 13);
  light.x += (aim.x - light.x) * glide;
  light.y += (aim.y - light.y) * glide;
  if (mode === 'show') { showTime += dt; showMix = Math.min(1, showMix + dt * 2.4); if (showTime > 13.6) curtainCall(); }
  const rehearse = mode === 'open', hurry = mode === 'hurry', dark = mode === 'dark';
  if (hurry) showMix = Math.max(0, showMix - dt * 2.6);

  for (const a of Object.values(parts)) {
    if (rehearse) a.clock += dt;
    else if (mode === 'freeze') { if (a.name === 'spool' && a.slow > .02) { a.slow *= Math.exp(-dt * 2.3); a.clock += dt * a.slow; } }
    else if (hurry) a.k = Math.max(0, a.k - dt * (still ? 99 : 2.3));
    else if (dark) {
      if (lit(a)) {
        if (!a.lit && a.k > .25) found();
        a.lit += dt;
        a.dark = 0;
        if (a.lit > 1) a.k = Math.max(0, a.k - dt * (still ? 99 : 2.1));
      } else {
        a.lit = 0;
        a.dark += dt;
        if (a.dark > a.wait) { a.k = Math.min(1, a.k + dt * (still ? 99 : .9)); if (!still) a.clock += dt; }
      }
    } else if (mode === 'show') a.k = Math.max(0, a.k - dt * 2);
  }
  if (dark) {
    const inLight = letters.filter(lit), wrong = order !== RIGHT, moving = letters.some(l => l.p < 1);
    if (wrong && inLight.length) {
      if (!groupLit) found();
      groupLit += dt;
      if (groupLit > 1.1) { goingHome = true; arrange(RIGHT); permAt = now + 2200; groupLit = 0; }
    } else if (!inLight.length) {
      groupLit = 0;
      if (!moving && now > permAt) { goingHome = false; arrange(WRONG[wrongNext++ % WRONG.length]); permAt = now + 6500; }
    }
  }
  for (const l of letters) {
    if (l.p >= 1 || mode === 'freeze' || dark && !goingHome && lit(l)) continue;
    l.pause -= dt;
    if (l.pause > 0) continue;
    l.p = Math.min(1, l.p + dt * (hurry ? 2.6 : goingHome ? 2.2 : 1.15));
    if (l.p === 1) tap(l.i);
  }
  pose();
  if (dark && !still && now - lastMove > (prompted ? 2600 : 9000) && restless) startShow();
  else if (dark && still && restless && prompted && now - lastMove > 2600) startShow();
  if (awake()) run();
}
function pose() {
  const show = ease(showMix);
  for (const a of Object.values(parts)) {
    const home = plan.home[a.name], act = ACTS[a.name](a.clock), k = ease(a.k), now = show ? routine(a.name, still ? .25 : showTime) : {};
    const scuttle = a.k > 0 && a.k < 1 && a.name !== 'phones' ? Math.abs(Math.sin(a.k * Math.PI * 3)) * 16 * s : 0;
    a.x = home.x + k * (act.x || 0) + show * (now.x || 0);
    a.y = home.y + k * (act.y || 0) + show * (now.y || 0) - scuttle;
    const turn = k * (act.r || 0) + show * (now.r || 0), flat = (1 + k * ((act.sx ?? 1) - 1)) * (1 + show * ((now.sx ?? 1) - 1));
    a.element.style.transform = `translate3d(${(a.x - a.w / 2).toFixed(1)}px,${(a.y - a.h).toFixed(1)}px,0) rotate(${turn.toFixed(1)}deg) scaleX(${flat.toFixed(3)})`;
  }
  for (const l of letters) {
    const p = ease(l.p), now = show ? routine(l.name, still ? .25 : showTime) : {};
    l.x = l.from.x + (l.to.x - l.from.x) * p;
    l.baseY = l.from.y + (l.to.y - l.from.y) * p;
    l.y = l.baseY - hop(l.p) * (l.high || 0) + show * (now.y || 0);
    const turn = Math.sin(l.p * Math.PI * 2) * 14 + show * (now.r || 0);
    l.element.style.transform = `translate3d(${(l.x - l.w / 2).toFixed(1)}px,${(l.y - plan.font).toFixed(1)}px,0) rotate(${turn.toFixed(1)}deg)`;
  }
  $('dark').style.transform = `translate3d(${(light.x - W * 1.5).toFixed(1)}px,${(light.y - H * 1.5).toFixed(1)}px,0)`;
}
const awake = () => seen && mode !== 'shut' && (!still || mode === 'dark' || mode === 'hurry');
function run() {
  if (!frame && root && awake()) { last = performance.now(); frame = requestAnimationFrame(step); }
}

/* The order things happen in. */
function lights(on) { root.classList.toggle('bs-lit', on); }
function banks(done) {
  const panels = [...root.querySelectorAll('.bs-bank')];
  panels.forEach((panel, i) => later(still ? 0 : i * 230, () => { panel.classList.add('off'); clunk(); }));
  later(still ? 60 : panels.length * 230 + 160, () => {
    lights(false);
    panels.forEach(panel => panel.classList.remove('off'));
    done?.();
  });
}
function opening() {
  mode = 'open';
  order = WRONG[0];
  arrange(order, true);
  for (const a of Object.values(parts)) { a.k = 1; a.slow = 1; }
  lights(true);
  pose();
  run();
  later(still ? 300 : 1300, () => { mode = 'freeze'; });
  later(still ? 1900 : 2450, () => {
    mode = 'hurry';
    arrange(RIGHT);
    run();
    root.classList.add('bs-shut');
    $('lump').classList.add('go');
  });
  later(still ? 2000 : 3500, () => { if (still) curtained(); else peek(); });
}
// One part did not make it behind the curtain in time.
function peek() {
  mode = 'shut';
  const { element, w, h } = parts.spool, x = W * .5, y = plan.home.spool.y;
  element.classList.add('bs-front');
  const at = (d, o = 1) => ({ transform: `translate3d(${x + d - w / 2}px,${y - h}px,0) rotate(${d / (w / 2) * 57.3}deg)`, opacity: o });
  const far = Math.min(W * .32, 330);
  const roll = element.animate([{ ...at(0, 0), easing: 'ease-out' }, { ...at(far * .12), offset: .06 }, { ...at(far), offset: .42, easing: 'linear' }, { ...at(far), offset: .68, easing: 'ease-in' }, { ...at(far * .1), offset: .96 }, at(0, 0)], { duration: 2600 });
  roll.finished.then(() => { if (root) curtained(); }, () => {});
}
function curtained() {
  mode = 'shut';
  parts.spool.element.classList.remove('bs-front');
  $('pull').hidden = false;
  say('Open the curtain');
}
function openCurtain() {
  if (mode !== 'shut' || $('pull').hidden) return;
  wake();
  rustle(.8, .8, 700);
  const keyboard = document.activeElement === $('pull');
  $('pull').hidden = true;
  if (keyboard) $('torch').focus({ preventScroll: true });
  lights(false);
  root.classList.remove('bs-shut');
  root.classList.add('bs-torchlit');
  mode = 'dark';
  for (const a of Object.values(parts)) a.wait = .2 + Math.random() * 1.4;
  permAt = performance.now() + 900;
  lastMove = performance.now();
  restless = true;
  say(matchMedia('(pointer: coarse)').matches ? 'Tap or drag to move the light' : 'Move the light around');
  run();
}
function startShow() {
  mode = 'show';
  showTime = 0;
  moved = 0;
  restless = false;
  goingHome = true;
  if (!still) arrange(RIGHT); else arrange(WRONG[0]);
  root.classList.add('bs-show');
  say('');
  clunk();
  const notes = [0, 4, 7, 12, 7, 4, 9, 12, 5, 9, 12, 17, 7, 11, 14, 19];
  if (audio && !still) for (let i = 0; i < 25; i++) { tone(196 * 2 ** (notes[i % 16] / 12), .3, .3, 'triangle', 1, .3 + i / 2.15); if (i % 2 === 0) tone(98 * 2 ** ([0, 0, 5, 7][(i >> 2) % 4] / 12), .4, .4, 'sine', 1, .3 + i / 2.15); }
  if (still) { showMix = 1; for (const a of Object.values(parts)) a.k = 0; pose(); }
}
function hushTune() {
  // Whatever was scheduled goes with the old output.
  if (!audio) return;
  out.disconnect();
  out = audio.createGain();
  out.gain.value = .32;
  out.connect(audio.destination);
}
function curtainCall() {
  mode = 'hurry';
  root.classList.remove('bs-show');
  later(700, () => { if (mode === 'hurry') backToDark(); });
}
// Seen: full light, everything stops dead, then runs for its mark.
function caught() {
  if (mode === 'freeze' || mode === 'hurry') return;
  hushTune();
  mode = 'freeze';
  for (const a of Object.values(parts)) a.slow = a.name === 'spool' && showMix < .5 ? 1 : 0;
  root.classList.remove('bs-show');
  lights(true);
  clunk();
  run();
  later(1000, () => { mode = 'hurry'; goingHome = true; if (order !== RIGHT) arrange(RIGHT); rustle(.5, .5, 1600); run(); });
  later(2100, () => banks(backToDark));
}
function backToDark() {
  mode = 'dark';
  showMix = 0;
  goingHome = false;
  permAt = performance.now() + 1500;
  lastMove = performance.now();
  for (const a of Object.values(parts)) { a.lit = a.dark = 0; a.wait = .3 + Math.random() * 1.8; }
  say('');
  run();
}
function point(x, y, far) {
  aim = { x: clamp(x, 0, W), y: clamp(y, 0, H) };
  if (mode === 'show') { moved += far; if (moved > 26) caught(); return; }
  if (mode !== 'dark') return;
  lastMove = performance.now();
  if (far > 2) restless = true;
  run();
}

export function open(element, mend) {
  if (root) close();
  host = element;
  life = new AbortController();
  timers = new Set();
  still = calm.matches;
  frame = 0; seen = true; catches = 0; groupLit = 0; showMix = 0; showTime = 0; wrongNext = 1; permAt = Infinity; lastMove = 0;
  goingHome = false; restless = false; prompted = false; parts = null; mode = 'open'; order = WRONG[0];
  root = document.createElement('div');
  root.className = 'bs-stage';
  root.innerHTML = `
    <div class="bs-set" aria-hidden="true"></div>
    <div class="bs-dim" aria-hidden="true"></div>
    <div class="bs-cast" aria-hidden="true"></div>
    <div class="bs-beams" aria-hidden="true"></div>
    <div class="bs-veil" aria-hidden="true"><div class="bs-dark"></div></div>
    <div class="bs-bank" aria-hidden="true"></div><div class="bs-bank" aria-hidden="true"></div><div class="bs-bank" aria-hidden="true"></div>
    <div class="bs-torch" tabindex="0" role="application" aria-label="Torch. Move the light with the arrow keys."></div>
    <div class="bs-curtain bs-left" aria-hidden="true"></div><div class="bs-curtain bs-right" aria-hidden="true"></div>
    <div class="bs-lump" aria-hidden="true"></div>
    <button class="bs-pull" type="button" aria-label="Open the curtain" hidden></button>
    <button class="bs-cord" type="button" aria-label="Turn on the lights"><i></i></button>
    <button class="bs-mend" type="button">Put the page back together</button>
    <p class="bs-say" role="status"></p>`;
  host.append(root);
  build();
  light = { x: W * .5, y: H * .42 };
  aim = { ...light };
  const on = (target, type, run, options) => target.addEventListener(type, run, { signal: life.signal, ...options });
  on($('mend'), 'click', () => { wake(); clunk(); mend(); });
  let start = null;
  on($('pull'), 'pointerdown', event => { start = event.clientX; });
  on($('pull'), 'pointermove', event => { if (start !== null && event.buttons && Math.abs(event.clientX - start) > 24) openCurtain(); });
  on($('pull'), 'click', openCurtain);
  on($('cord'), 'click', () => { wake(); if (mode === 'dark' || mode === 'show') caught(); });
  let px = null, py = null;
  on(root, 'pointermove', event => {
    const box = root.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    const far = px === null ? 0 : Math.hypot(x - px, y - py);
    px = x; py = y;
    if (far) point(x, y, far);
  });
  on(root, 'pointerdown', event => {
    if (event.target.closest('button')) return;
    wake();
    const box = root.getBoundingClientRect();
    point(event.clientX - box.left, event.clientY - box.top, 40);
  });
  on($('torch'), 'keydown', event => {
    const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!go) return;
    event.preventDefault();
    wake();
    point(aim.x + go[0] * torchR * .4, aim.y + go[1] * torchR * .4, 40);
  });
  const watch = now => {
    seen = now;
    if (!seen) { cancelAnimationFrame(frame); frame = 0; hushTune(); audio?.suspend().catch(() => {}); } else { lastMove = performance.now(); audio?.resume().catch(() => {}); run(); }
    root.classList.toggle('bs-away', !seen);
  };
  let inView = true;
  on(document, 'visibilitychange', () => watch(inView && !document.hidden));
  const eyes = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; watch(inView && !document.hidden); });
  eyes.observe(root);
  const size = new ResizeObserver(() => { if (root.clientWidth !== W || Math.abs(root.clientHeight - H) > 90) { build(); pose(); run(); } });
  size.observe(root);
  life.signal.addEventListener('abort', () => { eyes.disconnect(); size.disconnect(); });
  opening();
}
export function close() {
  if (!root) return;
  life.abort();
  cancelAnimationFrame(frame);
  for (const id of timers) clearTimeout(id);
  for (const animation of root.getAnimations({ subtree: true })) animation.cancel();
  audio?.close().catch(() => {});
  audio = out = null;
  root.remove();
  host.textContent = '';
  root = host = parts = letters = null;
  frame = 0;
}
