// What stands in front of the closet: a wall that is barely holding together and
// a door for staff only. Try the door and the wall comes down around it. The door
// is left standing by itself, for a while.
import { dice, ragged, trace, peel, bricks, laths, crack, damp, trickle, mould, speck, wearWood, mix } from './worn.js';
const SILENCE = 2700; // How long the door stands there.

function sheet(w, h, scale) { const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale); const g = c.getContext('2d'); g.scale(scale, scale); return [c, g]; }
function tape(c, random, x, y, long, wide, turn) {
  c.save(); c.translate(x, y); c.rotate(turn); c.shadowColor = '#04081a88'; c.shadowBlur = 5; c.shadowOffsetY = 2;
  c.beginPath(); c.moveTo(-long / 2, -wide / 2);
  c.lineTo(long / 2, -wide / 2); for (let i = 1; i < 6; i++) c.lineTo(long / 2 - random() * 4, -wide / 2 + wide * i / 6); c.lineTo(long / 2, wide / 2);
  c.lineTo(-long / 2, wide / 2); for (let i = 5; i > 0; i--) c.lineTo(-long / 2 + random() * 4, -wide / 2 + wide * i / 6); c.closePath();
  c.fillStyle = '#aab3c6e6'; c.fill(); c.shadowColor = 'transparent'; c.fillStyle = '#ffffff22'; c.fillRect(-long / 2, -wide / 2, long, 2); c.restore();
}
function plank(c, random, x, y, long, wide, turn, k) {
  c.save(); c.translate(x, y); c.rotate(turn);
  c.shadowColor = '#04081ab0'; c.shadowBlur = 12 * k; c.shadowOffsetY = 6 * k;
  const end = s => [[s * long / 2, -wide / 2], [s * (long / 2 - 7 * k), -wide * .2], [s * (long / 2 + 5 * k), wide * .05], [s * (long / 2 - 4 * k), wide / 2]];
  const shape = [...end(-1).reverse(), ...end(1)], f = c.createLinearGradient(0, -wide / 2, 0, wide / 2); f.addColorStop(0, '#8a92a4'); f.addColorStop(.15, '#747c90'); f.addColorStop(1, '#4c5367');
  trace(c, shape); c.fillStyle = f; c.fill(); c.shadowColor = 'transparent';
  c.save(); trace(c, shape); c.clip(); c.lineWidth = k; for (let i = 0; i < 9; i++) { const q = mix(-wide / 2, wide / 2, random()); c.strokeStyle = random() < .6 ? '#2a314690' : '#b4bbc940'; c.beginPath(); c.moveTo(-long / 2, q); c.bezierCurveTo(-long * .2, q + 5 * k * (random() - .5), long * .2, q + 8 * k * (random() - .5), long / 2, q); c.stroke(); } c.restore();
  for (const s of [-1, 1]) for (const q of [-.22, .24]) { c.fillStyle = '#131929'; c.beginPath(); c.arc(s * (long / 2 - 18 * k) + 1, q * wide + 1.5, 3.4 * k, 0, 7); c.fill(); c.fillStyle = '#c3cad8'; c.beginPath(); c.arc(s * (long / 2 - 18 * k), q * wide, 2.6 * k, 0, 7); c.fill(); }
  c.restore();
}
function sign(c, random, x, y, w, h, turn, words, { back, ink, k, size }) {
  c.save(); c.translate(x, y); c.rotate(turn);
  c.shadowColor = '#04081aa0'; c.shadowBlur = 9 * k; c.shadowOffsetY = 4 * k; const f = c.createLinearGradient(0, -h / 2, 0, h / 2); back.forEach((s, i) => f.addColorStop(i / (back.length - 1), s));
  c.fillStyle = f; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 7 * k); c.fill(); c.shadowColor = 'transparent';
  c.strokeStyle = ink + '99'; c.lineWidth = 2 * k; c.beginPath(); c.roundRect(-w / 2 + 6 * k, -h / 2 + 6 * k, w - 12 * k, h - 12 * k, 4 * k); c.stroke();
  c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
  words.forEach((line, i) => { let s = size; do c.font = `800 ${s}px ui-rounded, system-ui, sans-serif`; while (c.measureText(line).width > w - 46 * k && (s -= 1) > 8); c.fillText(line, 0, (i - (words.length - 1) / 2) * size * 1.12 + 1); });
  wearWood(c, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], [[-w / 2, h / 2], [w / 2, h / 2]], k * .6, 90 + words.length, .5, true);
  c.restore();
}

export function putUp(stage, { later, still, sound, say, onFall, onLand, onGone }) {
  const box = document.createElement('div'); box.className = 'cl-front';
  box.innerHTML = '<div class="cl-wall"></div><button class="cl-door" type="button" aria-label="Door: Backup stuff, staff only"><i class="cl-knob"></i></button>';
  const wall = box.querySelector('.cl-wall'), door = box.querySelector('.cl-door'), knob = box.querySelector('.cl-knob');
  stage.append(box);
  let gone = false, falling = false;

  function paint({ W, F, tall }) {
    const random = dice(19), scale = Math.min(2, devicePixelRatio || 1), k = Math.max(.62, Math.min(W / 1200, F / 760) * (tall ? 1.7 : 1));
    const dh = Math.min(F * .8, 640), dw = Math.min(dh * .5, W * .6), jamb = 17 * k, x0 = W * .5 - dw / 2, y0 = F - dh;
    box.style.height = F + 'px'; box.style.perspective = F * 1.7 + 'px';
    for (const old of box.querySelectorAll('canvas')) old.remove();
    // The wall, with a hole where the door is.
    const [front, c] = sheet(W, F, scale), at = (x, y) => [W * x, F * y];
    let f = c.createLinearGradient(0, 0, 0, F); f.addColorStop(0, '#6f7789'); f.addColorStop(.6, '#7d8597'); f.addColorStop(1, '#4c5466'); c.fillStyle = f; c.fillRect(0, 0, W, F);
    for (let i = 0; i < 60; i++) { const [x, y] = at(random(), random()), r = (50 + 150 * random()) * k; f = c.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, random() < .62 ? '#1e253730' : '#c9d0de1e'); f.addColorStop(1, '#00000000'); c.fillStyle = f; c.fillRect(x - r, y - r, r * 2, r * 2); }
    for (const x of tall ? [.5] : [.245, .755]) { c.fillStyle = '#1b223499'; c.fillRect(W * x - 1.5, 0, 3, F); c.fillStyle = '#c5ccd940'; c.fillRect(W * x + 1.5, 0, 1.5, F); } // Sheets that do not quite meet.
    damp(c, random, ...at(.14, .02), W * .17, F * .22, k, 1.3); damp(c, random, ...at(.86, .1), W * .15, F * .26, k, 1.2);
    for (let i = 0; i < 24; i++) trickle(c, random, ...at(random(), random() * .35), F * (.15 + .5 * random()), k);
    const holes = tall ? [[.13, .1, .15, .07, 'brick'], [.9, .36, .1, .09, 'lath'], [.07, .7, .09, .1, 'brick']] : [[.13, .3, .075, .15, 'brick'], [.87, .66, .07, .15, 'lath'], [.05, .88, .09, .13, 'brick'], [.68, .1, .05, .08, 'lath'], [.96, .2, .05, .12, 'brick']];
    for (const [x, y, rx, ry, what] of holes) {
      const [cx, cy] = at(x, y), b = [cx - rx * W * 1.7, cy - ry * F * 1.7, cx + rx * W * 1.7, cy + ry * F * 1.7];
      peel(c, random, ragged(random, cx, cy, rx * W, ry * F, 30), k, () => (what === 'brick' ? bricks : laths)(c, random, ...b, k));
      for (let i = 0; i < 2; i++) { const a = random() * 6.3; crack(c, random, cx + Math.cos(a) * rx * W, cy + Math.sin(a) * ry * F, a, (70 + 120 * random()) * k, k); }
    }
    for (let i = 0; i < 34; i++) { const [x, y] = at(random(), random()); peel(c, random, ragged(random, x, y, (3 + 12 * random()) * k, (3 + 12 * random()) * k, 11, .6), k * .55, () => { c.fillStyle = '#454c5e'; c.fillRect(x - 40 * k, y - 40 * k, 80 * k, 80 * k); }); }
    crack(c, random, x0, y0 + 8, -2.3, F * .36, k, 2.8); crack(c, random, x0 + dw, y0 + 20, -.7, F * .34, k, 2.6); crack(c, random, x0 + dw, F * .6, .2, W * .14, k, 2.2);
    mould(c, random, 0, F, 130 * k, k); mould(c, random, W, 0, 120 * k, k); speck(c, random, 0, 0, W, F, 500, k, '#171e2f');
    // Repairs that fool nobody.
    plank(c, random, ...at(tall ? .2 : .3, tall ? .27 : .22), 210 * k, 34 * k, -.16, k); plank(c, random, ...at(tall ? .86 : .78, tall ? .8 : .4), 230 * k, 36 * k, .21, k); if (!tall) plank(c, random, ...at(.2, .68), 190 * k, 32 * k, .09, k);
    for (const [x, y, l, t] of tall ? [[.5, .07, 90, 1.4], [.1, .5, 80, .5], [.93, .6, 70, -.6]] : [[.245, .5, 96, .12], [.245, .58, 90, -.2], [.755, .22, 100, .08], [.755, .86, 92, -.14], [.39, .1, 84, .9]]) tape(c, random, ...at(x, y), l * k, 27 * k, t);
    // Small gaps, with the light of the closet in them.
    c.globalCompositeOperation = 'destination-out';
    for (const [x, y, rx, ry] of tall ? [[.13, .1, 13, 9], [.9, .37, 8, 15]] : [[.13, .3, 20, 13], [.875, .68, 11, 22], [.69, .1, 15, 8]]) { trace(c, ragged(random, ...at(x, y), rx * k, ry * k, 12, .7)); c.fill(); }
    c.fillRect(x0, y0, dw, dh); c.globalCompositeOperation = 'source-over';
    const [behind, b] = sheet(W, F, .6); // Seen for a moment as it goes over.
    b.fillStyle = '#39405180'; b.fillStyle = '#3d4456'; b.fillRect(0, 0, W, F); for (let x = 0; x < W; x += 92 * k) { b.fillStyle = '#6b7388'; b.fillRect(x, 0, 17 * k, F); b.fillStyle = '#1d2436'; b.fillRect(x + 17 * k, 0, 4 * k, F); } b.clearRect(W - x0 - dw, y0, dw, dh);
    behind.className = 'cl-behind'; wall.append(front, behind);

    // The door in its frame.
    const [panel, d] = sheet(dw, dh, scale);
    f = d.createLinearGradient(0, 0, dw, 0); f.addColorStop(0, '#7b8498'); f.addColorStop(.5, '#a5adbd'); f.addColorStop(1, '#6b7388'); d.fillStyle = f; d.fillRect(0, 0, dw, dh);
    wearWood(d, [[0, 0], [dw, 0], [dw, dh], [0, dh]], [[0, 0], [0, dh]], k, 41, .7, true);
    const a0 = jamb, a1 = dw - jamb, b0 = jamb, b1 = dh - 7 * k, lean = 3 * k; // It hangs a little crooked.
    d.fillStyle = '#060a18'; d.fillRect(a0 - 2, b0 - 2, a1 - a0 + 4, b1 - b0 + 9 * k);
    const leaf = [[a0 + 1, b0 + lean], [a1 - 2, b0 + 1], [a1 - 1, b1 - lean], [a0 + 2, b1]];
    f = d.createLinearGradient(a0, 0, a1, dh); f.addColorStop(0, '#33488a'); f.addColorStop(.5, '#25356c'); f.addColorStop(1, '#18244f'); trace(d, leaf); d.fillStyle = f; d.fill();
    d.save(); trace(d, leaf); d.clip();
    const inner = a1 - a0, panels = [[.13, .5, .74, .18], [.13, .72, .74, .22]];
    for (const [x, y, w, h] of panels) { const X = a0 + inner * x, Y = dh * y, w1 = inner * w, h1 = dh * h; d.fillStyle = '#121c40'; d.fillRect(X, Y, w1, h1); d.fillStyle = '#2b3c78'; d.fillRect(X + 4 * k, Y + 4 * k, w1 - 5 * k, h1 - 5 * k); f = d.createLinearGradient(0, Y, 0, Y + h1); f.addColorStop(0, '#1d2a59'); f.addColorStop(1, '#2c3e7c'); d.fillStyle = f; d.fillRect(X + 8 * k, Y + 8 * k, w1 - 16 * k, h1 - 16 * k); }
    for (let i = 0; i < 12; i++) { const x = mix(a0, a1, random()), y = mix(b0, b1, random()); peel(d, random, ragged(random, x, y, (4 + 15 * random()) * k, (5 + 20 * random()) * k, 13, .6), k * .55, () => { d.fillStyle = '#6a7186'; d.fillRect(x - 60 * k, y - 60 * k, 120 * k, 120 * k); }); }
    for (let i = 0; i < 9; i++) trickle(d, random, mix(a0, a1, random()), mix(b0, dh * .5, random()), dh * .3, k); mould(d, random, a0, b1, 80 * k, k);
    wearWood(d, leaf, [leaf[3], leaf[2]], k, 44, .55);
    d.restore();
    for (const t of [.14, .8]) { d.fillStyle = '#0a1022'; d.fillRect(a0 - 5 * k, dh * t, 12 * k, 46 * k); f = d.createLinearGradient(a0 - 6 * k, 0, a0 + 6 * k, 0); f.addColorStop(0, '#596176'); f.addColorStop(.5, '#aeb6c6'); f.addColorStop(1, '#4a5166'); d.fillStyle = f; d.fillRect(a0 - 6 * k, dh * t, 11 * k, 44 * k); }
    sign(d, random, dw / 2, dh * .2, inner * .82, dh * .15, -.018, ['BACKUP', 'STUFF'], { back: ['#e9edf5', '#c9d0de'], ink: '#1b2956', k, size: dh * .056 });
    sign(d, random, dw * .5, dh * .385, inner * .74, dh * .08, .055, ['STAFF ONLY'], { back: ['#2f6bff', '#0d44df'], ink: '#ffffff', k, size: dh * .041 });
    tape(d, random, dw * .5 - inner * .345, dh * .352, 38 * k, 16 * k, -.7); tape(d, random, dw * .5 + inner * .35, dh * .418, 38 * k, 16 * k, -.6);
    const [rear, e] = sheet(dw, dh, .6); e.fillStyle = '#525a70'; e.fillRect(0, 0, dw, dh); e.fillStyle = '#1b2649'; e.fillRect(a0, b0, inner, b1 - b0); e.strokeStyle = '#3a4a80'; e.lineWidth = 14 * k; e.beginPath(); e.moveTo(a0, b0); e.lineTo(a1, b1); e.stroke();
    rear.className = 'cl-behind'; door.prepend(panel, rear);
    Object.assign(door.style, { left: x0 + 'px', top: y0 + 'px', width: dw + 'px', height: dh + 'px' });
    knob.style.cssText = `left:${a1 - 48 * k}px;top:${dh * .565}px;--k:${k}`;
  }
  const play = (element, frames, timing) => element.animate(frames, { fill: 'forwards', ...timing });
  function dust(from, to, many, size) {
    for (let i = 0; i < many; i++) {
      const puff = document.createElement('b'), r = size * (.5 + Math.random()), x = mix(from, to, Math.random()); puff.className = 'cl-puff';
      puff.style.cssText = `left:${x - r}px;bottom:${-r * .8}px;width:${2 * r}px;height:${2 * r}px`; stage.append(puff);
      const side = (x - (from + to) / 2) / (to - from) * 260 + (Math.random() - .5) * 90;
      puff.animate([{ transform: 'scale(.3)', opacity: 0 }, { opacity: .75, offset: .12 }, { transform: `translate(${side}px, ${-size * (.5 + 1.5 * Math.random())}px) scale(1.6)`, opacity: 0 }], { duration: 900 + 900 * Math.random(), easing: 'cubic-bezier(.1, .7, .3, 1)' }).finished.catch(() => {}).then(() => puff.remove());
    }
  }
  const shake = power => stage.animate([0, 1, -.7, .5, -.3, .15, 0].map((t, i) => ({ transform: `translate(${(i % 2 ? .35 : -.35) * t * power}px, ${t * power}px)` })), { duration: 430 });
  // Tips forward, slowly and then all at once. The top comes down towards us.
  const topple = (element, lean, slow, fast) => { play(element, [
    { transform: 'rotateX(0deg)', filter: 'brightness(1)', easing: 'ease-in-out' }, { transform: `rotateX(${-lean}deg)`, filter: 'brightness(.95)', offset: slow / (slow + fast), easing: 'cubic-bezier(.55, 0, .95, .55)' }, { transform: 'rotateX(-91deg)', filter: 'brightness(.35)' }
  ], { duration: slow + fast }); return slow + fast; };
  function clear() { if (gone) return; gone = true; box.remove(); onGone(); }

  door.addEventListener('click', () => {
    if (falling) return; falling = true; door.disabled = true; sound.wake(); say('');
    if (still) { onFall(); clear(); return; }
    // The handle is tried. The door does not open. Something else gives.
    play(knob, [{ rotate: '0deg' }, { rotate: '34deg', offset: .2 }, { rotate: '0deg', offset: .42 }, { rotate: '38deg', offset: .62 }, { rotate: '6deg' }], { duration: 560 });
    play(door, [0, -2, 2.5, -2, 1.5, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 260, delay: 110, iterations: 2, fill: 'none' });
    sound.rattle(); later(330, sound.rattle);
    later(760, () => { sound.creak(); dust(0, box.clientWidth, 9, 26); });
    const start = 760;
    later(start, () => {
      const fall = topple(wall, 5, 620, 640);
      later(430, onFall);
      later(fall - 30, () => { wall.style.visibility = 'hidden'; shake(20); dust(0, box.clientWidth, 46, 74); sound.slam(1); onLand(1); });
      // Nothing happens.
      const land = fall - 30;
      later(land + SILENCE * .5, () => { sound.squeak(); play(door, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(.9deg)', offset: .5 }, { transform: 'rotate(.35deg)' }], { duration: 520, easing: 'ease-in-out' }); });
      later(land + SILENCE, () => {
        sound.creak(.8);
        const down = topple(door, 6, 560, 520), width = door.offsetWidth, left = door.offsetLeft;
        later(down - 25, () => { shake(12); dust(left - 60, left + width + 60, 26, 58); sound.slam(.8); onLand(.6); clear(); });
      });
    });
  });
  return { paint(size) { if (falling) { if (!still) { onFall(); clear(); } } else paint(size); }, get up() { return !gone; }, door };
}
