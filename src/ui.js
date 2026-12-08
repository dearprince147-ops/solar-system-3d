/**
 * HUD: navigator tree, info panel, projected labels, status read-outs.
 */
import * as THREE from 'three';
import { AU_KM, DEG } from './data.js';

const GM_SUN = 1.32712440018e11;   // km^3 / s^2
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _e = new THREE.Vector3();

const $ = id => document.getElementById(id);

export function createUI(ctx) {
  const { bodies, sun, comet, probes, camera, onFocus, earth } = ctx;
  const labelsEl = $('labels');
  const navEl = $('nav');
  const infoEl = $('info');
  const state = { labels: true, selected: null, live: null };

  // ── navigator ───────────────────────────────────────────────────────────
  const groups = [
    { label: 'Star', items: [sun] },
    { label: 'Planets', items: bodies.filter(b => b.type === 'Planet') },
    { label: 'Dwarf Planets', items: bodies.filter(b => b.type === 'Dwarf Planet') },
    { label: 'Moons', items: bodies.filter(b => b.type === 'Moon') }
  ];

  const navItems = new Map();
  navEl.innerHTML = '';
  for (const g of groups) {
    if (!g.items.length) continue;
    const cat = document.createElement('div');
    cat.className = 'navcat';
    const txt = document.createElement('span');
    txt.textContent = `${g.label} (${g.items.length})`;
    const caret = document.createElement('span');
    caret.className = 'caret';
    caret.textContent = '▾';
    cat.append(txt, caret);

    const list = document.createElement('div');
    list.className = 'navlist';
    // moons start collapsed — there are a lot of them
    let open = g.label !== 'Moons';
    list.style.display = open ? 'block' : 'none';
    caret.textContent = open ? '▾' : '▸';
    cat.onclick = () => {
      open = !open;
      list.style.display = open ? 'block' : 'none';
      caret.textContent = open ? '▾' : '▸';
    };

    for (const item of g.items) {
      const btn = document.createElement('button');
      btn.className = 'navitem';
      const dot = document.createElement('span');
      dot.className = 'navdot';
      const c = item.color || '#7aa8dc';
      dot.style.background = c;
      dot.style.color = c;
      const name = document.createElement('span');
      name.textContent = item.name;
      btn.append(dot, name);
      btn.onclick = () => onFocus(item);
      list.appendChild(btn);
      navItems.set(item.id, btn);
    }
    navEl.append(cat, list);
  }

  // ── info panel ──────────────────────────────────────────────────────────
  const fmt = (n, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : '—');
  const fmtKm = km => km >= 1e6 ? `${(km / 1e6).toFixed(3)} million km` : `${Math.round(km).toLocaleString('en-US')} km`;

  function showInfo(b) {
    state.selected = b;
    for (const [id, el] of navItems) el.classList.toggle('active', id === b.id);
    infoEl.style.display = 'block';

    const rows = [];
    if (b.mass) rows.push(['Mass', b.mass]);
    if (b.radius) rows.push(['Radius', b.radius]);
    if (b.gravity) rows.push(['Surface gravity', b.gravity]);
    if (b.temp) rows.push(['Temperature', b.temp]);
    if (b.atmosphere) rows.push(['Atmosphere', b.atmosphere]);
    if (b.oblate) rows.push(['Oblateness', b.oblate.toFixed(4)]);
    if (b.obliquity != null) rows.push(['Axial tilt', `${b.obliquity.toFixed(2)}°`]);
    if (b.rotationHours) {
      rows.push(['Rotation period', `${Math.abs(b.rotationHours).toFixed(2)} h${b.rotationHours < 0 ? ' (retrograde)' : ''}`]);
    }
    if (b.period) {
      const d = Math.abs(b.period);
      rows.push(['Orbital period', d > 900 ? `${(d / 365.25).toFixed(2)} yr` : `${d.toFixed(3)} d`]);
    }
    if (b.el) rows.push(['Semi-major axis', `${b.el[0].toFixed(5)} AU`]);
    if (b.el) rows.push(['Eccentricity', b.el[2].toFixed(5)]);
    if (b.el) rows.push(['Inclination', `${(Math.abs(b.el[4]) < 0.0005 ? 0 : b.el[4]).toFixed(3)}°`]);
    if (b.isMoon) rows.push(['Semi-major axis', `${Math.round(b.aKm).toLocaleString('en-US')} km`]);
    if (b.isMoon && b.e != null) rows.push(['Eccentricity', b.e.toFixed(4)]);
    if (b.isMoon && b.inc != null) rows.push(['Inclination', `${b.inc.toFixed(2)}° (to ${b.parent.name}'s equator)`]);

    const live = b.isStar
      ? [['Distance from Earth', 'id="lvEarth"']]
      : [['Distance from Sun', 'id="lvSun"'], ['Distance from Earth', 'id="lvEarth"'], ['Orbital speed', 'id="lvSpeed"']];

    const moons = b.moons && b.moons.length
      ? `<div class="sub">MOONS (${b.moons.length})</div><div class="moons">${
          b.moons.map(m => `<button class="ctl" data-moon="${m.id}">${m.name}</button>`).join('')}</div>`
      : '';

    infoEl.innerHTML = `
      <div class="top">
        <div>
          <h3>${b.name}</h3>
          <div class="type">${b.type.toUpperCase()}</div>
        </div>
        <button class="ctl mini" id="bCloseInfo" title="Close">✕</button>
      </div>
      ${b.desc ? `<p>${b.desc}</p>` : ''}
      <table>
        ${live.map(([k, v]) => `<tr class="live"><td>${k}</td><td ${v}>—</td></tr>`).join('')}
        ${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}
      </table>
      ${moons}
      <button class="ctl full" id="bFocusBody">Lock camera on ${b.name}</button>
    `;
    $('bCloseInfo').onclick = () => { infoEl.style.display = 'none'; };
    $('bFocusBody').onclick = () => onFocus(b);
    infoEl.querySelectorAll('[data-moon]').forEach(el => {
      el.onclick = () => {
        const m = b.moons.find(x => x.id === el.dataset.moon);
        if (m) onFocus(m);
      };
    });
    updateLive();
  }

  function hideInfo() {
    infoEl.style.display = 'none';
    state.selected = null;
    for (const el of navItems.values()) el.classList.remove('active');
  }

  function updateLive() {
    const b = state.selected;
    if (!b || infoEl.style.display === 'none') return;
    const sunEl = $('lvSun'), earthEl = $('lvEarth'), spdEl = $('lvSpeed');
    const au = earth.auPerUnit || 1;
    if (earthEl) {
      const d = _d.copy(b.worldPos).sub(earth.worldPos).length() * au;
      earthEl.textContent = `${fmt(d, 4)} AU · ${fmtKm(d * AU_KM)}`;
    }
    if (sunEl && !b.isStar) {
      const k = b.isMoon ? b.parent.auPerUnit : b.auPerUnit;
      const d = b.worldPos.length() * (k || au);
      sunEl.textContent = `${fmt(d, 4)} AU · ${fmtKm(d * AU_KM)}`;
    }
    if (spdEl && b.el) {
      // vis-viva: v² = GM (2/r − 1/a)
      const r = b.worldPos.length() * (b.auPerUnit || au) * AU_KM;
      const a = b.el[0] * AU_KM;
      const v2 = GM_SUN * (2 / r - 1 / a);
      spdEl.textContent = v2 > 0 ? `${fmt(Math.sqrt(v2), 2)} km/s` : '—';
    }
  }

  // ── labels ──────────────────────────────────────────────────────────────
  const placed = [];
  const occluders = [sun, ...bodies];

  /**
   * True if the straight line from the camera to `pos` passes through the
   * sphere of any body other than `self`. Without this, a label for something
   * behind Jupiter still renders on top of Jupiter's disc.
   */
  function occluded(pos, self) {
    const cam = camera.position;
    _d.subVectors(pos, cam);
    const len = _d.length();
    if (len < 1e-9) return false;
    _d.multiplyScalar(1 / len);
    for (const b of occluders) {
      if (b === self || !(b.r > 0)) continue;
      _e.subVectors(b.worldPos, cam);
      const t = _e.dot(_d);
      if (t <= 0 || t >= len) continue;      // behind the camera, or past the label
      if (_e.lengthSq() - t * t < b.r * b.r) return true;
    }
    return false;
  }

  function place(el, pos, radius, maxDist, cls, self) {
    if (!state.labels) { el.style.display = 'none'; return; }
    const dist = camera.position.distanceTo(pos);
    if (dist > maxDist) { el.style.display = 'none'; return; }
    _v.copy(pos).project(camera);
    if (_v.z > 1 || _v.z < -1) { el.style.display = 'none'; return; }
    const sx = (_v.x * 0.5 + 0.5) * innerWidth;
    const sy = (-_v.y * 0.5 + 0.5) * innerHeight;
    if (sx < -80 || sx > innerWidth + 80 || sy < -20 || sy > innerHeight + 40) { el.style.display = 'none'; return; }
    if (occluded(pos, self)) { el.style.display = 'none'; return; }

    const pxPerUnit = innerHeight / (2 * Math.tan(camera.fov * DEG / 2));
    const rpx = (radius / dist) * pxPerUnit;
    let top = sy - Math.max(rpx, 1.5) - 4;

    // nudge upward so labels never sit on top of each other
    for (let k = 0; k < 6; k++) {
      let hit = false;
      for (let i = 0; i < placed.length; i++) {
        const p = placed[i];
        if (Math.abs(p.x - sx) < 54 && Math.abs(p.y - top) < 11) { top = p.y - 12; hit = true; }
      }
      if (!hit) break;
    }
    placed.push({ x: sx, y: top });
    if (placed.length > 60) placed.shift();

    if (el._cls !== cls) { el.className = cls; el._cls = cls; }
    el.style.display = 'block';
    el.style.left = `${sx.toFixed(1)}px`;
    el.style.top = `${top.toFixed(1)}px`;
    const fade = THREE.MathUtils.clamp(1.25 - dist / maxDist, 0.3, 1);
    el.style.opacity = fade.toFixed(2);
  }

  function updateLabels() {
    placed.length = 0;
    const sel = state.selected;

    place(sun.label, sun.worldPos, sun.r, 1e9, sel === sun ? 'sun sel' : 'sun', sun);

    for (const b of bodies) {
      if (b.isMoon) {
        const maxD = Math.max(b.r * 160, b.parent.r * 14);
        place(b.label, b.worldPos, b.r, maxD, sel === b ? 'moon sel' : 'moon', b);
      } else {
        place(b.label, b.worldPos, b.r, 1e9, sel === b ? 'sel' : '', b);
      }
    }
    place(comet.label, comet.worldPos, 0.2, 1e9, 'probe', null);
    place(probes.issLabel, probes.worldPos.iss, earth.r * 0.05, Math.max(earth.r * 60, 1e-4), 'probe', null);
    place(probes.v1Label, probes.worldPos.v1, 0.5, 1e9, 'probe', null);
    place(probes.v2Label, probes.worldPos.v2, 0.5, 1e9, 'probe', null);
  }

  // ── status ──────────────────────────────────────────────────────────────
  const dateEl = $('date');
  function updateDate(jd) {
    const ms = (jd - 2440587.5) * 86400000;
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
    const da = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mi = String(d.getUTCMinutes()).padStart(2, '0');
    dateEl.textContent = `${y}-${mo}-${da}  ${hh}:${mi} UTC`;
  }

  return { state, showInfo, hideInfo, updateLive, updateLabels, updateDate, labelsEl };
}
