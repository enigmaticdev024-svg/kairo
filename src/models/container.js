import * as THREE from 'three';
import { corrugationNormal, grimeTexture, planksTexture, textTexture } from '../core/textures.js';

/*
 * 40 ft high-cube shipping container, open end facing -X (towards the camera).
 * The camera flies through it: walls are real thin boxes, and the inside is lit by one strip light.
 *   container.setDoors(angleRad): both leaves swing outward on their hinges
 */
export function createContainer(mats) {
  const L = 12.2;
  const W = 2.44;
  const H = 2.9;
  const T = 0.06;
  const group = new THREE.Group();

  const paint = new THREE.MeshStandardMaterial({
    color: '#9a3324',
    roughness: 0.62,
    metalness: 0.35,
    map: grimeTexture([3, 1]),
    normalMap: corrugationNormal(L / 0.3),
    normalScale: new THREE.Vector2(1.2, 1.2),
  });
  const paintDoor = paint.clone();
  paintDoor.normalMap = corrugationNormal(W / 2 / 0.25);
  paintDoor.map = grimeTexture([1, 1]);
  const roofMat = new THREE.MeshStandardMaterial({ color: '#7e2a1e', roughness: 0.7, metalness: 0.3, map: grimeTexture([4, 1]) });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#5d2219', roughness: 0.6, metalness: 0.4 });
  const floorMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, map: planksTexture([1, 6]) });
  floorMat.map.rotation = Math.PI / 2;

  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // shell (local origin: centre of the floor)
  add(new THREE.BoxGeometry(L, H, T), paint, 0, H / 2, W / 2);
  add(new THREE.BoxGeometry(L, H, T), paint, 0, H / 2, -W / 2);
  add(new THREE.BoxGeometry(L, T, W), roofMat, 0, H, 0);
  add(new THREE.BoxGeometry(L, 0.1, W), floorMat, 0, 0.05, 0);
  add(new THREE.BoxGeometry(T, H, W), paint, L / 2, H / 2, 0); // closed end

  // frame: corner posts, rails, castings
  const post = new THREE.BoxGeometry(0.16, H + 0.05, 0.16);
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => add(post, frameMat, (sx * L) / 2, H / 2, (sz * W) / 2)));
  const rail = new THREE.BoxGeometry(L, 0.16, 0.14);
  [0.08, H].forEach((y) => [-1, 1].forEach((sz) => add(rail, frameMat, 0, y, (sz * W) / 2)));
  const header = new THREE.BoxGeometry(0.16, 0.26, W);
  add(header, frameMat, -L / 2, H - 0.05, 0);
  add(header, frameMat, -L / 2, 0.1, 0);
  const casting = new THREE.BoxGeometry(0.22, 0.14, 0.22);
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => [0.07, H + 0.02].forEach((y) => add(casting, mats.darkSteel, (sx * L) / 2, y, (sz * W) / 2))));

  // side stencil
  const sideTex = textTexture('KAIRO', { w: 1024, h: 256, color: 'rgba(240,236,228,0.92)', size: 200, letterSpacing: 26 });
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, transparent: true, depthWrite: false, roughness: 0.6 });
  const sideDecal = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), sideMat);
  sideDecal.position.set(0, H * 0.55, W / 2 + T / 2 + 0.01);
  group.add(sideDecal);
  const sideDecal2 = sideDecal.clone();
  sideDecal2.position.z = -sideDecal.position.z;
  sideDecal2.rotation.y = Math.PI;
  group.add(sideDecal2);

  // doors
  const doorH = H - 0.32;
  const doorW = W / 2 - 0.08;
  const doorGeo = new THREE.BoxGeometry(0.06, doorH, doorW);
  const barGeo = new THREE.CylinderGeometry(0.025, 0.025, doorH + 0.1, 8);
  const handleGeo = new THREE.BoxGeometry(0.04, 0.05, 0.35);
  const idTex = textTexture(['KRBU 640223', '45G1'], { w: 512, h: 256, color: '#f2efe8', size: 54, font: '"IBM Plex Mono", monospace', weight: 500, stretch: '100%' });
  const idMat = new THREE.MeshStandardMaterial({ map: idTex, transparent: true, depthWrite: false });

  const makeLeaf = (side) => {
    // side +1: hinge on the +z edge; side -1: hinge on the -z edge
    const pivot = new THREE.Group();
    pivot.position.set(-L / 2 - 0.05, 0.16 + doorH / 2, side * (W / 2 - 0.04));
    const leaf = new THREE.Mesh(doorGeo, paintDoor);
    leaf.position.set(0, 0, -side * (doorW / 2));
    leaf.castShadow = true;
    pivot.add(leaf);
    [0.28, 0.75].forEach((f) => {
      const bar = new THREE.Mesh(barGeo, mats.steel);
      bar.position.set(-0.06, 0, -side * doorW * f);
      pivot.add(bar);
      const handle = new THREE.Mesh(handleGeo, mats.steel);
      handle.position.set(-0.09, -0.15, -side * doorW * f + side * 0.15);
      pivot.add(handle);
    });
    if (side > 0) {
      const id = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), idMat);
      id.position.set(-0.035, doorH * 0.33, -side * doorW * 0.5);
      id.rotation.y = -Math.PI / 2;
      pivot.add(id);
    }
    group.add(pivot);
    return pivot;
  };
  const leafA = makeLeaf(1);
  const leafB = makeLeaf(-1);

  function setDoors(angle) {
    leafA.rotation.y = angle;
    leafB.rotation.y = -angle;
  }

  // interior strip light
  const stripMat = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffe9c4', emissiveIntensity: 0 });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(L * 0.7, 0.04, 0.12), stripMat);
  strip.position.set(0.6, H - 0.06, 0);
  group.add(strip);
  const lamp = new THREE.PointLight('#ffd9a8', 0, 10, 1.6);
  lamp.position.set(-1.5, H - 0.4, 0);
  group.add(lamp);

  return { group, setDoors, strip: stripMat, lamp, length: L, width: W, height: H };
}
