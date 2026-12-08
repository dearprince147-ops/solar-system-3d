/**
 * Orbital mechanics.
 *
 * Planets  : JPL/Standish approximate ephemeris — elements + secular rates,
 *            Kepler's equation solved by Newton-Raphson.
 * Moons    : mean elements referred to the parent's equatorial plane (the Moon
 *            to the ecliptic), propagated as a precessing ellipse.
 *
 * Frame convention: all maths is done in ecliptic coordinates (X toward the
 * vernal equinox, Z toward the north ecliptic pole) and converted to three.js
 * at the last step as  (x, y, z)_three = (X, Z, -Y)_ecliptic  which keeps the
 * system right-handed with +Y up, so planets orbit counter-clockwise seen from
 * the north.
 */
import * as THREE from 'three';
import { DEG, OBLIQUITY_J2000 } from './data.js';

const TAU = Math.PI * 2;

/** Solve M = E - e sin E for the eccentric anomaly. */
export function solveKepler(M, e) {
  M = M % TAU;
  if (M > Math.PI) M -= TAU;
  else if (M < -Math.PI) M += TAU;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) {
    const f = E - e * Math.sin(E) - M;
    const dE = f / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  return E;
}

/** Ecliptic (X,Y,Z) → three.js. */
export function eclToThree(x, y, z, out) {
  return out.set(x, z, -y);
}

/** IAU north pole (RA/Dec, J2000 equatorial) → unit vector in three.js coords. */
export function poleVector(raDeg, decDeg, out = new THREE.Vector3()) {
  const a = raDeg * DEG, d = decDeg * DEG;
  const xq = Math.cos(d) * Math.cos(a);
  const yq = Math.cos(d) * Math.sin(a);
  const zq = Math.sin(d);
  const ce = Math.cos(OBLIQUITY_J2000), se = Math.sin(OBLIQUITY_J2000);
  // equatorial → ecliptic
  const xe = xq;
  const ye = yq * ce + zq * se;
  const ze = -yq * se + zq * ce;
  return eclToThree(xe, ye, ze, out).normalize();
}

/**
 * Heliocentric position of a planet at `T` Julian centuries past J2000.
 * `el` is the 12-element Standish row; `aUnits` is the semi-major axis already
 * converted to scene units (so the same routine drives both scale modes).
 */
export function planetPosition(el, T, aUnits, out) {
  const a = el[0] + el[1] * T;
  const e = el[2] + el[3] * T;
  const I = (el[4] + el[5] * T) * DEG;
  const L = el[6] + el[7] * T;
  const peri = el[8] + el[9] * T;
  const node = el[10] + el[11] * T;

  const w = (peri - node) * DEG;          // argument of perihelion
  const M = (L - peri) * DEG;             // mean anomaly
  const E = solveKepler(M, e);

  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);

  const cw = Math.cos(w), sw = Math.sin(w);
  const cO = Math.cos(node * DEG), sO = Math.sin(node * DEG);
  const cI = Math.cos(I), sI = Math.sin(I);

  const xe = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
  const ye = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
  const ze = (sw * sI) * xp + (cw * sI) * yp;

  // scale from AU to scene units using the caller-supplied ratio
  const k = aUnits / a;
  return eclToThree(xe * k, ye * k, ze * k, out);
}

/**
 * Build an orthonormal frame for an orbit whose reference plane has unit
 * normal `n`. e1 lies in the plane, e2 completes the right-handed triple.
 */
export function planeBasis(n, e1 = new THREE.Vector3(), e2 = new THREE.Vector3()) {
  const ref = Math.abs(n.y) < 0.99 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  e1.crossVectors(ref, n).normalize();
  e2.crossVectors(n, e1).normalize();
  return [e1, e2];
}

/**
 * Position in an arbitrary frame. Elements are applied in the order
 * periapsis → inclination → node, then mapped into world space by (e1, e2, n).
 * Used for satellites, whose reference plane is the parent's equator.
 */
export function framePosition(aUnits, e, incRad, nodeRad, periRad, M, e1, e2, n, out) {
  const E = solveKepler(M, e);
  const xp = aUnits * (Math.cos(E) - e);
  const yp = aUnits * Math.sqrt(1 - e * e) * Math.sin(E);

  const cw = Math.cos(periRad), sw = Math.sin(periRad);
  const xR = xp * cw - yp * sw;
  const yR = xp * sw + yp * cw;

  const ci = Math.cos(incRad), si = Math.sin(incRad);
  const yI = yR * ci;
  const zI = yR * si;

  const cn = Math.cos(nodeRad), sn = Math.sin(nodeRad);
  const xF = xR * cn - yI * sn;
  const yF = xR * sn + yI * cn;

  out.set(
    e1.x * xF + e2.x * yF + n.x * zI,
    e1.y * xF + e2.y * yF + n.y * zI,
    e1.z * xF + e2.z * yF + n.z * zI
  );
  return out;
}

/** Sample a closed orbit as a polyline. `sample(M, out)` writes a point. */
export function orbitPoints(sample, segments, aUnits) {
  const pts = new Float32Array((segments + 1) * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    sample((i / segments) * TAU, v);
    pts[i * 3] = v.x; pts[i * 3 + 1] = v.y; pts[i * 3 + 2] = v.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  return geo;
}

/** Segment count scaled to orbit size, so big orbits stay smooth. */
export const orbitSegments = aUnits => Math.max(160, Math.min(720, Math.round(Math.sqrt(Math.abs(aUnits)) * 26)));

/** Julian Date from a JS timestamp (ms, UTC). */
export const jdFromMs = ms => ms / 86400000 + 2440587.5;
export const centuriesFromJD = jd => (jd - 2451545.0) / 36525;
