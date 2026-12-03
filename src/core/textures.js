import * as THREE from 'three';
import { mulberry32 } from './utils.js';

/*
 * Procedural textures, all drawn on <canvas> at runtime.
 * No image downloads: zero network cost, nothing to license, and the art direction lives in code.
 */

const cache = new Map();
const memo = (key, fn) => {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
};

export const DISPLAY_FONT = '"Archivo Variable", "Arial Narrow", Arial, sans-serif';
export const MONO_FONT = '"IBM Plex Mono", ui-monospace, Menlo, monospace';

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  draw(g, w, h);
  return c;
}

function toTexture(c, { repeat = [1, 1], srgb = true, wrap = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  return t;
}

function grain(g, w, h, amount, rnd) {
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

/** Soft radial blotches, drawn wrapped on all edges so the texture tiles seamlessly */
function blotches(g, w, h, count, rnd, { minR, maxR, rgb, alpha }) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = minR + rnd() * (maxR - minR);
    const a = alpha * (0.3 + rnd() * 0.7);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const cx = x + ox * w;
        const cy = y + oy * h;
        if (cx + r < 0 || cx - r > w || cy + r < 0 || cy - r > h) continue;
        const grd = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        grd.addColorStop(0, `rgba(${rgb},${a})`);
        grd.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = grd;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    }
  }
}

/** Neutral light grime: tint it with material.color for concrete, paint, letters and so on. */
export const grimeTexture = (repeat = [1, 1]) => {
  const base = memo('grime', () =>
    canvas(512, 512, (g, w, h) => {
      const rnd = mulberry32(7);
      g.fillStyle = '#e4e2de';
      g.fillRect(0, 0, w, h);
      blotches(g, w, h, 70, rnd, { minR: 30, maxR: 140, rgb: '90,84,76', alpha: 0.09 });
      blotches(g, w, h, 40, rnd, { minR: 20, maxR: 80, rgb: '255,255,255', alpha: 0.12 });
      blotches(g, w, h, 160, rnd, { minR: 1, maxR: 5, rgb: '60,55,50', alpha: 0.2 });
      grain(g, w, h, 16, rnd);
    })
  );
  return toTexture(base, { repeat });
};

/** Road: 10m x 10m tile. Centre dashed line and solid edge lines. */
export const asphaltTexture = (repeatX) => {
  const base = memo('asphalt', () =>
    canvas(512, 512, (g, w, h) => {
      const rnd = mulberry32(11);
      g.fillStyle = '#3a3b3d';
      g.fillRect(0, 0, w, h);
      blotches(g, w, h, 60, rnd, { minR: 20, maxR: 110, rgb: '20,20,22', alpha: 0.35 });
      blotches(g, w, h, 30, rnd, { minR: 20, maxR: 80, rgb: '120,118,112', alpha: 0.15 });
      // tyre tracks
      g.fillStyle = 'rgba(15,15,16,0.18)';
      g.fillRect(0, h * 0.18, w, h * 0.08);
      g.fillRect(0, h * 0.34, w, h * 0.08);
      g.fillRect(0, h * 0.58, w, h * 0.08);
      g.fillRect(0, h * 0.74, w, h * 0.08);
      // markings
      g.fillStyle = 'rgba(232,226,210,0.9)';
      g.fillRect(0, h * 0.06, w, 7);
      g.fillRect(0, h * 0.94 - 7, w, 7);
      g.fillStyle = 'rgba(245,183,0,0.92)';
      g.fillRect(0, h * 0.5 - 4, w * 0.42, 8);
      grain(g, w, h, 34, rnd);
    })
  );
  return toTexture(base, { repeat: [repeatX, 1], aniso: 16 });
};

export const dirtTexture = (repeat = [1, 1]) => {
  const base = memo('dirt', () =>
    canvas(512, 512, (g, w, h) => {
      const rnd = mulberry32(23);
      g.fillStyle = '#b9a58c';
      g.fillRect(0, 0, w, h);
      blotches(g, w, h, 90, rnd, { minR: 20, maxR: 140, rgb: '92,74,56', alpha: 0.35 });
      blotches(g, w, h, 60, rnd, { minR: 10, maxR: 70, rgb: '220,206,186', alpha: 0.3 });
      blotches(g, w, h, 400, rnd, { minR: 1, maxR: 4, rgb: '60,48,36', alpha: 0.6 });
      grain(g, w, h, 40, rnd);
    })
  );
  return toTexture(base, { repeat });
};

/** Tyre tread wrapped around a cylinder (u = circumference) */
export const treadTexture = () =>
  memo('tread', () =>
    toTexture(
      canvas(1024, 64, (g, w, h) => {
        g.fillStyle = '#1b1b1c';
        g.fillRect(0, 0, w, h);
        const n = 28;
        g.strokeStyle = '#070707';
        g.lineWidth = 9;
        for (let i = 0; i < n; i++) {
          const x = (i / n) * w;
          g.beginPath();
          g.moveTo(x, 4);
          g.lineTo(x + 16, h / 2);
          g.lineTo(x, h - 4);
          g.stroke();
        }
        g.fillStyle = '#0c0c0c';
        g.fillRect(0, h / 2 - 2, w, 4);
      }),
      { wrap: true }
    )
  );

export const hazardTexture = (repeatX = 1) => {
  const base = memo('hazard', () =>
    canvas(256, 64, (g, w, h) => {
      g.fillStyle = '#111';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#f5b700';
      for (let x = -h; x < w + h; x += 64) {
        g.beginPath();
        g.moveTo(x, h);
        g.lineTo(x + 32, h);
        g.lineTo(x + 32 + h, 0);
        g.lineTo(x + h, 0);
        g.closePath();
        g.fill();
      }
    })
  );
  return toTexture(base, { repeat: [repeatX, 1] });
};

/** Corrugated steel as a tangent-space normal map (sine ribs along U) */
export const corrugationNormal = (repeatX) => {
  const base = memo('corrugation', () =>
    canvas(64, 8, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let x = 0; x < w; x++) {
        const phase = (x / w) * Math.PI * 2;
        // trapezoid-ish rib: sharpen the sine
        const s = Math.max(-1, Math.min(1, Math.cos(phase) * 1.8));
        const nx = s * 0.75;
        const nz = Math.sqrt(1 - nx * nx);
        for (let y = 0; y < h; y++) {
          const i = (y * w + x) * 4;
          img.data[i] = (nx * 0.5 + 0.5) * 255;
          img.data[i + 1] = 128;
          img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
          img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    })
  );
  const t = toTexture(base, { repeat: [repeatX, 1], srgb: false });
  return t;
};

export const planksTexture = (repeat = [1, 1]) => {
  const base = memo('planks', () =>
    canvas(256, 512, (g, w, h) => {
      const rnd = mulberry32(5);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const l = 70 + rnd() * 30;
        g.fillStyle = `hsl(28, 38%, ${l * 0.35}%)`;
        g.fillRect((i / n) * w, 0, w / n, h);
        g.fillStyle = 'rgba(0,0,0,0.55)';
        g.fillRect((i / n) * w, 0, 2, h);
      }
      blotches(g, w, h, 40, rnd, { minR: 10, maxR: 60, rgb: '20,12,6', alpha: 0.35 });
      grain(g, w, h, 30, rnd);
    })
  );
  return toTexture(base, { repeat });
};

/**
 * Curtain-wall facade covering a whole tower: one horizontal band per floor.
 * Returns { map, emissiveMap } drawn on the same layout so lit windows line up with panes.
 */
export const facadeTextures = ({ floors = 15, cols = 12, seed = 3, litRatio = 0.55 } = {}) =>
  memo(`facade-${floors}-${cols}-${seed}-${litRatio}`, () => {
    const W = 512;
    const FH = 64;
    const H = floors * FH;
    const rnd = mulberry32(seed);
    const lit = [];
    for (let f = 0; f < floors; f++) {
      lit.push([]);
      for (let c = 0; c < cols; c++) lit[f].push(rnd() < litRatio ? 0.55 + rnd() * 0.45 : 0);
    }
    const map = canvas(W, H, (g) => {
      g.fillStyle = '#2b3138';
      g.fillRect(0, 0, W, H);
      for (let f = 0; f < floors; f++) {
        const y0 = H - (f + 1) * FH; // floor 0 at the bottom of the canvas (v = 0)
        // glass panes
        for (let c = 0; c < cols; c++) {
          const x = (c / cols) * W;
          const l = 50 + rnd() * 7;
          const grd = g.createLinearGradient(x, y0, x + W / cols, y0 + FH);
          grd.addColorStop(0, `hsl(205, 22%, ${l}%)`);
          grd.addColorStop(1, `hsl(212, 18%, ${l - 14}%)`);
          g.fillStyle = grd;
          g.fillRect(x + 2, y0 + 2, W / cols - 4, FH * 0.76);
        }
        // spandrel
        g.fillStyle = '#20252b';
        g.fillRect(0, y0 + FH * 0.8, W, FH * 0.2);
      }
    });
    const emissive = canvas(W, H, (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      for (let f = 0; f < floors; f++) {
        const y0 = H - (f + 1) * FH;
        for (let c = 0; c < cols; c++) {
          const v = lit[f][c];
          if (!v) continue;
          const warm = rnd() < 0.75;
          const x = (c / cols) * W;
          g.fillStyle = warm ? `rgba(255,208,150,${v})` : `rgba(200,228,255,${v})`;
          g.fillRect(x + 2, y0 + 2, W / cols - 4, FH * 0.76);
        }
      }
    });
    const m = toTexture(map, { wrap: false });
    const e = toTexture(emissive, { wrap: false });
    return { map: m, emissiveMap: e };
  });

/** Generic window grid for background city blocks */
export const cityWindowTextures = (seed = 9) =>
  memo(`city-${seed}`, () => {
    const W = 256;
    const H = 256;
    const rows = 16;
    const cols = 8;
    const rnd = mulberry32(seed);
    const lit = [];
    for (let i = 0; i < rows * cols; i++) lit.push(rnd() < 0.35 ? 0.4 + rnd() * 0.6 : 0);
    const map = canvas(W, H, (g) => {
      g.fillStyle = '#5d5c5a';
      g.fillRect(0, 0, W, H);
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          g.fillStyle = `hsl(210, 10%, ${18 + rnd() * 16}%)`;
          g.fillRect(c * (W / cols) + 7, r * (H / rows) + 4, W / cols - 14, H / rows - 8);
        }
      grain(g, W, H, 18, rnd);
    });
    const em = canvas(W, H, (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const v = lit[r * cols + c];
          if (!v) continue;
          g.fillStyle = `rgba(255,${190 + rnd() * 40},${120 + rnd() * 60},${v})`;
          g.fillRect(c * (W / cols) + 7, r * (H / rows) + 4, W / cols - 14, H / rows - 8);
        }
    });
    return { map: toTexture(map), emissiveMap: toTexture(em) };
  });

/** Text on a transparent (or solid) plate, for signage and stencils */
export function textTexture(
  lines,
  { w = 1024, h = 256, bg = null, color = '#fff', font = DISPLAY_FONT, weight = 800, size = 150, stretch = '75%', align = 'center', letterSpacing = 0, sub = null } = {}
) {
  const c = canvas(w, h, (g) => {
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
    }
    g.fillStyle = color;
    g.textAlign = align;
    g.textBaseline = 'middle';
    try {
      g.fontStretch = stretch === '75%' ? 'condensed' : 'normal';
      g.letterSpacing = `${letterSpacing}px`;
    } catch {
      /* older browsers */
    }
    g.font = `${weight} ${size}px ${font}`;
    const x = align === 'center' ? w / 2 : align === 'left' ? h * 0.25 : w - h * 0.25;
    const arr = Array.isArray(lines) ? lines : [lines];
    const lh = size * 1.05;
    const y0 = h / 2 - ((arr.length - 1) * lh) / 2 - (sub ? size * 0.22 : 0);
    arr.forEach((l, i) => g.fillText(l, x, y0 + i * lh));
    if (sub) {
      g.font = `500 ${sub.size}px ${MONO_FONT}`;
      g.fillText(sub.text, x, y0 + arr.length * lh - size * 0.25 + sub.size * 0.6);
    }
  });
  const t = toTexture(c, { wrap: false });
  return t;
}

/** Soft round sprite for dust particles */
export const dotSprite = () =>
  memo('dot', () =>
    toTexture(
      canvas(64, 64, (g, w) => {
        const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        grd.addColorStop(0, 'rgba(255,255,255,1)');
        grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
        grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, w);
      }),
      { wrap: false }
    )
  );
