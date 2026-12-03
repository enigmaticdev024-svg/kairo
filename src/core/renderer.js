import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * One WebGLRenderer for the whole site. Every scene draws into the same canvas
 * through scissor viewports (see director.js), so there is a single GL context and no context loss on iOS.
 */
export function createRenderer(canvas) {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  const isSmall = Math.min(window.innerWidth, window.innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isTouch,
    powerPreference: 'high-performance',
    stencil: false,
  });
  const dpr = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 1.75);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x0b0c0e, 1);
  renderer.setScissorTest(true);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  return {
    renderer,
    envMap,
    isTouch,
    isSmall,
    dpr,
    shadowSize: isTouch ? 1024 : 2048,
  };
}
