/**
 * Spacecraft: the International Space Station orbiting Earth, and Voyager 1 & 2
 * coasting outward on their real escape trajectories.
 *
 * Voyager distances are extrapolated from their launch dates at their measured
 * recession rates (3.58 and 3.13 AU/yr), which puts Voyager 1 at ~172 AU and
 * Voyager 2 at ~148 AU in late 2026 — close to their real values.
 */
import * as THREE from 'three';
import { PROBES, AU_KM, DEG } from './data.js';
import { mixVal, orbitExplore, orbitTrue } from './scale.js';

function issModel() {
  const g = new THREE.Group();
  const truss = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, metalness: 0.7, roughness: 0.35 });
  const mod = new THREE.MeshStandardMaterial({ color: 0xd8e0e8, metalness: 0.3, roughness: 0.5 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x1d4d8f, metalness: 0.5, roughness: 0.25, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.08), truss));
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 10), mod);
  core.rotation.z = Math.PI / 2; g.add(core);
  const hab = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 10), mod);
  hab.position.set(0, 0, 0.2); g.add(hab);
  for (const x of [-0.85, -0.5, 0.5, 0.85]) {
    for (const z of [0.42, -0.42]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.65), panel);
      p.position.set(x, 0, z);
      g.add(p);
    }
  }
  return g;
}

function voyagerModel() {
  const g = new THREE.Group();
  const bus = new THREE.MeshStandardMaterial({ color: 0xc8a96e, metalness: 0.75, roughness: 0.3 });
  const dish = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, metalness: 0.4, roughness: 0.35, side: THREE.DoubleSide });
  const boom = new THREE.MeshStandardMaterial({ color: 0x88929e, metalness: 0.8, roughness: 0.3 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 10), bus));
  const d = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.16, 0.12, 24, 1, true), dish);
  d.rotation.x = Math.PI / 2; d.position.z = 0.18; g.add(d);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.3), boom);
  b.position.z = -0.55; g.add(b);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.02), boom);
  m.position.set(0.3, 0, -0.1); g.add(m);
  return g;
}

function makeLabel(text, labels) {
  const el = document.createElement('div');
  el.textContent = text;
  el.className = 'probe';
  labels.appendChild(el);
  return el;
}

export function createProbes(scene, labels, earth) {
  const iss = issModel();
  const v1 = voyagerModel();
  const v2 = voyagerModel();
  scene.add(iss, v1, v2);
  const issLabel = makeLabel('ISS', labels);
  const v1Label = makeLabel('VOYAGER 1', labels);
  const v2Label = makeLabel('VOYAGER 2', labels);

  // Voyager 1 left the ecliptic heading north; Voyager 2 headed south.
  const v1Dir = new THREE.Vector3(0.42, 0.55, -0.72).normalize();
  const v2Dir = new THREE.Vector3(-0.55, -0.42, -0.72).normalize();

  const worldPos = { iss: new THREE.Vector3(), v1: new THREE.Vector3(), v2: new THREE.Vector3() };
  let mix = 0;

  return {
    iss, v1, v2, issLabel, v1Label, v2Label, worldPos,
    setMix(m) { mix = m; },
    setPixelRatio(px) { /* probes are meshes; nothing to do */ },
    /** @param jd Julian Date */
    update(jd) {
      // ── ISS: 51.6° inclined low Earth orbit ────────────────────────────
      const issR = (earth.r + (PROBES.iss.altitudeKm / earth.eqKm) * earth.r);
      const phase = ((jd - 2451545.0) / PROBES.iss.periodDays) * Math.PI * 2;
      const inc = PROBES.iss.inclinationDeg * DEG;
      // circular orbit in a plane tilted by `inc` about the X axis
      const lx = Math.cos(phase) * issR;
      const lz = Math.sin(phase) * issR;
      worldPos.iss.set(
        earth.worldPos.x + lx,
        earth.worldPos.y + lz * Math.sin(inc),
        earth.worldPos.z + lz * Math.cos(inc)
      );
      iss.position.copy(worldPos.iss);
      iss.lookAt(earth.worldPos);
      // real ISS is ~109 m; keep it visible but proportional
      iss.scale.setScalar(Math.max(earth.r * 0.035, 0.0002));

      // ── Voyagers ──────────────────────────────────────────────────────
      const yrs1 = Math.max(0, (jd - PROBES.voyager1.launchJD) / 365.25);
      const yrs2 = Math.max(0, (jd - PROBES.voyager2.launchJD) / 365.25);
      const au1 = PROBES.voyager1.speedAUyr * yrs1;
      const au2 = PROBES.voyager2.speedAUyr * yrs2;
      const d1 = mixVal(orbitExplore(Math.max(au1, 1)), orbitTrue(au1), mix);
      const d2 = mixVal(orbitExplore(Math.max(au2, 1)), orbitTrue(au2), mix);
      worldPos.v1.copy(v1Dir).multiplyScalar(d1);
      worldPos.v2.copy(v2Dir).multiplyScalar(d2);
      v1.position.copy(worldPos.v1);
      v2.position.copy(worldPos.v2);
      v1.lookAt(0, 0, 0);
      v2.lookAt(0, 0, 0);
      const s = mixVal(1.6, 0.002, mix);
      v1.scale.setScalar(s);
      v2.scale.setScalar(s);
    }
  };
}
