import * as THREE from 'three';
import { facadeTextures, textTexture } from '../core/textures.js';

/*
 * "Harbor Point": a 15-storey glass and concrete tower.
 * Used twice: in the time-lapse (built up stage by stage with setBuild) and in the floor picker.
 * Slabs and columns are instanced and ordered bottom-up, so `mesh.count` is the construction progress.
 */
export function createTower(mats, { floors = 15, FH = 1.1, W = 10, D = 10, seed = 3, litRatio = 0.55 } = {}) {
  const group = new THREE.Group();
  const height = floors * FH;
  const COLS_PER_FLOOR = 12;

  // slabs (index 0 = ground slab, index `floors` = roof)
  const slabGeo = new THREE.BoxGeometry(W + 0.3, 0.18, D + 0.3);
  const slabs = new THREE.InstancedMesh(slabGeo, mats.concrete, floors + 1);
  const m = new THREE.Matrix4();
  for (let i = 0; i <= floors; i++) {
    m.makeTranslation(0, i * FH + 0.09, 0);
    slabs.setMatrixAt(i, m);
  }
  slabs.castShadow = slabs.receiveShadow = true;
  slabs.computeBoundingSphere();
  group.add(slabs);

  // perimeter columns, 12 per floor
  const colH = FH - 0.18;
  const colGeo = new THREE.BoxGeometry(0.32, colH, 0.32);
  const columns = new THREE.InstancedMesh(colGeo, mats.concreteLight, floors * COLS_PER_FLOOR);
  const ring = [];
  const hx = W / 2 - 0.25;
  const hz = D / 2 - 0.25;
  [-1, -1 / 3, 1 / 3, 1].forEach((f) => {
    ring.push([f * hx, -hz], [f * hx, hz]);
  });
  [-1 / 3, 1 / 3].forEach((f) => ring.push([-hx, f * hz], [hx, f * hz]));
  for (let fl = 0; fl < floors; fl++)
    ring.forEach(([x, z], i) => {
      m.makeTranslation(x, fl * FH + 0.18 + colH / 2, z);
      columns.setMatrixAt(fl * COLS_PER_FLOOR + i, m);
    });
  columns.castShadow = columns.receiveShadow = true;
  columns.computeBoundingSphere();
  group.add(columns);

  // concrete core (lift + stairs)
  const coreGeo = new THREE.BoxGeometry(3.2, 1, 3.2);
  coreGeo.translate(0, 0.5, 0);
  const core = new THREE.Mesh(coreGeo, mats.concrete);
  core.scale.y = height + 1.2;
  core.castShadow = core.receiveShadow = true;
  group.add(core);

  // curtain wall: one mesh per floor, UVs remapped into that floor's band of the facade texture
  const { map, emissiveMap } = facadeTextures({ floors, cols: 20, seed, litRatio });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#a9bccb',
    map,
    emissiveMap,
    emissive: '#ffcf8f',
    emissiveIntensity: 0,
    metalness: 0.85,
    roughness: 0.14,
  });
  const floorData = [];
  for (let f = 0; f < floors; f++) {
    const g = new THREE.BoxGeometry(W - 0.12, FH - 0.18, D - 0.12);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (f + uv.getY(i)) / floors);
    const glass = new THREE.Mesh(g, glassMat);
    glass.position.y = f * FH + 0.18 + (FH - 0.18) / 2;
    glass.castShadow = true;
    glass.receiveShadow = true;
    group.add(glass);
    floorData.push({ index: f, y: f * FH + 0.18, glass });
  }

  // crown: parapet, plant room, fins
  const crown = new THREE.Group();
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.6, D + 0.4), mats.charcoal);
  parapet.position.y = height + 0.48;
  const plant = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 4.2), mats.charcoal);
  plant.position.y = height + 0.9;
  crown.add(parapet, plant);
  for (let i = 0; i < 7; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 0.5), mats.yellowClean);
    fin.position.set(-W / 2 + 1.5 + i * ((W - 3) / 6), height + 1.4, D / 2 + 0.05);
    crown.add(fin);
  }
  crown.traverse((o) => (o.castShadow = true));
  group.add(crown);

  // entrance canopy + signage
  const canopy = new THREE.Group();
  const roof = new THREE.Mesh(new THREE.BoxGeometry(5, 0.14, 1.6), mats.charcoal);
  roof.position.set(0, FH * 0.95, D / 2 + 0.8);
  roof.castShadow = true;
  const signMat = new THREE.MeshStandardMaterial({
    map: textTexture('HARBOR POINT', { w: 1024, h: 128, color: '#f5b700', size: 96, letterSpacing: 12 }),
    transparent: true,
    emissive: '#f5b700',
    emissiveIntensity: 0.6,
    depthWrite: false,
  });
  signMat.emissiveMap = signMat.map;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.58), signMat);
  sign.position.set(0, FH * 0.95 + 0.4, D / 2 + 1.61);
  canopy.add(roof, sign);
  group.add(canopy);

  function setBuild({ slabs: s = floors + 1, columns: c = floors, core: coreH = height + 1.2, glass = floors, crown: cr = true, canopy: ca = true } = {}) {
    slabs.count = s;
    columns.count = c * COLS_PER_FLOOR;
    core.visible = coreH > 0.01;
    core.scale.y = Math.max(0.01, coreH);
    floorData.forEach((f) => (f.glass.visible = f.index < glass));
    crown.visible = cr;
    canopy.visible = ca;
  }

  return { group, floors: floorData, slabs, columns, core, crown, canopy, glassMat, setBuild, FH, W, D, height, floorCount: floors };
}
