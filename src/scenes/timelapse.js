import * as THREE from 'three';
import { getMaterials } from '../core/materials.js';
import { createSky, setupShadow } from '../core/env.js';
import { asphaltTexture, dirtTexture, grimeTexture, cityWindowTextures, textTexture } from '../core/textures.js';
import { range, easeOut, fitDistance, setStyle, setText, mulberry32, damp } from '../core/utils.js';
import { createTower } from '../models/tower.js';
import { createCrane } from '../models/crane.js';
import { strutMesh, v3 } from '../models/struts.js';
import { polesMesh, coneMesh, instanced } from '../models/props.js';

/*
 * CHAPTER 4: construction time-lapse and day counter.
 *
 * A procedural street is "photographed" from one fixed tripod at 5 construction stages.
 * Each photo is rendered once into a texture (with its own sun, sky, exposure and parked cars),
 * then a full-screen GLSL shader crossfades between them as you scroll, with grain,
 * vignette and the slight exposure flicker of real time-lapse footage.
 * Scrolling then costs one textured quad per frame instead of a full 3D scene: cheap on phones.
 *
 *   day = round(1 + progress * 639)  →  DAY 001 … DAY 640
 */
export const PHASES = [
  { day: 1, name: 'Groundbreaking', desc: 'Survey, permits, utilities located and the site secured.', stamp: '07:12' },
  { day: 161, name: 'Foundation', desc: 'Excavation, 1,900 m³ of concrete. The tower crane goes up.', stamp: '12:40' },
  { day: 321, name: 'Structure', desc: 'A new floor every nine days. Core and frame rise together.', stamp: '15:05' },
  { day: 480, name: 'Exterior', desc: 'The curtain wall closes the building in. Interiors begin.', stamp: '16:52' },
  { day: 640, name: 'Handover', desc: 'Inspected, commissioned and handed over on schedule.', stamp: '19:34' },
];

const LIGHTING = [
  { sun: [-30, 26, 22], color: '#fff0dc', int: 2.2, hemi: 0.75, sky: ['#7d97bb', '#b9c6d4', '#e3e2dc'], exposure: 1.0, glow: 0, lamps: 0 },
  { sun: [6, 44, 26], color: '#fff7ea', int: 3.0, hemi: 0.85, sky: ['#3f72b4', '#8db3d9', '#d8e6f1'], exposure: 0.95, glow: 0, lamps: 0 },
  { sun: [28, 26, 20], color: '#ffe6c4', int: 2.8, hemi: 0.8, sky: ['#4f7cb2', '#9cb6d0', '#eadccb'], exposure: 1.0, glow: 0, lamps: 0 },
  { sun: [34, 14, 16], color: '#ffc994', int: 2.5, hemi: 0.65, sky: ['#6b7f9c', '#b7a99e', '#f0c79e'], exposure: 1.05, glow: 0.15, lamps: 0.4 },
  { sun: [-34, 7, 12], color: '#ff9a52', int: 1.7, hemi: 0.4, sky: ['#1d2a48', '#5b5c78', '#ff9e6b'], exposure: 1.15, glow: 1.35, lamps: 2.4 },
];

export function createTimelapse(app) {
  const mats = getMaterials();

  // =============== the street (only ever rendered into the photo textures)
  const street = new THREE.Scene();
  street.environment = app.envMap;
  street.environmentIntensity = 0.5;
  street.fog = new THREE.Fog('#c8ccd0', 80, 260);
  const shotCam = new THREE.PerspectiveCamera(40, 1, 0.5, 600);

  const sky = createSky({ sunStrength: 0.35 });
  street.add(sky.mesh);
  const hemi = new THREE.HemisphereLight('#cfdcf0', '#5a4a3a', 0.8);
  street.add(hemi);
  const sun = new THREE.DirectionalLight('#fff', 2.5);
  sun.target.position.set(0, 4, -3);
  setupShadow(sun, { size: app.isTouch ? 1024 : 2048, extent: 30, far: 140, normalBias: 0.04 });
  street.add(sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: '#77736c', roughness: 0.95, map: grimeTexture([80, 80]) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  street.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(200, 10), new THREE.MeshStandardMaterial({ map: asphaltTexture(20), roughness: 0.9 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.0, 15);
  road.receiveShadow = true;
  street.add(road);
  // sidewalks + curbs
  [7.75, 22.25].forEach((z) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(200, 0.16, 4.5), mats.concreteLight);
    s.position.set(0, 0.08, z);
    s.receiveShadow = true;
    street.add(s);
  });

  // neighbours: left and right blocks + a back row
  const { map: wMap, emissiveMap: wEm } = cityWindowTextures(21);
  const blockMats = ['#9b6b55', '#8c8c88', '#b7aa94', '#6f747a'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, map: wMap, emissiveMap: wEm, emissive: '#ffd39a', emissiveIntensity: 0, roughness: 0.8 })
  );
  const blocks = [
    [-17, 7, 10, 8, 14, 0],
    [-29, 7, 13, 5.5, 14, 1],
    [-44, 7, 16, 11, 14, 2],
    [17, 7, 10, 6, 14, 3],
    [29, 7, 13, 10, 14, 1],
    [44, 7, 16, 7, 14, 0],
    [-16, -30, 18, 12, 12, 3],
    [18, -32, 20, 14, 12, 2],
    [-40, -28, 18, 9, 12, 1],
    [42, -30, 18, 12, 12, 0],
  ];
  blocks.forEach(([x, zFront, w, h, d, mi]) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 6), uv.getY(i) * (h / 6));
    const b = new THREE.Mesh(geo, blockMats[mi]);
    b.position.set(x, h / 2, zFront - d / 2 + 0.5);
    b.castShadow = b.receiveShadow = true;
    street.add(b);
  });
  blockMats.forEach((m) => {
    m.map = m.map.clone();
    m.emissiveMap = m.emissiveMap.clone();
    m.map.repeat.set(1, 1);
    m.emissiveMap.repeat.set(1, 1);
  });

  const lamps = polesMesh(
    [-36, -18, 18, 36].flatMap((x) => [
      { pos: [x, 0.16, 9.6], rot: [0, -Math.PI / 2, 0] },
      { pos: [x + 9, 0.16, 20.4], rot: [0, Math.PI / 2, 0] },
    ]),
    mats,
    { height: 6.5 }
  );
  street.add(lamps);

  // street trees on the neighbours' frontage
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.16, 2.4, 6);
  trunkGeo.translate(0, 1.2, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1.4, 1);
  crownGeo.translate(0, 3.1, 0);
  const treeSpots = [-26, -20, 22, 34].map((x) => ({ pos: [x, 0.16, 8.6] }));
  street.add(instanced(trunkGeo, mats.wood, treeSpots));
  street.add(instanced(crownGeo, mats.foliage, treeSpots));

  // ---- the build site
  const tower = createTower(mats, { seed: 5, litRatio: 0.6 });
  tower.group.position.set(0, 0, -3);
  street.add(tower.group);

  const lot = new THREE.Mesh(new THREE.BoxGeometry(22, 0.1, 15), new THREE.MeshStandardMaterial({ color: '#9b8670', roughness: 1, map: dirtTexture([3, 2]) }));
  lot.position.set(0, 0.02, -1.5);
  lot.receiveShadow = true;
  street.add(lot);

  const plaza = new THREE.Mesh(new THREE.BoxGeometry(22, 0.12, 15), new THREE.MeshStandardMaterial({ color: '#c9c3b8', roughness: 0.7, map: grimeTexture([4, 3]) }));
  plaza.position.copy(lot.position);
  plaza.receiveShadow = true;
  street.add(plaza);

  // hoarding along the sidewalk
  const hoardMat = new THREE.MeshStandardMaterial({
    map: textTexture('HARBOR POINT  ·  A KAIRO BUILD PROJECT', { w: 2048, h: 160, bg: '#141517', color: '#f5b700', size: 84, letterSpacing: 6 }),
    roughness: 0.7,
  });
  const hoarding = new THREE.Mesh(new THREE.BoxGeometry(20, 1.7, 0.08), [mats.charcoal, mats.charcoal, mats.charcoal, mats.charcoal, hoardMat, mats.charcoal]);
  hoarding.position.set(0, 1.0, 5.6);
  hoarding.castShadow = true;
  street.add(hoarding);

  // stage 0: coming-soon board, survey stakes, site office
  const s0 = new THREE.Group();
  const boardMat = new THREE.MeshStandardMaterial({
    map: textTexture(['COMING SOON', 'HARBOR POINT'], { w: 1024, h: 512, bg: '#f5b700', color: '#111', size: 120 }),
    roughness: 0.6,
  });
  const board = new THREE.Mesh(new THREE.BoxGeometry(5, 2.5, 0.1), [mats.darkSteel, mats.darkSteel, mats.darkSteel, mats.darkSteel, boardMat, mats.darkSteel]);
  board.position.set(-3, 3.2, 0);
  board.castShadow = true;
  s0.add(board);
  [-5, -1].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.1, 0.15), mats.darkSteel);
    post.position.set(x, 1.05, 0);
    s0.add(post);
  });
  const stakes = [];
  [[-5, -8], [5, -8], [-5, 2], [5, 2]].forEach(([x, z]) => stakes.push({ pos: [x, 0, z - 3] }));
  s0.add(coneMesh(stakes));
  street.add(s0);

  const office = new THREE.Group();
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 2.4), new THREE.MeshStandardMaterial({ color: '#e7e3da', roughness: 0.6, map: grimeTexture([2, 1]) }));
  cabin.position.set(-8, 1.45, -9);
  cabin.castShadow = true;
  const cabinStripe = new THREE.Mesh(new THREE.BoxGeometry(6.02, 0.3, 2.42), mats.yellowClean);
  cabinStripe.position.set(-8, 2.4, -9);
  office.add(cabin, cabinStripe);
  street.add(office);

  // stage 1: excavation, foundation, rebar, spoil heaps, excavator
  const s1 = new THREE.Group();
  const pit = new THREE.Mesh(new THREE.BoxGeometry(13, 0.12, 13), new THREE.MeshStandardMaterial({ color: '#5e4c3b', roughness: 1, map: dirtTexture([2, 2]) }));
  pit.position.set(0, 0.04, -3);
  s1.add(pit);
  const found = new THREE.Mesh(new THREE.BoxGeometry(11, 0.5, 11), mats.concrete);
  found.position.set(0, 0.25, -3);
  found.castShadow = found.receiveShadow = true;
  s1.add(found);
  const rebar = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) rebar.push([v3(-4.5 + i * 1.8, 0.5, -7.5 + j * 1.8), v3(-4.5 + i * 1.8, 2.2, -7.5 + j * 1.8), 0.06]);
  s1.add(strutMesh(rebar, 0.05, new THREE.MeshStandardMaterial({ color: '#7a4a2a', roughness: 0.6, metalness: 0.6 })));
  const heapGeo = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  s1.add(instanced(heapGeo, mats.dirt, [
    { pos: [8, 0, -6], scale: [3, 1.6, 2.4] },
    { pos: [8.5, 0, -1.5], scale: [2, 1.1, 2] },
  ]));
  s1.add(createExcavator(mats, [-6, 0.5, 1.5], 0.6));
  street.add(s1);

  // tower crane (stages 1–3)
  const crane = createCrane(mats, { mastHeight: 24, jibLength: 18, counterLength: 6 });
  crane.group.position.set(8, 0, -11);
  crane.slew.rotation.y = 2.4;
  crane.setTrolley(11);
  crane.setCable(9);
  street.add(crane.group);

  // stage 3: scaffold + netting on the top floors
  const s3 = new THREE.Group();
  const sc = [];
  const top = tower.height;
  const from = 10 * tower.FH;
  const half = tower.W / 2 + 0.6;
  for (let i = 0; i <= 8; i++) {
    const x = -half + (i / 8) * half * 2;
    sc.push([v3(x, from, half), v3(x, top + 1.2, half), 0.05]);
    sc.push([v3(half, from, x), v3(half, top + 1.2, x), 0.05]);
    sc.push([v3(-half, from, x), v3(-half, top + 1.2, x), 0.05]);
  }
  for (let y = from; y <= top + 1.2; y += 1.1) {
    sc.push([v3(-half, y, half), v3(half, y, half), 0.05]);
    sc.push([v3(half, y, -half), v3(half, y, half), 0.05]);
    sc.push([v3(-half, y, -half), v3(-half, y, half), 0.05]);
  }
  const scaffold = strutMesh(sc, 0.05, mats.steel);
  scaffold.position.set(0, 0, -3);
  s3.add(scaffold);
  const netMat = new THREE.MeshStandardMaterial({ color: '#3d6b4a', roughness: 0.9, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
  const net = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.1, top + 1.2 - from - 1.6, half * 2 + 0.1, 1, 1, 1), netMat);
  net.position.set(0, from + 1.6 + (top + 1.2 - from - 1.6) / 2, -3);
  s3.add(net);
  street.add(s3);

  // stage 4: landscaping
  const s4 = new THREE.Group();
  const planterSpots = [[-8, 4.6], [-5, 4.6], [5, 4.6], [8, 4.6], [-9.5, -1], [9.5, -1]].map(([x, z]) => ({ pos: [x, 0.08, z] }));
  const planterGeo = new THREE.BoxGeometry(1.4, 0.5, 1.4);
  planterGeo.translate(0, 0.25, 0);
  s4.add(instanced(planterGeo, mats.charcoal, planterSpots));
  const newTrees = planterSpots.map((s) => ({ pos: [s.pos[0], 0.5, s.pos[2]], scale: [0.8, 0.8, 0.8] }));
  s4.add(instanced(trunkGeo, mats.wood, newTrees));
  s4.add(instanced(crownGeo, mats.foliage, newTrees));
  street.add(s4);

  // parked cars: different cars in every photo
  const cars = createCars(mats);
  street.add(cars.group);

  const STAGES = [
    () => {
      tower.setBuild({ slabs: 0, columns: 0, core: 0, glass: 0, crown: false, canopy: false });
      vis({ s0: 1, s1: 0, s3: 0, s4: 0, crane: 0, lot: 1, plaza: 0, hoarding: 1, office: 1 });
    },
    () => {
      tower.setBuild({ slabs: 0, columns: 0, core: 2.2, glass: 0, crown: false, canopy: false });
      vis({ s0: 0, s1: 1, s3: 0, s4: 0, crane: 1, lot: 1, plaza: 0, hoarding: 1, office: 1 });
      crane.slew.rotation.y = 2.0;
      crane.setCable(16);
    },
    () => {
      tower.setBuild({ slabs: 10, columns: 12, core: 14.5, glass: 0, crown: false, canopy: false });
      vis({ s0: 0, s1: 0, s3: 0, s4: 0, crane: 1, lot: 1, plaza: 0, hoarding: 1, office: 1 });
      crane.slew.rotation.y = 2.7;
      crane.setCable(5);
    },
    () => {
      tower.setBuild({ slabs: 16, columns: 15, glass: 10, crown: false, canopy: false });
      vis({ s0: 0, s1: 0, s3: 1, s4: 0, crane: 1, lot: 1, plaza: 0, hoarding: 1, office: 1 });
      crane.slew.rotation.y = 2.2;
      crane.setCable(3);
    },
    () => {
      tower.setBuild({});
      vis({ s0: 0, s1: 0, s3: 0, s4: 1, crane: 0, lot: 0, plaza: 1, hoarding: 0, office: 0 });
    },
  ];
  const parts = { s0, s1, s3, s4, crane: crane.group, lot, plaza, hoarding, office };
  function vis(o) {
    for (const k in o) parts[k].visible = !!o[k];
  }

  function applyLighting(i) {
    const L = LIGHTING[i];
    sun.position.set(...L.sun);
    sun.color.set(L.color);
    sun.intensity = L.int;
    hemi.intensity = L.hemi;
    sky.uniforms.uTop.value.set(L.sky[0]);
    sky.uniforms.uMid.value.set(L.sky[1]);
    sky.uniforms.uHorizon.value.set(L.sky[2]);
    sky.uniforms.uSunDir.value.set(...L.sun).normalize();
    sky.uniforms.uSunColor.value.set(L.color);
    street.fog.color.set(L.sky[2]).lerp(new THREE.Color(L.sky[1]), 0.5);
    tower.glassMat.emissiveIntensity = L.glow;
    blockMats.forEach((m) => (m.emissiveIntensity = L.glow * 0.8));
    lamps.userData.lamp.emissiveIntensity = L.lamps;
    cars.shuffle(i);
  }

  // =============== baking photos → textures
  const photos = [];
  const exposures = LIGHTING.map((l) => l.exposure);
  const copyMat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: null }, uExposure: { value: 1 }, uTexel: { value: new THREE.Vector2() } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uExposure; uniform vec2 uTexel; varying vec2 vUv;
      vec3 RRTAndODTFit(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }
      vec3 aces(vec3 c){
        const mat3 IN = mat3(vec3(0.59719,0.07600,0.02840), vec3(0.35458,0.90834,0.13383), vec3(0.04823,0.01566,0.83777));
        const mat3 OUT = mat3(vec3(1.60475,-0.10208,-0.00327), vec3(-0.53108,1.10813,-0.07276), vec3(-0.07367,-0.00605,1.07602));
        c *= 1.0/0.6; c = IN*c; c = RRTAndODTFit(c); c = OUT*c; return clamp(c, 0.0, 1.0);
      }
      vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
      void main(){
        // 4-tap downsample of the supersampled frame = anti-aliasing that works on every GPU
        vec2 o = uTexel * 0.5;
        vec3 c = aces(texture2D(uTex, vUv + vec2(-o.x, -o.y)).rgb * uExposure)
               + aces(texture2D(uTex, vUv + vec2( o.x, -o.y)).rgb * uExposure)
               + aces(texture2D(uTex, vUv + vec2(-o.x,  o.y)).rgb * uExposure)
               + aces(texture2D(uTex, vUv + vec2( o.x,  o.y)).rgb * uExposure);
        gl_FragColor = vec4(toSRGB(c * 0.25), 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const copyQuad = new THREE.Mesh(quadGeo, copyMat);
  copyQuad.frustumCulled = false;
  const copyScene = new THREE.Scene();
  copyScene.add(copyQuad);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let bakedSize = '';
  function bake(renderer, w, h) {
    const maxW = 2048;
    const scale = Math.min(1.25, renderer.getPixelRatio(), maxW / w);
    const W = Math.max(2, Math.round(w * scale));
    const H = Math.max(2, Math.round(h * scale));
    const key = `${W}x${H}`;
    if (key === bakedSize) return;
    bakedSize = key;

    shotCam.aspect = W / H;
    // a tripod on the roof across the street, looking down into the site.
    // On portrait screens it steps back so the tower stays whole.
    const dist = Math.max(44, fitDistance(22, shotCam.fov, shotCam.aspect, 1.1));
    shotCam.position.set(0, 13.5, dist);
    shotCam.lookAt(0, 7.6, -3);
    shotCam.updateProjectionMatrix();

    // supersample 1.5x, no MSAA (multisampled float targets are unreliable on iOS)
    const SS = Math.min(1.5, 3072 / W);
    const hdr = new THREE.WebGLRenderTarget(Math.round(W * SS), Math.round(H * SS), { type: THREE.HalfFloatType });
    copyMat.uniforms.uTexel.value.set(1 / hdr.width, 1 / hdr.height);
    for (let i = 0; i < 5; i++) {
      if (!photos[i]) photos[i] = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
      else photos[i].setSize(W, H);
      STAGES[i]();
      applyLighting(i);
      renderer.setRenderTarget(hdr);
      renderer.render(street, shotCam);
      copyMat.uniforms.uTex.value = hdr.texture;
      copyMat.uniforms.uExposure.value = exposures[i];
      renderer.setRenderTarget(photos[i]);
      renderer.render(copyScene, orthoCam);
    }
    renderer.setRenderTarget(null);
    hdr.dispose();
    displayMat.uniforms.uA.value = photos[0].texture;
    displayMat.uniforms.uB.value = photos[1].texture;
  }

  // =============== display: crossfade shader
  const displayMat = new THREE.ShaderMaterial({
    uniforms: {
      uA: { value: null },
      uB: { value: null },
      uMix: { value: 0 },
      uTime: { value: 0 },
      uZoom: { value: 1 },
      uFlicker: { value: 0 },
      uJA: { value: new THREE.Vector2() },
      uJB: { value: new THREE.Vector2() },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uA, uB;
      uniform float uMix, uTime, uZoom, uFlicker;
      uniform vec2 uJA, uJB;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 uv = (vUv - 0.5) / uZoom + 0.5;
        vec3 a = texture2D(uA, uv + uJA).rgb;
        vec3 b = texture2D(uB, uv + uJB).rgb;
        vec3 col = mix(a, b, uMix);
        col *= 1.0 + uFlicker;
        float vig = smoothstep(0.9, 0.3, length((vUv - 0.5) * vec2(1.0, 0.85)));
        col *= mix(0.7, 1.0, vig);
        float g = hash(floor(gl_FragCoord.xy) + fract(floor(uTime * 24.0) * 0.137) * 91.7) - 0.5;
        col += g * 0.05;
        gl_FragColor = vec4(col, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const displayQuad = new THREE.Mesh(quadGeo, displayMat);
  displayQuad.frustumCulled = false;
  const displayScene = new THREE.Scene();
  displayScene.add(displayQuad);

  // =============== DOM
  const stage = document.querySelector('#services [data-stage]');
  const ui = {
    root: stage.querySelector('[data-tl-ui]'),
    day: stage.querySelector('[data-day]'),
    phaseNo: stage.querySelector('[data-phase-no]'),
    phaseName: stage.querySelector('[data-phase-name]'),
    phaseDesc: stage.querySelector('[data-phase-desc]'),
    stamp: stage.querySelector('[data-tl-stamp]'),
    fill: stage.querySelector('[data-tl-fill]'),
    ticks: [...stage.querySelectorAll('[data-tl-tick]')],
    blackout: stage.querySelector('[data-blackout]'),
    phase: stage.querySelector('[data-tl-phase]'),
  };
  let lastPhase = -1;
  let sp = 0;
  const jitter = [0, 1, 2, 3, 4].map((i) => {
    const r = mulberry32(100 + i);
    return new THREE.Vector2((r() - 0.5) * 0.004, (r() - 0.5) * 0.004);
  });

  function update(p, t, dt) {
    sp = damp(sp, p, 10, dt);
    const pp = range(sp, 0.06, 0.94);
    const f = pp * 4;
    const i = Math.min(3, Math.floor(f));
    const local = f - i;
    const mix = THREE.MathUtils.smoothstep(local, 0.15, 0.85);
    if (photos[i]) {
      displayMat.uniforms.uA.value = photos[i].texture;
      displayMat.uniforms.uB.value = photos[i + 1].texture;
    }
    displayMat.uniforms.uMix.value = mix;
    displayMat.uniforms.uJA.value.copy(jitter[i]);
    displayMat.uniforms.uJB.value.copy(jitter[i + 1]);
    displayMat.uniforms.uFlicker.value = Math.sin(mix * Math.PI) * 0.06 * Math.sin(t * 40.0);
    displayMat.uniforms.uTime.value = t;
    // "exit the container" push-in
    displayMat.uniforms.uZoom.value = 1 + (1 - easeOut(range(p, 0, 0.12))) * 0.18;

    const day = Math.round(1 + pp * 639);
    setText(ui.day, String(day).padStart(3, '0'));
    const phase = Math.min(4, Math.round(f));
    if (phase !== lastPhase) {
      lastPhase = phase;
      const P = PHASES[phase];
      setText(ui.phaseNo, String(phase + 1).padStart(2, '0'));
      setText(ui.phaseName, P.name);
      setText(ui.phaseDesc, P.desc);
      setText(ui.stamp, `CAM 02 · 5TH & ROWAN · ${P.stamp}`);
      ui.ticks.forEach((el, k) => el.classList.toggle('is-on', k <= phase));
      ui.phase.classList.remove('is-swap');
      void ui.phase.offsetWidth;
      ui.phase.classList.add('is-swap');
    }
    setStyle(ui.fill, 'transform', `scaleX(${pp.toFixed(4)})`);
    setStyle(ui.blackout, 'opacity', (1 - easeOut(range(p, 0, 0.07))).toFixed(3));
  }

  let size = { w: 1, h: 1 };
  let pendingBake = null;
  function resize(w, h) {
    size = { w, h };
    clearTimeout(pendingBake);
    // first bake is immediate (the screen is black at that moment); later resizes are debounced
    if (!photos.length) bake(app.renderer, w, h);
    else pendingBake = setTimeout(() => bake(app.renderer, size.w, size.h), 250);
  }

  return {
    scene: displayScene,
    camera: orthoCam,
    update,
    resize,
    render: (r) => {
      if (photos.length) r.render(displayScene, orthoCam);
    },
    /** bake ahead of time during idle, so arriving at the chapter never stalls */
    prewarm: (r) => {
      r.compile(street, shotCam);
      const stageEl = document.querySelector('#services [data-stage]');
      bake(r, stageEl.clientWidth, stageEl.clientHeight);
    },
    onEnter: () => ui.root.classList.add('is-active'),
    onExit: () => ui.root.classList.remove('is-active'),
  };
}

// ---------------------------------------------------------------- helpers

function createExcavator(mats, [x, y, z], rotY) {
  const g = new THREE.Group();
  const add = (geo, mat, px, py, pz, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(3.2, 0.7, 0.7), mats.darkSteel, 0, 0.35, 1.0);
  add(new THREE.BoxGeometry(3.2, 0.7, 0.7), mats.darkSteel, 0, 0.35, -1.0);
  const upper = new THREE.Group();
  upper.position.y = 0.8;
  g.add(upper);
  add(new THREE.BoxGeometry(2.6, 1.0, 2.2), mats.yellow, -0.2, 0.5, 0, upper);
  add(new THREE.BoxGeometry(1.0, 1.1, 0.9), mats.yellowClean, 0.6, 1.4, 0.55, upper);
  add(new THREE.BoxGeometry(0.06, 0.8, 0.8), mats.glassDark, 1.12, 1.45, 0.55, upper);
  const boom = add(new THREE.BoxGeometry(3.0, 0.35, 0.35), mats.yellow, 1.9, 1.6, -0.3, upper);
  boom.rotation.z = 0.55;
  const stick = add(new THREE.BoxGeometry(2.0, 0.28, 0.28), mats.yellow, 3.6, 1.5, -0.3, upper);
  stick.rotation.z = -1.0;
  add(new THREE.BoxGeometry(0.7, 0.6, 0.8), mats.darkSteel, 4.1, 0.55, -0.3, upper);
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  return g;
}

function createCars(mats) {
  const group = new THREE.Group();
  const palette = ['#c9ccd1', '#1d1f24', '#8b1e22', '#2f4d73', '#e8e6e1', '#6d6f72', '#b98b2f'];
  const bodyGeo = new THREE.BoxGeometry(4.2, 0.7, 1.8);
  bodyGeo.translate(0, 0.65, 0);
  const cabGeo = new THREE.BoxGeometry(2.3, 0.6, 1.6);
  cabGeo.translate(-0.2, 1.3, 0);
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.25, 14);
  wheelGeo.rotateX(Math.PI / 2);
  const slots = [-30, -22, -13, 13, 21, 30, -6, 5].map((x, i) => ({ x, z: i < 6 ? 11.2 : 18.8 }));
  const cars = slots.map((s) => {
    const car = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: '#888', roughness: 0.3, metalness: 0.6 });
    const body = new THREE.Mesh(bodyGeo, mat);
    const cab = new THREE.Mesh(cabGeo, mats.glassDark);
    body.castShadow = cab.castShadow = true;
    car.add(body, cab);
    [[-1.4, 0.8], [1.4, 0.8], [-1.4, -0.8], [1.4, -0.8]].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wheelGeo, mats.rubber);
      w.position.set(wx, 0.34, wz);
      car.add(w);
    });
    car.position.set(s.x, 0, s.z);
    group.add(car);
    return { car, mat };
  });
  function shuffle(seed) {
    const r = mulberry32(seed * 31 + 7);
    cars.forEach(({ car, mat }) => {
      car.visible = r() < 0.6;
      mat.color.set(palette[Math.floor(r() * palette.length)]);
      car.rotation.y = r() < 0.5 ? 0 : Math.PI;
    });
  }
  return { group, shuffle };
}
