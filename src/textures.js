/**
 * Procedural texture generation.
 *
 * Textures are painted on a 2D canvas, one equirectangular row at a time, and
 * the loop yields to the browser every ~40 ms so the loading bar keeps moving
 * instead of the tab freezing.
 */
import * as THREE from 'three';
import { makeNoise, fbm, clamp } from './noise.js';

const nextFrame = () => new Promise(r => setTimeout(r, 0));

/**
 * Paint an equirectangular texture.
 * `fn(noise, x, y, z, u, v)` returns [r, g, b, a?] in 0-255.
 * Row 0 of the canvas is the north pole, which is what three.js expects from a
 * CanvasTexture (flipY = true) on a SphereGeometry.
 */
export async function makeTexture(size, fn, opts = {}) {
  const { color = true, noise = null, seed = null, onRow = null } = opts;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const n = noise || makeNoise(seed ?? ((Math.random() * 1e6) | 0));

  let last = performance.now();
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const lat = (0.5 - v) * Math.PI;              // row 0 → +90° (north)
    const cosLat = Math.cos(lat), py = Math.sin(lat);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const lon = (u * 2 - 1) * Math.PI;
      const px = cosLat * Math.cos(lon), pz = cosLat * Math.sin(lon);
      const rgb = fn(n, px, py, pz, u, v);
      const o = (y * size + x) * 4;
      d[o] = clamp(rgb[0], 0, 255);
      d[o + 1] = clamp(rgb[1], 0, 255);
      d[o + 2] = clamp(rgb[2], 0, 255);
      d[o + 3] = rgb.length > 3 ? clamp(rgb[3], 0, 255) : 255;
    }
    if (performance.now() - last > 40) {
      if (onRow) onRow((y + 1) / size);
      await nextFrame();
      last = performance.now();
    }
  }
  ctx.putImageData(img, 0, 0);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/**
 * Radial ring texture. U runs from the ring's inner edge (0) to its outer
 * edge (1); alpha carries the optical depth, colour the particle tint.
 */
export function makeRingTexture(def, size = 1024) {
  const c = document.createElement('canvas');
  c.width = size; c.height = 4;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, 4);
  const d = img.data;
  const noise = makeNoise(4242);
  const span = def.outerKm - def.innerKm;
  const soft = span * 0.004;

  for (let x = 0; x < size; x++) {
    const km = def.innerKm + ((x + 0.5) / size) * span;
    let a = 0, col = [140, 140, 140];
    for (let i = 0; i < def.bands.length; i++) {
      const b = def.bands[i];
      if (km >= b[0] && km <= b[1]) {
        a = b[2]; col = b[3];
        a *= clamp(Math.min(km - b[0], b[1] - km) / soft, 0, 1);
        break;
      }
    }
    // fine ringlet structure at two scales
    const f1 = fbm(noise, km * 0.0045, 0, 0, 5);
    const f2 = fbm(noise, km * 0.021, 3, 0, 3);
    a *= 1 + f1 * 0.30 + f2 * 0.13;
    const shade = 1 + f1 * 0.10;
    for (let y = 0; y < 4; y++) {
      const o = (y * size + x) * 4;
      d[o] = clamp(col[0] * shade, 0, 255);
      d[o + 1] = clamp(col[1] * shade, 0, 255);
      d[o + 2] = clamp(col[2] * shade, 0, 255);
      d[o + 3] = clamp(a * 255, 0, 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}

/** Soft radial glow used for the solar corona. */
export function makeGlowTexture(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const h = size / 2;
  const gr = g.createRadialGradient(h, h, h * 0.03, h, h, h);
  gr.addColorStop(0.00, 'rgba(255, 226, 160, 0.95)');
  gr.addColorStop(0.10, 'rgba(255, 186, 96, 0.62)');
  gr.addColorStop(0.26, 'rgba(255, 132, 48, 0.26)');
  gr.addColorStop(0.52, 'rgba(255, 92, 28, 0.09)');
  gr.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
