/**
 * Astronomical data.
 *
 * Planetary orbits : JPL "Approximate Positions of the Planets" (Standish & Williams),
 *                    Table 1 — mean ecliptic & equinox of J2000, valid 1800 AD – 2050 AD.
 *                    a [AU], e, I [deg], L [deg], longPeri [deg], longNode [deg]
 *                    plus rates per Julian century.
 * Physical data    : NASA NSSDC Planetary Fact Sheets.
 * Satellite orbits : NASA NSSDC satellite fact sheets (elements referred to the
 *                    parent's equator, except the Moon which is referred to the ecliptic).
 * Rotation poles   : IAU/IAG Working Group on Cartographic Coordinates and Rotational Elements.
 */

export const AU_KM = 149597870.7;
export const DEG = Math.PI / 180;
export const OBLIQUITY_J2000 = 23.43928 * DEG;

export const SUN = {
  id: 'sun', name: 'Sun', type: 'Star',
  radiusKm: 695700,
  rotationHours: 609.12,        // sidereal, equatorial
  obliquity: 7.25,
  poleRA: 286.13, poleDec: 63.87,
  mass: '1.9885 × 10³⁰ kg',
  radius: '695,700 km',
  gravity: '274.0 m/s²',
  temp: '5,772 K (photosphere)',
  atmosphere: '73.5% H, 24.9% He, 1.6% heavier',
  desc: 'G2V main-sequence star holding 99.86% of the Solar System\'s mass. Hydrogen fuses to helium in its core at ~15.7 million K, releasing 3.8 × 10²⁶ W.'
};

// ── Planets & dwarf planets ────────────────────────────────────────────────
// `el` = [a, aDot, e, eDot, I, IDot, L, LDot, longPeri, longPeriDot, longNode, longNodeDot]
export const PLANETS = [
  {
    id: 'mercury', name: 'Mercury', type: 'Planet',
    el: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749,
         252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
    radiusKm: 2439.7, rotationHours: 1407.6, obliquity: 0.034,
    poleRA: 281.0103, poleDec: 61.4155,
    color: '#a59a8c', orbitColor: 0x9a8f84, tex: 'mercury',
    mass: '3.3011 × 10²³ kg', radius: '2,439.7 km', gravity: '3.70 m/s²',
    temp: '100 – 700 K (−173 to 427 °C)',
    atmosphere: 'Ultra-thin exosphere (O₂, Na, H₂, He, K)',
    desc: 'Smallest planet and the densest after Earth, with an iron core spanning ~85% of its radius. Its 3:2 spin–orbit resonance makes one solar day last 176 Earth days.'
  },
  {
    id: 'venus', name: 'Venus', type: 'Planet',
    el: [0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890,
         181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
    radiusKm: 6051.8, rotationHours: -5832.5, obliquity: 177.36,
    poleRA: 272.76, poleDec: 67.16,
    color: '#e8c27a', orbitColor: 0xd4b16b, tex: 'venus',
    atmo: '#ffd89a', atmoIntensity: 0.9, clouds: 'venus',
    mass: '4.8675 × 10²⁴ kg', radius: '6,051.8 km', gravity: '8.87 m/s²',
    temp: '737 K (464 °C) at the surface',
    atmosphere: '96.5% CO₂, 3.5% N₂, traces of SO₂ / H₂SO₄',
    desc: 'Earth\'s "evil twin". A 92-bar CO₂ atmosphere drives a runaway greenhouse effect, making the surface hotter than Mercury. It rotates backwards, slower than it orbits.'
  },
  {
    id: 'earth', name: 'Earth', type: 'Planet',
    el: [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668,
         100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0.0, 0.0],
    radiusKm: 6371.0, rotationHours: 23.9345, obliquity: 23.4393,
    poleRA: 0, poleDec: 90,
    color: '#5aa2e8', orbitColor: 0x4a8ad6, tex: 'earth',
    atmo: '#6fa8ff', atmoIntensity: 0.85, clouds: 'earth', night: true,
    mass: '5.9722 × 10²⁴ kg', radius: '6,371.0 km', gravity: '9.82 m/s²',
    temp: '184 – 330 K (mean 288 K / 15 °C)',
    atmosphere: '78.08% N₂, 20.95% O₂, 0.93% Ar, 0.04% CO₂',
    desc: 'The only known world with stable liquid-water oceans, plate tectonics, a strong magnetosphere and life. Its 23.44° axial tilt drives the seasons.'
  },
  {
    id: 'mars', name: 'Mars', type: 'Planet',
    el: [1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131,
         -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
    radiusKm: 3389.5, rotationHours: 24.6229, obliquity: 25.19,
    poleRA: 317.681, poleDec: 52.887,
    color: '#d07040', orbitColor: 0xc66b4a, tex: 'mars',
    atmo: '#ff9a66', atmoIntensity: 0.4,
    mass: '6.4169 × 10²³ kg', radius: '3,389.5 km', gravity: '3.73 m/s²',
    temp: '130 – 308 K (mean 214 K / −59 °C)',
    atmosphere: '95.1% CO₂, 2.59% N₂, 1.94% Ar',
    desc: 'The Red Planet — iron-oxide dust covers its surface. Home to Olympus Mons (21.9 km, the tallest volcano known) and Valles Marineris, a canyon system 4,000 km long.'
  },
  {
    id: 'jupiter', name: 'Jupiter', type: 'Planet',
    el: [5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714,
         34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
    radiusKm: 69911, eqKm: 71492, rotationHours: 9.9250, obliquity: 3.13,
    poleRA: 268.057, poleDec: 64.495,
    color: '#d4a878', orbitColor: 0xd0a874, tex: 'jupiter',
    atmo: '#e8c894', atmoIntensity: 0.5, oblate: 0.06487,
    mass: '1.8982 × 10²⁷ kg', radius: '69,911 km (mean)', gravity: '24.79 m/s²',
    temp: '165 K at the 1-bar level',
    atmosphere: '89.8% H₂, 10.2% He, traces of CH₄ / NH₃',
    desc: 'Largest planet — 2.5× the mass of all other planets combined. It spins in under 10 hours, whipping its ammonia clouds into bands and powering the Great Red Spot, a storm larger than Earth.'
  },
  {
    id: 'saturn', name: 'Saturn', type: 'Planet',
    el: [9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609,
         49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
    radiusKm: 58232, eqKm: 60268, rotationHours: 10.656, obliquity: 26.73,
    poleRA: 40.589, poleDec: 83.537,
    color: '#e0c898', orbitColor: 0xdcc590, tex: 'saturn',
    atmo: '#ead4a8', atmoIntensity: 0.42, oblate: 0.09796,
    ring: 'saturn',
    mass: '5.6834 × 10²⁶ kg', radius: '58,232 km (mean)', gravity: '10.44 m/s²',
    temp: '134 K at the 1-bar level',
    atmosphere: '96.3% H₂, 3.25% He, 0.45% CH₄',
    desc: 'Least dense planet — at 0.687 g/cm³ it is less dense than water. Its water-ice rings span 282,000 km yet average only ~10 m thick. A hexagonal jet stream circles its north pole.'
  },
  {
    id: 'uranus', name: 'Uranus', type: 'Planet',
    el: [19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939,
         313.23810451, 428.48202785, 170.95427630, 0.40805281, 74.01692503, 0.04240589],
    radiusKm: 25362, eqKm: 25559, rotationHours: -17.24, obliquity: 97.77,
    poleRA: 257.311, poleDec: -15.175,
    color: '#a8dce8', orbitColor: 0x8ec4d4, tex: 'uranus',
    atmo: '#a8dcf0', atmoIntensity: 0.55, oblate: 0.02293,
    ring: 'uranus',
    mass: '8.6810 × 10²⁵ kg', radius: '25,362 km (mean)', gravity: '8.69 m/s²',
    temp: '76 K (−197 °C) at the 1-bar level',
    atmosphere: '82.5% H₂, 15.2% He, 2.3% CH₄',
    desc: 'Tilted 97.8° — it rolls around the Sun on its side, so each pole spends 42 years in continuous sunlight and 42 in darkness. Methane absorbs red light, giving it a pale cyan hue.'
  },
  {
    id: 'neptune', name: 'Neptune', type: 'Planet',
    el: [30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372,
         -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664],
    radiusKm: 24622, eqKm: 24764, rotationHours: 16.11, obliquity: 28.32,
    poleRA: 299.36, poleDec: 43.46,
    color: '#5f8fdc', orbitColor: 0x557fd0, tex: 'neptune',
    atmo: '#5f8fdc', atmoIntensity: 0.6, oblate: 0.01708,
    ring: 'neptune',
    mass: '1.02413 × 10²⁶ kg', radius: '24,622 km (mean)', gravity: '11.15 m/s²',
    temp: '72 K (−201 °C) at the 1-bar level',
    atmosphere: '80% H₂, 19% He, 1.5% CH₄',
    desc: 'First planet found by mathematical prediction rather than chance observation (1846). It radiates 2.6× the energy it receives from the Sun, powering the fastest winds in the Solar System — over 2,100 km/h.'
  },
  {
    id: 'ceres', name: 'Ceres', type: 'Dwarf Planet',
    // JPL Small-Body Database elements, epoch JD 2451545.0 (J2000)
    el: [2.7675, 0, 0.0758, 0, 10.593, 0, 249.915, 78.21, 153.926, 0, 80.329, 0],
    radiusKm: 469.7, rotationHours: 9.074, obliquity: 4.0,
    poleRA: 291.42, poleDec: 66.76,
    color: '#9a9a8a', orbitColor: 0x8a8a7a, tex: 'ceres',
    mass: '9.3835 × 10²⁰ kg', radius: '469.7 km', gravity: '0.28 m/s²',
    temp: '168 K (−105 °C)',
    atmosphere: 'Transient water vapour',
    desc: 'Largest body in the asteroid belt and the only dwarf planet in the inner Solar System. Bright sodium-carbonate deposits in Occator crater point to recent cryovolcanic activity.'
  },
  {
    id: 'pluto', name: 'Pluto', type: 'Dwarf Planet',
    // NASA NSSDC Pluto mean orbital elements, J2000
    el: [39.48168677, 0, 0.24880766, 0, 17.14175, 0, 238.92881, 145.2, 224.06676, 0, 110.30347, 0],
    radiusKm: 1188.3, rotationHours: -153.2928, obliquity: 119.51,
    poleRA: 132.99, poleDec: -6.16,
    color: '#b8a8a8', orbitColor: 0xa89898, tex: 'pluto',
    atmo: '#9fc4ff', atmoIntensity: 0.15,
    mass: '1.303 × 10²² kg', radius: '1,188.3 km', gravity: '0.62 m/s²',
    temp: '24 – 38 K (−247 to −233 °C)',
    atmosphere: '99% N₂, 0.5% CH₄, 0.05% CO',
    desc: 'Kuiper Belt dwarf planet on a highly eccentric, 17°-inclined orbit. New Horizons revealed nitrogen-ice glaciers in Sputnik Planitia — the bright "heart" of Tombaugh Regio — and water-ice mountains up to 4 km high.'
  }
];

// ── Satellites ─────────────────────────────────────────────────────────────
// a [km], e, inc [deg] relative to the parent equator (Moon: relative to the
// ecliptic), period [days] (sidereal), radius [km] (volumetric mean).
// `tex` selects a surface painter, `node` spreads the orbital plane.
export const MOONS = [
  { id: 'moon', name: 'Moon', parent: 'earth', a: 384400, e: 0.0549, inc: 5.145, node: 125.0446, peri: 318.15, M0: 135.27, period: 27.321661, radiusKm: 1737.4, tex: 'moon', ecliptic: true,
    mass: '7.346 × 10²² kg', gravity: '1.62 m/s²', temp: '95 – 390 K', atmosphere: 'Negligible exosphere',
    desc: 'Earth\'s only natural satellite and the fifth largest in the Solar System. Tidally locked, so the same hemisphere always faces us. Its 5.14° orbital inclination is what makes eclipses possible.' },

  { id: 'phobos', name: 'Phobos', parent: 'mars', a: 9378, e: 0.0151, inc: 1.08, node: 40, peri: 150, M0: 92, period: 0.31891, radiusKm: 11.27, tex: 'asteroid',
    mass: '1.066 × 10¹⁶ kg', gravity: '0.0057 m/s²', temp: '233 K', atmosphere: 'None',
    desc: 'The larger and inner of Mars\'s two moons. It orbits in just 7.6 hours — faster than Mars rotates — so it rises in the west and sets in the east. It is spiralling inward and will break up in ~50 million years.' },
  { id: 'deimos', name: 'Deimos', parent: 'mars', a: 23459, e: 0.0005, inc: 1.79, node: 200, peri: 290, M0: 210, period: 1.26244, radiusKm: 6.2, tex: 'asteroid',
    mass: '1.476 × 10¹⁵ kg', gravity: '0.003 m/s²', temp: '233 K', atmosphere: 'None',
    desc: 'Mars\'s smaller, outer moon. Its orbit is so close to Mars\'s synchronous orbit that it slowly drifts outward, and from the Martian surface it appears nearly motionless in the sky.' },

  { id: 'io', name: 'Io', parent: 'jupiter', a: 421800, e: 0.0041, inc: 0.05, node: 43, peri: 84, M0: 171, period: 1.769138, radiusKm: 1821.6, tex: 'io',
    mass: '8.932 × 10²² kg', gravity: '1.796 m/s²', temp: '90 – 160 K (vents >1,600 K)', atmosphere: 'Thin SO₂',
    desc: 'Most volcanically active body in the Solar System. Tidal heating from its 2:1 resonance with Europa and 4:2 with Ganymede powers over 400 active volcanoes, some throwing sulphur plumes 500 km high.' },
  { id: 'europa', name: 'Europa', parent: 'jupiter', a: 671100, e: 0.0094, inc: 0.47, node: 219, peri: 88, M0: 20, period: 3.551181, radiusKm: 1560.8, tex: 'europa',
    mass: '4.800 × 10²² kg', gravity: '1.314 m/s²', temp: '50 – 125 K', atmosphere: 'Tenous O₂',
    desc: 'Smoothest solid surface in the Solar System, criss-crossed by reddish-brown fractures. Beneath a 15–25 km ice shell lies a global salt-water ocean holding roughly twice the water of all Earth\'s oceans.' },
  { id: 'ganymede', name: 'Ganymede', parent: 'jupiter', a: 1070400, e: 0.0013, inc: 0.20, node: 63, peri: 192, M0: 317, period: 7.154553, radiusKm: 2631.2, tex: 'ganymede',
    mass: '1.4819 × 10²³ kg', gravity: '1.428 m/s²', temp: '70 – 152 K', atmosphere: 'Thin O₂',
    desc: 'Largest moon in the Solar System — bigger than Mercury. It is the only satellite known to generate its own magnetic field, and it too hides a subsurface ocean between layers of ice.' },
  { id: 'callisto', name: 'Callisto', parent: 'jupiter', a: 1882700, e: 0.0074, inc: 0.19, node: 298, peri: 52, M0: 181, period: 16.689017, radiusKm: 2410.3, tex: 'callisto',
    mass: '1.0759 × 10²³ kg', gravity: '1.235 m/s²', temp: '80 – 165 K', atmosphere: 'Thin CO₂ / O₂',
    desc: 'The most heavily cratered object known — its surface is ~4 billion years old and shows almost no geological activity. It orbits outside Jupiter\'s main radiation belts, making it a favoured site for a future base.' },

  { id: 'mimas', name: 'Mimas', parent: 'saturn', a: 185520, e: 0.0202, inc: 1.53, node: 170, peri: 330, M0: 14, period: 0.9424218, radiusKm: 198.7, tex: 'mimas',
    mass: '3.7493 × 10¹⁹ kg', gravity: '0.064 m/s²', temp: '64 K', atmosphere: 'None',
    desc: 'Dominated by Herschel crater, 139 km across — a third of the moon\'s diameter. The impact that made it nearly shattered Mimas, and its 2:1 resonance with ring particles clears the Cassini Division.' },
  { id: 'enceladus', name: 'Enceladus', parent: 'saturn', a: 238020, e: 0.0045, inc: 0.02, node: 40, peri: 120, M0: 200, period: 1.370218, radiusKm: 252.1, tex: 'enceladus',
    mass: '1.0802 × 10²⁰ kg', gravity: '0.113 m/s²', temp: '33 – 145 K', atmosphere: 'Water vapour plumes',
    desc: 'The brightest body in the Solar System (albedo 0.99). Over 100 geysers at its south pole vent water-ice and organic molecules into space, feeding Saturn\'s E ring.' },
  { id: 'tethys', name: 'Tethys', parent: 'saturn', a: 294660, e: 0.0001, inc: 1.86, node: 259, peri: 45, M0: 88, period: 1.887802, radiusKm: 530.7, tex: 'icy',
    mass: '6.174 × 10²⁰ kg', gravity: '0.146 m/s²', temp: '86 K', atmosphere: 'None',
    desc: 'Composed almost entirely of water ice. Ithaca Chasma, a canyon 2,000 km long and 100 km wide, wraps three-quarters of the way around it, and the huge Odysseus crater spans 450 km.' },
  { id: 'dione', name: 'Dione', parent: 'saturn', a: 377400, e: 0.0022, inc: 0.02, node: 290, peri: 245, M0: 245, period: 2.736915, radiusKm: 561.3, tex: 'icy',
    mass: '1.0955 × 10²¹ kg', gravity: '0.232 m/s²', temp: '87 K', atmosphere: 'Trace O₂',
    desc: 'Its trailing hemisphere is streaked with bright ice cliffs hundreds of metres high, formed by ancient tectonic fractures. It is locked in a 2:1 resonance with Enceladus.' },
  { id: 'rhea', name: 'Rhea', parent: 'saturn', a: 527040, e: 0.0010, inc: 0.35, node: 351, peri: 241, M0: 125, period: 4.517500, radiusKm: 763.3, tex: 'icy',
    mass: '2.3065 × 10²¹ kg', gravity: '0.264 m/s²', temp: '76 K', atmosphere: 'Trace O₂ / CO₂',
    desc: 'Saturn\'s second-largest moon. Heavily cratered and made of roughly three-quarters water ice, with bright wispy cliffs on its trailing side.' },
  { id: 'titan', name: 'Titan', parent: 'saturn', a: 1221870, e: 0.0292, inc: 0.33, node: 28, peri: 180, M0: 163, period: 15.945421, radiusKm: 2574.7, tex: 'titan',
    atmo: '#e6a84c', atmoIntensity: 0.85,
    mass: '1.3452 × 10²³ kg', gravity: '1.352 m/s²', temp: '93.7 K (−179.5 °C)', atmosphere: '94.2% N₂, 5.65% CH₄',
    desc: 'The only moon with a thick atmosphere (1.45 bar) and the only world besides Earth with stable liquid on its surface — lakes and seas of liquid methane and ethane, plus methane rain and dunes of hydrocarbon sand.' },
  { id: 'hyperion', name: 'Hyperion', parent: 'saturn', a: 1500930, e: 0.1042, inc: 0.43, node: 224, peri: 69, M0: 40, period: 21.276609, radiusKm: 138.7, tex: 'asteroid',
    mass: '5.584 × 10¹⁸ kg', gravity: '0.02 m/s²', temp: '93 K', atmosphere: 'None',
    desc: 'A chaotic rotator — its tumbling spin is unpredictable because of its irregular, sponge-like shape and its 4:3 resonance with Titan. It is one of the largest bodies in the Solar System with an irregular shape.' },
  { id: 'iapetus', name: 'Iapetus', parent: 'saturn', a: 3560850, e: 0.0283, inc: 14.72, node: 81, peri: 271, M0: 300, period: 79.330183, radiusKm: 734.7, tex: 'iapetus',
    mass: '1.8056 × 10²¹ kg', gravity: '0.223 m/s²', temp: '90 – 130 K', atmosphere: 'None',
    desc: 'Famous for its two-tone surface: one hemisphere is as dark as coal, the other as bright as snow. An equatorial ridge 20 km high and 1,300 km long makes it look like a walnut.' },
  { id: 'phoebe', name: 'Phoebe', parent: 'saturn', a: 12944000, e: 0.164, inc: 174.8, node: 246, peri: 345, M0: 200, period: 548.02, radiusKm: 106.7, tex: 'asteroid',
    mass: '8.292 × 10¹⁸ kg', gravity: '0.039 m/s²', temp: '73 K', atmosphere: 'None',
    desc: 'A captured Kuiper Belt object on a retrograde orbit. Its dark, dusty surface sheds material that drifts inward and paints the leading hemisphere of Iapetus.' },

  { id: 'miranda', name: 'Miranda', parent: 'uranus', a: 129900, e: 0.0013, inc: 4.34, node: 326, peri: 68, M0: 30, period: 1.413479, radiusKm: 235.8, tex: 'icy',
    mass: '6.59 × 10¹⁹ kg', gravity: '0.079 m/s²', temp: '60 K', atmosphere: 'None',
    desc: 'A patchwork world. Verona Rupes, a 20 km-high cliff, is the tallest known cliff in the Solar System — a dropped rock would take about 12 minutes to reach the bottom.' },
  { id: 'ariel', name: 'Ariel', parent: 'uranus', a: 190900, e: 0.0012, inc: 0.04, node: 22, peri: 115, M0: 140, period: 2.520379, radiusKm: 578.9, tex: 'icy',
    mass: '1.353 × 10²¹ kg', gravity: '0.269 m/s²', temp: '60 K', atmosphere: 'None',
    desc: 'The brightest and most geologically active of Uranus\'s moons, cut by an extensive network of fault valleys and resurfaced by icy lava flows.' },
  { id: 'umbriel', name: 'Umbriel', parent: 'uranus', a: 266000, e: 0.0039, inc: 0.13, node: 108, peri: 84, M0: 250, period: 4.144176, radiusKm: 584.7, tex: 'dark',
    mass: '1.172 × 10²¹ kg', gravity: '0.2 m/s²', temp: '75 K', atmosphere: 'None',
    desc: 'The darkest of Uranus\'s major moons, an ancient and heavily cratered body. Its one bright feature is Wunda crater, a ring of bright material near its equator.' },
  { id: 'titania', name: 'Titania', parent: 'uranus', a: 436300, e: 0.0011, inc: 0.08, node: 99, peri: 284, M0: 75, period: 8.705867, radiusKm: 788.9, tex: 'icy',
    mass: '3.400 × 10²¹ kg', gravity: '0.379 m/s²', temp: '70 K', atmosphere: 'Trace CO₂',
    desc: 'Largest moon of Uranus and the eighth largest in the Solar System. Messina Chasma, a canyon system 1,500 km long, records a period of tectonic upheaval.' },
  { id: 'oberon', name: 'Oberon', parent: 'uranus', a: 583500, e: 0.0014, inc: 0.07, node: 279, peri: 104, M0: 190, period: 13.463234, radiusKm: 761.4, tex: 'dark',
    mass: '3.076 × 10²¹ kg', gravity: '0.346 m/s²', temp: '70 K', atmosphere: 'None',
    desc: 'Outermost and second-largest of Uranus\'s major moons. Its heavily cratered surface is the darkest of the five, with dark material welling up through some crater floors.' },

  { id: 'triton', name: 'Triton', parent: 'neptune', a: 354759, e: 0.000016, inc: 157.345, node: 177, peri: 0, M0: 100, period: 5.876854, radiusKm: 1353.4, tex: 'triton',
    atmo: '#cfe4ff', atmoIntensity: 0.3,
    mass: '2.139 × 10²² kg', gravity: '0.779 m/s²', temp: '38 K (−235 °C)', atmosphere: 'Thin N₂, CH₄',
    desc: 'The only large moon in the Solar System on a retrograde orbit — evidence that it was captured from the Kuiper Belt. It has nitrogen geysers 8 km tall and a "cantaloupe" terrain found nowhere else.' },
  { id: 'nereid', name: 'Nereid', parent: 'neptune', a: 5513400, e: 0.7512, inc: 7.23, node: 326, peri: 290, M0: 60, period: 360.13619, radiusKm: 170, tex: 'asteroid',
    mass: '3.1 × 10¹⁹ kg', gravity: '0.07 m/s²', temp: '50 K', atmosphere: 'None',
    desc: 'Has the most eccentric orbit of any known moon (e = 0.75), swinging from 1.4 to 9.7 million km from Neptune. It was probably flung outward when Triton was captured.' },

  { id: 'charon', name: 'Charon', parent: 'pluto', a: 19596, e: 0.0002, inc: 0.08, node: 223, peri: 0, M0: 45, period: 6.3872, radiusKm: 606, tex: 'charon',
    mass: '1.586 × 10²¹ kg', gravity: '0.288 m/s²', temp: '53 K', atmosphere: 'None',
    desc: 'Half the diameter of Pluto — the two are mutually tidally locked, orbiting a barycentre in empty space between them, which is why they are often treated as a binary system. Its north pole is stained dark red by material escaping from Pluto.' }
];

// ── Ring systems ───────────────────────────────────────────────────────────
// Radii in km from the planet's centre, with fractional opacity and colour.
// Sources: NASA NSSDC Saturnian Rings Fact Sheet; USGS Planetary Names.
export const RINGS = {
  saturn: {
    innerKm: 66900, outerKm: 142000,
    bands: [
      // [innerKm, outerKm, opacity, [r,g,b]]
      [66900, 74510, 0.02, [120, 112, 100]],    // D ring — extremely tenuous
      [74658, 91975, 0.26, [128, 120, 108]],    // C ring ("crepe ring")
      [91975, 117507, 0.94, [226, 208, 172]],   // B ring — brightest & densest
      [117507, 122340, 0.05, [96, 90, 80]],     // Cassini Division
      [122340, 133410, 0.72, [204, 188, 158]],  // A ring (inner part)
      [133410, 133745, 0.03, [90, 86, 78]],     // Encke Gap
      [133745, 136487, 0.66, [198, 182, 152]],  // A ring (outer part)
      [136487, 136780, 0.06, [90, 86, 78]],     // Keeler Gap
      [139600, 140100, 0.30, [214, 200, 176]]   // F ring — narrow & dusty
    ]
  },
  uranus: {
    innerKm: 38000, outerKm: 52000,
    bands: [
      [39600, 41500, 0.06, [130, 150, 160]],    // Zeta
      [41840, 41920, 0.10, [140, 160, 170]],    // 6
      [42230, 42310, 0.10, [140, 160, 170]],    // 5
      [42580, 42660, 0.10, [140, 160, 170]],    // 4
      [44720, 44800, 0.14, [150, 170, 180]],    // Alpha
      [45661, 45760, 0.14, [150, 170, 180]],    // Beta
      [47176, 47250, 0.12, [146, 166, 176]],    // Eta
      [47627, 47700, 0.14, [150, 170, 180]],    // Gamma
      [48300, 48390, 0.15, [152, 172, 182]],    // Delta
      [50024, 50090, 0.08, [146, 166, 176]],    // Lambda
      [51149, 51300, 0.42, [176, 196, 206]]     // Epsilon — brightest & widest
    ]
  },
  neptune: {
    innerKm: 41000, outerKm: 64000,
    bands: [
      [41900, 43200, 0.05, [120, 140, 170]],    // Galle
      [53200, 53900, 0.10, [130, 150, 180]],    // Le Verrier
      [53900, 57200, 0.04, [120, 140, 170]],    // Lassell (plateau)
      [57200, 57600, 0.06, [126, 146, 176]],    // Arago
      [62930, 63060, 0.20, [150, 170, 200]]     // Adams
    ]
  }
};

// ── Small bodies ───────────────────────────────────────────────────────────
export const HALLEY = {
  name: "Halley's Comet",
  a: 17.834, e: 0.96714, inc: 162.26, node: 58.42, peri: 111.33,
  periodDays: 27740,
  perihelionJD: 2446470.5   // 1986-02-09.0
};

export const BELTS = {
  asteroid: { rMinAU: 2.06, rMaxAU: 3.27, count: 5200, color: 0xb09a84, seed: 101, size: 1.5, yScale: 1 },
  kuiper: { rMinAU: 30, rMaxAU: 52, count: 5200, color: 0x8fa6c4, seed: 202, size: 1.7, yScale: 2.2 }
};

// Voyager / ISS reference data
export const PROBES = {
  iss: { altitudeKm: 408, periodDays: 0.06430, inclinationDeg: 51.64 },
  voyager1: { launchJD: 2444738.5, speedAUyr: 3.58 },   // 1977-09-05
  voyager2: { launchJD: 2444396.5, speedAUyr: 3.13 }    // 1977-08-20
};
