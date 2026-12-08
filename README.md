# Solar System 3D

An accurate, fully offline, single-file 3D solar system simulation.

**Open `Solar System 3D.html` in a browser.** That's the whole install. No server,
no build step, no internet connection, no CDN. One 600 KB HTML file that works
from `file://` and from a USB stick.

![Overview](docs/screenshots/overview.png)

| | |
|---|---|
| ![Earth](docs/screenshots/earth.png) | ![Saturn](docs/screenshots/saturn.png) |
| ![Jupiter](docs/screenshots/jupiter.png) | ![The Sun](docs/screenshots/sun.png) |

## What is in it

- The Sun, all 8 planets, Ceres and Pluto
- 24 moons, including Io, Europa, Ganymede, Callisto, Titan, Enceladus, Triton and Charon
- Rings on Saturn, Uranus and Neptune, with real gap and boundary radii
- The main asteroid belt and the Kuiper Belt
- Halley's Comet, with a coma and separate ion and dust tails
- The ISS, Voyager 1 and Voyager 2
- A 14,000-star sky with spectral-class colours and a faint Milky Way band
- Eclipses: moons pass into their planet's shadow, and cast their own shadows back

Everything is generated procedurally at load time — every texture, every orbit
line, the entire star field. There are no image assets to download.

## How accurate is it

Positions come from the **JPL/Standish "Approximate Positions of the Planets"**
Keplerian elements with secular rates, valid for 1800–2050. They are solved with
a Newton-Raphson Kepler solver, so the planets really are where they are tonight.

Physical data, moon orbital elements and ring boundaries come from the **NASA
NSSDC** planetary and satellite fact sheets. Axial tilts and pole orientations use
**IAU** right ascension and declination of the north pole.

Checked against real values for December 2026:

| Body | Simulated distance from Sun | Actual |
|---|---|---|
| Mercury | 0.4527 AU | 0.4527 AU |
| Venus | 0.7187 AU | 0.7187 AU |
| Earth | 0.9844 AU | 0.9844 AU |
| Mars | 1.6345 AU | 1.6345 AU |
| Jupiter | 5.3283 AU | 5.3283 AU |
| Saturn | 9.4128 AU | 9.4128 AU |
| Uranus | 19.4227 AU | 19.4227 AU |
| Neptune | 29.8761 AU | 29.8761 AU |

## Two scale modes

A real-scale solar system is almost entirely empty space: at true scale the Sun
is a pixel and the planets are invisible. So there are two regimes, blended by a
slider:

- **Explore** (default) — orbits are compressed by a power law and body sizes are
  exaggerated, so the whole system is visible and navigable at once.
- **True Scale** — 1 AU = 100 units, linear, with real relative sizes. Earth is
  0.004259 units across and Neptune orbits at 3006.99.

The transition is a continuous morph, not a cut.

## Controls

| Input | Action |
|---|---|
| Click a body | Focus and follow it |
| Drag | Orbit the camera |
| Scroll | Zoom |
| `F` | Toggle free flight |
| `Space` | Play / pause |
| `O` `L` `B` `G` | Toggle orbits, labels, belts, ecliptic grid |
| `T` | Toggle Explore / True Scale |
| `H` | Show / hide the HUD panel |
| `N` | Overview |
| `Esc` | Deselect |

In free flight:

| Input | Action |
|---|---|
| `W` `A` `S` `D` | Fly |
| `Q` `E` | Roll |
| `R` `C` | Up / down |
| `Shift` | Fly 6x faster |
| Scroll | Adjust flight speed |

The HUD panel on the left holds the navigator tree for every body, plus the
view, camera, scale and system toggles; it can be hidden with `H`. Selecting a
body opens an info panel on the right with live distance and orbital speed
read-outs. The bottom bar has play/pause, time direction, and a warp rate from
real time to 10 years per second.

## Running it

Just open the HTML file. If you would rather serve it:

```bash
npx serve .
```

## Working on the code

The source is split into modules under `src/` and bundled into the single HTML
file by `build.mjs`. The committed `Solar System 3D.html` is generated — edit
`src/`, not the bundle.

```bash
npm install
npm run build     # src/ -> Solar System 3D.html
npm run audit     # fail if the bundle is not fully self-contained
npm test          # build + audit + headless browser smoke test
npm run shots     # regenerate docs/screenshots/
```

The smoke test drives headless Chrome via `puppeteer-core` and needs a
Chrome or Chromium installed. It finds one automatically, or set `CHROME_PATH`:

```bash
export CHROME_PATH=/usr/bin/chromium
```

It runs with software WebGL, so it needs no GPU — but it is slow, and the frame
rates it reports are not representative.

### Layout

| File | Responsibility |
|---|---|
| `src/data.js` | Every physical constant and orbital element |
| `src/orbits.js` | Kepler solver, coordinate transforms, orbit geometry |
| `src/scale.js` | The Explore / True Scale mappings |
| `src/bodies.js` | Scene graph for a body: tilt, mesh, clouds, atmosphere, ring |
| `src/painters.js` | Procedural surface textures, per body |
| `src/textures.js` | Async texture generation and ring/glow textures |
| `src/shaders.js` | Sun, atmosphere, ring, star and comet-tail shaders; eclipse injection |
| `src/starfield.js` | Stars and Milky Way |
| `src/belts.js` | Asteroid and Kuiper belts |
| `src/comet.js`, `src/probes.js` | Halley's Comet, ISS, Voyagers |
| `src/controls.js` | Orbit camera and free flight |
| `src/ui.js` | Navigator, info panel, labels |
| `src/main.js` | Renderer, post-processing, simulation loop |

### Notes for contributors

A few things in here are load-bearing and easy to break:

- The renderer uses a **logarithmic depth buffer**, because the scene spans
  roughly 1e-3 to 1e5 units. Any new custom `ShaderMaterial` must include the
  `logdepthbuf_*` chunks and `<common>`, or it will z-fight.
- Eclipses are computed analytically by injecting GLSL into
  `MeshStandardMaterial` via `onBeforeCompile`, not with shadow maps. See
  `injectLighting` in `src/shaders.js`.
- Orbit lines are authored once in physical units and scaled, never rebuilt per
  frame. Rebuilding them every frame is what makes the scale morph crawl.
- Textures are equirectangular and generated with 3D noise sampled on the unit
  sphere, so the longitude seam takes care of itself. Row 0 of the canvas must be
  the north pole.
- The Sun is deliberately authored saturated and below 1.0. ACES Filmic
  desaturates bright values toward white, so a "physically white" photosphere
  renders as a flat cream disc.

## Licence

MIT — see [LICENSE](LICENSE).

## Credits

- [three.js](https://threejs.org/) r160 for rendering (MIT)
- JPL / E. M. Standish, *Keplerian Elements for Approximate Positions of the Major Planets*
- NASA NSSDC Planetary and Satellite Fact Sheets
- IAU Working Group on Cartographic Coordinates and Rotational Elements
