// Behind the page: a small working Pauseback. A tune plays in the background,
// stops the moment the bars are played, and carries on from the same note.
const SCALE = [0, 3, 5, 7, 10];
const TUNE = [0, 7, 12, 15, 12, 7, 3, 10, -4, 3, 8, 12, 8, 3, -2, 5, -7, 0, 5, 8, 5, 0, -2, 5, -5, 2, 7, 10, 7, 2, 5, 2];
const BEAT = .21;
const QUIET_FOR = 2000;

let room, bars, chip, button, rack;
let audio, tune, voice, timer, holdTimer;
let step = 0, nextAt = 0;
let on = false, held = false, touched = -1;
let ready = false;
const pitch = half => 220 * 2 ** (half / 12);

function pluck(frequency, at, output, loud, length, type) {
  const tone = audio.createOscillator(), shape = audio.createGain();
  tone.type = type;
  tone.frequency.value = frequency;
  shape.gain.setValueAtTime(0, at);
  shape.gain.linearRampToValueAtTime(loud, at + .008);
  shape.gain.exponentialRampToValueAtTime(.0001, at + length);
  tone.connect(shape).connect(output);
  tone.start(at);
  tone.stop(at + length + .02);
}
function wake() {
  if (!audio) {
    audio = new AudioContext();
    const main = audio.createGain();
    main.gain.value = .5;
    const limit = audio.createDynamicsCompressor();
    main.connect(limit).connect(audio.destination);
    tune = audio.createGain();
    voice = audio.createGain();
    tune.connect(main);
    voice.connect(main);
  }
  audio.resume();
}
function label() {
  chip.textContent = !on ? 'Not playing' : held ? 'Paused' : 'Playing';
  chip.classList.toggle('on', on && !held);
  button.setAttribute('aria-pressed', String(on));
  button.querySelector('span').textContent = on ? 'Stop the background audio' : 'Play the background audio';
}
function schedule() {
  while (nextAt < audio.currentTime + .15) {
    pluck(pitch(TUNE[step] - 12), nextAt, tune, .3, .8, 'triangle');
    if (step % 8 === 0) pluck(pitch(TUNE[step] - 24), nextAt, tune, .34, 1.7, 'sine');
    step = (step + 1) % TUNE.length;
    nextAt += BEAT;
  }
}
function play(rise) {
  clearInterval(timer);
  const now = audio.currentTime;
  tune.gain.cancelScheduledValues(now);
  tune.gain.setValueAtTime(rise ? .0001 : 1, now);
  if (rise) tune.gain.exponentialRampToValueAtTime(1, now + rise);
  nextAt = now + .05;
  schedule();
  timer = setInterval(schedule, 50);
}
function stop() {
  clearInterval(timer);
  clearTimeout(holdTimer);
  if (!audio) return;
  const now = audio.currentTime;
  tune.gain.cancelScheduledValues(now);
  tune.gain.setTargetAtTime(0, now, .015);
}
function toggle() {
  wake();
  on = !on;
  held = false;
  if (on) play(0); else stop();
  label();
}
function strike(i) {
  const bar = bars[i];
  if (!bar) return;
  wake();
  const octave = Math.floor(i / SCALE.length);
  pluck(pitch(SCALE[i % SCALE.length] + 12 * octave), audio.currentTime, voice, .32, 1.1, 'triangle');
  const swing = i % 2 ? 1 : -1;
  bar.getAnimations().forEach(animation => animation.cancel());
  bar.animate([
    { translate: '0 0', scale: '1' }, { translate: `${5 * swing}px 0`, scale: '1.12 1.08', filter: 'brightness(1.15) drop-shadow(0 0 14px #bfe4ff)' },
    { translate: `${-4 * swing}px 0` }, { translate: `${3 * swing}px 0` }, { translate: `${-1.5 * swing}px 0` }, { translate: '0 0', scale: '1' }
  ], { duration: 620, easing: 'ease-out' });
  if (!on) return;
  if (!held) { held = true; stop(); label(); }
  clearTimeout(holdTimer);
  holdTimer = setTimeout(() => {
    held = false;
    play(1.6);
    label();
  }, QUIET_FOR);
}
function under(x) {
  const box = rack.getBoundingClientRect();
  return Math.max(0, Math.min(bars.length - 1, Math.floor((x - box.left) / box.width * bars.length)));
}
function slide(event) {
  const i = under(event.clientX);
  if (i === touched) return;
  // Fast moves skip over bars: play the ones in between too.
  const from = touched < 0 ? i : touched, turn = Math.sign(i - from) || 1;
  for (let n = touched < 0 ? i : from + turn, count = 0; count < 6; n += turn, count++) {
    strike(n);
    if (n === i) break;
  }
  touched = i;
}

export function openBackroom(element, mend) {
  room = element;
  if (!ready) {
    ready = true;
    rack = room.querySelector('.rack');
    button = room.querySelector('.listen');
    chip = room.querySelector('.chip');
    const heights = [34, 52, 78, 60, 92, 70, 48, 84, 100, 74, 56, 88, 66, 42, 76, 96, 62, 46, 70, 38];
    bars = heights.map(height => {
      const bar = document.createElement('i');
      bar.style.height = height + '%';
      rack.append(bar);
      return bar;
    });
    button.addEventListener('click', toggle);
    room.querySelector('.mend').addEventListener('click', mend);
    rack.addEventListener('pointerdown', event => { rack.setPointerCapture(event.pointerId); touched = -1; slide(event); });
    rack.addEventListener('pointermove', event => {
      // A browser only allows sound after a click, tap or key press.
      if (event.pointerType === 'mouse' ? audio || navigator.userActivation?.hasBeenActive : event.buttons) slide(event);
    });
    for (const type of ['pointerleave', 'pointerup', 'pointercancel']) rack.addEventListener(type, () => { touched = -1; });
    let cursor = -1;
    rack.addEventListener('keydown', event => {
      const move = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (!move) return;
      event.preventDefault();
      cursor = Math.max(0, Math.min(bars.length - 1, cursor + move));
      strike(cursor);
    });
    // Never keep playing where it cannot be seen.
    const hush = () => { if (on) toggle(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
    new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) hush(); }).observe(room);
  }
  label();
  bars.forEach((bar, i) => bar.animate([{ scale: '1 0' }, { scale: '1 1.12' }, { scale: '1' }],
    { duration: 520, delay: 26 * i, easing: 'cubic-bezier(.2, .8, .3, 1)', fill: 'backwards' }));
}
export function closeBackroom() {
  if (on) toggle();
  clearTimeout(holdTimer);
}
