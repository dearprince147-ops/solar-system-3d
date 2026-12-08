/**
 * Asteroid belt and Kuiper Belt.
 *
 * Each particle follows a circular Keplerian orbit; the orbital angle is
 * advanced on the CPU in double precision (so it stays exact over centuries of
 * simulated time) and uploaded as one small float buffer per frame. The
 * radius is blended between the two scale modes inside the vertex shader.
 */
import * as THREE from 'three';
import { mulberry32 } from './noise.js';
import { BELTS } from './data.js';
import { orbitExplore, orbitTrue } from './scale.js';
import { makeBeltMaterial } from './shaders.js';

const TAU = Math.PI * 2;

export function createBelt(scene, key) {
  const def = BELTS[key];
  const count = def.count;
  const rng = mulberry32(def.seed);

  const theta = new Float32Array(count);
  const orbit = new Float32Array(count * 4);
  const look = new Float32Array(count * 2);
  const meanMotion = new Float64Array(count);
  const maxIncl = key === 'kuiper' ? 0.30 : 0.16;

  for (let i = 0; i < count; i++) {
    // denser toward the middle of the belt
    const t = (rng() + rng()) / 2;
    const rAU = def.rMinAU + t * (def.rMaxAU - def.rMinAU);
    const incl = (rng() - 0.5) * 2 * maxIncl;

    orbit[i * 4] = orbitExplore(rAU);
    orbit[i * 4 + 1] = orbitTrue(rAU);
    orbit[i * 4 + 2] = Math.tan(incl);
    orbit[i * 4 + 3] = rng() * TAU;          // longitude of ascending node

    theta[i] = rng() * TAU;
    look[i * 2] = 0.7 + Math.pow(rng(), 3) * 2.6;      // size
    look[i * 2 + 1] = 0.22 + Math.pow(rng(), 2) * 0.6; // brightness

    // Kepler: n ∝ a^(-3/2), with Earth's mean motion = 2π/365.25 rad/day
    meanMotion[i] = (TAU / 365.25) / Math.pow(rAU, 1.5);
  }

  const geo = new THREE.BufferGeometry();
  const thetaAttr = new THREE.BufferAttribute(theta, 1);
  thetaAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aTheta', thetaAttr);
  geo.setAttribute('aOrbit', new THREE.BufferAttribute(orbit, 4));
  geo.setAttribute('aLook', new THREE.BufferAttribute(look, 2));
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);

  const mat = makeBeltMaterial(def.color);
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = -4;
  scene.add(points);

  return {
    points, mat, count,
    update(simDays) {
      if (simDays === 0) return;
      for (let i = 0; i < count; i++) {
        let a = theta[i] + meanMotion[i] * simDays;
        a %= TAU;
        if (a < 0) a += TAU;
        theta[i] = a;
      }
      thetaAttr.needsUpdate = true;
    },
    setMix(mix, px, refDist) {
      mat.uniforms.uMix.value = mix;
      mat.uniforms.uPx.value = px;
      mat.uniforms.uRefDist.value = refDist;
    }
  };
}
