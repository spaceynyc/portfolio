// The page's shared energy and pointer light.
import { reducedMotion } from './chrome';

/** How hard the page is being scrolled: 0 at rest, about 1 for a firm flick. Looping scenes run faster with it. */
export const pace = { v: 0 };

export function mountMotion() {
  if (reducedMotion()) return;
  const tapes = [...document.querySelectorAll<HTMLElement>('.tape-track')].map((el) => el.getAnimations()[0]).filter(Boolean);
  let y = scrollY, at = 0, frame = 0;
  const settle = (now: number) => {
    const dt = Math.min(0.1, Math.max(0.001, (now - at) / 1000)); at = now;
    const speed = Math.min(1.5, Math.abs(scrollY - y) / innerHeight / dt / 3); y = scrollY;
    pace.v += (speed - pace.v) * (1 - Math.exp(-dt * (speed > pace.v ? 10 : 2.5)));
    if (pace.v < 0.004) pace.v = 0;
    tapes.forEach((a) => { a.playbackRate = 1 + pace.v * 7; });
    frame = pace.v ? requestAnimationFrame(settle) : 0;
  };
  addEventListener('scroll', () => { if (!frame) { at = performance.now() - 16; pace.v = 0.005; frame = requestAnimationFrame(settle); } }, { passive: true });

  // Buttons and covers know where the pointer is (-1..1); global.css and motion.css decide what that does.
  if (!matchMedia('(hover: hover)').matches) return;
  let lit: HTMLElement | null = null;
  const leave = () => { lit?.style.removeProperty('--mx'); lit?.style.removeProperty('--my'); lit?.style.removeProperty('--rim-a'); lit = null; };
  document.addEventListener('pointermove', (e) => {
    const el = (e.target as Element).closest?.<HTMLElement>('.pill, .round-arrow, .flow-face') ?? null;
    if (el !== lit) leave();
    if (!(lit = el)) return;
    const r = el.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
    el.style.setProperty('--mx', x.toFixed(3)); el.style.setProperty('--my', y.toFixed(3));
    el.style.setProperty('--rim-a', `${Math.round((Math.atan2(y * r.height, x * r.width) * 180) / Math.PI - 90)}deg`);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', leave);
}
