import * as THREE from 'three';
import { dotSprite } from './textures.js';
import { mulberry32 } from './utils.js';

/**
 * Gradient sky dome with a sun glow. A GLSL shader, so it costs about nothing
 * and every scene and photo gets its own time of day just by changing uniforms.
 */
export function createSky({ top = '#0a0d16', mid = '#2a3048', horizon = '#ff8f5a', ground = '#151518', sunDir = [-0.6, 0.12, -0.8], sunColor = '#ffb27a', sunStrength = 0.6 } = {}) {
  const uniforms = {
    uTop: { value: new THREE.Color(top) },
    uMid: { value: new THREE.Color(mid) },
    uHorizon: { value: new THREE.Color(horizon) },
    uGround: { value: new THREE.Color(ground) },
    uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
    uSunColor: { value: new THREE.Color(sunColor) },
    uSunStrength: { value: sunStrength },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
        vec4 p = projectionMatrix * viewMatrix * vec4((modelMatrix * vec4(position, 1.0)).xyz, 1.0);
        gl_Position = p.xyww; // pin to the far plane
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uHorizon, uGround, uSunColor, uSunDir;
      uniform float uSunStrength;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
        col = mix(col, uTop, smoothstep(0.18, 0.75, h));
        col = mix(col, uGround, smoothstep(0.0, -0.08, h));
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(s, 6.0) * 0.35 + pow(s, 64.0) * 1.2) * uSunStrength;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  // follow the camera so the dome never clips
  mesh.onBeforeRender = (r, s, camera) => {
    mesh.position.copy(camera.position);
    mesh.updateMatrixWorld();
  };
  return { mesh, uniforms };
}

/** Drifting dust motes: one draw call, additive, lit by nothing */
export function createDust({ count = 400, box = [30, 12, 20], center = [0, 4, 0], color = '#ffd8a8', size = 0.08, opacity = 0.55, seed = 1 } = {}) {
  const rnd = mulberry32(seed);
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = center[0] + (rnd() - 0.5) * box[0];
    pos[i * 3 + 1] = center[1] + (rnd() - 0.5) * box[1];
    pos[i * 3 + 2] = center[2] + (rnd() - 0.5) * box[2];
    phase[i] = rnd() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: size * 300 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uMap: { value: dotSprite() },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime, uSize;
      attribute float aPhase;
      varying float vA;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.15 + aPhase) * 0.6;
        p.y += sin(uTime * 0.21 + aPhase * 1.7) * 0.4;
        p.z += cos(uTime * 0.12 + aPhase) * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize / -mv.z;
        vA = 0.5 + 0.5 * sin(uTime * 0.8 + aPhase * 3.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vA;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        gl_FragColor = vec4(uColor, a * uOpacity * vA);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return {
    points,
    material: mat,
    update: (t) => (mat.uniforms.uTime.value = t),
    /** keep point size in world units: pixels per unit at distance 1 */
    resize: (heightPx, fovDeg) => {
      mat.uniforms.uSize.value = (size * heightPx) / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
    },
  };
}

/** Configure a directional light's shadow frustum */
export function setupShadow(light, { size = 2048, extent = 20, near = 1, far = 120, bias = -0.0004, normalBias = 0.03, radius = 3 } = {}) {
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  const c = light.shadow.camera;
  c.left = -extent;
  c.right = extent;
  c.top = extent;
  c.bottom = -extent;
  c.near = near;
  c.far = far;
  c.updateProjectionMatrix();
  light.shadow.bias = bias;
  light.shadow.normalBias = normalBias;
  light.shadow.radius = radius;
}
