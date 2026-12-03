import * as THREE from 'three';
import { strutMesh, mastSegments, jibSegments, v3 } from './struts.js';
import { textTexture } from '../core/textures.js';

/**
 * Procedural tower crane (hammerhead type).
 *   group  → footing + lattice mast
 *   slew   → turntable, cab, apex, jib, counter-jib (rotates about Y)
 *   trolley→ runs along the jib (local +x)
 *   cable + hook block hang from the trolley; setCable(len) changes the cable length
 */
export function createCrane(mats, { mastHeight = 17, jibLength = 16, counterLength = 5.5, sign = true } = {}) {
  const group = new THREE.Group();
  const MAST_W = 1.5;
  const FOOT = 0.8;

  const footing = new THREE.Mesh(new THREE.BoxGeometry(3.4, FOOT, 3.4), mats.concrete);
  footing.position.y = FOOT / 2;
  footing.castShadow = footing.receiveShadow = true;
  group.add(footing);

  const mast = strutMesh(mastSegments(mastHeight, MAST_W, 1.5), 0.1, mats.yellow);
  mast.position.y = FOOT;
  group.add(mast);

  // ---- slewing assembly
  const slew = new THREE.Group();
  slew.position.y = FOOT + mastHeight;
  group.add(slew);

  const turntable = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.5, 24), mats.darkSteel);
  turntable.position.y = 0.25;
  turntable.castShadow = true;
  slew.add(turntable);

  // operator cab
  const cab = new THREE.Group();
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.35, 1.3), mats.yellowClean);
  cabBody.castShadow = true;
  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 1.1), mats.glassDark);
  cabGlass.position.set(0.66, 0.15, 0);
  cab.add(cabBody, cabGlass);
  cab.position.set(0.6, 1.1, 1.25);
  slew.add(cab);

  // jib (main boom) along +x
  const JIB_Y = 0.55;
  const jib = strutMesh(jibSegments(0.75, jibLength, 1.3, 1.5, 1.6), 0.08, mats.yellow);
  jib.position.y = JIB_Y;
  slew.add(jib);

  // counter-jib along -x
  const cj = [];
  const cw = 0.7;
  cj.push([v3(-counterLength, 0, -cw), v3(0.75, 0, -cw), 0.14]);
  cj.push([v3(-counterLength, 0, cw), v3(0.75, 0, cw), 0.14]);
  for (let i = 0; i <= 5; i++) {
    const x = -counterLength + (i / 5) * (counterLength + 0.75);
    cj.push([v3(x, 0, -cw), v3(x, 0, cw), 0.08]);
    cj.push([v3(x, 0, -cw), v3(x, 0.7, -cw), 0.05]); // handrail posts
    cj.push([v3(x, 0, cw), v3(x, 0.7, cw), 0.05]);
  }
  cj.push([v3(-counterLength, 0.7, -cw), v3(0.75, 0.7, -cw), 0.05]);
  cj.push([v3(-counterLength, 0.7, cw), v3(0.75, 0.7, cw), 0.05]);
  const counterJib = strutMesh(cj, 0.1, mats.yellow);
  counterJib.position.y = JIB_Y;
  slew.add(counterJib);

  const walkway = new THREE.Mesh(new THREE.BoxGeometry(counterLength + 0.6, 0.05, cw * 2), mats.charcoal);
  walkway.position.set(-counterLength / 2 + 0.3, JIB_Y + 0.05, 0);
  walkway.receiveShadow = true;
  slew.add(walkway);

  // counterweights (concrete slabs hanging off the tail)
  for (let i = 0; i < 3; i++) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.1, 1.5), mats.concrete);
    w.position.set(-counterLength + 0.35 + i * 0.55, JIB_Y - 0.6, 0);
    w.castShadow = true;
    slew.add(w);
  }
  // hoist winch
  const winch = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 1.0), mats.darkSteel);
  winch.position.set(-2.2, JIB_Y + 0.45, 0);
  winch.castShadow = true;
  slew.add(winch);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.1, 16), mats.steel);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(-1.3, JIB_Y + 0.45, 0);
  slew.add(drum);

  if (sign) {
    const tex = textTexture('KAIRO', { w: 1024, h: 256, bg: '#111214', color: '#f5b700', size: 190, letterSpacing: 18 });
    const signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.1 });
    // BoxGeometry lays out every face's UVs as seen from outside, so the text reads on both sides
    const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.8, 0.06), [mats.darkSteel, mats.darkSteel, mats.darkSteel, mats.darkSteel, signMat, signMat]);
    board.position.set(-counterLength / 2 + 0.2, JIB_Y + 1.25, 0);
    slew.add(board);
  }

  // apex / cat head
  const APEX = 5;
  const ap = [];
  const h = MAST_W / 2;
  [[-h, -h], [h, -h], [h, h], [-h, h]].forEach(([x, z]) => ap.push([v3(x, 0.5, z), v3(0, APEX, 0), 0.12]));
  ap.push([v3(-h * 0.6, 2.6, -h * 0.6), v3(h * 0.6, 2.6, h * 0.6), 0.05]);
  ap.push([v3(h * 0.6, 2.6, -h * 0.6), v3(-h * 0.6, 2.6, h * 0.6), 0.05]);
  slew.add(strutMesh(ap, 0.1, mats.yellow));

  // pendant tie bars
  const topY = (x) => JIB_Y + 1.5 - (1.5 * 0.75 * (x - 0.75)) / jibLength;
  const ties = strutMesh(
    [
      [v3(0, APEX, 0), v3(jibLength * 0.45, topY(jibLength * 0.45), 0)],
      [v3(0, APEX, 0), v3(jibLength * 0.85, topY(jibLength * 0.85), 0)],
      [v3(0, APEX, 0), v3(-counterLength, JIB_Y + 0.1, -cw)],
      [v3(0, APEX, 0), v3(-counterLength, JIB_Y + 0.1, cw)],
    ],
    0.05,
    mats.darkSteel,
    { round: true }
  );
  slew.add(ties);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), mats.beacon);
  beacon.position.set(0, APEX + 0.15, 0);
  const tipBeacon = beacon.clone();
  tipBeacon.position.set(jibLength + 0.7, JIB_Y + 0.5, 0);
  slew.add(beacon, tipBeacon);

  // ---- trolley, cable, hook
  const trolley = new THREE.Group();
  trolley.position.set(6, JIB_Y - 0.1, 0);
  slew.add(trolley);
  const trolleyBody = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 1.2), mats.darkSteel);
  trolleyBody.castShadow = true;
  trolley.add(trolleyBody);

  const cableGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 5);
  cableGeo.translate(0, -0.5, 0);
  const cables = [-0.12, 0.12].map((z) => {
    const c = new THREE.Mesh(cableGeo, mats.darkSteel);
    c.position.z = z;
    trolley.add(c);
    return c;
  });

  const hook = new THREE.Group();
  trolley.add(hook);
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.7, 0.5), mats.yellowClean);
  block.position.y = -0.35;
  block.castShadow = true;
  const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.56, 16), mats.darkSteel);
  sheave.rotation.x = Math.PI / 2;
  sheave.position.y = -0.12;
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8), mats.steel);
  shank.position.y = -0.85;
  const hookCurve = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.055, 8, 20, Math.PI * 1.5), mats.steel);
  hookCurve.position.y = -1.15;
  hookCurve.rotation.z = Math.PI * 0.75;
  hookCurve.castShadow = true;
  hook.add(block, sheave, shank, hookCurve);
  const HOOK_OFFSET = 1.3; // cable end → the point where a sling hangs

  let cableLen = 2;
  function setCable(len) {
    cableLen = len;
    cables.forEach((c) => (c.scale.y = len));
    hook.position.y = -len;
  }
  setCable(2);

  function setTrolley(r) {
    trolley.position.x = r;
  }

  const _v = new THREE.Vector3();
  /** world position of the sling point under the hook */
  function getHookPoint(target = _v) {
    group.updateMatrixWorld(true);
    return trolley.localToWorld(target.set(0, -cableLen - HOOK_OFFSET, 0));
  }
  /** world Y of the trolley (top of the cable) */
  function trolleyWorldY() {
    group.updateMatrixWorld(true);
    return trolley.getWorldPosition(_v).y;
  }

  return { group, slew, trolley, hook, beacons: [beacon, tipBeacon], setCable, setTrolley, getHookPoint, trolleyWorldY, HOOK_OFFSET, JIB_Y, mastTop: FOOT + mastHeight };
}
