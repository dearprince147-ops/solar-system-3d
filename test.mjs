/**
 * Headless smoke test: loads the built HTML from file:// with the network
 * blocked, captures every console error / page error / failed request, and
 * exercises the main interactions.
 */
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchOptions } from './chrome.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || 'Solar System 3D.html';
const url = pathToFileURL(path.join(root, file)).href;

const browser = await puppeteer.launch(launchOptions(['--window-size=1440,900']));

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

const errors = [], warnings = [], requests = [];
page.on('console', m => {
  const t = m.type();
  if (t === 'error') errors.push(m.text());
  else if (t === 'warning') warnings.push(m.text());
});
page.on('pageerror', e => errors.push('PAGEERROR: ' + (e.stack || e.message)));
page.on('request', r => requests.push(r.url()));

console.log('loading', url);
const t0 = Date.now();
await page.goto(url, { waitUntil: 'load', timeout: 180000 });

// wait for the loader to finish
let ready = false;
for (let i = 0; i < 300; i++) {
  ready = await page.evaluate(() => !!window.SOLAR && document.getElementById('loader').classList.contains('done'));
  if (ready) break;
  await new Promise(r => setTimeout(r, 500));
}
console.log('ready:', ready, 'after', ((Date.now() - t0) / 1000).toFixed(1) + 's');
if (!ready) {
  console.log('loader status:', await page.evaluate(() => document.getElementById('lstatus').textContent));
}

const info = await page.evaluate(() => {
  const S = window.SOLAR;
  if (!S) return null;
  return {
    bodies: S.bodies.length,
    planets: S.planets.length,
    moons: S.moons.length,
    fps: document.getElementById('fps').textContent,
    date: document.getElementById('date').textContent,
    navItems: document.querySelectorAll('.navitem').length,
    labelsVisible: [...document.querySelectorAll('#labels div')].filter(e => e.style.display !== 'none').length,
    earthAU: (() => { const e = S.planets.find(b => b.id === 'earth'); return e.worldPos.length() * e.auPerUnit; })(),
    canvasSize: [S.renderer.domElement.width, S.renderer.domElement.height]
  };
});
console.log('info:', JSON.stringify(info, null, 2));

// ── exercise interactions ────────────────────────────────────────────────
const results = [];
async function check(name, fn) {
  try { const r = await fn(); results.push([name, 'ok', r]); }
  catch (e) { results.push([name, 'FAIL', e.message]); }
}

await check('focus earth', async () => {
  await page.evaluate(() => { const e = SOLAR.planets.find(b => b.id === 'earth'); SOLAR.focusOn(e); });
  await new Promise(r => setTimeout(r, 600));
  return await page.evaluate(() => document.querySelector('#info h3').textContent);
});

await check('focus saturn', async () => {
  await page.evaluate(() => { const b = SOLAR.planets.find(x => x.id === 'saturn'); SOLAR.focusOn(b); });
  await new Promise(r => setTimeout(r, 600));
  return await page.evaluate(() => document.querySelector('#info h3').textContent);
});

await check('focus io (moon)', async () => {
  await page.evaluate(() => { const b = SOLAR.moons.find(x => x.id === 'io'); SOLAR.focusOn(b); });
  await new Promise(r => setTimeout(r, 600));
  return await page.evaluate(() => document.querySelector('#info h3').textContent);
});

await check('focus sun', async () => {
  await page.evaluate(() => SOLAR.focusOn(SOLAR.sun));
  await new Promise(r => setTimeout(r, 600));
  return await page.evaluate(() => document.querySelector('#info h3').textContent);
});

await check('true scale morph', async () => {
  await page.evaluate(() => SOLAR.setScale(true));
  for (let i = 0; i < 60; i++) {
    const m = await page.evaluate(() => SOLAR.mix);
    if (m === 1) break;
    await new Promise(r => setTimeout(r, 500));
  }
  return await page.evaluate(() => {
    const e = SOLAR.planets.find(b => b.id === 'earth');
    const s = SOLAR.planets.find(b => b.id === 'saturn');
    const n = SOLAR.planets.find(b => b.id === 'neptune');
    return {
      mix: SOLAR.mix,
      earthR: +e.r.toFixed(6), expectEarthR: +(6371 / 149597870.7 * 100).toFixed(6),
      earthA: +e.a.toFixed(3), expectEarthA: 100,
      neptuneA: +n.a.toFixed(2), expectNeptuneA: +(30.0699 * 100).toFixed(2),
      saturnRingOuter: +(s.ringDef.outerKm / s.eqKm * s.r).toFixed(4),
      quality: SOLAR.quality.level
    };
  });
});

await check('back to explore', async () => {
  await page.evaluate(() => SOLAR.setScale(false));
  for (let i = 0; i < 60; i++) {
    const m = await page.evaluate(() => SOLAR.mix);
    if (m === 0) break;
    await new Promise(r => setTimeout(r, 500));
  }
  return await page.evaluate(() => {
    const e = SOLAR.planets.find(b => b.id === 'earth');
    return { mix: SOLAR.mix, earthR: +e.r.toFixed(4), earthA: +e.a.toFixed(2) };
  });
});

await check('toggle orbits', async () => {
  await page.click('#tOrbits');
  await new Promise(r => setTimeout(r, 200));
  const off = await page.evaluate(() => SOLAR.bodies.every(b => !b.orbit.visible));
  await page.click('#tOrbits');
  await new Promise(r => setTimeout(r, 200));
  const on = await page.evaluate(() => SOLAR.bodies.every(b => b.orbit.visible));
  return { off, on };
});

await check('free flight on/off', async () => {
  await page.click('#tFly');
  await new Promise(r => setTimeout(r, 300));
  const flying = await page.evaluate(() => SOLAR.rig.flying);
  await page.keyboard.down('KeyW');
  await new Promise(r => setTimeout(r, 400));
  await page.keyboard.up('KeyW');
  await page.click('#tOrbitCam');
  await new Promise(r => setTimeout(r, 300));
  return { flying, backToOrbit: await page.evaluate(() => !SOLAR.rig.flying) };
});

await check('warp + reverse', async () => {
  const before = await page.evaluate(() => document.getElementById('date').textContent);
  await page.select('#warp', '31557600');
  await new Promise(r => setTimeout(r, 1200));
  const after = await page.evaluate(() => document.getElementById('date').textContent);
  await page.click('#bRev');
  await new Promise(r => setTimeout(r, 1200));
  const rev = await page.evaluate(() => document.getElementById('date').textContent);
  await page.click('#bRev');
  await page.select('#warp', '86400');
  return { before, after, rev };
});

await check('overview', async () => {
  await page.click('#bOverview');
  await new Promise(r => setTimeout(r, 500));
  return await page.evaluate(() => document.getElementById('info').style.display);
});

await check('click-to-select', async () => {
  await page.evaluate(() => SOLAR.overview());
  await new Promise(r => setTimeout(r, 400));
  // click on the Sun at the screen centre-ish
  const pos = await page.evaluate(() => {
    const S = SOLAR, v = S.sun.worldPos.clone().project(S.camera);
    return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight];
  });
  await page.mouse.click(pos[0], pos[1]);
  await new Promise(r => setTimeout(r, 400));
  return await page.evaluate(() => document.querySelector('#info h3')?.textContent || 'none');
});

await check('final fps', async () => {
  await new Promise(r => setTimeout(r, 1500));
  return await page.evaluate(() => document.getElementById('fps').textContent);
});

await check('moon nav + labels', async () => {
  return await page.evaluate(() => ({
    navItems: document.querySelectorAll('.navitem').length,
    moonNavItems: [...document.querySelectorAll('.navitem')].filter(e => e.textContent.match(/Io|Europa|Titan|Triton|Charon/)).length,
    types: [...new Set(SOLAR.bodies.map(b => b.type))]
  }));
});

await check('ephemeris sanity', async () => {
  return await page.evaluate(() => {
    const out = {};
    for (const id of ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']) {
      const b = SOLAR.planets.find(x => x.id === id);
      out[id] = +(b.worldPos.length() * b.auPerUnit).toFixed(4);
    }
    return out;
  });
});

await check('comet at aphelion side', async () => {
  return await page.evaluate(() => {
    const c = SOLAR.comet;
    return { au: +(c.worldPos.length() * 17.834 / c.radius).toFixed(2), expect: '~35 AU in late 2026' };
  });
});

await check('moon orbits inside rings', async () => {
  return await page.evaluate(() => {
    const bad = [];
    for (const m of SOLAR.moons) {
      const p = m.parent;
      if (!p.ringDef) continue;
      const ringOuter = p.ringDef.outerKm / p.eqKm * p.r;
      const realRatio = m.aKm / p.eqKm;
      const ringRatio = p.ringDef.outerKm / p.eqKm;
      if (realRatio > ringRatio && m.a < ringOuter) bad.push(`${m.name} a=${m.a.toFixed(2)} < ring ${ringOuter.toFixed(2)}`);
    }
    return { moonsChecked: SOLAR.moons.filter(m => m.parent.ringDef).length, violations: bad };
  });
});

await check('all bodies have finite state', async () => {
  return await page.evaluate(() => {
    const bad = [];
    for (const b of [SOLAR.sun, ...SOLAR.bodies]) {
      for (const k of ['r', 'a']) {
        if (b[k] !== undefined && !Number.isFinite(b[k])) bad.push(`${b.name}.${k}=${b[k]}`);
      }
      const p = b.worldPos;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) bad.push(`${b.name}.worldPos`);
    }
    return { checked: SOLAR.bodies.length + 1, bad };
  });
});

await check('resize', async () => {
  await page.setViewport({ width: 900, height: 600, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 800));
  const r = await page.evaluate(() => ({
    aspect: +SOLAR.camera.aspect.toFixed(4),
    expect: +(innerWidth / innerHeight).toFixed(4),
    canvas: [SOLAR.renderer.domElement.width, SOLAR.renderer.domElement.height]
  }));
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 600));
  return r;
});

await check('narrow / mobile layout', async () => {
  await page.setViewport({ width: 420, height: 780, deviceScaleFactor: 2 });
  await new Promise(r => setTimeout(r, 1200));
  const r = await page.evaluate(() => {
    const hud = document.getElementById('hud').getBoundingClientRect();
    const ctrl = document.getElementById('ctrl').getBoundingClientRect();
    return {
      hudFits: hud.left >= 0 && hud.right <= innerWidth + 1,
      ctrlFits: ctrl.left >= -1 && ctrl.right <= innerWidth + 1,
      canvas: [SOLAR.renderer.domElement.width, SOLAR.renderer.domElement.height],
      px: SOLAR.quality.px
    };
  });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 600));
  return r;
});

await check('labels hidden when occluded by a planet', async () => {
  // Park the camera so Halley's Comet sits directly behind Jupiter, then check
  // its label is suppressed; then move to a clear line of sight. Free-flight
  // mode is used so the orbit rig does not drag the camera back.
  return await page.evaluate(async () => {
    const wait = ms => new Promise(res => setTimeout(res, ms));
    const j = SOLAR.planets.find(b => b.id === 'jupiter');
    const c = SOLAR.comet;
    SOLAR.rig.setFlying(true);

    const dir = j.worldPos.clone().sub(c.worldPos).normalize();   // comet -> jupiter
    SOLAR.camera.position.copy(j.worldPos).addScaledVector(dir, j.r * 6);
    SOLAR.camera.lookAt(j.worldPos);
    await wait(1500);
    const hidden = c.label.style.display === 'none';

    SOLAR.camera.position.copy(j.worldPos).addScaledVector(dir, -j.r * 6);
    SOLAR.camera.lookAt(c.worldPos);
    await wait(1500);
    const visible = c.label.style.display !== 'none';

    SOLAR.rig.setFlying(false);
    return { hiddenWhenBehind: hidden, visibleWhenClear: visible };
  });
});

for (const [n, s, r] of results) console.log(`${s === 'ok' ? 'PASS' : 'FAIL'}  ${n}  ${JSON.stringify(r)}`);

const failed = results.filter(([, s]) => s !== 'ok').map(([n]) => n);
const external = requests.filter(u => !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:'));
console.log('\nrequests:', requests.length, ' external:', external.length, external.slice(0, 5));
console.log('errors:', errors.length);
errors.slice(0, 12).forEach(e => console.log('  ERR', e.slice(0, 400)));
console.log('warnings:', warnings.length);
warnings.slice(0, 6).forEach(w => console.log('  WARN', w.slice(0, 250)));
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);

await browser.close();
process.exit(errors.length || !ready || failed.length || external.length ? 1 : 0);
