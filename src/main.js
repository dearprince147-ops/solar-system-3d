/**
 * Solar System — interactive 3D simulation.
 *
 * Entry point: builds the renderer, scene and bodies, then runs the frame loop.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { SUN, PLANETS, MOONS, DEG } from './data.js';
import { poleVector, framePosition, jdFromMs, centuriesFromJD } from './orbits.js';
import { bodyExplore, bodyTrue, orbitExplore, orbitTrue, mixVal } from './scale.js';
import { createBody, applyScale, buildOrbit, planetElements, ECL } from './bodies.js';
import { makeSunMaterial, SHARED, OCC_MAX } from './shaders.js';
import { makeGlowTexture } from './textures.js';
import { createStarfield } from './starfield.js';
import { createBelt } from './belts.js';
import { createComet } from './comet.js';
import { createProbes } from './probes.js';
import { createUI } from './ui.js';
import { createCameraRig } from './controls.js';

const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const small = Math.min(innerWidth, innerHeight) < 700;

function setProgress(p, msg) {
  const bar = $('lbar'), st = $('lstatus');
  if (bar) bar.style.width = `${Math.min(100, Math.round(p * 100))}%`;
  if (st && msg) st.textContent = msg;
}

function fail(err) {
  console.error(err);
  const st = $('lstatus');
  if (st) {
    st.className = 'err';
    st.textContent = 'Could not start: ' + (err && err.message ? err.message : err);
  }
}

async function main() {
  setProgress(0.03, 'STARTING RENDERER');

  // ── renderer ────────────────────────────────────────────────────────────
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true
    });
  } catch (e) {
    throw new Error('WebGL is not available in this browser.');
  }
  const px = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(px);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.01, 4e6);
  camera.position.set(0, 260, 620);

  const target = new THREE.WebGLRenderTarget(innerWidth * px, innerHeight * px, {
    type: THREE.HalfFloatType, samples: 4, depthBuffer: true
  });
  let composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(px);
  composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.50, 0.70, 0.90);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /**
   * Adaptive quality. If the frame rate stays low the renderer steps down —
   * first the pixel ratio, then MSAA — and never steps back up, so it cannot
   * oscillate. Keeps the simulation usable on integrated GPUs.
   */
  const quality = { level: 0, px, samples: 4 };
  function applyQuality() {
    const p = quality.px;
    renderer.setPixelRatio(p);
    renderer.setSize(innerWidth, innerHeight);
    const t = new THREE.WebGLRenderTarget(innerWidth * p, innerHeight * p, {
      type: THREE.HalfFloatType, samples: quality.samples, depthBuffer: true
    });
    const old = composer;
    composer = new EffectComposer(renderer, t);
    composer.setPixelRatio(p);
    composer.setSize(innerWidth, innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    old.renderTarget1.dispose();
    old.renderTarget2.dispose();
    sky.setPixelRatio(p);
    for (const b of belts) b.setMix(mix, p, 1);
    comet.setPixelRatio(p);
  }
  function stepDownQuality() {
    if (quality.level >= 3) return false;
    quality.level++;
    if (quality.level === 1) quality.px = Math.min(quality.px, 1.25);
    else if (quality.level === 2) { quality.px = 1; quality.samples = 0; }
    else quality.px = 0.75;
    applyQuality();
    return true;
  }

  // ── lights ──────────────────────────────────────────────────────────────
  // decay 0: the Sun lights everything equally so the outer planets stay visible
  const sunLight = new THREE.PointLight(0xfff4e6, 4.4, 0, 0);
  scene.add(sunLight);
  scene.add(new THREE.AmbientLight(0x33486e, 0.06));

  setProgress(0.06, 'BUILDING SKY');
  await new Promise(r => setTimeout(r, 0));

  const sky = createStarfield(scene);
  sky.setPixelRatio(px);

  // ── Sun ─────────────────────────────────────────────────────────────────
  const sunGroup = new THREE.Group();
  const sunTilt = new THREE.Group();
  sunGroup.add(sunTilt);
  scene.add(sunGroup);
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 96), makeSunMaterial());
  sunTilt.add(sunMesh);
  sunTilt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), poleVector(SUN.poleRA, SUN.poleDec));

  const corona = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture(512), blending: THREE.AdditiveBlending,
    depthWrite: false, transparent: true, opacity: 0.5
  }));
  corona.scale.set(6.2, 6.2, 1);
  sunTilt.add(corona);

  const sunLabel = document.createElement('div');
  sunLabel.className = 'sun';
  sunLabel.textContent = 'SUN';
  $('labels').appendChild(sunLabel);

  const sun = {
    ...SUN, isStar: true, group: sunGroup, tilt: sunTilt, mesh: sunMesh, corona,
    label: sunLabel, moons: [], worldPos: new THREE.Vector3(),
    prevWorldPos: new THREE.Vector3(), delta: new THREE.Vector3(),
    rExplore: bodyExplore(SUN.radiusKm), rTrue: bodyTrue(SUN.radiusKm), r: 0,
    color: '#ffd27a'
  };
  sun.r = sun.rExplore;
  sunTilt.scale.setScalar(sun.r);

  // ── bodies ──────────────────────────────────────────────────────────────
  const labels = $('labels');
  const bodies = [];
  const planets = [], moons = [];
  const total = PLANETS.length + MOONS.length;
  let done = 0;
  let simMs = Date.now();
  const T0 = centuriesFromJD(jdFromMs(simMs));

  for (const p of PLANETS) {
    setProgress(0.08 + 0.8 * (done / total), `PAINTING ${p.name.toUpperCase()}`);
    const def = { ...p, pole: poleVector(p.poleRA, p.poleDec), eqKm: p.eqKm || p.radiusKm };
    const b = await createBody(def, { scene, labels, small, T: T0 });
    planets.push(b); bodies.push(b);
    done++;
  }
  const byId = new Map(planets.map(b => [b.id, b]));

  for (const m of MOONS) {
    const parent = byId.get(m.parent);
    if (!parent) continue;
    setProgress(0.08 + 0.8 * (done / total), `PAINTING ${m.name.toUpperCase()}`);
    const def = {
      ...m, type: 'Moon', pole: new THREE.Vector3(0, 1, 0),
      orbitColor: parent.orbitColor,
      color: parent.color,
      bump: m.bump ?? 1.0
    };
    const b = await createBody(def, { scene, labels, small, parent, T: T0 });
    moons.push(b); bodies.push(b);
    done++;
  }
  const earth = byId.get('earth');

  setProgress(0.9, 'SEEDING BELTS');
  await new Promise(r => setTimeout(r, 0));

  const belts = [createBelt(scene, 'asteroid'), createBelt(scene, 'kuiper')];
  const comet = createComet(scene, labels);
  const probes = createProbes(scene, labels, earth);

  // ── ecliptic grid ───────────────────────────────────────────────────────
  const grid = new THREE.PolarGridHelper(1, 24, 12, 192, 0x3c6a9c, 0x172d4a);
  grid.visible = false;
  grid.renderOrder = -3;
  scene.add(grid);

  // ── state ───────────────────────────────────────────────────────────────
  let playing = true, reverse = false;
  let mix = 0, mixTarget = 0, morphCam = null;
  let selected = null;
  let showOrbits = true, showBelts = true;
  const allBodies = [sun, ...bodies];

  // ── camera rig ──────────────────────────────────────────────────────────
  function nearestDistance() {
    let d = Infinity;
    for (let i = 0; i < allBodies.length; i++) {
      const b = allBodies[i];
      const v = camera.position.distanceTo(b.worldPos) - b.r;
      if (v < d) d = v;
    }
    return Math.max(d, 1e-6);
  }
  const rig = createCameraRig(camera, renderer.domElement, nearestDistance);
  const controls = rig.controls;

  // ── UI ──────────────────────────────────────────────────────────────────
  const ui = createUI({
    bodies, sun, comet, probes, camera, earth,
    onFocus: b => focusOn(b)
  });

  // ── scale ───────────────────────────────────────────────────────────────
  function refreshScale() {
    sun.r = mixVal(sun.rExplore, sun.rTrue, mix);
    sunTilt.scale.setScalar(sun.r);
    for (const b of bodies) {
      applyScale(b, mix);
      if (b.el) b.auPerUnit = b.el0 / b.a;
      if (b.isMoon) b.kmPerUnit = b.aKm / b.a;
    }
    comet.setMix(mix);
    grid.scale.setScalar(mixVal(orbitExplore(34), orbitTrue(34), mix));
    controls.maxDistance = mixVal(20000, 90000, mix);
    controls.minDistance = selected ? selected.r * 1.25 : mixVal(0.05, 0.0002, mix);
  }

  // ── focus ───────────────────────────────────────────────────────────────
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
  function focusOn(b) {
    if (rig.flying) setFlying(false);
    selected = b;
    const dist = b.r * 4.6;
    controls.target.copy(b.worldPos);
    // approach from the sunlit side so the body is never seen in silhouette
    _a.copy(b.worldPos).negate();
    if (_a.lengthSq() < 1e-14) _a.set(0.45, 0.3, 0.84);
    _a.normalize();
    _b.copy(camera.position).sub(controls.target);
    if (_b.lengthSq() < 1e-14) _b.set(0.45, 0.3, 0.84);
    _b.normalize();
    _c.copy(_a).multiplyScalar(0.72).addScaledVector(_b, 0.45);
    _c.y += 0.32;
    _c.normalize();
    camera.position.copy(b.worldPos).addScaledVector(_c, dist);
    controls.minDistance = b.r * 1.25;
    controls.update();
    ui.showInfo(b);
  }

  function overview() {
    if (rig.flying) setFlying(false);
    selected = null;
    ui.hideInfo();
    const d = mixVal(720, 7600, mix);
    controls.target.set(0, 0, 0);
    camera.position.set(0, d * 0.42, d);
    controls.minDistance = mixVal(0.05, 0.0002, mix);
    controls.update();
  }

  function setFlying(on) {
    rig.setFlying(on);
    $('tFly').classList.toggle('on', on);
    $('tOrbitCam').classList.toggle('on', !on);
    $('modeTxt').textContent = on ? 'FREE FLIGHT' : 'ORBIT MODE';
    $('flight').style.display = on ? 'block' : 'none';
    $('hint').textContent = on
      ? 'WASD move · Drag to look · Q/E roll · R/C up/down · Shift boost · Wheel speed'
      : 'Click any body to focus · Drag to orbit · Scroll to zoom · F for Free Flight';
    if (!on && selected) controls.target.copy(selected.worldPos);
  }

  // ── picking ─────────────────────────────────────────────────────────────
  const _p = new THREE.Vector3();
  function pickAt(cx, cy) {
    const pxPerUnit = innerHeight / (2 * Math.tan(camera.fov * DEG / 2));
    let best = null, bestScore = Infinity;
    const consider = b => {
      _p.copy(b.worldPos).project(camera);
      if (_p.z > 1 || _p.z < -1) return;
      const sx = (_p.x * 0.5 + 0.5) * innerWidth, sy = (-_p.y * 0.5 + 0.5) * innerHeight;
      const dist = camera.position.distanceTo(b.worldPos);
      const rpx = (b.r / dist) * pxPerUnit;
      const d = Math.hypot(sx - cx, sy - cy);
      const tol = Math.max(rpx, b.isMoon ? 13 : 17);
      if (d > tol) return;
      const score = (d / tol) * 1000 + Math.min(dist / (b.r + 1e-9), 1e6) * 1e-3;
      if (score < bestScore) { bestScore = score; best = b; }
    };
    consider(sun);
    for (let i = 0; i < bodies.length; i++) consider(bodies[i]);
    return best;
  }

  let downPos = { x: 0, y: 0 };
  renderer.domElement.addEventListener('pointerdown', e => { downPos = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
    if (e.button !== 0) return;
    const hit = pickAt(e.clientX, e.clientY);
    if (hit) focusOn(hit);
  });
  renderer.domElement.addEventListener('pointermove', e => {
    if (rig.flying) { renderer.domElement.style.cursor = 'grab'; return; }
    renderer.domElement.style.cursor = pickAt(e.clientX, e.clientY) ? 'pointer' : 'default';
  });

  // ── HUD bindings ────────────────────────────────────────────────────────
  $('bHideHud').onclick = () => { $('hud').classList.add('hidden'); $('bShowHud').style.display = 'block'; };
  $('bShowHud').onclick = () => { $('hud').classList.remove('hidden'); $('bShowHud').style.display = 'none'; };

  const toggle = (id, fn) => { $(id).onclick = e => { const on = !e.currentTarget.classList.contains('on'); e.currentTarget.classList.toggle('on', on); fn(on); }; };

  toggle('tOrbits', on => {
    showOrbits = on;
    for (const b of bodies) b.orbit.visible = on;
    comet.orbit.visible = on;
  });
  toggle('tLabels', on => { ui.state.labels = on; });
  toggle('tBelts', on => { showBelts = on; for (const b of belts) b.points.visible = on; });
  toggle('tGrid', on => { grid.visible = on; });
  $('tOrbitCam').onclick = () => setFlying(false);
  $('tFly').onclick = () => setFlying(true);
  $('bOverview').onclick = overview;
  $('bNow').onclick = () => { simMs = Date.now(); };

  function setScale(toTrue) {
    if ((mixTarget === 1) === toTrue) return;
    mixTarget = toTrue ? 1 : 0;
    $('tExplore').classList.toggle('on', !toTrue);
    $('tTrue').classList.toggle('on', toTrue);
    $('scaleNote').textContent = toTrue
      ? 'True distances and sizes — bodies are specks until you fly to them'
      : 'Compressed orbits · enlarged bodies';
    // glide the camera to a distance that suits the new scale
    const d0 = camera.position.distanceTo(controls.target);
    const base = selected
      ? mixVal(selected.rExplore, selected.rTrue, mixTarget) * 4.6
      : mixVal(720, 7600, mixTarget);
    morphCam = { from: d0, to: base };
  }
  $('tExplore').onclick = () => setScale(false);
  $('tTrue').onclick = () => setScale(true);

  $('bPlay').onclick = e => { playing = !playing; e.currentTarget.textContent = playing ? '⏸' : '▶'; };
  $('bRev').onclick = e => { reverse = !reverse; e.currentTarget.classList.toggle('on', reverse); };

  window.addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'SELECT' || t.tagName === 'INPUT')) return;
    if (e.code === 'Space') { e.preventDefault(); $('bPlay').click(); }
    else if (e.code === 'KeyF') setFlying(!rig.flying);
    else if (e.code === 'KeyO') $('tOrbits').click();
    else if (e.code === 'KeyL') $('tLabels').click();
    else if (e.code === 'KeyB') $('tBelts').click();
    else if (e.code === 'KeyG') $('tGrid').click();
    else if (e.code === 'KeyT') setScale(mixTarget === 0);
    else if (e.code === 'KeyH') { $('hud').classList.contains('hidden') ? $('bShowHud').click() : $('bHideHud').click(); }
    else if (e.code === 'KeyN') overview();
    else if (e.code === 'Escape') { ui.hideInfo(); selected = null; }
  });

  window.addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    bloom.setSize(innerWidth, innerHeight);
  });

  // ── per-frame simulation ────────────────────────────────────────────────
  const _v = new THREE.Vector3();
  const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
  const _m4 = new THREE.Matrix4();
  const Z_AXIS = new THREE.Vector3(0, 0, 1);
  let orbitTimer = 0;

  function updatePlanet(b, T) {
    const el = b.el;
    const o = planetElements(el, T);
    b.osc.a = o.a; b.osc.e = o.e; b.osc.I = o.I; b.osc.w = o.w; b.osc.node = o.node;

    const aScene = b.a * (o.a / el[0]);
    const M = ((el[6] + el[7] * T) - (el[8] + el[9] * T)) * DEG;
    framePosition(aScene, o.e, o.I, o.w, o.node, M, ECL.e1, ECL.e2, ECL.n, _v);
    b.group.position.copy(_v);
    b.worldPos.copy(_v);
  }

  function updateMoon(b, jd) {
    const M = (b.M0 + 360 * (jd - 2451545.0) / b.period) * DEG;
    framePosition(b.a, b.e, b.inc * DEG, b.node * DEG, b.peri * DEG, M, b.e1, b.e2, b.n, _v);
    b.group.position.copy(_v);
    b.worldPos.copy(b.parent.worldPos).add(_v);

    // tidally locked: keep the same face toward the planet, pole along the orbit normal
    _z.copy(_v).negate().normalize();
    _y.copy(b.n).normalize();
    _x.crossVectors(_y, _z);
    if (_x.lengthSq() < 1e-12) _x.set(1, 0, 0);
    _x.normalize();
    _y.crossVectors(_z, _x).normalize();
    _m4.makeBasis(_x, _y, _z);
    b.tilt.quaternion.setFromRotationMatrix(_m4);
  }

  function updateOccluders() {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const refs = b.occluderRefs;
      const n = Math.min(refs.length, OCC_MAX);
      const arr = b.lit.uOcc.value;
      for (let k = 0; k < n; k++) {
        const o = refs[k];
        arr[k].set(o.worldPos.x, o.worldPos.y, o.worldPos.z, o.r * (1 - (o.oblate || 0) * 0.5));
      }
      b.lit.uOccN.value = n;
      if (b.cloudLit) {
        const arr2 = b.cloudLit.uOcc.value;
        for (let k = 0; k < n; k++) arr2[k].copy(arr[k]);
        b.cloudLit.uOccN.value = n;
      }
      if (b.ring) {
        b.lit.uRingC.value.copy(b.worldPos);
        b.lit.uRingNrm.value.copy(b.pole);
        b.ring.material.uniforms.uCenter.value.copy(b.worldPos);
        b.ring.material.uniforms.uRadius.value = b.r;
      }
    }
  }

  function step(dt) {
    const warp = Number($('warp').value) || 1;
    const dSimMs = playing ? dt * warp * 1000 * (reverse ? -1 : 1) : 0;
    simMs += dSimMs;
    const simDays = dSimMs / 86400000;
    const jd = jdFromMs(simMs);
    const T = centuriesFromJD(jd);

    // The elements drift slowly, so the orbit outlines only need rebuilding
    // now and then rather than every frame.
    orbitTimer += dt;
    if (orbitTimer > 20) {
      orbitTimer = 0;
      for (let i = 0; i < planets.length; i++) buildOrbit(planets[i]);
    }

    // scale morph
    if (mix !== mixTarget) {
      const dir = mixTarget > mix ? 1 : -1;
      mix = THREE.MathUtils.clamp(mix + dir * dt / 1.6, 0, 1);
      const e = mix * mix * (3 - 2 * mix);
      refreshScale();
      if (morphCam) {
        const d = mixVal(morphCam.from, morphCam.to, e);
        _v.copy(camera.position).sub(controls.target);
        if (_v.lengthSq() < 1e-18) _v.set(0, 0.4, 1);
        _v.normalize();
        camera.position.copy(controls.target).addScaledVector(_v, d);
      }
      if (mix === mixTarget) morphCam = null;
    }

    // Sun
    sun.prevWorldPos.copy(sun.worldPos);
    sun.mesh.rotation.y += (simDays * 24 / SUN.rotationHours) * TAU;
    sun.mesh.material.uniforms.uTime.value += dt;

    // planets then moons (parents before children)
    for (let i = 0; i < planets.length; i++) {
      const b = planets[i];
      b.prevWorldPos.copy(b.worldPos);
      updatePlanet(b, T);
      b.delta.subVectors(b.worldPos, b.prevWorldPos);
      if (b.rotationHours) {
        const s = b.rotationHours < 0 ? -1 : 1;
        b.mesh.rotation.y += s * (simDays * 24 / Math.abs(b.rotationHours)) * TAU;
      }
      if (b.clouds) b.clouds.rotation.y += simDays * 0.11;
    }
    for (let i = 0; i < moons.length; i++) {
      const b = moons[i];
      b.prevWorldPos.copy(b.worldPos);
      updateMoon(b, jd);
      b.delta.subVectors(b.worldPos, b.prevWorldPos);
    }

    updateOccluders();

    const refDist = Math.max(camera.position.length(), 1e-3);
    for (const b of belts) { b.update(simDays); b.setMix(mix, px, refDist); }
    comet.update(jd);
    comet.setPixelRatio(px);
    probes.setMix(mix);
    probes.update(jd);

    // keep the camera riding along with the selected body
    if (!rig.flying && selected) {
      controls.target.add(selected.delta);
      camera.position.add(selected.delta);
    }
    rig.update(dt);

    ui.updateDate(jd);
    ui.updateLive();
    ui.updateLabels();
  }

  // ── go ──────────────────────────────────────────────────────────────────
  refreshScale();
  step(0);
  setProgress(1, 'READY');

  let last = performance.now(), frames = 0, acc = 0;
  let slowFor = 0;
  const fpsEl = $('fps');
  function animate(now) {
    requestAnimationFrame(animate);
    const raw = Math.max(0, (now - last) / 1000);
    const dt = Math.min(0.1, raw);
    last = now;
    frames++; acc += raw;
    if (acc >= 0.5) {
      const fps = frames / acc;
      fpsEl.textContent = String(Math.round(fps));
      // governor: sustained low frame rate → step quality down once
      if (fps < 27 && document.visibilityState === 'visible') {
        slowFor += acc;
        if (slowFor > 3 && stepDownQuality()) slowFor = 0;
      } else slowFor = 0;
      frames = 0; acc = 0;
    }
    step(dt);
    composer.render();
  }
  requestAnimationFrame(animate);

  setTimeout(() => $('loader').classList.add('done'), 350);

  // expose for debugging / console tinkering
  window.SOLAR = {
    scene, camera, renderer, bodies, sun, planets, moons, comet, probes, rig, ui,
    focusOn, overview, setScale, quality,
    get mix() { return mix; },
    get composer() { return composer; }
  };
}

main().catch(fail);
