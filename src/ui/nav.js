import { setStyle } from '../core/utils.js';

/**
 * Anchor links go through Lenis, so jumps stay smooth and the 3D stays in sync.
 * data-progress="0.64" lands at a point inside a pinned chapter (e.g. the time-lapse).
 */
export function initNav(app, director) {
  const header = document.querySelector('.site-header');
  const bar = document.querySelector('[data-scroll-bar]');

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-scroll-to]');
    if (!a) return;
    const id = a.getAttribute('href');
    const target = document.querySelector(id);
    if (!target) return;
    e.preventDefault();
    if (a.hasAttribute('data-exit-tower')) app.towerScene?.forceExit();
    const entry = director.entries.find((en) => en.section === target);
    const progress = parseFloat(a.dataset.progress || '0');
    const y = entry ? director.scrollYFor(entry, progress) : target.getBoundingClientRect().top + window.scrollY;
    if (app.lenis) app.lenis.scrollTo(y, { duration: Math.min(3.2, 1.2 + Math.abs(y - window.scrollY) / 6000), force: true });
    else window.scrollTo({ top: y, behavior: app.reduced ? 'auto' : 'smooth' });
    if (id === '#contact') setTimeout(() => document.querySelector('#f-name')?.focus({ preventScroll: true }), 1600);
  });

  let lastY = 0;
  return function tick() {
    const y = window.scrollY;
    if (y === lastY) return;
    lastY = y;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    setStyle(bar, 'transform', `scaleX(${(y / Math.max(1, max)).toFixed(4)})`);
    header.classList.toggle('is-scrolled', y > 40);
  };
}
