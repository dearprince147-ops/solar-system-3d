/**
 * Resolves a Chrome/Chromium executable for puppeteer-core.
 *
 * puppeteer-core does not download a browser, so the path has to come from
 * somewhere. Order of preference:
 *   1. $CHROME_PATH (explicit override)
 *   2. $PUPPETEER_EXECUTABLE_PATH (what `puppeteer` full install sets)
 *   3. the usual install locations for the current platform
 *
 * Throws with an actionable message if nothing is found, rather than letting
 * puppeteer fail with a confusing spawn error.
 */
import fs from 'node:fs';

const CANDIDATES = {
  win32: [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    `${process.env.LOCALAPPDATA || ''}\\Google\\Chrome\\Application\\chrome.exe`,
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
  ],
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  ],
  linux: [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    '/usr/bin/microsoft-edge',
  ],
};

export function findChrome() {
  const explicit = process.env.CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH;
  if (explicit) {
    if (!fs.existsSync(explicit)) {
      throw new Error(`CHROME_PATH is set to "${explicit}" but that file does not exist.`);
    }
    return explicit;
  }

  const list = CANDIDATES[process.platform] || CANDIDATES.linux;
  for (const p of list) {
    if (p && fs.existsSync(p)) return p;
  }

  throw new Error(
    'Could not find Chrome/Chromium.\n' +
    'Install Google Chrome, or set CHROME_PATH to a Chromium-based browser, e.g.\n' +
    '  Windows:  set CHROME_PATH=C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe\n' +
    '  macOS:    export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"\n' +
    '  Linux:    export CHROME_PATH=/usr/bin/chromium'
  );
}

/** Shared launch options: software WebGL so the tests run without a GPU. */
export function launchOptions(extraArgs = []) {
  return {
    executablePath: findChrome(),
    headless: 'new',
    args: [
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist', '--no-sandbox',
      ...extraArgs,
    ],
  };
}
