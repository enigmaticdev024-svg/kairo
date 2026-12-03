import * as THREE from 'three';
import gsap from 'gsap';
import { getMaterials } from '../core/materials.js';
import { createSky } from '../core/env.js';
import { grimeTexture } from '../core/textures.js';
import { lerp, damp, fitDistance, setStyle, setText, mulberry32 } from '../core/utils.js';
import { createTower } from '../models/tower.js';
import { cityMesh, instanced, polesMesh } from '../models/props.js';

/*
 * CHAPTER 5: interactive floor picker.
 * 15 invisible hit strips over the tower. Hover (or tap) a strip and a highlight band glides to that floor,
 * with a "Level 07" label. Click to fly the camera through the glass and into the floor.
 */
export function floorInfo(i) {
  const level = i + 1;
  let use = 'Office';
  let area = 9800;
  let status = ['Leased', 'Available', 'Under offer'][i % 3];
  if (i === 0) [use, area, status] = ['Lobby & Retail', 7800, 'Leased'];
  else if (i === 1) [use, area, status] = ['Amenity & Fitness', 8200, 'Leased'];
  else if (i >= 9 && i <= 13) [use, area, status] = ['Residences', 9400, i % 2 ? 'Available' : 'Reserved'];
  else if (i === 14) [use, area, status] = ['Sky Lounge', 6200, 'Leased'];
  return { level, label: `Level ${String(level).padStart(2, '0')}`, use, area, status, ceiling: i === 0 ? `18'0"` : `11'6"` };
}

export function createTowerScene(app) {
  const mats = getMaterials();
  const scene = new THREE.Scene();
  scene.environment = app.envMap;
  scene.environmentIntensity = 0.25;
  scene.fog = new THREE.Fog('#141a2b', 90, 330);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.02, 700);

  const sky = createSky({ top: '#04060d', mid: '#111a33', horizon: '#3b3f63', ground: '#0b0b0e', sunDir: [0.4, 0.05, -1], sunColor: '#6f7cc4', sunStrength: 0.4 });
  scene.add(sky.mesh);
  scene.add(new THREE.HemisphereLight('#3d4c80', '#100c0a', 0.7));
  const moon = new THREE.DirectionalLight('#a9bcff', 0.9);
  moon.position.set(20, 30, 14);
  scene.add(moon);
  const uplight = new THREE.SpotLight('#ffd29a', 90, 40, 0.55, 0.85, 1.4);
  uplight.position.set(0, 0.3, 12);
  uplight.target.position.set(0, 12, 3);
  scene.add(uplight, uplight.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ color: '#2a2a2c', roughness: 0.9, map: grimeTexture([90, 90]) }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(26, 0.14, 26), new THREE.MeshStandardMaterial({ color: '#8f8a82', roughness: 0.45, metalness: 0.1, map: grimeTexture([4, 4]) }));
  plaza.position.y = 0.07;
  scene.add(plaza);
  scene.add(cityMesh({ count: 120, inner: 100, outer: 230, arc: [0, Math.PI * 2], emissive: 1.6, color: '#4f4e4c', seed: 13, maxH: 60 }));
  scene.add(polesMesh([[-12, -12], [12, -12], [-12, 12], [12, 12]].map(([x, z]) => ({ pos: [x, 0.14, z], rot: [0, Math.atan2(z, -x), 0] })), mats, { height: 5 }));

  // ---- tower
  const tower = createTower(mats, { seed: 3, litRatio: 0.62 });
  tower.glassMat.emissiveIntensity = 1.1;
  scene.add(tower.group);
  const N = tower.floorCount;
  const floorCenterY = (i) => tower.floors[i].y + (tower.FH - 0.18) / 2;

  // hit strips: invisible but raycastable
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitGeo = new THREE.BoxGeometry(tower.W + 1.2, tower.FH, tower.D + 1.2);
  const hits = tower.floors.map((f, i) => {
    const m = new THREE.Mesh(hitGeo, hitMat);
    m.position.y = floorCenterY(i);
    m.userData.floor = i;
    scene.add(m);
    return m;
  });

  // one highlight band that glides between floors
  const glowMat = new THREE.MeshBasicMaterial({ color: '#f5b700', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glowGeo = new THREE.BoxGeometry(tower.W + 0.5, tower.FH * 0.86, tower.D + 0.5);
  const glow = new THREE.Mesh(glowGeo, glowMat);
  const edgeMat = new THREE.LineBasicMaterial({ color: '#ffd04a', transparent: true, opacity: 0 });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(glowGeo), edgeMat);
  glow.add(edges);
  scene.add(glow);

  // ---- interior (one set, moved to whichever floor you enter)
  const interior = buildInterior(mats, tower);
  interior.group.visible = false;
  scene.add(interior.group);

  // ---- DOM
  const stage = document.querySelector('#projects [data-stage]');
  const ui = {
    intro: stage.querySelector('[data-tower-intro]'),
    list: stage.querySelector('[data-floor-list]'),
    label: stage.querySelector('[data-floor-label]'),
    panel: stage.querySelector('[data-floor-panel]'),
    back: stage.querySelector('[data-fp-back]'),
    fpLevel: stage.querySelector('[data-fp-level]'),
    fpUse: stage.querySelector('[data-fp-use]'),
    fpArea: stage.querySelector('[data-fp-area]'),
    fpCeil: stage.querySelector('[data-fp-ceiling]'),
    fpStatus: stage.querySelector('[data-fp-status]'),
    hint: stage.querySelector('[data-tower-hint]'),
  };
  // floor list (top floor first, like a lift panel)
  const buttons = [];
  for (let i = N - 1; i >= 0; i--) {
    const info = floorInfo(i);
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span><em>${info.use}</em>`;
    b.setAttribute('aria-label', `${info.label}, ${info.use}. Enter floor`);
    b.addEventListener('mouseenter', () => setHover(i, 'list'));
    b.addEventListener('focus', () => setHover(i, 'list'));
    b.addEventListener('mouseleave', () => setHover(-1, 'list'));
    b.addEventListener('click', () => enter(i));
    li.appendChild(b);
    ui.list.appendChild(li);
    buttons[i] = b;
  }

  // ---- state
  let state = 'orbit'; // orbit | flying | inside
  let hovered = -1;
  let hoverSource = 'pointer';
  let entered = -1;
  let enterY = 0; // no scroll lock (it causes jumps on iOS): scrolling away while inside exits instead
  let glowY = floorCenterY(7);
  let glowA = 0;
  const pointerPx = { x: 0, y: 0, inside: false };
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let w = 1;
  let h = 1;
  let R = 34;
  let progress = 0;

  function setHover(i, source = 'pointer') {
    if (state !== 'orbit') return;
    hovered = i;
    hoverSource = source;
    buttons.forEach((b, k) => b.classList.toggle('is-hover', k === i));
    if (i >= 0) {
      const info = floorInfo(i);
      ui.label.innerHTML = `<strong>${info.label}</strong><span>${info.use} · ${info.area.toLocaleString('en-US')} sq ft</span><i>${app.isTouch ? 'Tap again to enter' : 'Click to step inside'}</i>`;
    }
    stage.classList.toggle('is-hovering', i >= 0);
  }

  function pick(clientX, clientY) {
    const r = stage.getBoundingClientRect();
    pointerPx.x = clientX - r.left;
    pointerPx.y = clientY - r.top;
    ndc.set((pointerPx.x / r.width) * 2 - 1, -(pointerPx.y / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(hits, false)[0];
    return hit ? hit.object.userData.floor : -1;
  }

  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || state !== 'orbit') return;
    if (e.target.closest('[data-floor-list], a, button')) return;
    pointerPx.inside = true;
    setHover(pick(e.clientX, e.clientY));
  });
  stage.addEventListener('pointerleave', () => {
    pointerPx.inside = false;
    if (hoverSource === 'pointer') setHover(-1);
  });
  let down = null;
  stage.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
  stage.addEventListener('pointerup', (e) => {
    if (state !== 'orbit' || !down) return;
    if (e.target.closest('[data-floor-list], a, button')) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 8) return; // it was a scroll or drag, not a tap
    const f = pick(e.clientX, e.clientY);
    if (f < 0) return setHover(-1);
    // touch: first tap highlights, second tap on the same floor enters
    if (e.pointerType === 'touch' && hovered !== f) return setHover(f, 'tap');
    enter(f);
  });
  ui.back.addEventListener('click', () => exit());
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state === 'inside') exit();
  });

  // ---- camera rig
  const cam = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), fov: 35 };
  const orbitPose = (t, pos, tgt) => {
    const a = lerp(-0.55, 0.45, progress) + Math.sin(t * 0.08) * 0.05 + look.x * 0.06;
    const ty = tower.height * 0.5;
    tgt.set(0, ty + look.y * 0.4, 0);
    pos.set(Math.sin(a) * R, ty + 2 + progress * 5, Math.cos(a) * R);
  };
  const look = { x: 0, y: 0 };
  let tl = null;

  function enter(i) {
    if (state !== 'orbit') return;
    state = 'flying';
    entered = i;
    hovered = i;
    enterY = window.scrollY;
    stage.classList.add('is-inside');
    stage.classList.remove('is-hovering');
    const info = floorInfo(i);
    setText(ui.fpLevel, info.label);
    setText(ui.fpUse, info.use);
    setText(ui.fpArea, `${info.area.toLocaleString('en-US')} sq ft`);
    setText(ui.fpCeil, info.ceiling);
    setText(ui.fpStatus, info.status);
    ui.fpStatus.dataset.status = info.status.toLowerCase().replace(/\s/g, '-');

    const y = tower.floors[i].y;
    const eye = y + 0.5;
    interior.place(y);
    tl?.kill();
    tl = gsap.timeline({ defaults: { ease: 'power2.inOut' } });
    // 1) square up to the facade
    tl.to(cam.pos, { x: 0, y: eye + 0.3, z: 17, duration: 1.1 }, 0);
    tl.to(cam.tgt, { x: 0, y: eye, z: 0, duration: 1.1 }, 0);
    // 2) the glass opens and we pass through it
    tl.add(() => {
      tower.floors[i].glass.visible = false;
      interior.group.visible = true;
    }, 0.95);
    tl.to(cam.pos, { x: 1.8, y: eye, z: 4.25, duration: 1.3, ease: 'power3.inOut' }, 1.0);
    tl.to(cam.tgt, { x: -4.6, y: eye - 0.06, z: 2.4, duration: 1.3, ease: 'power3.inOut' }, 1.0);
    tl.to(cam, { fov: 58, duration: 1.3, ease: 'power2.inOut' }, 1.0);
    tl.add(() => {
      state = 'inside';
      ui.panel.querySelector('button')?.focus({ preventScroll: true });
    });
  }

  function exit(fromScroll = false) {
    if (state !== 'inside') return;
    state = 'flying';
    const i = entered;
    const y = tower.floors[i].y;
    const op = new THREE.Vector3();
    const ot = new THREE.Vector3();
    orbitPose(performance.now() / 1000, op, ot);
    tl?.kill();
    tl = gsap.timeline({ defaults: { ease: 'power2.inOut' } });
    tl.to(cam.pos, { x: 0, y: y + 0.8, z: 17, duration: 1.1 }, 0);
    tl.to(cam.tgt, { x: 0, y: y + 0.5, z: 0, duration: 1.1 }, 0);
    tl.to(cam, { fov: 35, duration: 1.1 }, 0);
    tl.add(() => {
      tower.floors[i].glass.visible = true;
      interior.group.visible = false;
      stage.classList.remove('is-inside');
    }, 0.6);
    tl.to(cam.pos, { x: op.x, y: op.y, z: op.z, duration: 1.2 }, 1.1);
    tl.to(cam.tgt, { x: ot.x, y: ot.y, z: ot.z, duration: 1.2 }, 1.1);
    tl.add(() => {
      state = 'orbit';
      entered = -1;
      if (!fromScroll) buttons[i]?.focus({ preventScroll: true });
    });
  }

  const tmp = new THREE.Vector3();
  const tmpT = new THREE.Vector3();
  let firstFrame = true;

  function update(p, t, dt) {
    if (state === 'inside' && Math.abs(window.scrollY - enterY) > 80) exit(true);
    progress = damp(progress, p, 6, dt);
    look.x = damp(look.x, app.pointer.x, 3, dt);
    look.y = damp(look.y, app.pointer.y, 3, dt);

    if (state === 'orbit') {
      orbitPose(t, tmp, tmpT);
      if (firstFrame) {
        cam.pos.copy(tmp);
        cam.tgt.copy(tmpT);
        firstFrame = false;
      } else {
        cam.pos.x = damp(cam.pos.x, tmp.x, 5, dt);
        cam.pos.y = damp(cam.pos.y, tmp.y, 5, dt);
        cam.pos.z = damp(cam.pos.z, tmp.z, 5, dt);
        cam.tgt.x = damp(cam.tgt.x, tmpT.x, 5, dt);
        cam.tgt.y = damp(cam.tgt.y, tmpT.y, 5, dt);
        cam.tgt.z = damp(cam.tgt.z, tmpT.z, 5, dt);
      }
    }
    camera.position.copy(cam.pos);
    if (state === 'inside') {
      // look around a little with the pointer
      tmpT.copy(cam.tgt);
      tmpT.x += look.x * 1.2;
      tmpT.y += look.y * 0.3;
      camera.lookAt(tmpT);
    } else camera.lookAt(cam.tgt);
    if (Math.abs(camera.fov - cam.fov) > 0.01) {
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
    }

    // highlight band
    const active = state === 'orbit' ? hovered : -1;
    if (active >= 0) glowY = damp(glowY, floorCenterY(active), 14, dt);
    glowA = damp(glowA, active >= 0 ? 1 : 0, 10, dt);
    glow.position.y = glowY;
    glowMat.opacity = 0.16 * glowA + Math.sin(t * 4) * 0.03 * glowA;
    edgeMat.opacity = 0.95 * glowA;
    glow.visible = glowA > 0.01;
    interior.update(t, interior.group.visible ? 1 : 0);

    // label: follows the cursor, or pins to the floor's edge for tap / list
    if (hovered >= 0 && state === 'orbit') {
      let x;
      let y;
      if (hoverSource === 'pointer' && pointerPx.inside) {
        x = pointerPx.x + 18;
        y = pointerPx.y - 12;
      } else {
        tmp.set(tower.W / 2 + 0.6, floorCenterY(hovered), tower.D / 2).project(camera);
        x = (tmp.x * 0.5 + 0.5) * w + 12;
        y = (-tmp.y * 0.5 + 0.5) * h - 12;
      }
      setStyle(ui.label, 'transform', `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`);
    }
    setStyle(ui.label, 'opacity', hovered >= 0 && state === 'orbit' ? '1' : '0');
  }

  function resize(nw, nh) {
    w = nw;
    h = nh;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // on narrow screens step back so the tower stays whole; on wide ones leave room for the copy
    R = Math.min(78, Math.max(50, fitDistance(16, 35, camera.aspect, 1.1)));
    // portrait: nudge the tower down so its crown clears the intro copy
    if (camera.aspect < 0.8) camera.setViewOffset(w, h, 0, -h * 0.08, w, h);
    else camera.clearViewOffset();
  }

  return {
    scene,
    camera,
    update,
    resize,
    render: (r) => r.render(scene, camera),
    onExit: () => {
      if (state === 'orbit') setHover(-1);
      else forceExit(); // scrolled out of the chapter mid-visit
    },
    forceExit,
  };

  /** leave the interior instantly (a CTA was clicked from inside a floor, or the chapter scrolled away) */
  function forceExit() {
    if (state === 'orbit') return;
    tl?.kill();
    if (entered >= 0) tower.floors[entered].glass.visible = true;
    interior.group.visible = false;
    stage.classList.remove('is-inside');
    cam.fov = 35;
    state = 'orbit';
    entered = -1;
    firstFrame = true;
  }
}

function buildInterior(mats, tower) {
  const group = new THREE.Group();
  const W = tower.W - 0.2;
  const D = tower.D - 0.2;
  const rnd = mulberry32(77);

  const floorMat = new THREE.MeshStandardMaterial({ color: '#8c8780', roughness: 0.28, metalness: 0.1, map: grimeTexture([3, 3]) });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.02, D), floorMat);
  floor.position.y = 0.01;
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(W, 0.02, D), new THREE.MeshStandardMaterial({ color: '#d9d6d0', roughness: 0.9 }));
  ceil.position.y = 0.9;
  group.add(floor, ceil);

  // ceiling light panels
  const panelMat = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff4e0', emissiveIntensity: 2.2 });
  const panels = [];
  for (let x = -4; x <= 4; x += 1.3) for (let z = -4; z <= 4; z += 1.3) if (Math.abs(x) > 1.8 || Math.abs(z) > 1.8) panels.push({ pos: [x, 0.885, z] });
  group.add(instanced(new THREE.BoxGeometry(0.55, 0.01, 0.12), panelMat, panels, { cast: false }));

  // desks, chairs, monitors in the front zone and along the sides
  const desks = [];
  const chairs = [];
  const screens = [];
  for (let x = -4.0; x <= 4.0; x += 1.0) {
    for (const z of [2.6, 3.5]) {
      if (Math.abs(x) < 0.6 && z < 3) continue;
      desks.push({ pos: [x, 0.23, z] });
      chairs.push({ pos: [x + (rnd() - 0.5) * 0.1, 0.13, z + 0.28], rot: [0, rnd() - 0.5, 0] });
      screens.push({ pos: [x, 0.31, z - 0.08] });
    }
  }
  for (let z = -3.4; z <= 1.6; z += 1.0) {
    desks.push({ pos: [-3.7, 0.23, z], rot: [0, Math.PI / 2, 0] });
    screens.push({ pos: [-3.78, 0.31, z], rot: [0, Math.PI / 2, 0] });
    chairs.push({ pos: [-3.42, 0.13, z], rot: [0, Math.PI / 2, 0] });
  }
  group.add(instanced(new THREE.BoxGeometry(0.8, 0.02, 0.4), mats.wood, desks));
  group.add(instanced(new THREE.BoxGeometry(0.16, 0.2, 0.16), mats.charcoal, chairs));
  const screenMat = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#9fc6ff', emissiveIntensity: 1.2 });
  group.add(instanced(new THREE.BoxGeometry(0.22, 0.13, 0.01), screenMat, screens, { cast: false }));

  // glass meeting room and plants
  const meet = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.86, 1.3),
    new THREE.MeshStandardMaterial({ color: '#9fb6c8', transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.4, depthWrite: false })
  );
  meet.position.set(3.4, 0.45, -2.6);
  group.add(meet);
  const potGeo = new THREE.CylinderGeometry(0.07, 0.06, 0.12, 10);
  potGeo.translate(0, 0.06, 0);
  const leafGeo = new THREE.IcosahedronGeometry(0.13, 1);
  leafGeo.translate(0, 0.22, 0);
  const plantSpots = [[-4.4, 4.4], [4.4, 4.4], [-4.4, -4.2], [2.2, 1.5], [-1.6, 1.6]].map(([x, z]) => ({ pos: [x, 0.02, z] }));
  group.add(instanced(potGeo, mats.charcoal, plantSpots), instanced(leafGeo, mats.foliage, plantSpots));

  // mullions where the glass was: frames the night view
  const mull = [];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const f = -0.5 + i / n;
    mull.push({ pos: [f * W, 0.45, D / 2] }, { pos: [f * W, 0.45, -D / 2] }, { pos: [W / 2, 0.45, f * D] }, { pos: [-W / 2, 0.45, f * D] });
  }
  group.add(instanced(new THREE.BoxGeometry(0.04, 0.9, 0.04), mats.darkSteel, mull, { cast: false }));
  const rail = new THREE.Mesh(new THREE.BoxGeometry(W, 0.03, 0.04), mats.darkSteel);
  rail.position.set(0, 0.34, D / 2);
  group.add(rail);

  const light = new THREE.PointLight('#ffe8c8', 0, 9, 1.5);
  light.position.set(0, 0.8, 1.5);
  group.add(light);

  return {
    group,
    place: (y) => (group.position.y = y),
    update: (t, on) => (light.intensity = on ? 3 : 0),
  };
}
