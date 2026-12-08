/**
 * Halley's Comet — a real Keplerian orbit (a = 17.83 AU, e = 0.967) with a
 * nucleus, a coma and two tails: a straight blue ion tail pushed directly away
 * from the Sun, and a curved yellowish dust tail that lags behind the orbit.
 * Tail length and brightness scale with heliocentric distance, so the comet is
 * nearly bare at aphelion and blazes near perihelion.
 */
import * as THREE from 'three';
import { HALLEY, DEG } from './data.js';
import { mulberry32 } from './noise.js';
import { framePosition } from './orbits.js';
import { orbitExplore, orbitTrue, mixVal } from './scale.js';
import { makeTailMaterial } from './shaders.js';
import { ECL } from './bodies.js';

const TAU = Math.PI * 2;

export function createComet(scene, labels) {
  const group = new THREE.Group();
  scene.add(group);

  const nucleus = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0x6a645c, roughness: 0.95, metalness: 0 })
  );
  group.add(nucleus);

  // coma: soft additive sprite
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0.0, 'rgba(210, 240, 255, 0.85)');
  gr.addColorStop(0.35, 'rgba(150, 210, 255, 0.32)');
  gr.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const coma = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending,
    depthWrite: false, transparent: true
  }));
  group.add(coma);

  // tails
  const N = 900;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const seed = [];
  const rng = mulberry32(76);
  for (let i = 0; i < N; i++) {
    const isIon = i < N * 0.42;
    const dist = Math.pow(rng(), 1.5);
    const spread = isIon ? 0.06 : 0.22;
    seed.push({ isIon, dist, p1: (rng() - 0.5) * spread, p2: (rng() - 0.5) * spread, s: 0.6 + rng() * 1.4 });
    if (isIon) { col[i * 3] = 0.30; col[i * 3 + 1] = 0.66; col[i * 3 + 2] = 1.00; }
    else { col[i * 3] = 1.00; col[i * 3 + 1] = 0.90; col[i * 3 + 2] = 0.70; }
    size[i] = seed[i].s;
  }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const tails = new THREE.Points(geo, makeTailMaterial());
  tails.frustumCulled = false;
  tails.renderOrder = 3;
  scene.add(tails);

  // orbit line
  const orbitMat = new THREE.LineBasicMaterial({ color: 0x55aadd, transparent: true, opacity: 0.26, depthWrite: false });
  const orbit = new THREE.Line(new THREE.BufferGeometry(), orbitMat);
  orbit.frustumCulled = false;
  orbit.renderOrder = -1;
  scene.add(orbit);

  const label = document.createElement('div');
  label.textContent = "HALLEY'S COMET";
  label.className = 'probe';
  labels.appendChild(label);

  const el = {
    a: HALLEY.a, e: HALLEY.e, inc: HALLEY.inc * DEG, node: HALLEY.node * DEG, peri: HALLEY.peri * DEG
  };
  const aExplore = orbitExplore(el.a), aTrue = orbitTrue(el.a);
  const state = { a: aExplore, mix: 0 };

  // authored once in AU, then scaled — so morphing scale modes is free
  const sample = (M, out) => framePosition(HALLEY.a, el.e, el.inc, el.node, el.peri, M, ECL.e1, ECL.e2, ECL.n, out);

  (function buildOrbit() {
    const pts = new Float32Array(1025 * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i <= 1024; i++) {
      sample((i / 1024) * TAU, v);
      pts[i * 3] = v.x; pts[i * 3 + 1] = v.y; pts[i * 3 + 2] = v.z;
    }
    orbit.geometry.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  })();

  const _p = new THREE.Vector3(), _away = new THREE.Vector3();
  const _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  const worldPos = new THREE.Vector3();

  return {
    group, orbit, label, worldPos,
    get radius() { return state.a; },
    setMix(mix) {
      state.mix = mix;
      state.a = mixVal(aExplore, aTrue, mix);
      orbit.scale.setScalar(state.a / HALLEY.a);
    },
    setPixelRatio(px) { tails.material.uniforms.uPx.value = px; },
    /** @param jd Julian Date */
    update(jd) {
      // mean anomaly from the 1986 perihelion
      const M = ((jd - HALLEY.perihelionJD) / HALLEY.periodDays) * TAU;
      sample(M, _p);                                   // in AU
      const rAU = Math.max(0.05, _p.length());
      _p.multiplyScalar(state.a / HALLEY.a);           // AU → scene units
      worldPos.copy(_p);
      group.position.copy(_p);

      const activity = THREE.MathUtils.clamp(2.4 / Math.pow(rAU, 1.15), 0.03, 1.6);
      const nucR = Math.max(0.02, mixVal(0.16, 0.0004, state.mix));
      nucleus.scale.set(nucR * 1.5, nucR * 0.9, nucR, 1);
      nucleus.rotation.y += 0.01;
      coma.scale.setScalar(nucR * (5 + 40 * activity));
      coma.material.opacity = THREE.MathUtils.clamp(0.25 + activity * 0.75, 0.2, 1);

      _away.copy(_p).normalize();
      _s1.crossVectors(_away, _up);
      if (_s1.lengthSq() < 1e-8) _s1.set(1, 0, 0);
      _s1.normalize();
      _s2.crossVectors(_away, _s1).normalize();

      const tailLen = mixVal(1, 0.012, state.mix) * (4 + 96 * activity);
      for (let i = 0; i < N; i++) {
        const s = seed[i];
        const d = s.dist * tailLen;
        // the dust tail lags behind the orbital motion, curving away from the ion tail
        const curve = s.isIon ? 0 : d * d * 0.35 / Math.max(tailLen, 1e-6);
        const w = d * 0.6 + nucR;
        pos[i * 3] = _p.x + _away.x * d + _s1.x * s.p1 * w + _s2.x * (s.p2 * w + curve);
        pos[i * 3 + 1] = _p.y + _away.y * d + _s1.y * s.p1 * w + _s2.y * (s.p2 * w + curve);
        pos[i * 3 + 2] = _p.z + _away.z * d + _s1.z * s.p1 * w + _s2.z * (s.p2 * w + curve);
      }
      posAttr.needsUpdate = true;
      tails.material.opacity = 1;
    }
  };
}
