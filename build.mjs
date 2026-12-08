/**
 * Bundles src/ plus three.js into ONE self-contained HTML file.
 *
 * The output has no external requests at all: no CDN, no fonts, no images.
 * It runs from a double-click (file://) with no server and no network.
 */
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(root, process.argv[2] || 'Solar System 3D.html');

const result = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  legalComments: 'none',
  write: false,
  logLevel: 'warning'
});

let js = result.outputFiles[0].text;
// an inline <script> must never contain a literal closing tag
js = js.replace(/<\/script/gi, '<\\/script');

const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
const tpl = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');

// function replacers: the bundle contains `$&`-style sequences that a string
// replacement would otherwise interpret
const html = tpl
  .replace('/*__CSS__*/', () => css)
  .replace('/*__JS__*/', () => js);

fs.writeFileSync(out, html);

const kb = n => (n / 1024).toFixed(0) + ' KB';
console.log(`built  ${path.basename(out)}`);
console.log(`  js   ${kb(js.length)}`);
console.log(`  css  ${kb(css.length)}`);
console.log(`  html ${kb(html.length)}`);
console.log(`  external URLs: ${(html.match(/https?:\/\//g) || []).length}`);
