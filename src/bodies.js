/**
 * Body construction.
 *
 * Scene graph per body:
 *
 *   group            positioned at the body's centre (heliocentric for planets,
 *                    planetocentric for moons — a moon's group is a child of its
 *                    parent's group, so it follows the planet automatically)
 *     └ tilt         pole orientation + current radius (and oblateness)
 *         ├ mesh     sphere, spins about local +Y
 *         │   └ clouds
 *         ├ atmo     halo shell
 *         └ ring     ring disc in the local XZ plane
 *   orbit            orbit line (child of the scene, or of the parent's group)
 */
import * as THREE from 'three';
import { DEG, RINGS } from './data.js';
import { makeNoise } from './noise.js';
import { painters, texSizeFor } from './painters.js';
import { makeTexture, makeRingTexture } from './textures.js';
import { makeAtmosphereMaterial, makeRingMaterial, injectLighting } from './shaders.js';
import { framePosition, planeBasis, orbitPoints } from './orbits.js';
import { bodyExplore, bodyTrue, orbitExplore, orbitTrue, moonExplore, moonTrue, mixVal } from './scale.js';

const TAU = Math.PI * 2;

// Ecliptic frame expressed in three.js coordinates.
export const ECL = {
  e1: new THREE.Vector3(1, 0, 0),
  e2: new THREE.Vector3(0, 0, -1),
  n: new THREE.Vector3(0, 1, 0)
};

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Ring disc in the XZ plane; u runs 0 (inner) → 1 (outer). */
function ringGeometry(inner, outer, segs = 384) {
  const pos = new Float32Array((segs + 1) * 6);
  const uv = new Float32Array((segs + 1) * 4);
  const idx = new Uint32Array(segs * 6);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * TAU;
    const c = Math.cos(a), s = Math.sin(a);
    pos.set([c * inner, 0, s * inner, c * outer, 0, s * outer], i * 6);
    uv.set([0, 0.5, 1, 0.5], i * 4);
    if (i < segs) {
      const k = i * 2, j = i * 6;
      idx.set([k, k + 1, k + 2, k + 1, k + 3, k + 2], j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** Osculating elements of a planet at T Julian centuries past J2000. */
export function planetElements(el, T) {
  const peri = el[8] + el[9] * T, node = el[10] + el[11] * T;
  return {
    a: el[0] + el[1] * T,
    e: el[2] + el[3] * T,
    I: (el[4] + el[5] * T) * DEG,
    w: (peri - node) * DEG,
    node: node * DEG
  };
}

/**
 * @param def      entry from PLANETS or MOONS (already normalised by main.js)
 * @param ctx      { scene, parent, labels, small, onProgress, T }
 */
export async function createBody(def, ctx) {
  const { parent = null, labels, small = false, onProgress = null, T = 0 } = ctx;
  const isMoon = !!parent;
  const seed = hashSeed(def.id);
  const p = painters[def.tex];

  // ── sizes ───────────────────────────────────────────────────────────────
  const eqKm = def.eqKm || def.radiusKm;
  const rExplore = bodyExplore(eqKm);
  const rTrue = bodyTrue(eqKm);

  let aExplore = 0, aTrue = 0, ringOuterRatio = 0;
  if (isMoon) {
    const ratio = def.a / eqKm;
    ringOuterRatio = parent.ringDef ? parent.ringDef.outerKm / parent.eqKm : 0;
    aExplore = moonExplore(parent.rExplore, ratio, ringOuterRatio);
    aTrue = moonTrue(def.a);
  } else if (def.el) {
    aExplore = orbitExplore(def.el[0]);
    aTrue = orbitTrue(def.el[0]);
  }

  // ── scene graph ─────────────────────────────────────────────────────────
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  group.add(tilt);

  const pole = def.pole ? def.pole.clone() : new THREE.Vector3(0, 1, 0);
  tilt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pole);

  const r0 = rExplore;
  const segs = r0 > 2 ? 96 : r0 > 0.6 ? 64 : 40;
  const geo = new THREE.SphereGeometry(1, segs, segs);

  // ── textures ────────────────────────────────────────────────────────────
  const texSize = texSizeFor(def.id, def.radiusKm, small);
  const noise = makeNoise(seed);
  const map = await makeTexture(texSize, p.color, { color: true, noise, seed });
  if (onProgress) onProgress(0.5);

  const mat = new THREE.MeshStandardMaterial({ map, roughness: def.roughness ?? 0.92, metalness: 0 });

  if (p.bump) {
    mat.bumpMap = await makeTexture(Math.min(texSize, 512), p.bump, { color: false, noise, seed });
    mat.bumpScale = def.bump ?? 1.2;
  }
  if (p.rough) {
    mat.roughnessMap = await makeTexture(Math.min(texSize, 512), p.rough, { color: false, noise, seed });
    mat.roughness = 1.0;
  }

  let nightTex = null;
  if (def.night && p.night) {
    nightTex = await makeTexture(Math.min(texSize, 512), p.night, { color: true, noise, seed });
  }
  if (onProgress) onProgress(0.7);

  const mesh = new THREE.Mesh(geo, mat);
  tilt.add(mesh);

  // ── clouds ──────────────────────────────────────────────────────────────
  let clouds = null;
  if (def.clouds && p.clouds) {
    const cTex = await makeTexture(Math.min(texSize, 512), p.clouds, { color: true, noise, seed });
    const cMat = new THREE.MeshStandardMaterial({
      map: cTex, transparent: true, depthWrite: false, roughness: 1.0, metalness: 0
    });
    clouds = new THREE.Mesh(new THREE.SphereGeometry(1.012, 64, 64), cMat);
    clouds.renderOrder = 1;
    mesh.add(clouds);
    injectLighting(cMat, { occluders: [], atmo: null });
  }

  // ── rings ───────────────────────────────────────────────────────────────
  let ring = null, ringDef = null, ringTex = null;
  if (def.ring) {
    ringDef = RINGS[def.ring];
    ringTex = makeRingTexture(ringDef, 1024);
    const inR = ringDef.innerKm / eqKm, outR = ringDef.outerKm / eqKm;
    ring = new THREE.Mesh(ringGeometry(inR, outR), makeRingMaterial(ringTex, def.ringOpacity ?? 1));
    ring.renderOrder = 2;
    ring.frustumCulled = false;
    tilt.add(ring);
  }

  // ── atmosphere ──────────────────────────────────────────────────────────
  let atmo = null;
  if (def.atmo) {
    const SHELL = 1.13;
    atmo = new THREE.Mesh(
      new THREE.SphereGeometry(SHELL, 64, 64),
      makeAtmosphereMaterial(def.atmo, def.atmoIntensity ?? 0.6, SHELL)
    );
    atmo.renderOrder = 1;
    tilt.add(atmo);
  }
  if (onProgress) onProgress(0.9);

  // ── analytic lighting ───────────────────────────────────────────────────
  const occluders = [];
  const lit = injectLighting(mat, {
    occluders,
    ring: ring ? { center: new THREE.Vector3(), normal: pole.clone(), inner: 0, outer: 0, tex: ringTex } : null,
    nightTex,
    atmo: def.atmo ? [def.atmo, (def.atmoIntensity ?? 0.6) * 0.55] : null
  });

  // ── orbital frame ───────────────────────────────────────────────────────
  let e1, e2, n;
  if (isMoon && !def.ecliptic) {
    n = parent.pole.clone();
    [e1, e2] = planeBasis(n);
  } else {
    e1 = ECL.e1; e2 = ECL.e2; n = ECL.n;
  }

  // ── orbit line ──────────────────────────────────────────────────────────
  const orbitMat = new THREE.LineBasicMaterial({
    color: def.orbitColor ?? 0x557799, transparent: true, opacity: isMoon ? 0.18 : 0.28, depthWrite: false
  });
  const orbit = new THREE.Line(new THREE.BufferGeometry(), orbitMat);
  orbit.frustumCulled = false;
  orbit.renderOrder = -1;

  // ── label ───────────────────────────────────────────────────────────────
  const label = document.createElement('div');
  label.textContent = def.name.toUpperCase();
  if (def.type === 'Star') label.className = 'sun';
  labels.appendChild(label);

  const body = {
    ...def,
    isMoon, parent, group, tilt, mesh, clouds, atmo, ring, ringDef, ringTex, mat,
    orbit, orbitMat, label, pole, e1, e2, n,
    rExplore, rTrue, r: rExplore, aExplore, aTrue, a: aExplore,
    eqKm, aKm: def.a ?? null, el0: def.el ? def.el[0] : 0,
    occluders, lit, cloudLit: clouds ? clouds.material.userData.lit : null,
    worldPos: new THREE.Vector3(),
    prevWorldPos: new THREE.Vector3(),
    delta: new THREE.Vector3(),
    moons: [],
    spin: def.spin0 ?? 0,
    auPerUnit: 1, kmPerUnit: 1,
    // osculating elements, refreshed every frame (planets only)
    osc: def.el ? planetElements(def.el, T) : { a: 0, e: 0, I: 0, w: 0, node: 0 }
  };

  // ── placement ───────────────────────────────────────────────────────────
  if (isMoon) {
    parent.group.add(group);
    parent.group.add(orbit);
    parent.moons.push(body);
    // a moon is shadowed by its planet
    body.occluderRefs = [parent];
  } else {
    ctx.scene.add(group);
    ctx.scene.add(orbit);
    body.occluderRefs = body.moons;
  }

  buildOrbit(body);
  applyScale(body, 0);
  return body;
}

/** Recompute a body's radius, oblateness and ring extents for a scale blend. */
export function applyScale(body, mix) {
  body.r = mixVal(body.rExplore, body.rTrue, mix);
  body.a = mixVal(body.aExplore, body.aTrue, mix);
  const f = body.oblate || 0;
  body.tilt.scale.set(body.r, body.r * (1 - f), body.r);

  // The orbit polyline is authored once in the body's own physical units
  // (AU for planets, km for moons) and simply scaled, so morphing between
  // scale modes costs nothing.
  const base = body.isMoon ? body.aKm : body.el0;
  if (base > 0) body.orbit.scale.setScalar(body.a / base);

  if (body.ring) {
    const inR = body.ringDef.innerKm / body.eqKm, outR = body.ringDef.outerKm / body.eqKm;
    const u = body.lit;
    u.uRingIn.value = inR * body.r;
    u.uRingOut.value = outR * body.r;
    body.ring.material.uniforms.uRadius.value = body.r;
  }
}

/**
 * (Re)build the orbit polyline in physical units. The shape depends only on
 * e / i / node / periapsis, which drift very slowly, so this only needs to run
 * occasionally — not every frame.
 */
export function buildOrbit(body) {
  const isPlanet = !body.isMoon;
  const base = isPlanet ? body.el0 : body.aKm;
  if (!(base > 0)) { body.orbit.visible = false; return; }
  const osc = body.osc;
  const e = isPlanet ? osc.e : (body.e || 0);
  const inc = isPlanet ? osc.I : (body.inc || 0) * DEG;
  const node = isPlanet ? osc.node : (body.node || 0) * DEG;
  const peri = isPlanet ? osc.w : (body.peri || 0) * DEG;
  const { e1, e2, n } = body;

  const sample = (M, out) => framePosition(base, e, inc, node, peri, M, e1, e2, n, out);
  const old = body.orbit.geometry;
  body.orbit.geometry = orbitPoints(sample, isPlanet ? 360 : 180, base);
  if (old) old.dispose();
}
