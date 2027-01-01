// What is in the closet: parts of the site, pieces of the web, and a few old designs.
// Measures are units around the middle of each thing. Layers go from back to front:
// d path, line stroke width, text, r roundness, c colour, m material, sink into the surface.
const WHITE = '#f6f9ff', SNOW = '#e6eefc', BLUE = '#1560ff', DEEP = '#1238cf', SKY = '#6ea0ff', NAVY = '#12296f', INK = '#0e1c40', GREY = '#a7b6d4', CARD = '#8ea2c6';
const round = (x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`; };
const mid = (w, h, r) => round(-w / 2, -h / 2, w, h, r);
const disc = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const oval = (w, h, n = 20) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 6.2832) * w / 2, Math.sin(i / n * 6.2832) * h / 2]);
const pill = (x, y, w, h) => { const r = Math.min(w, h) / 2, k = [-90, -45, 0, 45, 90]; return w > h ? [...k.map(a => [x + w - r + Math.cos(a / 57.3) * r, y + r + Math.sin(a / 57.3) * r]), ...k.map(a => [x + r - Math.cos(a / 57.3) * r, y + r - Math.sin(a / 57.3) * r])] : [...k.map(a => [x + r - Math.sin(a / 57.3) * r, y + h - r + Math.cos(a / 57.3) * r]).reverse(), ...k.map(a => [x + r + Math.sin(a / 57.3) * r, y + r - Math.cos(a / 57.3) * r]).reverse()]; };
const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif';
let ruler;
function glyph(text, size, weight = 800) {
  ruler ??= document.createElement('canvas').getContext('2d');
  ruler.font = `${weight} ${size}px ${FONT}`;
  ruler.textAlign = 'center';
  const m = ruler.measureText(text);
  return [Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight), Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent)];
}
function letter(text, size, c, r, thick) {
  const [w, h] = glyph(text, size);
  const solid = { O: [oval(w, h)], 0: [oval(w, h, 44)], o: [oval(w, h)] }[text] ?? (text === 'H' ? [box(-w / 2, -h / 2, w * .28, h), box(w * .22, -h / 2, w * .28, h), box(-w / 2, -h * .13, w, h * .26)]
    : text === 'u' ? [box(-w / 2, -h / 2, w * .28, h * .7), box(w * .22, -h / 2, w * .28, h), [[-w / 2, 0], [w / 2, 0], [w / 2, h * .5], [-w * .05, h * .5], [-w * .3, h * .42], [-w * .46, h * .25]]] : null);
  return { name: text === '4' || text === '0' ? `The ${text} from 404` : `Letter ${text}`, w, h, thick, layers: [{ text: [text, size], c, r, crown: .1 }], solid, tap: 'hop', note: 'block' };
}
// Words are printed flat on a face, with a hair of light along their lower edge.
const print = (text, size, x, y, c, edge, weight = 740) => ({ paint(g, font) {
  g.font = `${weight} ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const m = g.measureText(text), at = x + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, low = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  if (edge) { g.fillStyle = edge; g.fillText(text, at, low + .9); }
  g.fillStyle = c; g.fillText(text, at, low);
} });
const wave = (x, y, w, tall, n, seed = 3) => { let d = ''; const step = w / n; for (let i = 0; i < n; i++) { const h = tall * (.25 + .75 * Math.abs(Math.sin(i * 1.7 + seed) * Math.cos(i * .61 + seed))); d += `M${x + step * (i + .5)} ${y - h / 2}v${h}`; } return d; };

const bar = (h, c, w = 25) => ({ name: 'Sound bar', w, h, thick: .1, layers: [{ d: mid(w, h, w / 2), r: w / 2, c, crown: 0 }], solid: [pill(-w / 2, -h / 2, w, h)], tap: 'ring', note: 'bar', pitch: 9000 / h });
const tile = (name, c, layers) => ({ name, w: 98, h: 98, thick: .17, side: c, layers: [{ d: mid(98, 98, 27), c, r: 11, crown: .24 }, ...layers.map(l => ({ r: 8, up: 3, ...l }))], solid: [[[-49, -30], [-41, -41], [-30, -49], [30, -49], [41, -41], [49, -30], [49, 30], [41, 41], [30, 49], [-30, 49], [-41, 41], [-49, 30]]], tap: 'hop', note: 'block' });
// The arrow of the second and third icon, measured from the old files.
const turned = c => [{ d: 'M-16 -5V27M16.500 27V-5Q16.500 -22 2 -23.500', line: 15.3, c }, { d: 'M-17 -23L2 -36V-11Z', line: 5, solid: true, c, r: 6, up: .1 }];

// A box is drawn in pieces, so that things can be inside it: back, sides, front.
function carton(name, text, w, h, { c = CARD, flaps = 'folded', wall = 7 } = {}) {
  const L = -w / 2, T = -h / 2;
  return {
    name, w, h: h, thick: .34, hollow: true, m: 1, flaps, c, tap: 'hop', note: 'card', dense: 4,
    solid: [box(L, T, wall, h), box(w / 2 - wall, T, wall, h), box(L, h / 2 - wall, w, wall)],
    layers: [{ d: `M${L} ${T}h${wall}v${h - wall}h${w - 2 * wall}V${T}h${wall}v${h}h${-w}Z`, r: 2, c, crown: 0 }],
    back: { w, h, m: 1, layers: [{ d: mid(w, h, 2), r: 2, c: '#64789f', crown: .05 }] },
    front: { w, h, m: 1, layers: [
      { d: mid(w, h, 4), r: 3, c, crown: .12 },
      ...(flaps ? [{ d: round(L + 2, T, w - 4, h * .27, 3), r: 2.5, c: '#9db0d2', up: 3 }] : []),
      { d: round(-w * .32, h * .1 - 4, w * .64, 28, 4), r: 1.5, c: '#eef3fd', up: 1.2 },
      { paint(g, font) { g.font = `650 15px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#20356b'; g.fillText(text, 0, h * .1 + 10.5); } }
    ] }
  };
}
function crate(w, h) {
  const L = -w / 2, T = -h / 2, c = '#213c8c', holes = [];
  for (const y of [T + 29, T + 29 + (h - 42) / 2]) for (let i = 0; i < 4; i++) holes.push(round(L + 15 + i * (w - 24) / 4, y, (w - 24) / 4 - 7, (h - 42) / 2 - 7, 6));
  const shape = mid(w, h, 9) + holes.join('');
  return {
    name: 'Crate', w, h, thick: .34, hollow: true, tap: 'hop', note: 'block', dense: 3.4, c,
    solid: [box(L, T, 9, h), box(w / 2 - 9, T, 9, h), box(L, h / 2 - 9, w, 9)],
    layers: [{ d: `M${L} ${T}h9v${h - 9}h${w - 18}V${T}h9v${h}h${-w}Z`, r: 3, c, crown: 0 }],
    back: { w, h, side: '#12265f', layers: [{ d: shape, r: 3, c: '#152b6a', crown: .05 }] },
    front: { w, h, layers: [{ d: shape, r: 4, c, crown: .12 }, { d: round(L, T, w, 17, 8), r: 7, c: '#3557b4', up: 2 }] }
  };
}
const thumb = (text, w) => ({ w, h: 38, thick: .05, layers: [{ d: mid(w, 38, 19), r: 15, c: WHITE }, print(text, 17, 0, 0, '#1550ee')] });

export const THINGS = {
  ...Object.fromEntries([...'Howtuse'].map(l => ['letter-' + l, () => letter(l, 122, WHITE, 9, .17)])),
  four: () => letter('4', 176, BLUE, 13, .22),
  zero: () => letter('0', 176, BLUE, 13, .22),
  bar1: () => bar(128, WHITE), bar2: () => bar(92, '#2b74ff'), bar3: () => bar(112, '#2b74ff'), bar4: () => bar(70, WHITE), bar5: () => bar(102, WHITE), bar6: () => bar(80, '#2b74ff'),
  pause: () => ({
    name: 'Pause symbol', w: 112, h: 96, thick: .17, side: SNOW, tap: 'pause', note: 'block',
    layers: [{ d: [round(-56, -48, 47, 96, 24), round(9, -48, 47, 96, 24), 'M-20 -5H20V5H-20Z'], r: 5, c: '#c6d2e8', crown: 0 }, { d: round(-56, -48, 47, 96, 24) + round(9, -48, 47, 96, 24), r: 24, c: WHITE, up: 1, crown: 0 }],
    solid: [pill(-56, -48, 47, 96), pill(9, -48, 47, 96), box(-20, -8, 40, 16)]
  }),
  play: () => ({ name: 'Play symbol', w: 96, h: 104, thick: .19, tap: 'play', note: 'block', layers: [{ d: 'M-36 -40L36 0L-36 40Z', line: 22, solid: true, r: 17, c: BLUE, crown: 0 }] }),
  line: () => ({
    name: 'Play line', w: 196, h: 15, thick: .07, tap: 'hop', note: 'bar', pitch: 520, dense: 1.4,
    layers: [{ d: mid(196, 15, 7.5), r: 7.5, c: WHITE, crown: 0 }], solid: [pill(-98, -7.5, 196, 15)],
    slide: { kind: 'ball', from: [-84, 0], to: [84, 0], start: .1 }
  }),
  ball: () => ({ w: 35, h: 35, thick: .1, layers: [{ d: disc(0, 0, 17.5), r: 17.5, c: WHITE, crown: 0 }] }),
  video: () => ({
    name: 'Video clip', w: 178, h: 106, thick: .2, side: '#c5d8fb', tap: 'video', note: 'block',
    layers: [
      { d: mid(178, 106, 22), r: 13, c: '#eaf3ff', crown: .2 },
      print('Video', 22, -17, -32, INK, '#ffffff'),
      { d: 'M-73 -35.500v7h5l7 6v-19l-7 6ZM-55 -37.500q4 5.500 0 11', line: 2.6, solid: true, r: 2, c: BLUE, up: 1 },
      { d: wave(-76, 13, 68, 50, 8), line: 5, r: 2.5, c: BLUE, up: 1.4 }, { d: wave(-8, 13, 84, 50, 10, 5), line: 5, r: 2.5, c: '#8fb4ff', up: 1.4 }
    ]
  }),
  arrow: () => ({
    name: 'Drag me arrow', w: 140, h: 94, thick: .07, tap: 'hop', note: 'bar', pitch: 300, dense: 1.6,
    layers: [{ d: 'M64 -34C45 -55 7 -51 1 -28C-4 -9 22 -3 26 -20C30 -42 -4 -36 -17 -19C-31 -2 -44 6 -62 8M-41 -12C-47 -3 -53 3 -62 8C-53 10 -44 15 -37 23', line: 11, r: 5.5, c: BLUE, crown: 0 }],
    solid: [[[-67, 6], [-41, -17], [-33, 21], [-40, 28]], [[-40, -12], [-4, -46], [6, -36], [26, -6], [6, -4], [-34, 10]], [[-2, -44], [22, -53], [52, -48], [70, -34], [60, -29], [28, -20], [4, -20]]]
  }),
  window: () => ({
    name: 'Browser window', w: 214, h: 152, thick: .15, side: '#a9bde4', tap: 'hop', note: 'block',
    layers: [
      { d: mid(214, 152, 17), r: 9, c: '#eef3fd', crown: .14 },
      { d: 'M-107 -44V-59a17 17 0 0 1 17 -17H90a17 17 0 0 1 17 17V-44Z', r: 8, c: BLUE, up: 1.4, crown: .06 },
      { d: 'M-44 -44q0 -22 14 -22h74q14 0 14 22Z', r: 5, c: '#dfe8fb', up: 1.2, crown: 0 },
      ...[-90, -74, -58].map(x => ({ d: disc(x, -59, 6), r: 6, c: WHITE, up: 1.4, crown: 0 })),
      { d: round(-96, -36, 192, 102, 9), r: 5, c: '#c3d1ec', sink: true, crown: .1 },
      { d: round(-84, -25, 76, 79, 9), r: 6, c: '#3f7cff', up: 2.4 },
      { d: 'M9 -18H78M9 2H64', line: 10, r: 5, c: '#8194bd', up: 1.6, crown: 0 }, { d: round(5, 22, 62, 28, 14), r: 11, c: BLUE, up: 2 }
    ]
  }),
  tab: () => ({
    name: 'Browser tab', w: 168, h: 46, thick: .14, tap: 'hop', note: 'block',
    layers: [
      { d: 'M-84 23q11 0 11 -12V-9q0 -14 14 -14H59q14 0 14 14V11q0 12 11 12Z', r: 7, c: '#2f63ee', crown: .16 },
      { d: 'M-48 11v-19l13 -3v19', line: 3, r: 1.5, c: WHITE, up: 1 }, { d: disc(-51, 11, 4) + disc(-38, 8, 4), r: 3, c: WHITE, up: 1 },
      { d: round(-22, -12, 78, 25, 12), r: 8, c: SKY, up: 1.6 }, print('Paused', 15, 17, .5, WHITE)
    ]
  }),
  pointer: () => ({
    name: 'Mouse pointer', w: 82, h: 112, thick: .15, side: NAVY, tap: 'click', note: 'block',
    layers: [{ d: 'M-31 -46V30L-13 14L2 46L18 39L4 8L29 6Z', line: 11, solid: true, r: 5, c: NAVY, crown: .1 }, { d: 'M-31 -46V30L-13 14L2 46L18 39L4 8L29 6Z', r: 10, c: WHITE, up: 1.5 }],
    solid: [[[-37, -51], [-29, -51], [35, 4], [33, 11], [6, 13], [-31, 36], [-37, 32]], [[-12, 10], [8, 8], [24, 39], [20, 44], [4, 52], [-2, 50]]]
  }),
  download: () => ({
    name: 'Download button', w: 176, h: 56, thick: .17, tap: 'download', note: 'block', solid: [pill(-88, -28, 176, 56)],
    layers: [{ d: mid(176, 56, 28), r: 19, c: BLUE }, { d: 'M-61 -13V6M-69 -1L-61 7L-53 -1M-72 7V14H-50V7', line: 4, r: 2, c: WHITE, up: 1 }, print('Download', 21, 16, 0, '#ffffff', '#0b3bc0')]
  }),
  toggleOn: () => ({ name: 'Toggle', w: 116, h: 66, thick: .2, tap: 'toggle', note: 'block', side: '#cfdcf5', solid: [pill(-58, -33, 116, 66)], layers: [{ d: mid(116, 66, 33), r: 9, c: SNOW }, { d: mid(100, 50, 25), r: 9, c: '#1a6bff', sink: true }] }),
  toggleOff: () => ({ w: 116, h: 66, thick: .2, side: '#cfdcf5', layers: [{ d: mid(116, 66, 33), r: 9, c: SNOW }, { d: mid(100, 50, 25), r: 9, c: '#8393b8', sink: true }] }),
  knob: () => ({ w: 45, h: 45, thick: .06, layers: [{ d: disc(0, 0, 22.5), r: 15, c: WHITE }] }),
  switch: () => ({
    name: 'Switch', w: 264, h: 54, thick: .17, side: '#0f2260', tap: 'slide', note: 'block', solid: [pill(-132, -27, 264, 54)],
    layers: [{ d: mid(264, 54, 27), r: 8, c: '#1d3a8c' }, { d: mid(252, 42, 21), r: 6, c: '#122a6e', sink: true, crown: .1 }, print('Pause', 16, -86, 0, WHITE), print('Mute', 16, -15, 0, WHITE), print('Get quieter', 16, 72, 0, WHITE)]
  }),
  thumb0: () => thumb('Pause', 78), thumb1: () => thumb('Mute', 62), thumb2: () => thumb('Get quieter', 106),
  spinner: () => ({
    name: 'Loading spinner', w: 104, h: 104, thick: .15, side: '#b9c6e0', tap: 'spin', note: 'block', solid: [{ x: 0, y: 0, r: 52 }],
    layers: [{ d: disc(0, 0, 42), line: 20, r: 10, c: '#f1f5fd', crown: 0 }, { d: 'M0 -42A42 42 0 0 1 39.500 14.400', line: 20, r: 10, c: BLUE, crown: 0, up: 1.6 }]
  }),
  scrollbar: () => ({
    name: 'Scroll bar', w: 34, h: 186, thick: .14, side: '#9fb0d2', tap: 'hop', note: 'block',
    layers: [{ d: mid(34, 186, 13), r: 7, c: '#ccd7ee' }, { d: mid(20, 170, 10), r: 5, c: '#8294bb', sink: true, crown: 0 }], slide: { kind: 'grip', from: [0, -50], to: [0, 50], start: .7 }
  }),
  grip: () => ({ w: 18, h: 66, thick: .05, layers: [{ d: mid(18, 66, 9), r: 9, c: WHITE, crown: 0 }] }),
  speaker: () => ({
    name: 'Speaker', w: 104, h: 142, thick: .3, side: '#16307c', tap: 'thump', note: 'block', dense: 1.5,
    layers: [
      { d: mid(104, 142, 15), r: 9, c: '#1d3c96', crown: .2 },
      { d: disc(0, 22, 39), r: 5, c: '#8ba6e6', up: 2 }, { d: disc(0, 22, 33), r: 26, c: '#13286a', m: 1, sink: true }, { d: disc(0, 22, 12), r: 4, c: '#1a3380', m: 1, up: 1.4 },
      { d: round(-38, -57, 46, 34, 7), r: 3, c: '#13286a', m: 1, sink: true }, { d: 'M-31 -49H1M-31 -40H1M-31 -31H1', line: 3.6, r: 1.8, c: '#8ba6e6', m: 1, up: .6, crown: 0 },
      { d: disc(29, -40, 9), r: 5, c: '#8ba6e6', up: 1.4 }, { d: disc(29, -40, 5), r: 4, c: '#13286a', m: 1, sink: true }
    ]
  }),
  cookies: () => ({
    name: 'Cookie notice', w: 186, h: 58, thick: .2, side: '#bdcbe8', tap: 'hop', note: 'block',
    layers: [{ d: mid(186, 58, 13), r: 8, c: '#e9effb' }, print('Cookies', 19, -44, -9, INK, '#ffffff'), { d: 'M-78 12H-16', line: 7, r: 3.5, c: '#9fb0d3', up: 1, crown: 0 }, { d: round(14, -13, 52, 27, 13), r: 10, c: BLUE, up: 1.8 }, { d: 'M76 -19L84 -11M84 -19L76 -11', line: 3, r: 1.5, c: '#5d70a0', up: .6 }]
  }),
  picture: () => ({
    name: 'Broken picture', w: 128, h: 108, thick: .2, side: '#9eafd3', tap: 'hop', note: 'block',
    layers: [
      { d: mid(128, 108, 13), r: 6, c: '#8193bb' },
      { d: 'M-51 -54H0L-12 -26L8 -6L-10 18L4 54H-51Q-64 54 -64 41V-41Q-64 -54 -51 -54Z', r: 7, c: WHITE, up: 2 }, { d: 'M10 -54H51Q64 -54 64 -41V41Q64 54 51 54H14L0 19L18 -6L-2 -27Z', r: 7, c: WHITE, up: 2 },
      { d: 'M-50 -40H-10L-21 -25L-3 -5L-20 18L-10 39H-50ZM22 -40H50V39H24L11 19L29 -7L10 -28Z', r: 3, c: '#9cc0ff', sink: true, crown: 0 },
      { d: 'M-48 37V21L-35 6L-21 20L-12 37ZM26 37L14 20L34 -1L48 14V37Z', r: 5, c: BLUE, up: 1.5 }, { d: disc(-34, -23, 9), r: 9, c: WHITE, up: 1.5, crown: 0 }
    ]
  }),
  tape: () => ({ name: 'Roll of tape', w: 92, h: 92, thick: .17, m: 1, side: '#d2dcf0', tap: 'spin', note: 'card', solid: [{ x: 0, y: 0, r: 46 }], layers: [{ d: disc(0, 0, 46) + disc(0, 0, 23), r: 4, c: '#edf2fc', crown: .1 }, { d: disc(0, 0, 38), line: 1, r: 1, c: '#c9d5ec', up: .1, crown: 0 }, { d: disc(0, 0, 32), line: 1, r: 1, c: '#c9d5ec', up: .1, crown: 0 }, { d: disc(0, 0, 25), line: 5, r: 2, c: '#7c90bd', up: 1, crown: 0 }] }),
  tape2: () => ({ name: 'Roll of tape', w: 74, h: 74, thick: .22, m: 1, side: '#7fa4ea', tap: 'spin', note: 'card', solid: [{ x: 0, y: 0, r: 37 }], layers: [{ d: disc(0, 0, 37) + disc(0, 0, 21), r: 4, c: '#9dbcf6', crown: .1 }, { d: disc(0, 0, 30), line: 1, r: 1, c: '#86a8ea', up: .1, crown: 0 }, { d: disc(0, 0, 23), line: 4, r: 2, c: '#e8eefb', up: 1, crown: 0 }] }),
  floor1: () => ({ name: 'Piece of floor', w: 132, h: 70, thick: .2, m: 2, side: '#b3c1de', tap: 'hop', note: 'stone', dense: 1.6, layers: [{ d: 'M-64 20L-38 -31L8 -33L62 -8L50 31L-20 33Z', r: 4, c: WHITE, crown: .1 }, { d: 'M-22 -32L-10 -6L-30 12M-10 -6L22 6', line: 1.6, r: 1, c: '#8497c2', sink: true, crown: 0 }] }),
  floor2: () => ({ name: 'Piece of floor', w: 90, h: 76, thick: .2, m: 2, side: '#b3c1de', tap: 'hop', note: 'stone', dense: 1.6, layers: [{ d: 'M-43 30L-14 -36L26 -24L43 34Z', r: 4, c: WHITE, crown: .1 }, { d: 'M2 -31L-6 2L18 34', line: 1.6, r: 1, c: '#8497c2', sink: true, crown: 0 }] }),
  icon1: () => tile('Old icon', '#5a41b8', [{ d: disc(-3, -4, 21.600), line: 9.800, c: '#fff9ec', r: 5 }, { d: 'M12 13L22 23', line: 13, c: '#f7b85a', r: 6.500 }]),
  icon2: () => tile('Old icon', '#14213a', turned('#ff7a5e')),
  icon3: () => tile('Old icon', '#14213a', turned('#ffd83a')),
  phones: () => ({
    name: 'Headphones', w: 138, h: 146, thick: .17, side: '#7fb0ff', tap: 'hop', note: 'block',
    layers: [{ d: [{ d: 'M-46 20V-12A46 46 0 0 1 46 -12V20', line: 22 }, round(-69, -4, 46, 77, 23), round(23, -4, 46, 77, 23)], r: 11, c: '#4d97ff', crown: 0 }, { d: round(-69, -4, 46, 77, 23) + round(23, -4, 46, 77, 23), r: 22, c: WHITE, up: 3, crown: 0 }],
    solid: [pill(-69, -4, 46, 77), pill(23, -4, 46, 77), [[-57, 0], [-57, -16], [-44, -52], [-18, -70], [0, -73], [0, -50], [-30, -38], [-36, 0]], [[57, 0], [36, 0], [30, -38], [0, -50], [0, -73], [18, -70], [44, -52], [57, -16]]]
  }),
  coil: () => ({
    name: 'Cable', w: 104, h: 136, thick: .1, m: 2, side: '#8fa3cd', tap: 'hop', note: 'card',
    layers: [
      { d: [{ d: 'M0 -58C38 -58 46 -18 41 14S18 56 -3 56S-43 36 -41 4S-30 -58 0 -58Z', line: 10 }, { d: 'M8 -56C26 -40 30 -20 26 12S8 44 -6 42S-30 24 -27 -2S-18 -50 2 -57', line: 10 }, { d: 'M28 40Q44 50 36 62', line: 10 }], r: 5, c: '#b9c8e8', crown: 0 },
      { d: 'M0 -58C38 -58 46 -18 41 14S18 56 -3 56S-43 36 -41 4S-30 -58 0 -58Z', line: 9, r: 4.5, c: '#dde7fa', up: 1.6, crown: 0 },
      { d: 'M6 -56C36 -46 38 -10 32 18S8 50 -8 48S-36 20 -33 -4S-20 -56 6 -56Z', line: 9, r: 4.5, c: '#eff4fe', up: 1.8, crown: 0 },
      { d: 'M-2 -56C18 -46 28 -18 25 8S10 40 -4 38S-26 18 -25 -6S-16 -50 -2 -56Z', line: 9, r: 4.5, c: '#dde7fa', up: 1.8, crown: 0 },
      { d: 'M-46 -10L46 2', line: 11, r: 5.5, c: BLUE, up: 2, crown: 0 }
    ]
  }),
  parcel: () => ({ name: 'Download', w: 64, h: 58, thick: .2, m: 1, side: '#7c90b8', tap: 'hop', note: 'card', dense: .6, layers: [{ d: mid(64, 58, 5), r: 4, c: '#9db0d2' }, { d: 'M0 -29V29', line: 13, r: 1, c: '#dfe8fa', up: .6, crown: 0 }, { d: 'M0 -10V6M-7 0L0 7L7 0', line: 4, r: 2, c: BLUE, up: .8, crown: 0 }] }),
  lettersBox: () => carton('Box of spare letters', 'Spare letters', 156, 124, { flaps: 'open' }),
  cablesBox: () => carton('Box of cables', 'Cables', 168, 116),
  iconsBox: () => carton('Box of old icons', 'Old icons', 156, 84),
  crate: () => crate(174, 112)
};
