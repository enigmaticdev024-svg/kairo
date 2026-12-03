import * as THREE from 'three';
import { getMaterials } from '../core/materials.js';
import { createSky, createDust, setupShadow } from '../core/env.js';
import { grimeTexture } from '../core/textures.js';
import { CameraPath, range, lerp, easeInOut, easeOut, fitDistance, setStyle, setText, damp } from '../core/utils.js';
import { createWordmark, ibeamShape } from '../models/wordmark.js';
import { createCrane } from '../models/crane.js';
import { jerseyGeometry, coneMesh, polesMesh, cityMesh, instanced } from '../models/props.js';

/*
 * CHAPTER 1: the crane lifts the "I" out of the KAIRO wordmark.
 *
 * Beats by hero progress p:
 *   0.04–0.30  the jib slews over the word and the trolley runs out above the I
 *   0.30–0.46  the cable lowers (lerp) until the hook meets the sling
 *   0.46–0.50  hooked: the sling appears and the load registers
 *   0.50–0.86  lift: the beam rises out of the word and swings like a pendulum
 *   0.80–1.00  the camera cranes up and the headline lands
 */
export function createHero(app) {
  const mats = getMaterials();
  const scene = new THREE.Scene();
  scene.environment = app.envMap;
  scene.environmentIntensity = 0.35;
  scene.fog = new THREE.Fog('#2c2730', 45, 210);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 900);

  // --- sky + light: dusk on site, sun almost gone, work lights on
  const sky = createSky({ top: '#060912', mid: '#1c2338', horizon: '#d8673f', ground: '#141313', sunDir: [-0.55, 0.05, -0.85], sunColor: '#ff8a4a', sunStrength: 0.9 });
  scene.add(sky.mesh);

  scene.add(new THREE.HemisphereLight('#6a7aa6', '#2a2018', 0.55));
  const key = new THREE.DirectionalLight('#ffd7ae', 2.4);
  key.position.set(-12, 15, 14);
  key.target.position.set(0, 3, -1);
  setupShadow(key, { size: app.shadowSize, extent: 18, far: 70 });
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#ff874a', 2.2);
  rim.position.set(-18, 6, -30);
  scene.add(rim);
  const fill = new THREE.DirectionalLight('#7f9cff', 0.5);
  fill.position.set(16, 8, 10);
  scene.add(fill);

  // --- ground
  const groundTex = grimeTexture([60, 60]);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600),
    new THREE.MeshStandardMaterial({ color: '#4a4640', roughness: 0.96, map: groundTex })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const pad = new THREE.Mesh(new THREE.BoxGeometry(22, 0.1, 8), mats.concrete);
  pad.position.set(0, 0.05, -0.5);
  pad.receiveShadow = true;
  scene.add(pad);

  // --- wordmark
  const word = createWordmark(mats);
  word.group.position.y = 0.1;
  scene.add(word.group);
  const beamHome = word.beamHome.clone().add(new THREE.Vector3(0, 0.1, 0));

  // The beam lives in a pivot placed at the sling point, so rotation swings it like a real pendulum.
  const SLING_H = 1.25;
  const beamPivot = new THREE.Group();
  beamPivot.position.copy(beamHome).add(new THREE.Vector3(0, SLING_H, 0));
  word.beam.position.set(0, -SLING_H, 0);
  beamPivot.add(word.beam);
  scene.add(beamPivot);

  // two-leg chain sling from the hook to lugs on the top flange
  const slingGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 5);
  const sling = new THREE.Group();
  const lugZ = 0.95;
  [-lugZ, lugZ].forEach((z) => {
    const leg = new THREE.Mesh(slingGeo, mats.darkSteel);
    const a = new THREE.Vector3(0, 0, 0);
    const b = new THREE.Vector3(0, -SLING_H, z);
    leg.position.copy(a).add(b).multiplyScalar(0.5);
    leg.scale.y = a.distanceTo(b);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    sling.add(leg);
    const lug = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.025, 6, 12), mats.darkSteel);
    lug.position.set(0, -SLING_H + 0.07, z);
    sling.add(lug);
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 14), mats.steel);
  ring.rotation.y = Math.PI / 2;
  sling.add(ring);
  sling.visible = false;
  beamPivot.add(sling);

  // --- crane
  const crane = createCrane(mats, { mastHeight: 17, jibLength: 16, counterLength: 5.5 });
  crane.group.position.set(9.5, 0, -7.5);
  scene.add(crane.group);

  const dx = beamPivot.position.x - crane.group.position.x;
  const dz = beamPivot.position.z - crane.group.position.z;
  const REACH = Math.hypot(dx, dz);
  const SLEW_END = Math.atan2(-dz, dx);
  const SLEW_START = SLEW_END - 1.15;
  const TROLLEY_START = 4.5;
  const CABLE_START = 2.2;
  crane.slew.rotation.y = SLEW_START;
  crane.setTrolley(TROLLEY_START);
  const trolleyY = crane.trolleyWorldY();
  // cable length that puts the hook exactly on the sling ring
  const CABLE_ATTACH = trolleyY - crane.HOOK_OFFSET - beamPivot.position.y;
  const LIFT = 8.5;
  const CABLE_UP = CABLE_ATTACH - LIFT;

  // a second crane on the skyline for scale
  const crane2 = createCrane(mats, { mastHeight: 30, jibLength: 22, counterLength: 7, sign: false });
  crane2.group.position.set(-48, 0, -70);
  crane2.slew.rotation.y = 0.6;
  crane2.setTrolley(14);
  crane2.setCable(9);
  scene.add(crane2.group);

  // --- set dressing
  const jersey = jerseyGeometry();
  const barriers = [];
  for (let i = -6; i <= 6; i++) barriers.push({ pos: [i * 2.05, 0, -6.2] });
  scene.add(instanced(jersey, mats.concrete, barriers));

  const cones = [];
  for (let i = 0; i < 9; i++) cones.push({ pos: [-12 + i * 3, 0, 4.2 + (i % 2) * 0.4], rot: [0, i, 0] });
  scene.add(coneMesh(cones));

  scene.add(polesMesh([{ pos: [-13, 0, -4], rot: [0, -0.5, 0] }, { pos: [14, 0, 2.5], rot: [0, Math.PI + 0.4, 0] }], mats, { height: 9 }));

  // stacked beams waiting their turn
  const stackGeo = new THREE.ExtrudeGeometry(ibeamShape(0.5, 0.9, 0.12, 0.14), { depth: 7, bevelEnabled: false });
  stackGeo.translate(-0.25, 0, -3.5);
  stackGeo.rotateY(Math.PI / 2);
  const stack = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4 - r; c++) stack.push({ pos: [-14.5, r * 0.92 + 0.05, 1.5 + c * 0.58 + r * 0.29] });
  scene.add(instanced(stackGeo, mats.yellow, stack));

  scene.add(cityMesh({ count: 70, inner: 90, outer: 180, arc: [Math.PI * 0.08, Math.PI * 0.92], emissive: 1.2, seed: 4 }));

  const dust = createDust({ count: app.isTouch ? 220 : 420, box: [34, 14, 22], center: [0, 6, 0], color: '#ffcf9e', size: 0.06, opacity: 0.5 });
  scene.add(dust.points);

  // --- camera path (pos / target). Distances are scaled for narrow screens in resize().
  const path = new CameraPath(
    [
      { p: 0.0, pos: [0, 2.7, 17.5], tgt: [0, 1.75, 0] },
      { p: 0.28, pos: [-3.0, 3.6, 19], tgt: [0.6, 3.0, 0] },
      { p: 0.5, pos: [-4.0, 4.6, 17.5], tgt: [0, 3.8, -0.5] },
      { p: 0.8, pos: [-8.5, 7.5, 24], tgt: [-1.5, 8.2, -2] },
      { p: 1.0, pos: [-13, 9.5, 30], tgt: [-5.5, 10.2, -3] },
    ],
    { ease: (t) => t }
  );
  let fitK = 1;

  // --- DOM
  const root = document.querySelector('#hero');
  const ui = {
    intro: root.querySelector('[data-hero-intro]'),
    cue: root.querySelector('[data-hero-cue]'),
    hud: root.querySelector('[data-hero-hud]'),
    outro: root.querySelector('[data-hero-outro]'),
    hook: root.querySelector('[data-hook]'),
    load: root.querySelector('[data-load]'),
    slew: root.querySelector('[data-slew]'),
  };

  const pos = new THREE.Vector3();
  const tgt = new THREE.Vector3();
  const hookPt = new THREE.Vector3();
  const look = { x: 0, y: 0 };
  let smoothP = 0;

  function update(p, t, dt) {
    smoothP = damp(smoothP, p, 10, dt);
    const sp = smoothP;

    // 1. slew + trolley
    const a = easeInOut(range(sp, 0.04, 0.3));
    crane.slew.rotation.y = lerp(SLEW_START, SLEW_END, a);
    crane.setTrolley(lerp(TROLLEY_START, REACH, a));

    // 2. lower, 3. lift
    const lower = easeInOut(range(sp, 0.3, 0.46));
    const lift = easeInOut(range(sp, 0.5, 0.86));
    const cable = sp < 0.5 ? lerp(CABLE_START, CABLE_ATTACH, lower) : lerp(CABLE_ATTACH, CABLE_UP, lift);
    crane.setCable(cable);

    const attached = sp >= 0.46;
    sling.visible = attached;
    crane.getHookPoint(hookPt);
    if (attached) {
      beamPivot.position.copy(hookPt);
      // pendulum swing grows once the beam is clear of the letters
      const amp = easeOut(range(sp, 0.52, 0.7));
      beamPivot.rotation.z = Math.sin(t * 2) * 0.03 * amp;
      beamPivot.rotation.x = Math.sin(t * 1.3 + 1) * 0.015 * amp;
      beamPivot.rotation.y = Math.sin(t * 0.45) * 0.22 * amp;
      // a tiny settle bounce when the load is taken up
      const take = range(sp, 0.48, 0.52);
      beamPivot.position.y += Math.sin(take * Math.PI) * -0.04;
    } else {
      beamPivot.position.copy(beamHome).add(new THREE.Vector3(0, SLING_H, 0));
      beamPivot.rotation.set(0, 0, 0);
    }
    // the hook sways a little while it travels empty
    crane.hook.rotation.z = attached ? 0 : Math.sin(t * 1.6) * 0.04 * (1 - lower);

    // beacons blink
    const blink = Math.sin(t * 3.2) > 0.2 ? 4.5 : 0.3;
    mats.beacon.emissiveIntensity = blink;

    // camera
    path.evaluate(sp, pos, tgt);
    pos.sub(tgt).multiplyScalar(fitK).add(tgt);
    look.x = damp(look.x, app.pointer.x, 3, dt);
    look.y = damp(look.y, app.pointer.y, 3, dt);
    pos.x += look.x * 0.8;
    pos.y += look.y * 0.4;
    camera.position.copy(pos);
    camera.lookAt(tgt);

    dust.update(t);

    // HUD + copy
    setStyle(ui.intro, 'opacity', String(1 - range(sp, 0.02, 0.1)));
    setStyle(ui.cue, 'opacity', String(1 - range(sp, 0.0, 0.05)));
    const hudOn = range(sp, 0.08, 0.14) * (1 - range(sp, 0.86, 0.92));
    setStyle(ui.hud, 'opacity', hudOn.toFixed(3));
    const outro = range(sp, 0.84, 0.95);
    setStyle(ui.outro, 'opacity', outro.toFixed(3));
    setStyle(ui.outro, 'transform', `translate3d(0, ${(1 - outro) * 40}px, 0)`);
    ui.outro.classList.toggle('is-live', outro > 0.5);
    setText(ui.hook, `${Math.max(0, hookPt.y - 0.1).toFixed(1)} m`);
    setText(ui.load, attached ? '2.4 t' : '0.0 t');
    const deg = ((THREE.MathUtils.radToDeg(crane.slew.rotation.y) % 360) + 360) % 360;
    setText(ui.slew, `${String(Math.round(deg)).padStart(3, '0')}°`);
  }

  function resize(w, h) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // keep the whole wordmark in frame on portrait screens
    const needed = fitDistance(word.width, camera.fov, camera.aspect, 1.2);
    fitK = Math.max(1, needed / 17.5);
    dust.resize(h * app.renderer.getPixelRatio(), camera.fov);
  }

  return {
    scene,
    camera,
    update,
    resize,
    render: (r) => r.render(scene, camera),
  };
}
