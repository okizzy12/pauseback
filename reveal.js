// Sections below the fold settle into place once, as they are first reached.
// Nothing is hidden unless this script runs, and nothing moves for visitors
// who have asked for reduced motion.
const EASE = 'cubic-bezier(.22, .8, .24, 1)';
const moves = [
  ['.how h2', { translate: '0 18px' }],
  ['.steps .shot', { translate: '0 44px', scale: .965 }],
  ['.steps h3, .steps p', { translate: '0 12px' }, 140],
  ['.facts', { translate: '0 12px' }],
  ['.install h2, .install .lede, .downloads, #release-note', { translate: '0 18px' }],
  ['.install .shot', { translate: '44px 0', scale: .98 }, 80]
];

const calm = matchMedia('(prefers-reduced-motion: reduce)');
if (!calm.matches && 'IntersectionObserver' in window) {
  const waiting = new Map();
  for (const [selector, from, delay = 0] of moves) {
    for (const element of document.querySelectorAll(selector)) {
      if (element.getBoundingClientRect().top < innerHeight) continue;
      element.classList.add('waiting');
      waiting.set(element, { from, delay });
    }
  }
  const observer = new IntersectionObserver(entries => {
    // Things that arrive together follow each other from left to right.
    const arrived = entries.filter(entry => entry.isIntersecting);
    const columns = [...new Set(arrived.map(entry => Math.round(entry.boundingClientRect.left)))].sort((a, b) => a - b);
    for (const entry of entries) {
      const passed = entry.boundingClientRect.bottom < 0;
      if (!entry.isIntersecting && !passed) continue;
      const { target } = entry;
      const { from, delay } = waiting.get(target);
      observer.unobserve(target);
      target.classList.remove('waiting');
      if (passed || calm.matches) continue;
      const column = columns.indexOf(Math.round(entry.boundingClientRect.left));
      const timing = { delay: delay + column * 90, easing: EASE, fill: 'backwards' };
      target.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, duration: 420 });
      target.animate([from, { translate: '0 0', scale: 1 }], { ...timing, duration: 760 });
    }
  }, { rootMargin: '0px 0px -10% 0px', threshold: .12 });
  for (const element of waiting.keys()) observer.observe(element);
  calm.addEventListener('change', () => {
    for (const element of waiting.keys()) element.classList.remove('waiting');
    observer.disconnect();
  });
}
