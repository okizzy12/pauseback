// "How to use it" drops in like any other title, and a few hairlines show up
// around it. Every return trip from the demo it lands harder and they grow,
// and the last one breaks through to what is behind.
// Without this script, or with reduced motion, the section is simply there.
import { openBackroom, closeBackroom } from './backroom.js?v=1e18c48d';
import { carve, GROWING } from './cracks.js?v=1e18c48d';
import { fracture } from './fracture.js?v=1e18c48d';
import { scars, stickTape } from './tape.js?v=1e18c48d';

const LAST = 4;
// Trying out both: ?fall=down drops the pieces down the page.
const DOWN = new URLSearchParams(location.search).get('fall') === 'down';
// For trying out comebacks: ?back=<name> loads ../<name>/comeback.js, and
// ?broken=1 starts in the room behind the floor. See ../README.md.
const asked = new URLSearchParams(location.search);
const BACK = /^[a-z0-9-]+$/.test(asked.get('back') ?? '') ? asked.get('back') : '';
const BROKEN = asked.get('broken') === '1';
const section = document.querySelector('.how');
const slab = section.querySelector('.slab');
const heading = slab.querySelector('h2');
const row = slab.querySelector('.steps');
const steps = [...row.children];
const facts = slab.querySelector('.facts');
const canvas = section.querySelector('.cracks');
const ctx = canvas.getContext('2d');
const room = section.querySelector('.backroom');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(done => setTimeout(done, ms));
const finished = animation => animation.finished.catch(() => {});

let hits = 0;
let armed = false;
let busy = false;
let broken = null;
// Ends the comeback that is playing right now, if any.
let skip = null;
// Put back together with tape. After that nothing falls any more.
let taped = false;
// The other cracks close: 1 while they all show, 0 when only the last few are left.
let closing = 0;
let plan = null;
// How badly it is broken.
let damage = 0;
// When and where the title and each popup last came down on it.
let blows = [];
const moving = () => blows.some(({ at }) => performance.now() - at < GROWING && at !== Infinity);
let dust = [];
let frame = 0;
let last = 0;

// The same break every time, whatever the size of the page.
function noise(...keys) {
  let h = 2166136261;
  for (const key of keys) h = Math.imul(h ^ (key + 101), 16777619);
  h ^= h >>> 15;
  return ((Math.imul(h, 2246822519) >>> 0) / 4294967296) * 2 - 1;
}

// Where an element lies in the section, ignoring any tilt or animation.
function footprint(element) {
  let x = 0, y = 0;
  for (let node = element; node && node !== section; node = node.offsetParent) { x += node.offsetLeft; y += node.offsetTop; }
  const rx = element.offsetWidth / 2, ry = element.offsetHeight / 2;
  return { x: x + rx, y: y + ry, rx, ry };
}
// Work out how the floor cracks, and the pieces it finally breaks into.
function makePlan() {
  const width = section.clientWidth, height = section.clientHeight;
  const unit = Math.max(.72, Math.min(1, width / 1200));
  const title = footprint(heading);
  const popups = steps.map(step => footprint(step.querySelector('.shot')));
  // Bigger things hit harder. Only the letters of the title touch the floor.
  const bodies = [{ ...title, y: title.y + title.ry * .06, ry: title.ry * .6, weight: .42 }, ...popups.map(box => ({ ...box, weight: 1 }))];
  const reading = [...slab.querySelectorAll('.steps h3, .steps p, .facts')].map(footprint);
  const { slabs, cracks } = fracture(width, height, bodies, [title, ...reading], unit, 8);

  const far = Math.hypot(Math.max(title.x, width - title.x), Math.max(title.y, height - title.y));
  const pieces = slabs.map(outline => {
    const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]);
    const box = { left: Math.max(0, Math.floor(Math.min(...xs))), top: Math.max(0, Math.floor(Math.min(...ys))) };
    return { outline, ...box, width: Math.min(width, Math.ceil(Math.max(...xs))) - box.left, height: Math.min(height, Math.ceil(Math.max(...ys))) - box.top };
  });
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  plan = { width, height, unit, ratio, title, popups, reading: [title, ...reading], far, cracks, pieces, still: [] };
  plan.scars = scars(plan);
}

const outgrown = () => plan && (plan.width !== section.clientWidth || plan.height !== section.clientHeight);

function outlinePath(points) {
  const path = new Path2D();
  points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return path;
}
// One flat grey, a little off the background.
const crackColor = () => (document.documentElement.dataset.theme === 'dark' ? '#565d70' : '#9ba2b0');
function drawCracks(pen, level, live = false) {
  pen.fillStyle = crackColor();
  const all = new Path2D();
  const hit = Math.min(level, LAST) - 1, wide = 2 * plan.unit;
  // Once they have stopped moving, work them out only once.
  const outlines = live && (moving() || blows.some(({ at }) => at === Infinity))
    ? carve(plan.cracks, hit, wide, blows, performance.now()) : plan.still[hit] ??= carve(plan.cracks, hit, wide);
  for (const outline of outlines) all.addPath(outlinePath(outline));
  pen.fill(all);
}

function paint() {
  ctx.clearRect(0, 0, plan.width, plan.height);
  const dark = document.documentElement.dataset.theme === 'dark';
  if (damage) {
    ctx.globalAlpha = taped ? closing : 1;
    if (ctx.globalAlpha) drawCracks(ctx, damage, !taped);
    ctx.globalAlpha = 1;
  }
  if (taped) {
    ctx.fillStyle = crackColor();
    const left = carve(plan.scars.flatMap(scar => scar.parts), 0, 2 * plan.unit);
    for (const outline of left) ctx.fill(outlinePath(outline));
  }
  for (const puff of dust) {
    const t = Math.max(0, puff.age / puff.life), size = puff.size * (.5 + 1.5 * Math.sqrt(t));
    ctx.globalAlpha = puff.thick * Math.min(1, t * 9) * (1 - t) ** 1.6;
    ctx.drawImage(dark ? paleDust : darkDust, puff.x - size, puff.y - size, 2 * size, 2 * size);
  }
  ctx.globalAlpha = 1;
}

// One soft round puff, drawn once and reused.
function softPuff(color) {
  const puff = document.createElement('canvas');
  puff.width = puff.height = 128;
  const pen = puff.getContext('2d'), fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, strength] of [[0, 1], [.35, .62], [.7, .16], [1, 0]]) fade.addColorStop(at, `rgb(${color} / ${strength})`);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 128, 128);
  return puff;
}
const paleDust = softPuff('166 174 194'), darkDust = softPuff('126 134 152');

function tick(time) {
  frame = 0;
  const step = Math.min(.04, (time - last) / 1000);
  last = time;
  for (const puff of dust) {
    puff.age += step;
    // Dust is light: it shoots out, then hangs in the air.
    const drag = Math.exp(-4.2 * step);
    puff.vx *= drag;
    puff.vy *= drag;
    puff.x += puff.vx * step;
    puff.y += puff.vy * step;
  }
  dust = dust.filter(puff => puff.age < puff.life);
  closing = Math.max(0, closing - step * 1.6);
  paint();
  if (dust.length || closing || moving()) run();
}
function run() {
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
}
function crack(amount) {
  blows = [{ ...plan.title, at: performance.now() }, ...plan.popups.map(box => ({ ...box, at: Infinity }))];
  damage = amount;
  run();
}
// Dust is pushed out from under whatever landed, all the way round.
function puffOut(box, count, force) {
  const around = 4 * (box.rx + box.ry);
  for (let i = 0; i < count; i++) {
    let at = (i + Math.random()) / count * around;
    const sides = [[2 * box.rx, 1, 0, -1, -1], [2 * box.ry, 0, 1, 1, -1], [2 * box.rx, -1, 0, 1, 1], [2 * box.ry, 0, -1, -1, 1]];
    const [, ux, uy, sx, sy] = sides.find(([length]) => { if (at < length) return true; at -= length; return false; }) ?? sides[0];
    const dx = sx * box.rx + ux * at, dy = sy * box.ry + uy * at;
    const angle = Math.atan2(dy / box.ry, dx / box.rx) + (Math.random() - .5) * .7, speed = force * (.45 + .9 * Math.random());
    dust.push({
      x: box.x + dx * .9, y: box.y + dy * .6, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      size: (16 + 30 * Math.random()) * plan.unit, thick: .1 + .16 * Math.random(), age: -.05 * Math.random(), life: .7 + .7 * Math.random()
    });
  }
  run();
}
function shake(power) {
  section.animate([
    { translate: '0 0' }, { translate: `${-power * .5}px ${power}px` }, { translate: `${power * .6}px ${-power * .7}px` },
    { translate: `${-power * .35}px ${power * .4}px` }, { translate: `${power * .2}px ${-power * .2}px` }, { translate: '0 0' }
  ], { duration: 340, easing: 'linear' });
}

// Seen from above: it starts close to the camera and falls away from us to the
// floor, speeding up, with its shadow closing in underneath.
async function drop(element, size, time) {
  element.style.zIndex = 5;
  element.classList.remove('waiting');
  const rect = element.getBoundingClientRect();
  const dx = (rect.left + rect.width / 2 - innerWidth / 2) * .3, dy = (rect.top + rect.height / 2 - innerHeight / 2) * .3;
  const start = 1 - 1 / size;
  const frames = Array.from({ length: 19 }, (_, i) => {
    const t = i / 18, high = start * (1 - t * t), near = 1 / (1 - high);
    return {
      translate: `${dx * (near - 1)}px ${dy * (near - 1)}px`, scale: String(near), opacity: Math.min(1, t * 7),
      filter: `drop-shadow(${34 * high}px ${58 * high}px ${4 + 20 * high}px rgb(0 2 20 / ${.75 - .45 * high}))`
    };
  });
  await finished(element.animate(frames, { duration: time, easing: 'linear' }));
  element.style.zIndex = '';
  const give = Math.min(.035, .006 * size);
  element.animate([{ scale: '1' }, { scale: String(1 - give) }, { scale: String(1 + give * .7) }, { scale: '1' }], { duration: 280, easing: 'ease-out' });
}


async function slam() {
  if (busy || broken) return;
  busy = true;
  armed = false;
  hits++;
  await drop(heading, [0, 2.2, 3, 3.6, 4][hits] * (innerWidth < 680 ? .75 : 1), 560);
  crack(hits);
  puffOut(plan.title, 14 + hits * 6, 150 + hits * 45);
  shake(2 + hits);
  busy = false;
}

let queue = Promise.resolve();
// The popups are up in the air, waiting to be scrolled to.
let armedSteps = false;
// The outer two come down together and the middle one after them.
function dropSteps() {
  // On a phone the row swipes sideways. Hold it still at its start meanwhile.
  row.scrollLeft = 0;
  row.classList.add('falling');
  dropTogether([steps[0], steps[2]]);
  dropTogether([steps[1]]);
}
function dropTogether(group) {
  queue = queue.then(async () => {
    // Never before the heading has landed.
    while ((busy || (armed && heading.classList.contains('waiting'))) && !broken) await wait(30);
    if (broken || !armedSteps) return;
    const down = Promise.all(group.map(dropStep));
    await wait(330);
    if (group[0] !== steps[1]) return;
    await down;
    showFacts();
    armedSteps = false;
    // The last one is more than the floor can take.
    if (hits < LAST || broken) { row.classList.remove('falling'); return; }
    busy = true;
    await wait(420);
    await shatter();
    busy = false;
  });
}
async function dropStep(step) {
  const shot = step.querySelector('.shot'), i = steps.indexOf(step);
  await drop(shot, (innerWidth < 680 ? 1.9 : 2.4) + .35 * hits, 600);
  if (blows[i + 1]) blows[i + 1].at = performance.now();
  run();
  puffOut(footprint(shot), 26 + hits * 8, 180 + hits * 70);
  shake(3 + hits * 3);
  for (const text of step.querySelectorAll('.waiting')) {
    text.classList.remove('waiting');
    text.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
  }
}
function showFacts() {
  if (!facts.classList.contains('waiting')) return;
  facts.classList.remove('waiting');
  facts.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 160, fill: 'backwards' });
}
function settleAll() {
  for (const element of section.querySelectorAll('.waiting')) element.classList.remove('waiting');
  armedSteps = false;
}

// Cut the section up into the pieces that can be seen right now, each with its way
// down. `small` is a phone, where the pieces burst apart more before they sink.
// With `all`, every piece is made and none of them moves yet.
function cutUp(all = false) {
  const { far, height, width, ratio, title } = plan;
  const small = width < 680, top = -section.getBoundingClientRect().top;
  // Everything heads for one vanishing point.
  const middle = small ? { x: width / 2, y: top + innerHeight / 2 } : title, reach = small ? innerHeight * .6 : far;
  const shards = document.createElement('div');
  shards.className = 'shards';
  shards.setAttribute('aria-hidden', 'true');
  shards.inert = true;
  const source = slab.cloneNode(true);
  source.style.visibility = '';
  for (const element of source.querySelectorAll('[id]')) element.removeAttribute('id');
  for (const image of source.querySelectorAll('img')) image.loading = 'eager';
  const sheet = document.createElement('canvas');
  sheet.width = canvas.width;
  sheet.height = canvas.height;
  const pen = sheet.getContext('2d');
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawCracks(pen, LAST);
  const moves = [], cut = [];
  for (const [i, piece] of plan.pieces.entries()) {
    if (piece.width < 1 || piece.height < 1) continue;
    if (!all && (piece.top > top + innerHeight + 160 || piece.top + piece.height < top - 160)) continue;
    const shard = document.createElement('div');
    shard.style.cssText = `left:${piece.left}px;top:${piece.top}px;width:${piece.width}px;height:${piece.height}px;` +
      `clip-path:polygon(${piece.outline.map(p => `${(p[0] - piece.left).toFixed(1)}px ${(p[1] - piece.top).toFixed(1)}px`).join(',')})`;
    const copy = source.cloneNode(true);
    copy.style.cssText = `position:absolute;left:${-piece.left}px;top:${-piece.top}px;width:${width}px;height:${height}px`;
    const marks = document.createElement('canvas');
    marks.width = piece.width * ratio;
    marks.height = piece.height * ratio;
    marks.getContext('2d').drawImage(sheet, -piece.left * ratio, -piece.top * ratio);
    marks.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:1';
    shard.append(copy, marks);
    shards.append(shard);
    cut.push(piece);
    const cx = piece.left + piece.width / 2 - middle.x, cy = piece.top + piece.height / 2 - middle.y;
    const away = Math.min(1, Math.hypot(cx, cy) / reach);
    if (DOWN) {
      // Lower pieces lose their hold first, and the ones above follow them.
      const drop = height - piece.top + 120, hold = 420 * (1 - (piece.top + piece.height) / height) + 170 * Math.abs(noise(i, 6));
      moves.push([shard, [
        { transform: 'none', easing: 'cubic-bezier(.3, .6, .6, 1)' },
        { transform: `translate(${noise(i, 3) * 5}px, ${4 + 5 * Math.abs(noise(i, 1))}px) rotate(${noise(i, 2) * 2.2}deg)`, offset: .2, easing: 'cubic-bezier(.55, 0, .9, .5)' },
        { transform: `translate(${noise(i, 3) * 70}px, ${drop}px) rotate(${noise(i, 4) * 46}deg)` }
      ], { duration: 950 + .45 * drop, delay: Math.max(0, hold), fill: 'both' }]);
      continue;
    }
    const apart = small ? .13 : .015, lift = small ? 1.04 + .16 * Math.abs(noise(i, 1)) : 1.01 + .03 * Math.abs(noise(i, 1));
    moves.push([shard, [
      { transform: 'none', opacity: 1, easing: 'cubic-bezier(.3, .6, .6, 1)' },
      { transform: `translate(${cx * apart}px, ${cy * apart}px) scale(${lift}) rotate(${noise(i, 2) * (small ? 13 : 2.5)}deg)`, opacity: 1, offset: small ? .26 : .14, easing: 'cubic-bezier(.5, 0, .9, .5)' },
      { opacity: 1, offset: .74 },
      { transform: `translate(${-cx * .8}px, ${-cy * .8}px) scale(.09) rotate(${noise(i, 4) * (small ? 210 : 130)}deg)`, opacity: 0 }
    ], { duration: 1250 + 350 * Math.abs(noise(i, 5)), delay: (small ? 260 : 420) * away, fill: 'both' }]);
  }
  section.append(shards);
  if (all) return { shards, middle, parts: moves.map(([element, frames], i) => ({ element, piece: cut[i], sunk: frames.at(-1).transform })) };
  return { shards, falls: moves.map(([shard, frames, timing]) => shard.animate(frames, timing)), middle };
}

async function shatter() {
  settleAll();
  const { shards, falls, middle } = cutUp();
  room.hidden = false;
  slab.style.visibility = 'hidden';
  section.classList.add('open');
  damage = 0;
  paint();
  shake(16);
  puffOut({ ...plan.title, x: middle.x, y: middle.y }, 90, 760);
  broken = true;
  await Promise.all(falls.map(finished));
  shards.remove();
  openBackroom(room, mend);
}

// The repaired floor takes the place of the room. All cracks show for a moment,
// then most of them close.
function showFloor() {
  slab.style.visibility = '';
  section.classList.remove('open');
  room.hidden = true;
  broken = null;
  // A few cracks stay open. Tape will have to do.
  taped = true;
  closing = calm.matches ? 0 : 1;
  armed = false;
  row.classList.remove('falling');
  damage = LAST;
  blows = [];
  paint();
  run();
}

// Everything comes back from where it was, like the app itself. More or less.
async function mend() {
  if (!broken || busy) return;
  busy = true;
  closeBackroom();
  if (!BACK || !await comeBack()) {
    if (!calm.matches) {
      const { shards, falls } = cutUp();
      for (const fall of falls) {
        fall.pause();
        fall.currentTime = fall.effect.getComputedTiming().endTime;
        fall.updatePlaybackRate(-1.35);
        fall.play();
      }
      await Promise.all(falls.map(finished));
      requestAnimationFrame(() => shards.remove());
      shake(5);
    }
    showFloor();
    await stickTape({ slab, heading, steps }, plan, !calm.matches);
  }
  busy = false;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

// Everything a comeback could touch, so that it can be put back exactly.
function remember() {
  const around = [document.documentElement, document.head, document.body, section.parentElement];
  return [...around, section, ...section.querySelectorAll('*')].map(element => ({
    element, children: [...element.childNodes],
    attributes: new Map([...element.attributes].map(({ name, value }) => [name, value]))
  }));
}
function restore(saved) {
  for (const animation of section.getAnimations({ subtree: true })) animation.cancel();
  for (const { element, children, attributes } of saved) {
    for (const name of element.getAttributeNames()) if (!attributes.has(name)) element.removeAttribute(name);
    for (const [name, value] of attributes) {
      // The visitor may have switched to dark mode in the meantime.
      if (name === 'data-theme' || element.getAttribute(name) === value) continue;
      // The site's security policy blocks setAttribute('style').
      if (name === 'style') element.style.cssText = value;
      else element.setAttribute(name, value);
    }
    // Take out what was added first: moving the rest would lose the focus.
    for (const child of [...element.childNodes]) if (!children.includes(child)) child.remove();
    if (children.length !== element.childNodes.length || children.some((child, i) => child !== element.childNodes[i])) element.replaceChildren(...children);
  }
}
function cover(name) {
  const element = document.createElement('div');
  element.className = name;
  element.setAttribute('aria-hidden', 'true');
  return element;
}
// The tape is stuck on already, but each strip stays hidden until show().
function hiddenTape() {
  stickTape({ slab, heading, steps }, plan, false);
  const view = visibleWindow(), places = [
    { holds: 'title', element: heading, box: plan.title },
    ...steps.map((step, index) => ({ holds: 'popup', index, element: step.querySelector('.shot'), box: plan.popups[index] })),
    { holds: 'crack', element: slab, box: { x: 0, y: 0, rx: 0, ry: 0 } }
  ];
  return places.flatMap(({ holds, index = 0, element: place, box }) => [...place.querySelectorAll(':scope > .tapes > i')].map(element => {
    const [left, top, long, wide] = ['left', 'top', 'width', 'height'].map(side => parseFloat(element.style[side]));
    const x = box.x - box.rx + left + long / 2, y = box.y - box.ry + top + wide / 2, angle = parseFloat(element.style.rotate);
    element.style.visibility = 'hidden';
    if (holds === 'crack') {
      const gap = ({ line }) => Math.min(...line.map(point => Math.hypot(point[0] - x, point[1] - y)));
      index = plan.scars.reduce((best, scar, i) => (gap(scar) < gap(plan.scars[best]) ? i : best), 0);
    }
    const reach = long / 2;
    return {
      element, x, y, angle, long, wide, holds, index,
      onScreen: x + reach > view.left && x - reach < view.right && y + reach > view.top && y - reach < view.bottom,
      show() { element.style.visibility = 'visible'; }
    };
  }));
}
function visibleWindow() {
  const box = section.getBoundingClientRect();
  const left = Math.max(0, -box.left), top = Math.max(0, -box.top);
  const right = Math.max(left, Math.min(box.width, document.documentElement.clientWidth - box.left)), bottom = Math.max(top, Math.min(box.height, innerHeight - box.top));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

// Let ../<BACK>/comeback.js bring the page back. However that goes, the page ends
// up the same. Returns false when it failed, with everything still broken.
async function comeBack() {
  const before = remember(), over = new AbortController();
  const sheet = document.createElement('link');
  let shown = false, playing;
  try {
    const url = new URL(`../${BACK}/`, import.meta.url);
    sheet.rel = 'stylesheet';
    sheet.href = new URL('comeback.css', url).href;
    const styled = new Promise(done => { sheet.onload = sheet.onerror = done; });
    document.head.append(sheet);
    const [{ play }] = await Promise.all([import(new URL('comeback.js', url).href), styled]);

    const under = cover('comeback-under'), layer = cover('comeback-layer'), exit = document.createElement('div');
    exit.className = 'comeback-skip';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Skip';
    exit.append(button);
    const { shards, parts } = cutUp(true), view = visibleWindow();
    const pieces = parts.map(({ element, piece, sunk }) => {
      const { left, top, width, height, outline } = piece;
      element.style.transform = sunk;
      element.style.opacity = '0';
      return {
        element, sunk, outline: outline.map(([x, y]) => [x, y]), box: { left, top, width, height },
        x: left + width / 2, y: top + height / 2,
        onScreen: left < view.right && left + width > view.left && top < view.bottom && top + height > view.top,
        rest() {
          for (const animation of element.getAnimations()) animation.cancel();
          element.style.transform = element.style.opacity = '';
        }
      };
    });
    const tape = hiddenTape();
    section.append(under, shards, layer, exit);
    room.inert = true;
    button.focus({ preventScroll: true });

    const swap = () => {
      if (shown || over.signal.aborted) return;
      shown = true;
      const loose = pieces.filter(({ element }) => {
        const style = getComputedStyle(element);
        return !element.isConnected || style.opacity !== '1' || [style.transform, style.translate, style.scale, style.rotate].some(value => value !== 'none');
      });
      if (loose.length && !calm.matches) console.warn(`[comeback] ${loose.length} of ${pieces.length} pieces were not at rest when the floor was shown`);
      showFloor();
      requestAnimationFrame(() => shards.remove());
    };
    const stage = {
      section, layer, under, pieces, tape, signal: over.signal, unit: plan.unit, width: plan.width, height: plan.height,
      reduced: calm.matches, get view() { return visibleWindow(); },
      showFloor: swap, shake, dust: puffOut
    };
    const skipped = new Promise(done => { skip = () => done(true); });
    button.addEventListener('click', () => skip?.());
    addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      skip?.();
    }, { signal: over.signal });
    playing = Promise.resolve(play(stage));
    if (!await Promise.race([playing.then(() => false), skipped])) {
      swap();
      const missing = tape.filter(({ element, onScreen }) => onScreen && (!element.isConnected || getComputedStyle(element).visibility === 'hidden')).length;
      if (missing && !calm.matches) console.warn(`[comeback] ${missing} strips of tape were never shown`);
    }
  } catch (error) {
    console.error(`[comeback] ${BACK} failed:`, error);
    skip = null;
    over.abort();
    restore(before);
    if (outgrown()) makePlan();
    // Back to the open room, for the usual way.
    taped = false;
    broken = true;
    damage = closing = 0;
    paint();
    return false;
  }
  skip = null;
  over.abort();
  const fading = closing;
  restore(before);
  if (outgrown()) makePlan();
  showFloor();
  if (shown) closing = fading;
  paint();
  heading.tabIndex = -1;
  const after = remember();
  stickTape({ slab, heading, steps }, plan, false);
  // Skipped, and it may still be busy: sweep up once more when it is done.
  playing.catch(() => {}).then(() => {
    restore(after);
    stickTape({ slab, heading, steps }, plan, false);
  });
  return true;
}

// Straight to the room behind the floor, as if it had just been broken.
function breakNow() {
  makePlan();
  armed = false;
  hits = LAST;
  settleAll();
  for (const image of slab.querySelectorAll('img')) image.loading = 'eager';
  row.scrollLeft = 0;
  row.classList.add('falling');
  room.hidden = false;
  slab.style.visibility = 'hidden';
  section.classList.add('open');
  damage = 0;
  broken = true;
  paint();
  history.scrollRestoration = 'manual';
  scrollTo({ top: section.getBoundingClientRect().top + scrollY, behavior: 'instant' });
  openBackroom(room, mend);
}

function start() {
  makePlan();
  const below = heading.getBoundingClientRect().top > innerHeight * .8;
  if (below) {
    armed = armedSteps = true;
    for (const element of [heading, facts, ...steps.flatMap(step => [...step.children])]) element.classList.add('waiting');
  }
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && armed && hits < LAST) slam();
    else if (entry.boundingClientRect.bottom < 0) {
      // Jumped straight past: put everything in its place, without the show.
      armed = false;
      heading.classList.remove('waiting');
    }
  }, { rootMargin: '0px 0px -16% 0px', threshold: .6 }).observe(heading);
  const arrivals = new IntersectionObserver(([entry]) => {
    if (!armedSteps || (!entry.isIntersecting && entry.boundingClientRect.bottom >= 0)) return;
    arrivals.unobserve(row);
    if (entry.isIntersecting) return dropSteps();
    for (const element of row.querySelectorAll('.waiting')) element.classList.remove('waiting');
    for (const blow of blows.slice(1)) blow.at = -1e9;
    armedSteps = false;
    showFacts();
  }, { rootMargin: '0px 0px -12% 0px', threshold: .15 });
  // Back at the demo with the heading out of sight below: lift it up again. The
  // area reaches far up, so that a quick jump from further down counts too.
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting || entry.boundingClientRect.top < innerHeight || busy || broken || taped || calm.matches) return;
    armed = armedSteps = true;
    heading.classList.add('waiting');
    row.scrollLeft = 0;
    for (const step of steps) step.querySelector('.shot').classList.add('waiting');
    arrivals.unobserve(row);
    arrivals.observe(row);
  }, { rootMargin: '100000px 0px 0px 0px' }).observe(heading);
  arrivals.observe(row);
  new ResizeObserver(() => {
    if (!outgrown()) return;
    // The pieces no longer fit: go straight to the end, which measures again.
    if (skip) return skip();
    makePlan();
    paint();
    if (taped) stickTape({ slab, heading, steps }, plan, false);
  }).observe(section);
  new MutationObserver(() => paint()).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  calm.addEventListener('change', () => { if (calm.matches) { skip?.(); armed = false; settleAll(); row.classList.remove('falling'); } });
}
if (!calm.matches && 'IntersectionObserver' in window) start();
if (BROKEN) {
  if (document.readyState === 'complete') breakNow();
  else addEventListener('load', breakNow, { once: true });
}
