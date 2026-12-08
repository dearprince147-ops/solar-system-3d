/**
 * Captures screenshots of the running simulation at several viewpoints, and
 * measures the split between JS simulation time and GPU render time.
 */
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchOptions } from './chrome.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(path.join(root, 'Solar System 3D.html')).href;
const outDir = path.join(root, '_shots');
fs.mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch(launchOptions(['--window-size=1280,800']));
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(url, { waitUntil: 'load', timeout: 180000 });
for (let i = 0; i < 300; i++) {
  if (await page.evaluate(() => !!window.SOLAR && document.getElementById('loader').classList.contains('done'))) break;
  await new Promise(r => setTimeout(r, 500));
}
const wait = ms => new Promise(r => setTimeout(r, ms));

// keep the governor from degrading the screenshots
await page.evaluate(() => { SOLAR.quality.level = 99; });
await page.evaluate(() => { document.getElementById('hud').classList.add('hidden'); });

async function shot(name, setup, settle = 2500) {
  await page.evaluate(setup);
  await wait(settle);
  await page.screenshot({ path: path.join(outDir, name + '.png') });
  console.log('shot', name);
}

await shot('01-overview', () => SOLAR.overview());
await shot('02-earth', () => SOLAR.focusOn(SOLAR.planets.find(b => b.id === 'earth')));
await shot('03-saturn', () => SOLAR.focusOn(SOLAR.planets.find(b => b.id === 'saturn')));
await shot('04-jupiter', () => SOLAR.focusOn(SOLAR.planets.find(b => b.id === 'jupiter')));
await shot('05-sun', () => SOLAR.focusOn(SOLAR.sun));
await shot('06-mars', () => SOLAR.focusOn(SOLAR.planets.find(b => b.id === 'mars')));
await shot('07-pluto', () => SOLAR.focusOn(SOLAR.planets.find(b => b.id === 'pluto')));
await shot('08-io', () => SOLAR.focusOn(SOLAR.moons.find(b => b.id === 'io')));

// ── timing split ──────────────────────────────────────────────────────────
await page.evaluate(() => SOLAR.overview());
await wait(1500);
const timing = await page.evaluate(async () => {
  const S = SOLAR;
  const gl = S.renderer.getContext();
  let simMs = 0, renderMs = 0, n = 0;
  // time the two halves separately by patching composer.render
  const orig = S.composer.render.bind(S.composer);
  let t0 = performance.now();
  S.composer.render = () => { const a = performance.now(); orig(); gl.finish(); renderMs += performance.now() - a; };
  const tStart = performance.now();
  await new Promise(res => {
    function tick() {
      const a = performance.now();
      // one simulation step worth of work is already done inside the rAF loop;
      // measure total frame interval instead
      simMs += performance.now() - a;
      n++;
      if (performance.now() - tStart < 4000) requestAnimationFrame(tick); else res();
    }
    requestAnimationFrame(tick);
  });
  S.composer.render = orig;
  const elapsed = performance.now() - tStart;
  return {
    frames: n,
    fps: +(n / (elapsed / 1000)).toFixed(1),
    renderMsPerFrame: +(renderMs / Math.max(n, 1)).toFixed(1),
    qualityLevel: S.quality.level,
    pixelRatio: S.quality.px,
    msaa: S.quality.samples,
    drawCalls: S.renderer.info.render.calls,
    triangles: S.renderer.info.render.triangles,
    points: S.renderer.info.render.points,
    programs: S.renderer.info.programs.length,
    geometries: S.renderer.info.memory.geometries,
    textures: S.renderer.info.memory.textures
  };
});
console.log('timing:', JSON.stringify(timing, null, 2));
console.log('errors:', errors.length, errors.slice(0, 5));

await browser.close();
