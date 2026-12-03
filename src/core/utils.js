import * as THREE from 'three';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Normalised progress of v inside [a, b], clamped to 0..1 */
export const range = (v, a, b) => clamp((v - a) / (b - a));
export const smooth = (t) => t * t * (3 - 2 * t);
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeIn = (t) => t * t * t;
/** `?instant` in the URL disables all easing toward scroll targets (for automated screenshots) */
const INSTANT = typeof location !== 'undefined' && new URLSearchParams(location.search).has('instant');
/** Frame-rate independent damping */
export const damp = (a, b, lambda, dt) => (INSTANT ? b : lerp(a, b, 1 - Math.exp(-lambda * dt)));

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Write a style value only when it actually changed (avoids layout thrash every frame). */
export function setStyle(el, prop, value) {
  if (!el) return;
  const cache = el.__styleCache || (el.__styleCache = {});
  if (cache[prop] !== value) {
    cache[prop] = value;
    el.style[prop] = value;
  }
}
export function setText(el, value) {
  if (el && el.__text !== value) {
    el.__text = value;
    el.textContent = value;
  }
}

/**
 * Camera path through keyframes: [{ p, pos:[x,y,z], tgt:[x,y,z] }, ...]
 * Catmull-Rom through positions and targets; p is remapped piecewise so each key lands exactly on its p.
 */
export class CameraPath {
  constructor(keys, { ease = (t) => t } = {}) {
    this.keys = keys;
    this.ease = ease;
    const v = (a) => new THREE.Vector3(...a);
    this.posCurve = new THREE.CatmullRomCurve3(keys.map((k) => v(k.pos)), false, 'centripetal');
    this.tgtCurve = new THREE.CatmullRomCurve3(keys.map((k) => v(k.tgt)), false, 'centripetal');
  }
  u(p) {
    const k = this.keys;
    if (p <= k[0].p) return 0;
    if (p >= k[k.length - 1].p) return 1;
    for (let i = 0; i < k.length - 1; i++) {
      if (p <= k[i + 1].p) {
        const f = this.ease((p - k[i].p) / (k[i + 1].p - k[i].p));
        return (i + f) / (k.length - 1);
      }
    }
    return 1;
  }
  evaluate(p, outPos, outTgt) {
    const u = this.u(p);
    this.posCurve.getPoint(u, outPos);
    this.tgtCurve.getPoint(u, outTgt);
  }
}

/** Distance needed so a width `w` fits horizontally into a perspective camera */
export function fitDistance(width, fovDeg, aspect, margin = 1.15) {
  const half = THREE.MathUtils.degToRad(fovDeg) / 2;
  return (width * margin) / 2 / (Math.tan(half) * aspect);
}
