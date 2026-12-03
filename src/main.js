import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import 'lenis/dist/lenis.css';
import './styles/main.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createRenderer } from './core/renderer.js';
import { Director } from './core/director.js';
import { createHero } from './scenes/hero.js';
import { createTruckScene } from './scenes/truck.js';
import { createTimelapse } from './scenes/timelapse.js';
import { createTowerScene } from './scenes/tower.js';
import { initLeadForm } from './ui/leadForm.js';
import { initNav } from './ui/nav.js';
import { initReveals } from './ui/reveals.js';

gsap.registerPlugin(ScrollTrigger);

async function boot() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.toggle('is-touch', window.matchMedia('(pointer: coarse)').matches);

  // Canvas text (signage, decals) needs the brand fonts loaded first. Never wait more than 1.5 s.
  await Promise.race([
    Promise.all([
      document.fonts.load('800 100px "Archivo Variable"'),
      document.fonts.load('500 40px "IBM Plex Mono"'),
    ]).catch(() => {}),
    new Promise((r) => setTimeout(r, 1500)),
  ]);

  const canvas = document.getElementById('webgl');
  const gfx = createRenderer(canvas);

  let lenis = null;
  if (!reduced) {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.3 });
    lenis.on('scroll', ScrollTrigger.update);
  }

  const pointer = { x: 0, y: 0 };
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
  });

  const app = { ...gfx, lenis, reduced, pointer };

  const director = new Director(gfx.renderer, canvas);
  director.add(document.querySelector('#hero'), [{ module: createHero(app) }]);
  director.add(document.querySelector('#services'), [
    { module: createTruckScene(app), to: 0.6 },
    { module: createTimelapse(app) },
  ]);
  const towerScene = createTowerScene(app);
  app.towerScene = towerScene;
  director.add(document.querySelector('#projects'), [{ module: towerScene }]);
  director.resize();

  const navTick = initNav(app, director);
  initLeadForm();
  initReveals();

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      director.resize();
      ScrollTrigger.refresh();
    }, 120);
  });

  // one clock for everything: Lenis → DOM, then WebGL in the same frame, so they never drift
  gsap.ticker.lagSmoothing(0);
  gsap.ticker.add((time, deltaMs) => {
    lenis?.raf(time * 1000);
    navTick();
    director.frame(time, Math.min(deltaMs / 1000, 0.05));
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? gsap.ticker.sleep() : gsap.ticker.wake()));
  // test hook for automated screenshots only (?instant)
  if (new URLSearchParams(location.search).has('instant')) window.__kairo = { sleep: () => gsap.ticker.sleep(), wake: () => gsap.ticker.wake() };

  // compile shaders and bake the time-lapse photos while the visitor is still reading the hero
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 600));
  idle(() => director.prewarm(), { timeout: 2000 });

  requestAnimationFrame(() => document.documentElement.classList.add('is-ready'));
}

boot();
