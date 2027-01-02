// All coordinates are seconds. The source advances even at zero gain in Mute.
const WAIT = 2;
const RISE = 3;
// The demo's clock runs faster than real time.
const SPEED = 2.2;
const QUIET = .2;
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

function timeline(mode, start, length) {
  const end = start + length;
  const resume = end + WAIT;
  const hold = length + WAIT;
  const delay = mode === 'pause' ? hold : 0;
  const floor = mode === 'duck' ? QUIET : 0;
  return {
    mode, start, length, end, resume, hold, delay,
    song(clock) {
      return clock - clamp(clock - start, 0, delay);
    },
    clock(song) {
      return song < start ? song : song + delay;
    },
    volume(clock) {
      if (clock < start) return 1;
      const progress = clamp((clock - resume) / RISE, 0, 1);
      return floor + (1 - floor) * progress ** 4;
    }
  };
}

function stamp(seconds) {
  const whole = Math.floor(seconds + 1e-8);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

// A repeatable score. Interpolate the phrase envelope, then give each beat
// its own attack and decay. Always sample in song time, even after a splice.
function makeSong() {
  const phrases = [
    .61, .69, .89, .81, .74, .47, .91, .21, .25, .14,
    .18, .51, .92, .95, .67, .71, .83, .46, .32, .85,
    .76, .91, .75, .35, .83, .93, .55, .39, .88, .71,
    .32, .27, .18, .12, .19, .51, .86, .77, .53, .94,
    .8, .42, .57, .83, .92, .75, .4, .58, .87, .32,
    .11, .16, .32, .61, .78, .51, .57, .95, .74, .41, .48
  ];
  let seed = 0x50415553;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const beats = Array.from({ length: 112 }, (_, i) =>
    [.95, .65, .9, .74, 1, .68, .92, .57][i % 8] * (.75 + .25 * random()));
  return Array.from({ length: 60 * 12 }, (_, i) => {
    const t = (i + .5) / 12;
    const second = Math.floor(t);
    const mix = (1 - Math.cos(Math.PI * (t - second))) / 2;
    const envelope = phrases[second] * (1 - mix) + phrases[second + 1] * mix;
    const beat = t * 110 / 60;
    const pulse = beats[Math.floor(beat)] * Math.exp(-4 * (beat % 1));
    return Math.min(1, envelope * (.28 + .53 * random() + .65 * pulse));
  });
}

const desk = document.querySelector('.desk');
const canvas = desk.querySelector('canvas');
const ctx = canvas.getContext('2d');
const lane = desk.querySelector('.lane');
const cups = desk.querySelector('.cups');
const clip = desk.querySelector('.clip');
const voice = clip.querySelector('.voice');
const pen = voice.getContext('2d');
const pane = desk.querySelector('.pane');
const nudge = desk.querySelector('.nudge');
const story = desk.querySelector('.story p');
const states = desk.querySelectorAll('.state');
const cursors = desk.querySelectorAll('.cursor');
const transport = desk.querySelector('.transport');
const status = document.querySelector('#announcement');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const samples = makeSong();
let score = timeline('pause', 17, 20);
let span = 60;
let now = 13;
let reduced = motion.matches;
let playing = !reduced;
let visible = false;
let width, height, center, amplitude, scale, density;
// Where the cut's two edges appear to be while the audio catches up with them.
let trail = null;
// Pause loses no sound: a bar the cut runs into breaks up, and its pieces cross
// the gap and rebuild the same bar on the other side.
const CROSSING = .75;
const flights = new Map();
// Mute does lose it: all but a tiny bar falls away and is gone.
const FALLING = .85;
let lost = [];
// The mode and the bars inside the cut at the previous drawing.
let previous = null;
// While the video is held, the bars after the cut stand at full height instead
// of rising gradually, so they visibly break when the cut runs into them.
let raised = 0;
let raisedAt = null;
// Get quieter: each bar shrinks to its new size, or grows back, by itself.
let sizes = [];
let sizedAt = null;
// Where each bar was last drawn: [x, height, opacity].
let drawn = [];
// When the sound last came back: a ripple runs on through the bars from there.
let surge = null;
const SURGE = .9;
let drag, rebound, frame, previousTime, lastBar;
let dirty = true;

// All the way to the end. The sound may then come back after the edge.
const latest = length => span - length;
const px = time => time * scale;
const decimal = value => +value.toFixed(1);
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function edit(start, length, mode = score.mode) {
  start = decimal(clamp(start, 0, latest(length)));
  score = timeline(mode, start, length);
  dirty = true;
  schedule();
}

// A note pointing at the bar, there until this visitor first moves the video.
const DRAGGED = 'pauseback-demo-dragged';
let dragged = false;
try { dragged = localStorage.getItem(DRAGGED) === '1'; } catch { /* Show it. */ }
function dismissNudge() {
  if (dragged) return;
  dragged = true;
  try { localStorage.setItem(DRAGGED, '1'); } catch { /* It shows again next time. */ }
  nudge.classList.add('gone');
  setTimeout(() => { nudge.hidden = true; }, reduced ? 0 : 420);
}
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  setTimeout(() => { if (!dragged) nudge.hidden = false; }, 900);
}, { threshold: .8 }).observe(clip);

function describe() {
  const { start, resume, mode } = score;
  const from = stamp(start);
  const to = stamp(score.song(resume));
  const outcome = mode === 'pause'
    ? 'The audio stops at ' + from + ' and resumes there.'
    : 'The audio advances from ' + from + ' to ' + to +
      (mode === 'mute' ? ' silently.' : ' at ' + QUIET * 100 + '% volume.');
  setText(status, 'Video from ' + from + ' to ' + stamp(score.end) + '. ' + outcome + (resume >= span ? '' :
    ' After a ' + WAIT + ' second wait the volume starts rising at ' + stamp(resume) +
    ' and reaches full volume at ' + stamp(resume + RISE) + '.'));
}

function positionClip() {
  const { start, length, mode } = score;
  clip.setAttribute('aria-valuemax', decimal(latest(length)));
  clip.setAttribute('aria-valuenow', start);
  clip.setAttribute('aria-valuetext', start + ' seconds in, ' + length + ' seconds long');
  clip.style.left = px(start) + 'px';
  clip.style.width = px(length) + 'px';
  nudge.style.left = px(score.end) + 4 + 'px';
  clip.classList.toggle('small', px(length) < 78);
  placeCut();
  if (!drag) describe();
}

function measure() {
  const rect = canvas.getBoundingClientRect();
  width = rect.width;
  height = rect.height;
  const top = pane.offsetTop + 30;
  const bottom = pane.offsetTop + pane.offsetHeight - 18;
  center = (top + bottom) / 2;
  amplitude = bottom - top;
  desk.style.setProperty('--top', pane.offsetTop + 'px');
  desk.style.setProperty('--tall', pane.offsetHeight + 'px');
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  const oldSpan = span;
  span = width < 680 ? 40 : 60;
  scale = width / span;
  previous = null;
  flights.clear();
  lost = [];
  drawn = [];
  sizes = [];
  density = scale >= 19 ? 4 : scale >= 12 ? 3 : 2;
  if (oldSpan !== span) {
    now *= span / oldSpan;
    edit(Math.round(score.start * span / oldSpan), Math.round(score.length * span / oldSpan));
  }
  dirty = true;
  schedule();
}

// The pause symbol stands in the gap.
function placeCut() {
  const { start, resume } = score;
  const edges = [px(start), Math.min(width, px(resume))];
  const mid = (edges[0] + edges[1]) / 2, gap = edges[1] - edges[0];
  cups.hidden = !score.delay || gap < 60;
  if (!cups.hidden) {
    cups.style.height = Math.min(gap * .52, amplitude * .84) + 'px';
    cups.style.top = center + 'px';
    cups.style.left = mid + 'px';
  }
}

const smooth = value => value * value * (3 - 2 * value);
const mix = (from, to, amount) => from + (to - from) * amount;

// Where one piece is now, on its way to a place in the bar at x.
function locate(piece, x, h, opacity, time) {
  const t = clamp((time - piece.time) / 1000 / CROSSING, 0, 1);
  const eased = smooth(t), loose = Math.sin(Math.PI * t);
  return {
    x: mix(piece.x, x, eased),
    y: mix(piece.y, center + piece.place * h, eased) + piece.toss * loose,
    h: mix(piece.h, h * piece.share, eased),
    turn: piece.turn * (1 - eased) + piece.spin * loose,
    opacity: mix(piece.opacity, opacity, eased)
  };
}

function launch(i, time) {
  const from = drawn[i];
  if (!from) return;
  const flying = flights.get(i);
  // Turned back halfway: set off again from wherever the pieces are.
  if (flying) {
    for (const piece of flying) Object.assign(piece, piece.at, { time });
    return;
  }
  const [x, h, opacity] = from;
  const count = clamp(Math.round(amplitude * samples[Math.floor((i + .5) / density * 12)] / 20), 2, 5);
  flights.set(i, Array.from({ length: count }, (_, n) => {
    const place = (n + .5) / count - .5;
    return {
      x, y: center + place * h, h: h / count, turn: 0, opacity, place, share: 1 / count,
      // Leave one after another so the bar crumbles instead of jumping.
      time: time + 140 * Math.random(),
      toss: (place + .5 * (Math.random() - .5)) * amplitude * .8,
      spin: 3 * (Math.random() - .5)
    };
  }));
}

function crumble(x, h, opacity, time) {
  if (h < 6) return;
  // An even number: the tiny bar in the middle stays, and what stood above and
  // below it breaks off.
  const count = 2 * clamp(Math.round(h / 28), 1, 3);
  for (let n = 0; n < count; n++) {
    const place = (n + .5) / count - .5;
    lost.push({
      x, y: center + place * h, h: h / count, opacity,
      time: time + 110 * Math.random(),
      vx: 46 * (Math.random() - .5),
      vy: 50 * place - 40 * Math.random(),
      spin: 7 * (Math.random() - .5)
    });
  }
}

// Find the bars that the cut has reached since the previous drawing.
function trackBars(time) {
  if (reduced) {
    flights.clear();
    lost = [];
    previous = null;
    return;
  }
  const bar = clock => Math.max(0, Math.ceil(clock * density - .5));
  const { mode } = score;
  const next = { mode, from: bar(score.start), to: bar(score.resume) };
  if (mode !== 'pause') flights.clear();
  if (mode !== 'mute') lost = [];
  if (previous && mode === 'pause' && previous.mode === mode) {
    const { from } = previous;
    for (let i = Math.min(from, next.from); i < Math.max(from, next.from); i++) launch(i, time);
  }
  if (previous && mode === 'mute') {
    const same = previous.mode === mode;
    for (let i = next.from; i < next.to; i++) {
      if (same && i >= previous.from && i < previous.to) continue;
      if (same) {
        if (drawn[i]) crumble(...drawn[i], time);
      } else {
        // Just switched to Mute: everything under the video goes, left to right.
        const song = (i + .5) / density;
        const at = time + 380 * (i - next.from) / (next.to - next.from);
        if (previous.mode === 'duck' && drawn[i]) crumble(...drawn[i], at);
        else crumble(px(song), amplitude * samples[Math.floor(song * 12)], now >= song ? 1 : .55, at);
      }
    }
  }
  previous = next;
}

function drawLost(barWidth, time) {
  lost = lost.filter(piece => time - piece.time < FALLING * 1000);
  ctx.fillStyle = '#fff';
  for (const piece of lost) {
    const t = Math.max(0, time - piece.time) / 1000;
    const left = 1 - t / FALLING;
    ctx.save();
    ctx.globalAlpha = piece.opacity * left;
    ctx.translate(piece.x + piece.vx * t, piece.y + piece.vy * t + 150 * t * t);
    ctx.rotate(piece.spin * t);
    ctx.scale(left, left);
    ctx.beginPath();
    ctx.roundRect(-barWidth / 2, -piece.h / 2, barWidth, Math.max(1, piece.h - 1), barWidth / 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawFlight(i, x, h, opacity, barWidth, time) {
  for (const piece of flights.get(i)) {
    const at = piece.at = locate(piece, x, h, opacity, time);
    const tall = Math.max(barWidth * .6, at.h);
    ctx.save();
    ctx.globalAlpha = at.opacity;
    ctx.translate(at.x, at.y);
    ctx.rotate(at.turn);
    ctx.beginPath();
    ctx.roundRect(-barWidth / 2, -tall / 2, barWidth, tall, barWidth / 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawMusic(kick, shift, pull, time) {
  ctx.clearRect(0, 0, width, height);
  const pitch = scale / density;
  const barWidth = Math.max(2, pitch * .77);
  trackBars(time);
  const shrink = 1 - Math.exp(-Math.min(.05, (time - (sizedAt ?? time - 16)) / 1000) * 13);
  let sizing = false;
  ctx.fillStyle = '#fff';
  const heard = new Path2D(), ahead = new Path2D();
  const rims = new Path2D();
  if (!cups.hidden) {
    cups.style.setProperty('--bounce', 1 + kick * .006);
    // Faint until it is reached, like the bars.
    cups.style.opacity = (now >= score.start ? 1 : .5) * clamp(1 - Math.abs(shift) * 4 / score.delay, 0, 1);
  }
  const first = px(score.start), last = px(score.resume);
  for (let i = 0; i < span * density; i++) {
    const song = (i + .5) / density;
    const clock = score.clock(song);
    const silent = score.mode === 'mute' && clock >= score.start && clock < score.resume;
    let gain = clock < score.resume ? score.volume(clock) : mix(score.volume(clock), 1, raised);
    // In Mute the tall part breaks off at once, but it grows back the same way.
    const grows = score.mode === 'duck' || (score.mode === 'mute' && gain > sizes[i]);
    if (grows && !reduced && Math.abs(gain - (sizes[i] ?? gain)) > .008) {
      gain = mix(sizes[i], gain, shrink);
      sizing = true;
    }
    sizes[i] = gain;
    const sample = samples[Math.floor(song * 12)];
    let h = Math.max(3, Math.round(amplitude * sample * gain));
    if (surge != null && clock >= score.resume) {
      const t = (time - surge) / 1000 / SURGE, off = (px(clock) - last) / (width * .38) - 1.15 * t;
      h += amplitude * .42 * (.35 + sample) * (1 - t) * Math.exp(-off * off * 60);
      h = Math.min(h, amplitude * 1.06);
    }
    let x = px(clock + (song >= score.start ? shift : 0));
    // On release the cut edges recoil. Attenuate displacement away from
    // the edit so distant beats and both ends of the timeline stay put.
    if (kick && score.mode === 'pause') {
      const side = x < first ? -1 : 1;
      const distance = Math.abs(x - (side < 0 ? first : last));
      x += side * kick * Math.exp(-distance / 90);
    }
    // While the cut moves it drags the nearest bars along with it.
    if (pull && score.mode === 'pause') {
      const side = x < first ? 0 : 1;
      x += pull[side] * Math.exp(-Math.abs(x - (side ? last : first)) / 120);
    }
    const opacity = now >= clock ? 1 : .55;
    // Landed: draw it as one whole bar again from this frame on.
    if (flights.get(i)?.every(piece => time - piece.time >= CROSSING * 1000)) flights.delete(i);
    if (flights.has(i)) {
      drawFlight(i, x, h, opacity, barWidth, time);
      continue;
    }
    if (!silent) drawn[i] = [x, h, opacity];
    if (clock >= span && !shift) continue;
    x -= barWidth / 2;
    const y = center - h / 2;
    const radius = barWidth / 2;
    if (now >= clock) {
      heard.roundRect(x, y, barWidth, h, radius);
    } else {
      ahead.roundRect(x, y, barWidth, h, radius);
      if (h > barWidth * 2) {
        rims.roundRect(x, y + h - barWidth, barWidth, barWidth, radius);
      }
    }
  }
  ctx.fillStyle = '#fff';
  ctx.fill(heard);
  ctx.fillStyle = 'rgb(255 255 255 / 55%)';
  ctx.fill(ahead);
  ctx.fillStyle = 'rgb(85 149 255 / 32%)';
  ctx.fill(rims);
  drawLost(barWidth, time);
  sizedAt = sizing ? time : null;
}

// The video makes sound too: the same bars, in the clip, lit as it plays.
function drawVideo() {
  const ratio = window.devicePixelRatio || 1;
  const wide = voice.clientWidth, tall = voice.clientHeight;
  if (!wide || !tall) return;
  const w = Math.round(wide * ratio), h = Math.round(tall * ratio);
  if (voice.width !== w || voice.height !== h) { voice.width = w; voice.height = h; }
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, wide, tall);
  const pitch = scale / density, bar = Math.max(2, pitch * .77);
  const inset = voice.offsetLeft;
  for (let i = 0; (i + 1) * pitch <= wide; i++) {
    const x = i * pitch;
    const loud = Math.max(3, tall * Math.min(1, 1.3 * samples[(i * 7 + 130) % samples.length]));
    pen.fillStyle = px(now) >= px(score.start) + inset + x ? '#0a45f5' : '#9dbcff';
    pen.beginPath();
    pen.roundRect(x, (tall - loud) / 2, bar, loud, bar / 2);
    pen.fill();
  }
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(render);
}

function render(time) {
  frame = 0;
  if (playing && visible && previousTime != null && !seek) {
    play((now + (time - previousTime) / 1000 * SPEED) % span);
  }
  if (surge != null && time - surge > SURGE * 1000) { surge = null; dirty = true; }
  previousTime = playing && visible ? time : null;
  const animating = rebound != null;
  let kick = 0, shift = 0;
  if (rebound) {
    const t = Math.max(0, time - rebound.time) / 1000;
    if (t > .38 || reduced) rebound = null;
    else if (rebound.shift) {
      // On a mode switch, slide the same samples from their former times.
      shift = rebound.shift * Math.exp(-19 * t) * (Math.cos(16 * t) + 19 / 16 * Math.sin(16 * t));
    } else {
      kick = Math.min(16, scale) * Math.exp(-10 * t) * Math.sin(29 * t);
    }
  }
  if (dirty) positionClip();
  const edges = [px(score.start), px(score.resume)];
  let pull = null;
  if (reduced) trail = null;
  if (trail) {
    const ease = 1 - Math.exp(-Math.min(.05, (time - trail.time) / 1000) * 9);
    trail.at = trail.at.map((at, i) => at + (edges[i] - at) * ease);
    trail.time = time;
    pull = edges.map((edge, i) => clamp((edge - trail.at[i]) * .5, -34, 34));
    if (!drag && Math.max(...pull.map(Math.abs)) < .3) trail = pull = null;
  }
  const raise = drag && !reduced && score.mode !== 'duck' ? 1 : 0;
  const raising = raised !== raise;
  if (raising) {
    const step = Math.min(.05, (time - (raisedAt ?? time - 16)) / 1000);
    raised += (raise - raised) * (1 - Math.exp(-step * (raise ? 26 : 8)));
    if (Math.abs(raise - raised) < .01 || reduced) raised = raise;
  }
  raisedAt = raised !== raise ? time : null;
  const bar = Math.floor(now * density + .5);
  if (dirty || animating || pull || raising || sizedAt != null || flights.size || lost.length || surge != null || bar !== lastBar) {
    drawMusic(kick, shift, pull, time);
    lastBar = bar;
    dirty = false;
  }
  for (const cursor of cursors) cursor.style.transform = 'translateX(' + px(now) + 'px)';
  const video = now >= score.start && now < score.end;
  const held = now >= score.start && now < score.resume;
  setText(states[0], held ? { pause: 'Paused', mute: 'Muted', duck: 'Quieter' }[score.mode] : 'Playing');
  setText(states[1], video ? 'Playing' : 'Not playing');
  setText(story, now < score.start ? 'You’re listening to something in one tab.'
    : video ? 'You play a video in another tab. Your background audio ' +
        { pause: 'pauses', mute: 'goes silent', duck: 'gets quieter' }[score.mode] + '.'
      : 'The video ends. Your background audio comes back.');
  states[0].classList.toggle('on', !held);
  states[1].classList.toggle('on', video);
  drawVideo();
  if ((playing && visible) || rebound != null || trail || raisedAt != null || sizedAt != null || flights.size || lost.length || surge != null) schedule();
}

// Move on to a moment, and show what the audio does there.
function play(to) {
  const before = now;
  now = to;
  if (!reduced && !drag && before < score.resume && now >= score.resume) surge = performance.now();
}

// The play line can be pulled along, or sent anywhere by pressing there.
let seek = null;
const tracks = desk.querySelector('.tracks');
const moment = event => clamp((event.clientX - canvas.getBoundingClientRect().left - seek.grab) / scale, 0, span - .05);
function seekTo(time) {
  play(time);
  schedule();
}
tracks.addEventListener('pointerdown', event => {
  if (seek || drag || !event.isPrimary || event.button !== 0) return;
  const line = event.target.closest('.cursor');
  if (!line && !event.target.closest('.pane, .lane') || event.target.closest('.clip')) return;
  tracks.setPointerCapture(event.pointerId);
  // Keep hold of the line where it was picked up.
  const grab = line ? event.clientX - canvas.getBoundingClientRect().left - px(now) : 0;
  // A finger may only be scrolling past, so wait for it to go sideways.
  seek = { id: event.pointerId, x: event.clientX, grab, moved: event.pointerType !== 'touch' };
  if (!seek.moved) return;
  desk.classList.add('seeking');
  seekTo(moment(event));
});
tracks.addEventListener('pointermove', event => {
  if (seek?.id !== event.pointerId) return;
  if (!seek.moved && Math.abs(event.clientX - seek.x) < 4) return;
  seek.moved = true;
  desk.classList.add('seeking');
  seekTo(moment(event));
});
tracks.addEventListener('pointerup', event => {
  // A quick pull can end without a last move, and a tap has none at all.
  if (seek?.id === event.pointerId) seekTo(moment(event));
});
tracks.addEventListener('lostpointercapture', event => {
  if (seek?.id !== event.pointerId) return;
  seek = null;
  desk.classList.remove('seeking');
  previousTime = null;
  tellPosition();
  schedule();
});
// Only said after it was moved, not all the time while it plays.
function tellPosition() {
  cursors[0].setAttribute('aria-valuemax', span);
  cursors[0].setAttribute('aria-valuenow', Math.round(now));
  cursors[0].setAttribute('aria-valuetext', stamp(now) + ', background audio ' + states[0].textContent.toLowerCase());
}
cursors[0].addEventListener('focus', tellPosition);
cursors[0].addEventListener('keydown', event => {
  const next = adjustment(event, now, 0, span - 1);
  if (next == null) return;
  event.preventDefault();
  seekTo(clamp(next, 0, span - .05));
  requestAnimationFrame(tellPosition);
});

function settle(shift = 0) {
  edit(Math.round(score.start), Math.round(score.length));
  if (!reduced && (score.delay || shift)) rebound = { time: performance.now(), shift };
}

function move(event) {
  if (drag?.id !== event.pointerId) return;
  const delta = (event.clientX - drag.x) / scale;
  if (Math.abs(event.clientX - drag.x) < 4 && !drag.moved) return;
  drag.moved = true;
  dismissNudge();
  edit(drag.start + delta, score.length);
}

clip.addEventListener('pointerdown', event => {
  if (drag || !event.isPrimary || event.button !== 0) return;
  clip.setPointerCapture(event.pointerId);
  drag = {
    id: event.pointerId, x: event.clientX,
    start: score.start
  };
  rebound = null;
  trail = { time: performance.now(), at: [px(score.start), px(score.resume)] };
  dirty = true;
  schedule();
  move(event);
});
clip.addEventListener('pointermove', move);
clip.addEventListener('lostpointercapture', event => {
  if (drag?.id !== event.pointerId) return;
  const moved = drag.moved;
  drag = null;
  if (moved) settle();
  schedule();
});

function adjustment(event, value, min, max) {
  switch (event.key) {
    case 'ArrowLeft': case 'ArrowDown': return value - 1;
    case 'ArrowRight': case 'ArrowUp': return value + 1;
    case 'Home': return min;
    case 'End': return max;
    default: return null;
  }
}

clip.addEventListener('keydown', event => {
  const { start, length } = score;
  const next = adjustment(event, start, 0, latest(length));
  if (next == null) return;
  event.preventDefault();
  edit(next, length);
  if (score.start !== start) {
    dismissNudge();
    settle();
  }
});
for (const radio of document.querySelectorAll('input[name="mode"]')) {
  radio.addEventListener('change', () => {
    const oldDelay = score.delay;
    edit(score.start, score.length, radio.value);
    settle(oldDelay - score.delay);
  });
}

function playback(enabled) {
  playing = enabled && !reduced;
  transport.hidden = reduced;
  transport.setAttribute('aria-label', playing ? 'Stop the demo' : 'Play the demo');
  transport.classList.toggle('running', playing);
  previousTime = null;
  schedule();
}
transport.addEventListener('click', () => playback(!playing));
motion.addEventListener('change', event => {
  reduced = event.matches;
  dirty = true;
  playback(!reduced);
});
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  previousTime = null;
  schedule();
}).observe(desk);
new ResizeObserver(measure).observe(canvas);
playback(true);
measure();
