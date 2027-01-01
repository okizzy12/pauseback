// All coordinates are seconds. The source advances even at zero gain in Mute.
const WAIT = 2;
const RISE = 3;
const QUIET = .2;
const MIN = 3;
const MAX = 25;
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
const cuts = desk.querySelector('.cuts');
const clip = desk.querySelector('.clip');
const wait = desk.querySelector('.wait');
const caption = clip.querySelector('.caption');
const duration = clip.querySelector('.duration');
const hint = clip.querySelector('.hint');
const cursor = desk.querySelector('.cursor');
const songTime = desk.querySelector('.song-time');
const elapsed = desk.querySelector('.elapsed');
const ruler = desk.querySelector('.ruler');
const transport = desk.querySelector('.transport');
const result = document.querySelector('#result');
const status = document.querySelector('#announcement');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const samples = makeSong();
let score = timeline('pause', 21, 12);
let span = 60;
let now = 15;
let reduced = motion.matches;
let playing = !reduced;
let visible = false;
let width, height, laneTop, laneBottom, scale, density;
let drag, rebound, frame, previousTime, lastBar;
let dirty = true;

// Leave the whole return, plus a second at full volume, on the clock.
const latest = length => span - length - WAIT - RISE - 1;
const px = time => time * scale;
const decimal = value => +value.toFixed(1);
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function edit(start, length, mode = score.mode) {
  length = clamp(decimal(length), MIN, MAX);
  start = decimal(clamp(start, 0, latest(length)));
  score = timeline(mode, start, length);
  dirty = true;
  schedule();
}

function describe() {
  const { start, resume, mode } = score;
  const from = stamp(start);
  const to = stamp(score.song(resume));
  const outcome = mode === 'pause'
    ? 'The song stops at ' + from + ' and resumes there.'
    : 'The song advances from ' + from + ' to ' + to +
      (mode === 'mute' ? ' silently.' : ' at ' + QUIET * 100 + '% volume.');
  setText(status, 'Video from ' + from + ' to ' + stamp(score.end) + '. ' + outcome +
    ' After a ' + WAIT + ' second wait the volume starts rising at ' + stamp(resume) +
    ' and reaches full volume at ' + stamp(resume + RISE) + '.');
}

function positionClip() {
  const { start, length, hold, mode } = score;
  clip.setAttribute('aria-valuemax', decimal(latest(length)));
  clip.setAttribute('aria-valuenow', start);
  clip.setAttribute('aria-valuetext', start + ' seconds in, ' + length + ' seconds long');
  const narrow = px(length) < (length % 1 ? 130 : 96);
  lane.classList.toggle('flip', width >= 680 && px(start) < width * .04 + (narrow ? 270 : 150));
  lane.style.setProperty('--wait', px(WAIT) + 'px');
  wait.style.left = px(score.end) + 'px';
  wait.classList.toggle('vertical', px(WAIT) < 28);
  setText(wait, WAIT + ' s');
  clip.style.left = px(start) + 'px';
  clip.style.width = px(length) + 'px';
  setText(duration, 'Video, ' + length + ' s');
  // Short clips still have two separate hit targets. Put the name on the
  // roomier side instead of changing the clip's scale to accommodate type.
  caption.className = 'caption' + (narrow ? (start < latest(length) / 2 ? ' after' : ' before') : '');
  setText(result, {
    pause: 'The music stops, waits ' + WAIT + ' seconds after the other sound ends, and resumes from the same spot.',
    mute: 'The music keeps running without sound. You miss ' + decimal(hold) + ' seconds.',
    duck: 'The music keeps playing at ' + QUIET * 100 + '% volume until the other sound ends.'
  }[mode]);
  placeCut();
  if (!drag) describe();
}

function measure() {
  const rect = canvas.getBoundingClientRect();
  width = rect.width;
  height = rect.height;
  laneTop = lane.offsetTop;
  laneBottom = ruler.offsetTop;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  const oldSpan = span;
  span = width < 680 ? 40 : 60;
  scale = width / span;
  density = scale >= 19 ? 4 : scale >= 12 ? 3 : 2;
  ruler.setAttribute('aria-valuemax', span);
  if (oldSpan !== span) {
    now *= span / oldSpan;
    edit(Math.round(score.start * span / oldSpan), score.length);
  }
  dirty = true;
  schedule();
}

const musicBottom = () => laneTop - (width < 680 ? 42 : 0);

// On short clips a label can extend beyond the cut. Reserve that space
// on the song ruler too, especially while dragging in tenths of a second.
function cutLayout() {
  const { start, resume } = score;
  const left = px(start), right = px(resume);
  const mid = (left + right) / 2;
  const fractional = Boolean(start % 1 || resume % 1);
  const inset = width < 680 ? (fractional ? 32 : 26) : (fractional ? 45 : 36);
  const before = Math.max(inset, Math.min(left, mid - inset));
  const after = Math.max(before + 2 * inset, right);
  return { before, after, fractional, mid, gap: right - left };
}

function placeCut() {
  const { before, after, fractional, mid, gap } = cutLayout();
  cuts.classList.toggle('fractional', fractional);
  for (const [i, clock] of [score.start, score.resume].entries()) {
    const time = decimal(score.song(clock));
    const fraction = time % 1 ? '.' + Math.round((time % 1) * 10) : '';
    setText(cuts.children[i], stamp(time) + fraction);
    cuts.children[i].style.left = (i ? after : before) + 'px';
  }

  cups.hidden = !score.delay || gap < 90;
  if (!cups.hidden) {
    const height = Math.min(gap * .52, (musicBottom() - 58) * .84);
    cups.style.height = height + 'px';
    cups.style.top = (musicBottom() + 34) / 2 + 'px';
    cups.style.left = mid + 'px';
  }
}

function drawScales() {
  const compact = width < 680;
  const clockX = clamp(px(now), 25, width - 25);
  ctx.font = '600 ' + (compact ? 12 : 14) + 'px ui-rounded, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  for (let t = 0; t <= span; t += 5) {
    const x = clamp(px(t), 22, width - 22);
    if (Math.abs(x - clockX) > 47 + scale / density && (!compact || t % 10 === 0)) {
      ctx.fillText(stamp(t), x, laneBottom + 31);
    }
    if (t > 0 && t < span) {
      ctx.globalAlpha = .38;
      ctx.beginPath();
      ctx.roundRect(px(t) - 1, laneBottom + 9, 2, t % 10 ? 3 : 6, 1);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  const margin = compact ? 60 : 84;
  const { before, after } = cutLayout();
  for (let s = 0; s <= score.song(span); s += 10) {
    const x = clamp(px(score.clock(s)), 22, width - 22);
    if (x > before - margin && x < after + margin) continue;
    ctx.fillText(stamp(s), x, 15);
  }
}

function drawMusic(kick, shift) {
  ctx.clearRect(0, 0, width, height);
  drawScales();
  const bottom = musicBottom();
  const center = (bottom + 34) / 2;
  const amplitude = bottom - 58;
  const pitch = scale / density;
  const barWidth = Math.max(2, pitch * .77);
  const heard = new Path2D(), ahead = new Path2D(), muted = new Path2D();
  const rims = new Path2D();
  if (!cups.hidden) {
    cups.style.setProperty('--bounce', 1 + kick * .006);
    cups.style.opacity = clamp(1 - Math.abs(shift) * 4 / score.delay, 0, 1);
  }
  const first = px(score.start), last = px(score.resume);
  for (let i = 0; i < span * density; i++) {
    const song = (i + .5) / density;
    const clock = score.clock(song);
    if (clock >= span && !shift) break;
    const hollow = score.mode === 'mute' && clock >= score.start && clock < score.resume;
    const gain = hollow ? 1 : score.volume(clock);
    const sample = samples[Math.floor(song * 12)];
    const h = Math.max(1, Math.round(amplitude * sample * gain));
    let x = px(clock + (song >= score.start ? shift : 0));
    // On release the cut edges recoil. Attenuate displacement away from
    // the edit so distant beats and both ends of the timeline stay put.
    if (kick && score.mode === 'pause') {
      const side = x < first ? -1 : 1;
      const distance = Math.abs(x - (side < 0 ? first : last));
      x += side * kick * Math.exp(-distance / 90);
    }
    x -= barWidth / 2;
    const y = center - h / 2;
    const radius = barWidth / 2;
    if (hollow) {
      muted.roundRect(x + .5, y + .5, barWidth - 1, h - 1, radius);
    } else if (now >= clock) {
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
  ctx.strokeStyle = 'rgb(255 255 255 / 60%)';
  ctx.stroke(muted);
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(render);
}

function render(time) {
  frame = 0;
  if (playing && visible && !drag && previousTime != null) {
    now = (now + (time - previousTime) / 1000) % span;
  }
  previousTime = playing && visible && !drag ? time : null;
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
  const bar = Math.floor(now * density + .5);
  if (dirty || animating || bar !== lastBar) {
    drawMusic(kick, shift);
    lastBar = bar;
    dirty = false;
  }
  const x = px(now);
  cursor.style.transform = 'translateX(' + x + 'px)';
  elapsed.style.transform = 'translateX(' + clamp(-25, -x, width - x - 50) + 'px)';
  const song = stamp(score.song(now));
  const clock = stamp(now);
  if (elapsed.textContent !== clock || songTime.textContent !== song) {
    setText(songTime, song);
    setText(elapsed, clock);
    ruler.setAttribute('aria-valuenow', Math.floor(now));
    ruler.setAttribute('aria-valuetext', clock + ', song ' + song);
  }
  if ((playing && visible && !drag) || rebound != null) schedule();
}

function settle(shift = 0) {
  edit(Math.round(score.start), Math.round(score.length));
  if (!reduced && (score.delay || shift)) rebound = { time: performance.now(), shift };
}

function seek(x) {
  now = clamp(x / scale, 0, span);
  schedule();
}

function move(event) {
  if (drag?.id !== event.pointerId) return;
  if (drag.target === ruler) return seek(event.clientX - drag.left);
  const delta = (event.clientX - drag.x) / scale;
  if (Math.abs(event.clientX - drag.x) < 4 && !drag.moved) return;
  drag.moved = true;
  hint.hidden = true;
  if (drag.resize) edit(drag.start, drag.length + delta);
  else edit(drag.start + delta, drag.length);
}

for (const target of [clip, ruler]) {
  target.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    target.focus({ preventScroll: true });
    // Touch hit testing can nominate the grip even for a tap in the
    // middle of a three-second clip. Reserve its center for moving.
    const rect = target.getBoundingClientRect();
    const edge = rect.right - event.clientX;
    const resize = event.target.closest('.grip') && edge <= rect.width * .36;
    target.setPointerCapture(event.pointerId);
    drag = {
      target, id: event.pointerId, x: event.clientX, left: canvas.getBoundingClientRect().left,
      start: score.start, length: score.length, resize
    };
    rebound = null;
    dirty = true;
    previousTime = null;
    move(event);
  });
  target.addEventListener('pointermove', move);
  target.addEventListener('lostpointercapture', event => {
    if (drag?.id !== event.pointerId) return;
    const moved = drag.moved;
    drag = null;
    if (moved) settle();
    schedule();
  });
}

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
  const next = event.shiftKey ? adjustment(event, length, MIN, MAX) : adjustment(event, start, 0, latest(length));
  if (next == null) return;
  event.preventDefault();
  if (event.shiftKey) edit(start, next);
  else edit(next, length);
  if (score.start !== start || score.length !== length) {
    hint.hidden = true;
    settle();
  }
});
ruler.addEventListener('keydown', event => {
  const next = adjustment(event, Math.floor(now), 0, span);
  if (next == null) return;
  event.preventDefault();
  seek(px(next));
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
  transport.setAttribute('aria-label', playing ? 'Pause playhead' : 'Start playhead');
  transport.classList.toggle('running', playing);
  previousTime = null;
  schedule();
}
transport.addEventListener('click', () => playback(!playing));
motion.addEventListener('change', event => {
  reduced = event.matches;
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
