import { clamp } from './utils.js';

/**
 * Director: maps page scroll to 3D scenes.
 *
 * Each "chapter" is a tall <section> with a sticky 100svh [data-stage] inside it.
 * The chapter's 0..1 progress is how far the sticky stage has travelled.
 * A chapter can hold several segments (scene modules) that hand over at fixed
 * progress values. That is how the container fly-through swaps the truck scene
 * for the time-lapse while the screen is black.
 *
 * All scenes share one canvas: each visible stage is drawn into its own
 * scissor viewport that follows the DOM rect, so 3D and HTML scroll together.
 *
 * Module contract: { scene, camera, update(p, t, dt), render(renderer), resize(w, h), onEnter(), onExit() }
 */
export class Director {
  constructor(renderer, canvas) {
    this.renderer = renderer;
    this.canvas = canvas;
    this.entries = [];
    this.W = 0;
    this.H = 0;
  }

  add(section, segments) {
    const stage = section.querySelector('[data-stage]');
    let from = 0;
    segments.forEach((s) => {
      s.from = from;
      s.to = s.to ?? 1;
      from = s.to;
      s.active = false;
      s.w = 0;
      s.h = 0;
    });
    const entry = { section, stage, segments, progress: 0, sectionH: 1, stageH: 1 };
    this.entries.push(entry);
    return entry;
  }

  resize() {
    this.W = this.canvas.clientWidth;
    this.H = this.canvas.clientHeight;
    this.renderer.setSize(this.W, this.H, false);
    for (const e of this.entries) {
      e.sectionH = e.section.offsetHeight;
      e.stageH = e.stage.offsetHeight;
      e.sectionTop = e.section.getBoundingClientRect().top + window.scrollY;
    }
  }

  /** Document scroll position at which chapter `entry` reaches progress p */
  scrollYFor(entry, p) {
    return entry.sectionTop + p * (entry.sectionH - entry.stageH);
  }

  /** Compile every shader up front so nothing hitches on first view */
  prewarm() {
    for (const e of this.entries)
      for (const s of e.segments) {
        if (s.module.scene && s.module.camera) this.renderer.compile(s.module.scene, s.module.camera);
        s.module.prewarm?.(this.renderer);
      }
  }

  frame(t, dt) {
    const r = this.renderer;
    const vh = window.innerHeight;
    const jobs = [];

    for (const e of this.entries) {
      const top = e.section.getBoundingClientRect().top;
      const p = clamp(-top / Math.max(1, e.sectionH - e.stageH));
      e.progress = p;
      const rect = e.stage.getBoundingClientRect();
      const visible = rect.bottom > 0 && rect.top < vh && rect.height > 0;

      let seg = e.segments[e.segments.length - 1];
      for (const s of e.segments) {
        if (p < s.to) {
          seg = s;
          break;
        }
      }
      for (const s of e.segments) {
        const on = visible && s === seg;
        if (on !== s.active) {
          s.active = on;
          if (on) s.module.onEnter?.();
          else s.module.onExit?.();
        }
      }
      if (!visible) continue;

      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w !== seg.w || h !== seg.h) {
        seg.w = w;
        seg.h = h;
        seg.module.resize(w, h);
      }
      const local = clamp((p - seg.from) / (seg.to - seg.from));
      seg.module.update(local, t, dt);
      if (seg.module.hidden) continue;
      jobs.push({ seg, rect, w, h });
    }

    if (!jobs.length) return;
    // A stage that fully covers the viewport hides everything drawn before it.
    let start = 0;
    jobs.forEach((j, i) => {
      if (j.rect.top <= 0 && j.rect.bottom >= vh) start = i;
    });
    for (let i = start; i < jobs.length; i++) {
      const { seg, rect, w, h } = jobs[i];
      const x = rect.left;
      const y = this.H - rect.bottom;
      r.setViewport(x, y, w, h);
      r.setScissor(x, y, w, h);
      seg.module.render(r);
    }
  }
}
