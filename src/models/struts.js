import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _d = new THREE.Vector3();

/**
 * Lattice steel as ONE InstancedMesh: each [a, b, thickness?] segment becomes a stretched box.
 * A full tower crane is about 500 struts in a single draw call.
 */
export function strutMesh(segments, thickness, material, { round = false } = {}) {
  const geo = round ? new THREE.CylinderGeometry(0.5, 0.5, 1, 6) : new THREE.BoxGeometry(1, 1, 1);
  const mesh = new THREE.InstancedMesh(geo, material, segments.length);
  segments.forEach(([a, b, t], i) => {
    _d.subVectors(b, a);
    const len = _d.length();
    _p.addVectors(a, b).multiplyScalar(0.5);
    _q.setFromUnitVectors(UP, _d.normalize());
    const th = t ?? thickness;
    _s.set(th, len, th);
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(i, _m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** Square lattice mast: 4 chords, rings, zig-zag diagonals on every face */
export function mastSegments(height, width, step) {
  const segs = [];
  const h = width / 2;
  const corners = [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ];
  corners.forEach(([x, z]) => segs.push([v3(x, 0, z), v3(x, height, z), 0.16]));
  const n = Math.round(height / step);
  for (let i = 0; i <= n; i++) {
    const y = (i / n) * height;
    for (let c = 0; c < 4; c++) {
      const [x0, z0] = corners[c];
      const [x1, z1] = corners[(c + 1) % 4];
      segs.push([v3(x0, y, z0), v3(x1, y, z1), 0.08]);
      if (i < n) {
        const y1 = ((i + 1) / n) * height;
        if (i % 2 === 0) segs.push([v3(x0, y, z0), v3(x1, y1, z1), 0.06]);
        else segs.push([v3(x1, y, z1), v3(x0, y1, z0), 0.06]);
      }
    }
  }
  return segs;
}

/** Triangular jib along +x: two bottom chords and one top chord */
export function jibSegments(x0, length, width, height, step) {
  const segs = [];
  const w = width / 2;
  const x1 = x0 + length;
  segs.push([v3(x0, 0, -w), v3(x1, 0, -w), 0.12]);
  segs.push([v3(x0, 0, w), v3(x1, 0, w), 0.12]);
  segs.push([v3(x0, height, 0), v3(x1, height * 0.25, 0), 0.1]);
  const n = Math.round(length / step);
  for (let i = 0; i <= n; i++) {
    const x = x0 + (i / n) * length;
    segs.push([v3(x, 0, -w), v3(x, 0, w), 0.06]);
    if (i < n) {
      const xm = x + (0.5 / n) * length;
      const topYm = height - (height * 0.75 * (xm - x0)) / length;
      segs.push([v3(x, 0, -w), v3(xm, topYm, 0), 0.05]);
      segs.push([v3(x, 0, w), v3(xm, topYm, 0), 0.05]);
      const xn = x0 + ((i + 1) / n) * length;
      segs.push([v3(xm, topYm, 0), v3(xn, 0, -w), 0.05]);
      segs.push([v3(xm, topYm, 0), v3(xn, 0, w), 0.05]);
    }
  }
  return segs;
}
