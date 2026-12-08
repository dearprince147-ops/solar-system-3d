/**
 * Asserts that the built single-file HTML is genuinely self-contained.
 *
 * "Works offline" is the whole point of this project, and it is easy to break
 * by accident: add one <script src>, one font, one CDN texture, and the file
 * silently stops working on a plane. This fails the build if that happens.
 *
 * Runs in plain Node with no browser, so it is cheap enough for CI.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || 'Solar System 3D.html';
const html = fs.readFileSync(path.join(root, file), 'utf8');

const problems = [];
const notes = [];

// 1. No external sub-resources in the markup.
for (const [what, re] of [
  ['<script src>', /<script[^>]+\bsrc\s*=/gi],
  ['<link href>', /<link[^>]+\bhref\s*=/gi],
  ['<img src>', /<img[^>]+\bsrc\s*=/gi],
  ['<iframe>', /<iframe\b/gi],
  ['@import', /@import\b/gi],
  ['importmap', /<script[^>]+type\s*=\s*["']importmap["']/gi],
]) {
  const hits = html.match(re) || [];
  if (hits.length) problems.push(`${what} x${hits.length}`);
}

// 2. No runtime loaders or network calls in the bundled JS.
for (const [what, re] of [
  ['fetch()', /\bfetch\s*\(/g],
  ['XMLHttpRequest', /XMLHttpRequest/g],
  ['TextureLoader', /TextureLoader/g],
  ['FileLoader', /FileLoader/g],
  ['ImageLoader', /ImageLoader/g],
  ['RGBELoader', /RGBELoader/g],
  ['GLTFLoader', /GLTFLoader/g],
  ['FontLoader', /FontLoader/g],
  ['WebSocket', /WebSocket/g],
  ['importScripts', /importScripts/g],
]) {
  const hits = html.match(re) || [];
  if (hits.length) problems.push(`${what} x${hits.length}`);
}

// 3. Every absolute URL in the file must be inert. The XML namespace and the
//    link inside a three.js console warning are strings, never requested.
const ALLOWED = [
  'http://www.w3.org/1999/xhtml',
  'http://www.w3.org/1999/svg',
  'http://www.w3.org/2000/svg',
];
const urls = [...new Set(html.match(/https?:\/\/[^\s"'`<>)\\]+/g) || [])];
const suspicious = urls.filter(u => !ALLOWED.includes(u.replace(/[.,]$/, '')));
for (const u of suspicious) {
  // three.js embeds a documentation link in a deprecation warning message.
  if (/^https:\/\/(discourse\.threejs\.org|threejs\.org|github\.com\/mrdoob)\//.test(u)) {
    notes.push(`inert link in a console string: ${u}`);
  } else {
    problems.push(`unexpected absolute URL: ${u}`);
  }
}

const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
if (problems.length) {
  console.error(`FAIL  ${file} is not self-contained (${kb} KB):`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
console.log(`OK    ${file} is self-contained (${kb} KB, ${urls.length} inert URL strings)`);
for (const n of notes) console.log('      ' + n);
