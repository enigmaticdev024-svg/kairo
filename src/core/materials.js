import * as THREE from 'three';
import { grimeTexture, treadTexture, dirtTexture, hazardTexture } from './textures.js';

/*
 * One shared PBR palette, so every scene stays in the same art direction
 * and the GPU compiles each shader permutation only once.
 */
let shared = null;

export function getMaterials() {
  if (shared) return shared;
  const grime = grimeTexture([2, 2]);
  const grimeFine = grimeTexture([1, 1]);

  shared = {
    yellow: new THREE.MeshStandardMaterial({ color: '#f2b100', roughness: 0.42, metalness: 0.2, map: grimeFine }),
    yellowClean: new THREE.MeshStandardMaterial({ color: '#f5b700', roughness: 0.35, metalness: 0.15 }),
    steel: new THREE.MeshStandardMaterial({ color: '#8b9097', roughness: 0.42, metalness: 0.85, map: grimeFine }),
    darkSteel: new THREE.MeshStandardMaterial({ color: '#2b2e33', roughness: 0.55, metalness: 0.7 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#dfe3e8', roughness: 0.12, metalness: 1 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.92, metalness: 0 }),
    tread: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0, map: treadTexture() }),
    concrete: new THREE.MeshStandardMaterial({ color: '#9b978f', roughness: 0.92, metalness: 0, map: grime }),
    concreteLight: new THREE.MeshStandardMaterial({ color: '#d8d3c9', roughness: 0.78, metalness: 0, map: grime }),
    charcoal: new THREE.MeshStandardMaterial({ color: '#33363b', roughness: 0.6, metalness: 0.35, map: grimeFine }),
    glassDark: new THREE.MeshStandardMaterial({ color: '#3a4652', roughness: 0.06, metalness: 1 }),
    dirt: new THREE.MeshStandardMaterial({ color: '#8a7864', roughness: 1, metalness: 0, map: dirtTexture([3, 3]) }),
    gravel: new THREE.MeshStandardMaterial({ color: '#8c8072', roughness: 1, metalness: 0, map: dirtTexture([2, 2]) }),
    hazard: new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1, map: hazardTexture(1) }),
    wood: new THREE.MeshStandardMaterial({ color: '#a77b4f', roughness: 0.85, metalness: 0, map: grimeFine }),
    headlight: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff2d6', emissiveIntensity: 3 }),
    taillight: new THREE.MeshStandardMaterial({ color: '#400', emissive: '#ff2a1a', emissiveIntensity: 2.5 }),
    amber: new THREE.MeshStandardMaterial({ color: '#552a00', emissive: '#ff9a00', emissiveIntensity: 3 }),
    beacon: new THREE.MeshStandardMaterial({ color: '#400', emissive: '#ff2200', emissiveIntensity: 4 }),
    foliage: new THREE.MeshStandardMaterial({ color: '#3f5a2e', roughness: 0.95, metalness: 0, map: grimeFine }),
  };
  return shared;
}
