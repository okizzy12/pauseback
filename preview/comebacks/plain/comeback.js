// The reference comeback: the smallest one that uses the whole interface.
// Every piece rises back into place, nearest the middle first, then the tape pops on.
export async function play({ pieces, tape, view, signal, reduced, showFloor, shake }) {
  if (reduced) return;
  // Skipping cancels every animation, which rejects `finished`. That is not an error.
  const done = animation => animation.finished.catch(() => {});

  const middle = { x: view.left + view.width / 2, y: view.top + view.height / 2 };
  await Promise.all(pieces.map(async piece => {
    if (piece.onScreen) {
      const delay = Math.hypot(piece.x - middle.x, piece.y - middle.y) * .6;
      await done(piece.element.animate([
        { transform: piece.sunk, opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }
      ], { duration: 900, delay, easing: 'cubic-bezier(.2, .6, .3, 1)', fill: 'both' }));
    }
    piece.rest();
  }));
  if (signal.aborted) return;
  shake(5);
  showFloor();

  for (const strip of tape) {
    strip.show();
    if (!strip.onScreen) continue;
    await done(strip.element.animate([{ opacity: 0, scale: '1.5' }, { opacity: 1, scale: '1' }], { duration: 140, easing: 'ease-in' }));
    if (signal.aborted) return;
  }
}
