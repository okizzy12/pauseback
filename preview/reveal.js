// The companion app section arrives once: the title is wiped in, the popup
// opens from its corner and grows as it finds each app, and the buttons pop up
// one after the other.
// Nothing is hidden unless this runs, and nothing moves with reduced motion.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// How much of the popup's picture is still cut off below: at first only its title
// shows, then Music is found, then Podcasts, then it is all there. Cutting it also
// cuts off its shadow, so the frame around it draws one meanwhile.
const cut = (below, offset, easing) => ({ clipPath: `inset(0 0 ${below}% 0 round 22px)`, offset, easing });
const grow = 'cubic-bezier(.25, .9, .35, 1)';
const list = [[
  cut(56, 0), cut(56, .36, grow), cut(38, .5), cut(38, .6, grow), cut(19.5, .74), cut(19.5, .84, grow), cut(0, 1)
], { duration: 1650 }];
const edge = 'drop-shadow(0 0 1px rgb(140 165 235 / 60%)) drop-shadow(0 16px 18px rgb(3 12 50 / 28%))';
const entrances = [
  ['.install h2', [{ clipPath: 'inset(-10% 100% -20% 0)' }, { clipPath: 'inset(-10% -5% -20% 0)' }],
    { duration: 620, easing: 'cubic-bezier(.65, 0, .2, 1)' }],
  ['.install .lede', [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 320 }],
  ['.install .shot', [
    { scale: .6, opacity: 0 }, { opacity: 1, offset: .5 }, { scale: 1.025, offset: .68 },
    { scale: 1, opacity: 1 }
  ], { duration: 340, easing: 'ease-out' }],
  ['#mac-download', [{ scale: 0 }, { scale: 1.07, offset: .6 }, { scale: 1 }], { duration: 380, delay: 420, easing: 'ease-out' }],
  ['#windows-download', [{ scale: 0 }, { scale: 1.07, offset: .6 }, { scale: 1 }], { duration: 380, delay: 540, easing: 'ease-out' }]
];

if (!calm.matches && 'IntersectionObserver' in window) {
  const waiting = new Map();
  for (const [selector, frames, timing] of entrances) {
    const element = document.querySelector(selector);
    if (element.getBoundingClientRect().top < innerHeight) continue;
    element.classList.add('waiting');
    waiting.set(element, [frames, timing]);
  }
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting, boundingClientRect } of entries) {
      const passed = boundingClientRect.bottom < 0;
      if (!isIntersecting && !passed) continue;
      observer.unobserve(target);
      target.classList.remove('waiting');
      if (!passed && !calm.matches) target.animate(waiting.get(target)[0], { ...waiting.get(target)[1], fill: 'backwards' });
      const pictures = target.querySelectorAll('img');
      if (passed || calm.matches || !pictures.length) continue;
      for (const picture of pictures) picture.animate(...list);
      target.animate([{ filter: edge }, { filter: edge }], list[1]);
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: .2 });
  for (const element of waiting.keys()) observer.observe(element);
  calm.addEventListener('change', () => {
    for (const element of waiting.keys()) element.classList.remove('waiting');
    observer.disconnect();
  });
}
