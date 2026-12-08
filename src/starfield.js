/**
 * Background sky: a magnitude-distributed star field with spectral-class colours,
 * plus a faint Milky Way band rendered on the inside of a large cylinder.
 * Both sit far beyond the Kuiper Belt in both scale modes.
 */
import * as THREE from 'three';
import { mulberry32, fbm, clamp, makeNoise } from './noise.js';
import { makeStarMaterial } from './shaders.js';

export const SKY_RADIUS = 90000;

export function createStarfield(scene) {
  const count = 14000;
  const rng = mulberry32(20260315);

  // Stellar classes O B A F G K M, weighted by real abundance
  const palette = [
    [0.62, 0.76, 1.00], [0.76, 0.86, 1.00], [0.94, 0.96, 1.00],
    [1.00, 0.97, 0.86], [1.00, 0.89, 0.68], [1.00, 0.74, 0.52], [1.00, 0.58, 0.42]
  ];
  const weights = [0.02, 0.05, 0.10, 0.18, 0.22, 0.23, 0.20];

  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // 60% uniform over the sphere, 40% concentrated toward the galactic plane
    const inBand = rng() < 0.42;
    const theta = rng() * Math.PI * 2;
    let phi;
    if (inBand) {
      const g = (rng() + rng() + rng() - 1.5) / 1.5;       // ~gaussian
      phi = Math.PI / 2 + g * 0.30;
    } else {
      phi = Math.acos(2 * rng() - 1);
    }
    const r = SKY_RADIUS * (0.85 + rng() * 0.3);
    // the band lies in a plane tilted ~60° to the ecliptic
    const v = new THREE.Vector3(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta)
    );
    v.applyAxisAngle(new THREE.Vector3(1, 0, 0), 1.05);
    pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;

    let pick = rng(), idx = 0, acc = 0;
    for (let j = 0; j < weights.length; j++) { acc += weights[j]; if (pick < acc) { idx = j; break; } }
    const base = palette[idx];
    // power-law brightness: a few bright stars, very many faint ones
    const mag = Math.pow(rng(), 5.5);
    const bright = 0.28 + 0.95 * mag;
    col[i * 3] = base[0] * bright;
    col[i * 3 + 1] = base[1] * bright;
    col[i * 3 + 2] = base[2] * bright;
    size[i] = 1.15 + 3.4 * mag;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));

  const stars = new THREE.Points(geo, makeStarMaterial());
  stars.frustumCulled = false;
  stars.renderOrder = -10;
  scene.add(stars);

  // ── Milky Way ───────────────────────────────────────────────────────────
  const mwGeo = new THREE.CylinderGeometry(SKY_RADIUS * 0.9, SKY_RADIUS * 0.9, SKY_RADIUS * 0.5, 128, 1, true);
  const w = 512, h = 256;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const cx = cv.getContext('2d');
  const img = cx.createImageData(w, h);
  const noise = makeNoise(777);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    const lat = (0.5 - v) * Math.PI;
    const cl = Math.cos(lat), sy = Math.sin(lat);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const lon = u * Math.PI * 2;
      const px = cl * Math.cos(lon), pz = cl * Math.sin(lon);
      const band = Math.exp(-(Math.pow(sy * 5.2, 2)));
      const bulge = Math.exp(-(Math.pow(sy * 3.0, 2)) - Math.pow((u - 0.5) * 4.5, 2)) * 1.5;
      const glow = fbm(noise, px * 5, sy * 9, pz * 5, 5) * 0.5 + 0.5;
      const dust = fbm(noise, px * 11 + 3, sy * 20, pz * 11, 4) * 0.5 + 0.5;
      const lanes = smooth(0.55, 0.8, dust) * band * 0.75;          // dark dust lanes
      let a = (band * (0.10 + 0.16 * glow) + bulge * 0.10) * (1 - lanes);
      // Kept dim and close to neutral. The real Milky Way is a faint, slightly
      // warm band; pushing the blue channel makes it read as a rendering
      // artefact rather than as sky, especially in planet close-ups.
      a = clamp(a * 0.50, 0, 0.11);
      const o = (y * w + x) * 4;
      img.data[o] = 168 + 52 * glow;
      img.data[o + 1] = 170 + 50 * glow;
      img.data[o + 2] = 186 + 46 * glow;
      img.data[o + 3] = a * 255;
    }
  }
  cx.putImageData(img, 0, 0);
  const mwTex = new THREE.CanvasTexture(cv);
  mwTex.colorSpace = THREE.SRGBColorSpace;
  mwTex.wrapS = THREE.RepeatWrapping;

  const mw = new THREE.Mesh(mwGeo, new THREE.MeshBasicMaterial({
    map: mwTex, transparent: true, side: THREE.BackSide,
    depthWrite: false, blending: THREE.AdditiveBlending, fog: false
  }));
  mw.rotation.x = 1.05;
  mw.renderOrder = -12;
  mw.frustumCulled = false;
  scene.add(mw);

  return {
    stars, mw,
    setPixelRatio(px) { stars.material.uniforms.uPx.value = px; }
  };
}

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
