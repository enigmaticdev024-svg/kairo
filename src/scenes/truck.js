import * as THREE from 'three';
import { getMaterials } from '../core/materials.js';
import { createSky, createDust, setupShadow } from '../core/env.js';
import { asphaltTexture, dirtTexture, textTexture } from '../core/textures.js';
import { CameraPath, range, lerp, easeInOut, easeOut, fitDistance, setStyle, setText, damp } from '../core/utils.js';
import { createTruck } from '../models/truck.js';
import { createContainer } from '../models/container.js';
import { createCrane } from '../models/crane.js';
import { jerseyGeometry, coneMesh, polesMesh, cityMesh, instanced } from '../models/props.js';

/*
 * CHAPTER 2 + 3: split-screen drive, then the shipping-container portal.
 *
 *   p 0.00–0.68  DRIVE. The top half is the 3D truck; the bottom half is the HTML services track.
 *                track translateX = -drive * (trackWidth - viewportWidth)
 *                wheel rotation   = distance / wheelRadius
 *   p 0.68–1.00  PORTAL. The panel drops away, the camera swings behind the truck, the container doors
 *                open about 110°, and the camera flies inside. Black at the end, when the director swaps in the time-lapse.
 */
const DRIVE_END = 0.68;
const DRIVE_DIST = 140;

export function createTruckScene(app) {
  const mats = getMaterials();
  const scene = new THREE.Scene();
  scene.environment = app.envMap;
  scene.environmentIntensity = 0.45;
  scene.fog = new THREE.Fog('#c4a68a', 70, 340);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 900);

  // golden-hour light
  const sky = createSky({ top: '#35557f', mid: '#8ea3bb', horizon: '#ffc28c', ground: '#6b5a49', sunDir: [-0.5, 0.25, 0.35], sunColor: '#ffd2a0', sunStrength: 0.5 });
  scene.add(sky.mesh);
  scene.add(new THREE.HemisphereLight('#c9d8f2', '#5b4632', 0.9));
  const sun = new THREE.DirectionalLight('#ffd0a0', 3.2);
  setupShadow(sun, { size: app.shadowSize, extent: 16, far: 90 });
  scene.add(sun, sun.target);
  const SUN_OFFSET = new THREE.Vector3(-26, 22, 24);

  // ground + road
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1200, 1200),
    new THREE.MeshStandardMaterial({ color: '#a08a70', roughness: 1, map: dirtTexture([160, 160]) })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(150, -0.02, 0);
  ground.receiveShadow = true;
  scene.add(ground);

  const ROAD_LEN = 420;
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_LEN, 10),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0.0, map: asphaltTexture(ROAD_LEN / 10) })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(150, 0, 0);
  road.receiveShadow = true;
  scene.add(road);

  // roadside dressing
  const barriers = [];
  for (let x = -40; x < 330; x += 2.05) barriers.push({ pos: [x, 0, -5.8] });
  scene.add(instanced(jerseyGeometry(), mats.concrete, barriers));

  const cones = [];
  for (let x = -40; x < 330; x += 6.5) cones.push({ pos: [x, 0, 5.1], rot: [0, x, 0] });
  scene.add(coneMesh(cones));

  const poles = [];
  for (let x = -30; x < 330; x += 24) poles.push({ pos: [x, 0, -7.2], rot: [0, -Math.PI / 2, 0] });
  scene.add(polesMesh(poles, mats, { height: 8 }));

  // site hoarding with brand banners
  const bannerA = new THREE.MeshStandardMaterial({ map: textTexture('BUILT TO OUTLAST.', { w: 2048, h: 256, bg: '#121315', color: '#f5b700', size: 150, letterSpacing: 6 }), roughness: 0.7 });
  const bannerB = new THREE.MeshStandardMaterial({ map: textTexture('KAIRO BUILD  ·  GENERAL CONTRACTOR', { w: 2048, h: 256, bg: '#f5b700', color: '#111214', size: 120, letterSpacing: 4 }), roughness: 0.7 });
  const hoardGeo = new THREE.BoxGeometry(22, 2.4, 0.1);
  for (let i = 0; i < 12; i++) {
    const mat = i % 2 ? bannerB : bannerA;
    const m = new THREE.Mesh(hoardGeo, [mats.charcoal, mats.charcoal, mats.charcoal, mats.charcoal, mat, mats.charcoal]);
    m.position.set(-20 + i * 26, 1.2, -9.5);
    m.castShadow = true;
    scene.add(m);
  }

  // skyline, cranes, and a frame going up in the distance
  scene.add(cityMesh({ count: 60, inner: 110, outer: 220, arc: [Math.PI * 0.05, Math.PI * 0.95], emissive: 0.15, color: '#9a958e', seed: 8, center: [150, 0, 0] }));
  [
    [60, -55, 0.4, 26],
    [150, -75, 2.2, 34],
    [250, -50, -0.7, 22],
  ].forEach(([x, z, rot, h]) => {
    const c = createCrane(mats, { mastHeight: h, jibLength: 18, counterLength: 6, sign: false });
    c.group.position.set(x, 0, z);
    c.slew.rotation.y = rot;
    c.setTrolley(10);
    c.setCable(h * 0.5);
    scene.add(c.group);
  });

  // ---- truck
  const truck = createTruck(mats);
  truck.group.position.z = 1.8;
  scene.add(truck.group);

  // ---- container (portal)
  const Xc = DRIVE_DIST + 30;
  const CZ = -2.4;
  const container = createContainer(mats);
  container.group.position.set(Xc, 0.06, CZ);
  scene.add(container.group);

  const dust = createDust({ count: app.isTouch ? 120 : 220, box: [11, 2.6, 2.2], center: [Xc + 0.5, 1.5, CZ], color: '#ffe3bd', size: 0.03, opacity: 0.8, seed: 3 });
  scene.add(dust.points);

  // ---- camera
  const BASE_DIST = 26;
  let fitK = 1;
  let portalPath = null;
  const drivePose = (pd, pos, tgt) => {
    const d = pd * DRIVE_DIST;
    tgt.set(d + 0.2, 1.75, 1.8);
    pos.set(lerp(6, -6, pd), 0.9, BASE_DIST).multiplyScalar(fitK).add(tgt);
  };
  function buildPortalPath() {
    const p0 = new THREE.Vector3();
    const t0 = new THREE.Vector3();
    drivePose(1, p0, t0);
    portalPath = new CameraPath(
      [
        { p: 0, pos: p0.toArray(), tgt: t0.toArray() },
        { p: 0.3, pos: [DRIVE_DIST + 6, 5.2, 12], tgt: [DRIVE_DIST + 20, 1.8, -0.6] },
        { p: 0.52, pos: [Xc - 17, 2.0, CZ], tgt: [Xc - 6, 1.45, CZ] },
        { p: 0.74, pos: [Xc - 7.4, 1.5, CZ], tgt: [Xc, 1.42, CZ] },
        { p: 1, pos: [Xc + 4.2, 1.42, CZ], tgt: [Xc + 12, 1.4, CZ] },
      ],
      { ease: (t) => t }
    );
  }

  // ---- DOM
  const stage = document.querySelector('#services [data-stage]');
  const ui = {
    root: stage.querySelector('[data-truck-ui]'),
    top: stage.querySelector('[data-split-top]'),
    bottom: stage.querySelector('[data-split-bottom]'),
    track: stage.querySelector('[data-track]'),
    bar: stage.querySelector('[data-track-bar]'),
    speed: stage.querySelector('[data-speed]'),
    odo: stage.querySelector('[data-odo]'),
    caption: stage.querySelector('[data-portal-caption]'),
    blackout: stage.querySelector('[data-blackout]'),
  };
  let trackSpan = 0;
  let topFrac = 0.5;

  const pos = new THREE.Vector3();
  const tgt = new THREE.Vector3();
  const focus = new THREE.Vector3();
  let smoothP = 0;
  let lastD = 0;
  let speed = 0;
  let w = 1;
  let h = 1;

  function update(p, t, dt) {
    smoothP = damp(smoothP, p, 12, dt);
    const sp = smoothP;
    const pd = range(sp, 0, DRIVE_END);
    const q = range(sp, DRIVE_END, 1);

    // truck keeps rolling through the portal so the world stays alive
    const d = pd * DRIVE_DIST + q * 95; // keeps cruising, clear of the camera path
    truck.setDistance(d, t);
    const v = Math.abs(d - lastD) / Math.max(dt, 1e-3);
    lastD = d;
    speed = damp(speed, Math.min(v * 3.6 * 0.35, 88), 4, dt);

    // camera
    if (q <= 0) drivePose(pd, pos, tgt);
    else portalPath.evaluate(q, pos, tgt);
    camera.position.copy(pos);
    camera.lookAt(tgt);

    // keep the truck centred in the top half during the split; release it in the portal
    const shiftK = 1 - easeInOut(range(q, 0, 0.2));
    const offY = h * (0.5 - topFrac / 2) * shiftK;
    camera.setViewOffset(w, h, 0, offY, w, h);

    // container
    const doors = easeOut(range(q, 0.3, 0.56));
    container.setDoors(THREE.MathUtils.degToRad(110) * doors);
    const inside = range(q, 0.42, 0.6);
    const flicker = q > 0.6 ? 0.82 + 0.18 * Math.sin(t * 37) * Math.sin(t * 11.3) : 1;
    container.lamp.intensity = 7 * inside * flicker;
    container.strip.emissiveIntensity = 2.5 * inside * flicker;
    dust.update(t);

    // sun and shadow frustum follow the action
    focus.set(lerp(d, Xc, easeInOut(range(q, 0.2, 0.6))), 0, lerp(1.8, CZ, range(q, 0.2, 0.6)));
    sun.target.position.copy(focus);
    sun.position.copy(focus).add(SUN_OFFSET);

    // ---- DOM: horizontal track, HUD, portal copy, fade to black
    const tx = -pd * trackSpan;
    setStyle(ui.track, 'transform', `translate3d(${tx.toFixed(1)}px,0,0)`);
    setStyle(ui.bar, 'transform', `scaleX(${pd.toFixed(4)})`);
    setStyle(ui.bottom, 'transform', `translate3d(0, ${(easeInOut(range(q, 0, 0.18)) * 105).toFixed(2)}%, 0)`);
    setStyle(ui.top, 'opacity', (1 - range(q, 0, 0.1)).toFixed(3));
    setText(ui.speed, String(Math.round(speed)).padStart(2, '0'));
    setText(ui.odo, (d * 0.05).toFixed(1).padStart(4, '0'));
    const cap = range(q, 0.22, 0.36) * (1 - range(q, 0.6, 0.7));
    setStyle(ui.caption, 'opacity', cap.toFixed(3));
    setStyle(ui.blackout, 'opacity', easeInOut(range(q, 0.82, 0.97)).toFixed(3));
  }

  function measure() {
    trackSpan = Math.max(0, ui.track.scrollWidth - ui.bottom.clientWidth);
    topFrac = 1 - ui.bottom.offsetHeight / Math.max(1, stage.offsetHeight);
  }

  function resize(nw, nh) {
    w = nw;
    h = nh;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // fit the truck (plus margin) into the width of the screen
    fitK = Math.max(1, fitDistance(13, camera.fov, camera.aspect, 1) / BASE_DIST);
    measure();
    buildPortalPath();
    dust.resize(h * app.renderer.getPixelRatio(), camera.fov);
  }

  // fonts can change the track width after first layout
  document.fonts?.ready.then(measure);

  return {
    scene,
    camera,
    update,
    resize,
    render: (r) => r.render(scene, camera),
    onEnter: () => ui.root.classList.add('is-active'),
    onExit: () => ui.root.classList.remove('is-active'),
  };
}
