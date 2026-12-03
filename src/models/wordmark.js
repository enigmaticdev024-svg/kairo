import * as THREE from 'three';
import { grimeTexture } from '../core/textures.js';

/*
 * KAIRO wordmark: custom geometric letterforms drawn as THREE.Shape paths
 * (no font file to download). Cap height is 3 units.
 * The "I" is a real I-beam profile: top flange, web, bottom flange.
 * It's built as a separate, longer extrusion so the crane can lift it out.
 */

const CAP = 3;
const GAP = 0.32;
const DEPTH = 1.0;
export const BEAM_LENGTH = 2.6;

function poly(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

function holePath(pts) {
  const p = new THREE.Path();
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
  p.closePath();
  return p;
}

const LETTERS = {
  K: {
    width: 2.55,
    shape: () =>
      poly([
        [0, 0], [0.8, 0], [0.8, 0.95], [1.05, 1.22], [1.62, 0], [2.55, 0],
        [1.58, 1.78], [2.5, 3], [1.52, 3], [0.8, 1.98], [0.8, 3], [0, 3],
      ]),
  },
  A: {
    width: 2.9,
    shape: () => {
      const s = poly([
        [0, 0], [0.8, 0], [0.983, 0.5], [1.917, 0.5], [2.1, 0], [2.9, 0], [1.8, 3], [1.1, 3],
      ]);
      s.holes.push(holePath([[1.185, 1.05], [1.715, 1.05], [1.45, 1.773]]));
      return s;
    },
  },
  R: {
    width: 2.6,
    shape: () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.lineTo(0.8, 0);
      s.lineTo(0.8, 1.25);
      s.lineTo(1.2, 1.25);
      s.lineTo(1.72, 0);
      s.lineTo(2.6, 0);
      s.lineTo(2.01, 1.4);
      s.absarc(1.5, 2.125, 0.875, Math.atan2(1.4 - 2.125, 2.01 - 1.5), Math.PI / 2, false);
      s.lineTo(0, 3);
      s.closePath();
      const h = new THREE.Path();
      h.moveTo(0.8, 1.85);
      h.lineTo(1.5, 1.85);
      h.absarc(1.5, 2.125, 0.275, -Math.PI / 2, Math.PI / 2, false);
      h.lineTo(0.8, 2.4);
      h.closePath();
      s.holes.push(h);
      return s;
    },
  },
  O: {
    width: 3.0,
    shape: () => {
      const squircle = (cx, cy, a, b, n, steps, ShapeCtor) => {
        const s = new ShapeCtor();
        for (let i = 0; i <= steps; i++) {
          const t = (i / steps) * Math.PI * 2;
          const c = Math.cos(t);
          const sn = Math.sin(t);
          const x = cx + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
          const y = cy + b * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n);
          if (i === 0) s.moveTo(x, y);
          else s.lineTo(x, y);
        }
        return s;
      };
      const s = squircle(1.5, 1.5, 1.5, 1.5, 2.6, 96, THREE.Shape);
      s.holes.push(squircle(1.5, 1.5, 0.7, 0.74, 2.6, 64, THREE.Path));
      return s;
    },
  },
};

/** I-beam cross-section, 1.5 wide x 3 tall (the "I") */
export function ibeamShape(w = 1.5, h = CAP, tf = 0.48, tw = 0.6) {
  const a = (w - tw) / 2;
  return poly([
    [0, 0], [w, 0], [w, tf], [w - a, tf], [w - a, h - tf], [w, h - tf],
    [w, h], [0, h], [0, h - tf], [a, h - tf], [a, tf], [0, tf],
  ]);
}

export function createWordmark(mats) {
  const group = new THREE.Group();
  // Extrude UVs are in world units, so the grime is scaled down to read as cast concrete and painted steel
  const letterMat = new THREE.MeshStandardMaterial({ color: '#d9d4ca', roughness: 0.8, metalness: 0, map: grimeTexture([0.22, 0.22]) });
  const beamMat = new THREE.MeshStandardMaterial({ color: '#f2b100', roughness: 0.38, metalness: 0.3, map: grimeTexture([0.16, 0.16]) });
  const order = ['K', 'A', 'I', 'R', 'O'];
  const widths = order.map((k) => (k === 'I' ? 1.5 : LETTERS[k].width));
  const total = widths.reduce((a, b) => a + b, 0) + GAP * (order.length - 1);
  let x = -total / 2;
  const letters = [];
  let beamHome = null;

  const letterExtrude = {
    depth: DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 24,
  };

  order.forEach((key, i) => {
    if (key === 'I') {
      // the beam's front face lines up with the letters; it runs back into the scene
      beamHome = new THREE.Vector3(x + 0.75, CAP, DEPTH / 2 - BEAM_LENGTH / 2);
    } else {
      const geo = new THREE.ExtrudeGeometry(LETTERS[key].shape(), letterExtrude);
      geo.translate(0, 0, -DEPTH / 2);
      const mesh = new THREE.Mesh(geo, letterMat);
      mesh.position.x = x;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      letters.push(mesh);
    }
    x += widths[i] + GAP;
  });

  // The beam. Its origin is the top centre, where the sling lugs sit.
  const beamGeo = new THREE.ExtrudeGeometry(ibeamShape(), {
    depth: BEAM_LENGTH,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  beamGeo.translate(-0.75, -CAP, -BEAM_LENGTH / 2);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.castShadow = true;
  beam.receiveShadow = true;

  // Base plate the beam sits on: reads as a "slot" once the beam is gone
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, BEAM_LENGTH + 0.3), mats.darkSteel);
  plate.position.set(beamHome.x, 0.03, beamHome.z);
  plate.receiveShadow = true;
  group.add(plate);

  return { group, beam, beamHome, letters, width: total, capHeight: CAP };
}
