/**
 * Camera control: OrbitControls for orbit-and-track mode, plus a first-person
 * free-flight mode with speed that adapts to how far away the nearest body is.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export function createCameraRig(camera, dom, getNearestDistance) {
  const controls = new OrbitControls(camera, dom);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.62;
  controls.zoomSpeed = 1.05;
  controls.zoomToCursor = false;
  controls.minDistance = 0.05;
  controls.maxDistance = 20000;
  controls.enablePan = true;
  controls.screenSpacePanning = true;

  const keys = new Set();
  let flying = false;
  let speedMul = 1;
  let dragging = false;
  let last = { x: 0, y: 0 };
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();

  const onModeChange = () => {};

  window.addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'SELECT' || t.tagName === 'INPUT')) return;
    keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  dom.addEventListener('pointerdown', e => {
    if (!flying || e.button !== 0) return;
    dragging = true;
    last = { x: e.clientX, y: e.clientY };
    dom.setPointerCapture?.(e.pointerId);
  });
  window.addEventListener('pointerup', () => { dragging = false; });
  window.addEventListener('pointermove', e => {
    if (!flying || !dragging) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    last = { x: e.clientX, y: e.clientY };
    euler.setFromQuaternion(camera.quaternion, 'YXZ');
    euler.y -= dx * 0.0028;
    euler.x = THREE.MathUtils.clamp(euler.x - dy * 0.0028, -Math.PI / 2 + 0.02, Math.PI / 2 - 0.02);
    camera.quaternion.setFromEuler(euler);
  });
  dom.addEventListener('wheel', e => {
    if (!flying) return;
    e.preventDefault();
    speedMul = THREE.MathUtils.clamp(speedMul * Math.exp(-e.deltaY * 0.0012), 0.02, 40);
  }, { passive: false });

  function setFlying(on) {
    flying = on;
    controls.enabled = !on;
    if (on) {
      euler.setFromQuaternion(camera.quaternion, 'YXZ');
      speedMul = 1;
    } else {
      // hand the camera back to OrbitControls looking where it was pointing
      camera.getWorldDirection(fwd);
      controls.target.copy(camera.position).addScaledVector(fwd, Math.max(getNearestDistance() * 2, 1));
    }
    onModeChange();
  }

  function update(dt) {
    if (!flying) { controls.update(); return; }
    const near = getNearestDistance();
    const base = THREE.MathUtils.clamp(near * 0.9, 1e-5, 6000);
    const boost = (keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 6 : 1;
    const move = base * speedMul * boost * dt;

    camera.getWorldDirection(fwd);
    right.crossVectors(fwd, camera.up).normalize();
    up.crossVectors(right, fwd).normalize();

    if (keys.has('KeyW') || keys.has('ArrowUp')) camera.position.addScaledVector(fwd, move);
    if (keys.has('KeyS') || keys.has('ArrowDown')) camera.position.addScaledVector(fwd, -move);
    if (keys.has('KeyD') || keys.has('ArrowRight')) camera.position.addScaledVector(right, move);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) camera.position.addScaledVector(right, -move);
    if (keys.has('KeyR')) camera.position.addScaledVector(up, move);
    if (keys.has('KeyC')) camera.position.addScaledVector(up, -move);
    if (keys.has('KeyE')) camera.rotateZ(-1.2 * dt);
    if (keys.has('KeyQ')) camera.rotateZ(1.2 * dt);
  }

  return {
    controls,
    update,
    setFlying,
    get flying() { return flying; },
    get speedMul() { return speedMul; },
    setMaxDistance(d) { controls.maxDistance = d; }
  };
}
