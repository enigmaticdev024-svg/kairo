import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { textTexture } from '../core/textures.js';
import { mulberry32 } from '../core/utils.js';

/*
 * Procedural 3-axle dump truck, facing +X, about 9 m long.
 *   truck.group  → place it in the world (x = distance travelled)
 *   truck.body   → sprung mass: bobs and pitches over the wheels
 *   truck.wheels → spun by setDistance(): rotation = distance / radius
 */
export const WHEEL_RADIUS = 0.56;

function box(w, h, d, mat, x, y, z, parent, { cast = true, round = 0 } = {}) {
  const geo = round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function createTruck(mats) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const yellow = mats.yellow;
  const dark = mats.charcoal;

  // ---- chassis
  box(8.2, 0.28, 0.2, mats.darkSteel, -0.2, 0.82, -0.52, body);
  box(8.2, 0.28, 0.2, mats.darkSteel, -0.2, 0.82, 0.52, body);
  box(0.4, 0.4, 2.62, mats.darkSteel, 4.32, 0.86, 0, body, { round: 0.05 }); // bumper
  box(0.3, 0.12, 2.3, mats.hazard, 4.53, 0.92, 0, body, { cast: false }); // bumper hazard stripe

  // ---- cab
  const cab = new THREE.Group();
  cab.position.set(3.15, 0, 0);
  body.add(cab);
  box(2.15, 1.95, 2.5, yellow, 0, 2.15, 0, cab, { round: 0.14 });
  box(1.3, 0.7, 2.46, yellow, 0.42, 1.18, 0, cab, { round: 0.08 }); // lower front
  // windscreen + side glass
  box(0.06, 0.88, 2.2, mats.glassDark, 1.09, 2.58, 0, cab, { cast: false });
  box(1.15, 0.78, 0.05, mats.glassDark, 0.3, 2.58, 1.26, cab, { cast: false });
  box(1.15, 0.78, 0.05, mats.glassDark, 0.3, 2.58, -1.26, cab, { cast: false });
  // sun visor + roof light bar
  box(0.35, 0.06, 2.4, dark, 1.15, 3.1, 0, cab);
  box(0.3, 0.12, 1.3, mats.amber, 0.3, 3.2, 0, cab, { cast: false });
  // grille with chrome bars
  box(0.06, 0.78, 1.5, mats.darkSteel, 1.1, 1.62, 0, cab, { cast: false });
  for (let i = 0; i < 5; i++) box(0.04, 0.05, 1.42, mats.chrome, 1.14, 1.32 + i * 0.15, 0, cab, { cast: false });
  // headlights
  box(0.06, 0.2, 0.42, mats.headlight, 1.11, 1.28, 0.96, cab, { cast: false });
  box(0.06, 0.2, 0.42, mats.headlight, 1.11, 1.28, -0.96, cab, { cast: false });
  // mirrors
  [-1, 1].forEach((s) => {
    box(0.08, 0.06, 0.36, mats.darkSteel, 0.95, 2.62, s * 1.42, cab);
    box(0.1, 0.46, 0.2, dark, 0.95, 2.5, s * 1.62, cab);
  });
  // steps + fuel tank + exhaust stack
  box(0.6, 0.06, 0.32, mats.steel, 0.2, 0.62, 1.36, cab);
  box(0.6, 0.06, 0.32, mats.steel, 0.2, 0.62, -1.36, cab);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 18), mats.chrome);
  tank.rotation.z = Math.PI / 2;
  tank.position.set(1.0, 0.78, 1.05);
  body.add(tank);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.1, 12), mats.chrome);
  stack.position.set(1.9, 2.55, -1.02);
  body.add(stack);

  // ---- tipper bed
  const bed = new THREE.Group();
  bed.position.set(-1.25, 0, 0);
  body.add(bed);
  const BL = 5.9;
  box(BL, 0.14, 2.5, dark, 0, 1.28, 0, bed);
  box(BL, 1.45, 0.08, dark, 0, 2.0, 1.21, bed);
  box(BL, 1.45, 0.08, dark, 0, 2.0, -1.21, bed);
  box(0.1, 1.6, 2.5, dark, BL / 2, 2.08, 0, bed); // front wall
  box(0.7, 0.08, 2.5, dark, BL / 2 + 0.3, 2.86, 0, bed); // canopy over the cab
  box(0.1, 1.45, 2.42, dark, -BL / 2, 2.0, 0, bed); // tailgate
  // stiffening ribs, in safety yellow
  for (let i = 0; i < 6; i++) {
    const x = -BL / 2 + 0.4 + i * ((BL - 0.8) / 5);
    box(0.09, 1.45, 0.06, yellow, x, 2.0, 1.27, bed);
    box(0.09, 1.45, 0.06, yellow, x, 2.0, -1.27, bed);
  }
  box(BL + 0.1, 0.1, 0.1, yellow, 0, 2.74, 1.26, bed);
  box(BL + 0.1, 0.1, 0.1, yellow, 0, 2.74, -1.26, bed);
  // brand decal on both sides
  const decal = textTexture('KAIRO', { w: 1024, h: 256, color: '#f5b700', size: 200, letterSpacing: 22 });
  const decalMat = new THREE.MeshStandardMaterial({ map: decal, transparent: true, roughness: 0.5, depthWrite: false });
  [-1, 1].forEach((s) => {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), decalMat);
    d.position.set(-0.4, 1.95, s * 1.255);
    if (s < 0) d.rotation.y = Math.PI;
    bed.add(d);
  });
  // gravel load: a displaced plane heaped in the middle
  const rnd = mulberry32(12);
  const heapGeo = new THREE.PlaneGeometry(BL - 0.25, 2.3, 40, 16);
  heapGeo.rotateX(-Math.PI / 2);
  const hp = heapGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i) / ((BL - 0.25) / 2);
    const z = hp.getZ(i) / 1.15;
    const mound = Math.max(0, 1 - x * x * 0.7 - z * z * 0.9);
    hp.setY(i, mound * 0.75 + rnd() * 0.06);
  }
  heapGeo.computeVertexNormals();
  const heap = new THREE.Mesh(heapGeo, mats.gravel);
  heap.position.set(0, 2.05, 0);
  heap.castShadow = true;
  heap.receiveShadow = true;
  bed.add(heap);
  // hydraulic ram
  const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.2, 12), mats.chrome);
  ram.position.set(BL / 2 - 0.4, 0.95, 0);
  ram.rotation.z = 0.3;
  bed.add(ram);

  // tail lights + mud flaps
  box(0.05, 0.14, 0.35, mats.taillight, -4.33, 1.1, 0.95, body, { cast: false });
  box(0.05, 0.14, 0.35, mats.taillight, -4.33, 1.1, -0.95, body, { cast: false });
  box(0.04, 0.55, 0.6, mats.rubber, -4.15, 0.6, 1.0, body);
  box(0.04, 0.55, 0.6, mats.rubber, -4.15, 0.6, -1.0, body);
  // fenders
  [3.1].forEach((x) => [-1, 1].forEach((s) => box(1.4, 0.1, 0.55, mats.darkSteel, x, 1.25, s * 1.1, body)));

  // ---- wheels
  const R = WHEEL_RADIUS;
  const tireGeo = new THREE.CylinderGeometry(R, R, 0.48, 32, 1);
  tireGeo.rotateX(Math.PI / 2);
  const tireMats = [mats.tread, mats.rubber, mats.rubber];
  const rimGeo = new THREE.CylinderGeometry(R * 0.6, R * 0.6, 0.5, 24);
  rimGeo.rotateX(Math.PI / 2);
  // rim detail: 6 radial "holes", so the spin is visible
  const holes = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const g = new THREE.BoxGeometry(0.1, 0.16, 0.52);
    g.translate(Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38, 0);
    holes.push(g);
  }
  const hub = new THREE.CylinderGeometry(R * 0.18, R * 0.18, 0.56, 12);
  hub.rotateX(Math.PI / 2);
  const rimDetail = mergeGeometries([...holes, hub]);

  const wheels = [];
  const axles = [3.1, -1.9, -3.3];
  axles.forEach((x) =>
    [-1, 1].forEach((s) => {
      const w = new THREE.Group();
      w.position.set(x, R, s * 1.08);
      const tire = new THREE.Mesh(tireGeo, tireMats);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, mats.steel);
      const det = new THREE.Mesh(rimDetail, mats.darkSteel);
      w.add(tire, rim, det);
      group.add(w);
      wheels.push(w);
    })
  );

  let lastDist = 0;
  function setDistance(d, t = 0) {
    group.position.x = d;
    wheels.forEach((w) => (w.rotation.z = -d / R));
    const speed = d - lastDist;
    lastDist = d;
    // suspension: small bob from road texture, pitch from acceleration
    body.position.y = Math.sin(d * 2.1) * 0.015 + Math.sin(d * 5.3) * 0.006 + Math.sin(t * 9) * 0.004;
    body.rotation.z = THREE.MathUtils.clamp(-speed * 0.02, -0.02, 0.02) + Math.sin(d * 1.3) * 0.003;
  }

  return { group, body, wheels, setDistance, length: 9 };
}
