const demo = document.querySelector('.demo');
const toggle = document.getElementById('video-toggle');
const music = document.getElementById('music-state');
const video = document.getElementById('video-state');
const hint = document.querySelector('#hint span');
const status = document.getElementById('announcement');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const modes = {
  pause: ['pause', 'Paused', 'Music paused.'],
  mute: ['mute', 'Muted', 'Music keeps playing silently.'],
  duck: ['turn down', 'Quieter', 'Music keeps playing at a lower volume.']
};

// Each source has its own visual waveform. No audio or media permissions.
const patterns = [
  [14,26,42,31,53,76,59,38,65,49,22,37,62,83,99,72,44,32,57,39,21,36,57,78,53,88,73,46,25,38,54,32,18,37,57,43,27,18,30,12],
  [14,32,23,56,42,66,54,31,71,90,69,55,65,41,26,44,33,18,38,51,74,60,85,96,72,53,31,49,39,23,32,53,64,48,26,41,30,17,24,12]
];
demo.querySelectorAll('.wave').forEach((wave, index) => {
  for (const height of patterns[index]) {
    const bar = document.createElement('i');
    bar.style.height = height + '%';
    wave.append(bar);
  }
});

let active = false;
let returnTimer;
function render() {
  const mode = demo.querySelector('input:checked').value;
  const [action, label, description] = modes[mode];
  hint.textContent = active ? 'Stop the video to bring your music back' : `Play the video to ${action} your music`;
  if (active) {
    clearTimeout(returnTimer);
    demo.dataset.state = mode;
    music.textContent = label;
    status.textContent = 'Video playing. ' + description;
  }
}

for (const radio of demo.querySelectorAll('input')) radio.addEventListener('change', render);
toggle.addEventListener('click', () => {
  active = !active;
  toggle.setAttribute('aria-label', active ? 'Stop video' : 'Play video');
  video.textContent = active ? 'Playing' : 'Stopped';
  render();
  if (active) return;

  demo.dataset.state = 'returning';
  music.textContent = 'Fading in';
  status.textContent = 'Video stopped. Music returning to full volume.';
  returnTimer = setTimeout(() => {
    demo.dataset.state = 'playing';
    music.textContent = 'Playing';
  }, reducedMotion.matches ? 0 : 1800);
});
render();
