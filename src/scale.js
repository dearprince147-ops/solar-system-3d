/**
 * Two distance/size regimes, blended by `mix` (0 = Explore, 1 = True Scale).
 *
 *  EXPLORE  – orbits compressed by a power law so the whole system fits on screen,
 *             body radii compressed by a power law so small moons stay visible.
 *  TRUE     – everything linear: 1 AU = AU_TRUE units and radii in true proportion
 *             to the orbits. Bodies become specks until you fly up to them.
 *
 * Every distance in the scene is `lerp(explore, true, mix)`, so switching modes
 * morphs the whole system smoothly instead of snapping.
 */
import { AU_KM } from './data.js';

export const AU_TRUE = 100;          // scene units per AU in true-scale mode
const ORBIT_BASE = 90;               // scene units at 1 AU in explore mode
const ORBIT_POW = 0.55;
const BODY_K = 0.03157;              // scene units per km^BODY_POW
const BODY_POW = 0.42;               // Sun → 9, Earth → 1.25, Phobos → 0.087
const MOON_POW = 0.45;
export const RING_CLEARANCE = 1.18;  // moons sit at least this far past a ring's outer edge

export const orbitExplore = au => ORBIT_BASE * Math.pow(au, ORBIT_POW);
export const orbitTrue = au => au * AU_TRUE;

export const bodyExplore = km => BODY_K * Math.pow(km, BODY_POW);
export const bodyTrue = km => (km / AU_KM) * AU_TRUE;

/**
 * Visual moon orbit radius in explore mode.
 * Regular moons orbit in their planet's equatorial plane; the compression must
 * keep them outside the ring system and preserve their ordering, so the mapping
 * is anchored at the ring's outer edge and monotonic beyond it.
 */
export function moonExplore(parentR, ratio, ringOuterRatio) {
  if (ringOuterRatio && ratio > ringOuterRatio) {
    return parentR * ringOuterRatio * RING_CLEARANCE * Math.pow(ratio / ringOuterRatio, MOON_POW);
  }
  return parentR * Math.pow(ratio, MOON_POW);
}
export const moonTrue = aKm => (aKm / AU_KM) * AU_TRUE;

export const lerp = (a, b, t) => a + (b - a) * t;
export const mixVal = (explore, true_, mix) => explore + (true_ - explore) * mix;
