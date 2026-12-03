import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cityWindowTextures } from '../core/textures.js';
import { mulberry32 } from '../core/utils.js';

/*
 * Reusable set dressing. Everything is instanced, so a hundred cones cost one draw call per material.
 */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

export function instanced(geo, material, transforms, { cast = true, receive = true } = {}) {
  const mesh = new THREE.InstancedMesh(geo, material, transforms.length);
  transforms.forEach((t, i) => {
    _p.set(...(t.pos || [0, 0, 0]));
    _q.setFromEuler(_e.set(...(t.rot || [0, 0, 0])));
    _s.set(...(t.scale || [1, 1, 1]));
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(i, _m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/** Concrete jersey barrier, 2 m long along X */
export function jerseyGeometry() {
  const s = new THREE.Shape();
  const pts = [[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.12, 0.3], [0.08, 0.8], [-0.08, 0.8], [-0.12, 0.3], [-0.3, 0.08]];
  s.moveTo(...pts[0]);
  pts.slice(1).forEach((p) => s.lineTo(...p));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.95, bevelEnabled: false });
  g.translate(0, 0, -0.975);
  g.rotateY(Math.PI / 2);
  return g;
}

let coneMats = null;
/** Traffic cone: base, orange body, reflective band, as one merged geometry with 3 groups */
export function coneMesh(transforms) {
  const base = new THREE.BoxGeometry(0.42, 0.04, 0.42);
  base.translate(0, 0.02, 0);
  const body = new THREE.CylinderGeometry(0.035, 0.16, 0.66, 14, 1, true);
  body.translate(0, 0.37, 0);
  const band = new THREE.CylinderGeometry(0.085, 0.112, 0.14, 14, 1, true);
  band.translate(0, 0.42, 0);
  band.scale(1.02, 1, 1.02);
  const geo = mergeGeometries([base, body, band], true);
  coneMats ??= [
    new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: '#ff5a1a', roughness: 0.55, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide }),
  ];
  return instanced(geo, coneMats, transforms);
}

/** Street / site light pole with emissive head, arm pointing +x locally */
export function polesMesh(transforms, mats, { height = 7 } = {}) {
  const pole = new THREE.CylinderGeometry(0.07, 0.1, height, 8);
  pole.translate(0, height / 2, 0);
  const arm = new THREE.BoxGeometry(1.4, 0.08, 0.08);
  arm.translate(0.65, height - 0.1, 0);
  const head = new THREE.BoxGeometry(0.6, 0.1, 0.28);
  head.translate(1.25, height - 0.2, 0);
  const metal = mergeGeometries([pole, arm]);
  const geo = mergeGeometries([metal, head], true);
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffe2b0', emissiveIntensity: 2.2 });
  const mesh = instanced(geo, [mats.darkSteel, lamp], transforms);
  mesh.userData.lamp = lamp;
  return mesh;
}

/**
 * Distant skyline: instanced boxes with a window texture and lit windows.
 * Placed on an arc so it frames the scene without being near the action.
 */
export function cityMesh({ count = 60, inner = 70, outer = 150, arc = [Math.PI * 0.15, Math.PI * 0.85], minH = 8, maxH = 45, seed = 4, emissive = 1, color = '#77746f', center = [0, 0, 0] } = {}) {
  const rnd = mulberry32(seed);
  const { map, emissiveMap } = cityWindowTextures(seed);
  map.repeat.set(2, 3);
  emissiveMap.repeat.set(2, 3);
  const mat = new THREE.MeshStandardMaterial({ color, map, emissiveMap, emissive: '#ffd6a0', emissiveIntensity: emissive, roughness: 0.7, metalness: 0.2 });
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const t = [];
  for (let i = 0; i < count; i++) {
    const a = arc[0] + rnd() * (arc[1] - arc[0]);
    const r = inner + rnd() * (outer - inner);
    const h = minH + Math.pow(rnd(), 2) * (maxH - minH);
    const w = 6 + rnd() * 10;
    t.push({
      pos: [center[0] + Math.cos(a) * r, 0, center[2] - Math.sin(a) * r],
      rot: [0, rnd() * Math.PI, 0],
      scale: [w, h, 6 + rnd() * 10],
    });
  }
  const mesh = instanced(geo, mat, t, { cast: false, receive: false });
  mesh.userData.material = mat;
  return mesh;
}
