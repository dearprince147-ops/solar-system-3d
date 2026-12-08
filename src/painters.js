/**
 * Procedural surface painters.
 *
 * Each painter has the signature (noise, x, y, z, u, v) => [r, g, b, a?]
 * where (x, y, z) is the unit-sphere point being shaded (y = north) and
 * (u, v) are the equirectangular texture coordinates. Sampling 3D noise on the
 * sphere makes every texture seamless across the u wrap for free.
 */
import { mulberry32, fbm, ridged, clamp, lerp, smoothstep, mix3 } from './noise.js';

const TAU = Math.PI * 2;

// ── crater helper ──────────────────────────────────────────────────────────
function makeCraters(seed, count, minSize, maxSize) {
  const r = mulberry32(seed);
  const list = [];
  for (let i = 0; i < count; i++) {
    const th = Math.acos(2 * r() - 1), ph = r() * TAU;
    list.push({
      x: Math.sin(th) * Math.cos(ph), y: Math.cos(th), z: Math.sin(th) * Math.sin(ph),
      s: minSize + Math.pow(r(), 2.6) * (maxSize - minSize),
      depth: 0.55 + r() * 0.45,
      rays: r() < 0.1
    });
  }
  return list;
}

/** Returns [heightDelta, rayBrightness] at a point. */
function craterAt(c, x, y, z, out) {
  const dx = x - c.x, dy = y - c.y, dz = z - c.z;
  const d2 = dx * dx + dy * dy + dz * dz;
  const lim = c.s * (c.rays ? 3.4 : 2.1);
  if (d2 > lim * lim) { out[0] = 0; out[1] = 0; return out; }
  const t = Math.sqrt(d2) / c.s;
  let h = 0;
  if (t < 1) h -= c.depth * 0.5 * (1 - t * t);
  const e = t - 1;
  h += c.depth * 0.34 * Math.exp(-(e * e) * 24);
  out[0] = h;
  out[1] = c.rays && t > 0.9 ? c.depth * 0.5 * Math.exp(-(t - 0.9) * 1.7) : 0;
  return out;
}

const _c = [0, 0];
function craterSum(list, x, y, z) {
  let h = 0, ray = 0;
  for (let i = 0; i < list.length; i++) {
    craterAt(list[i], x, y, z, _c);
    h += _c[0]; ray += _c[1];
  }
  return [h, ray];
}

// ── generic rocky / icy worlds ─────────────────────────────────────────────
function rocky(opts) {
  const craters = makeCraters(opts.seed, opts.craters ?? 46, opts.cMin ?? 0.035, opts.cMax ?? 0.20);
  const [lo, hi] = opts.colors;
  const mare = opts.mare ?? 0;
  return {
    color(n, x, y, z) {
      const base = fbm(n, x * opts.f, y * opts.f, z * opts.f, 6) * 0.5 + 0.5;
      const fine = fbm(n, x * opts.f * 4, y * opts.f * 4, z * opts.f * 4, 3) * 0.12;
      let h = base + fine;
      if (mare > 0) {
        const m = fbm(n, x * 1.5 + 9, y * 1.5, z * 1.5, 4);
        if (m > mare) h *= 0.45 + 0.2 * (1 - smoothstep(mare, mare + 0.25, m));
      }
      const [ch, ray] = craterSum(craters, x, y, z);
      h = clamp(h + ch, 0, 1);
      let c = mix3(lo, hi, h);
      const b = 1 + ray * 1.3;
      return [c[0] * b, c[1] * b, c[2] * b];
    },
    bump(n, x, y, z) {
      const base = fbm(n, x * opts.f, y * opts.f, z * opts.f, 6) * 0.5 + 0.5;
      const [ch] = craterSum(craters, x, y, z);
      return clamp(base + ch * 1.4, 0, 1);
    }
  };
}

export const painters = {
  // ── Mercury: dark, heavily cratered, with bright ray systems ────────────
  mercury: rocky({ seed: 11, f: 2.6, craters: 64, cMin: 0.03, cMax: 0.22, colors: [[70, 64, 58], [176, 168, 158]] }),

  // ── Venus: thick sulphuric-acid cloud deck with chevron banding ─────────
  venus: {
    color(n, x, y, z, u, v) {
      const lat = Math.asin(clamp(y, -1, 1));
      const w1 = fbm(n, x * 1.4, y * 2.6, z * 1.4, 4);
      const w2 = fbm(n, x * 2.4 + w1 * 1.6, y * 3.8, z * 2.4, 4);
      // V-shaped chevrons: shear the longitude by latitude
      const shear = Math.abs(lat) * 1.7;
      const sx = x * Math.cos(shear) - z * Math.sin(shear);
      const sz = x * Math.sin(shear) + z * Math.cos(shear);
      const s = fbm(n, sx * 2.8 + w2 * 1.2, y * 6.5, sz * 2.8, 5) * 0.5 + 0.5;
      const t = clamp(s * 0.8 + 0.2 + 0.1 * Math.cos(lat * 6), 0, 1);
      return [212 + 40 * t, 178 + 46 * t, 118 + 66 * t];
    },
    /** Super-rotating haze that drifts over the surface texture. */
    clouds(n, x, y, z) {
      const lat = Math.asin(clamp(y, -1, 1));
      const w = fbm(n, x * 2 + 60, y * 3, z * 2, 4) * 0.7;
      const s = fbm(n, x * 3 + w, y * 7, z * 3 + w, 5);
      const streak = Math.cos(lat * 4.5) * 0.05;
      const a = smoothstep(-0.05, 0.42, s + streak) * 150;
      return [255, 244, 214, a];
    }
  },

  // ── Earth ───────────────────────────────────────────────────────────────
  earth: {
    /** Shared terrain height so colour, bump and roughness all agree. */
    height(n, x, y, z) {
      const wx = fbm(n, x * 1.2 + 5, y * 1.2, z * 1.2, 4) * 0.7;
      const wy = fbm(n, x * 1.2, y * 1.2 + 5, z * 1.2, 4) * 0.7;
      const wz = fbm(n, x * 1.2, y * 1.2, z * 1.2 + 5, 4) * 0.7;
      const base = fbm(n, x * 1.8 + wx * 0.55, y * 1.8 + wy * 0.55, z * 1.8 + wz * 0.55, 6);
      const det = fbm(n, x * 5.5 + wx * 0.3, y * 5.5 + wy * 0.3, z * 5.5 + wz * 0.3, 4) * 0.16;
      const ridge = (ridged(n, x * 3.2, y * 3.2, z * 3.2, 4) - 0.5) * 0.10;
      return base + det + ridge;
    },
    color(n, x, y, z) {
      const h = painters.earth.height(n, x, y, z);
      const lat = Math.abs(y);
      const moist = fbm(n, x * 3 + 12, y * 3, z * 3, 4);
      const temp = fbm(n, x * 2.2 + 31, y * 2.2, z * 2.2, 3);

      // polar ice, with a ragged edge
      const iceEdge = 0.86 + fbm(n, x * 5, y * 5, z * 5, 3) * 0.08;
      if (lat > iceEdge) {
        const t = clamp((lat - iceEdge) * 10, 0, 1);
        return [226 + 22 * t, 234 + 16 * t, 244 + 10 * t];
      }
      if (h < 0.02) {
        const depth = clamp(-h * 3.2, 0, 1);
        const shelf = smoothstep(-0.06, 0.02, h);
        return [5 + 20 * shelf + 8 * (1 - depth), 28 + 52 * shelf + 30 * (1 - depth), 66 + 70 * shelf + 50 * (1 - depth)];
      }
      if (h < 0.045) return [206, 188, 148];               // beaches
      const elev = clamp((h - 0.045) / 0.42, 0, 1);
      if (elev > 0.70) {
        const t = clamp((elev - 0.70) * 6, 0, 1);
        return [lerp(146, 242, t), lerp(140, 246, t), lerp(134, 252, t)];
      }
      // cold regions are tundra / boreal, warm dry regions are desert
      const cold = smoothstep(0.55, 0.80, lat + temp * 0.08);
      if (moist > 0.08) {
        const c = mix3([30, 84, 34], [64, 122, 44], elev);
        return mix3(c, [96, 104, 86], cold * 0.8);          // forest → taiga
      }
      if (moist > -0.14) {
        const c = mix3([112, 128, 54], [150, 140, 74], elev);
        return mix3(c, [128, 126, 96], cold * 0.8);         // grassland → steppe
      }
      const c = mix3([198, 164, 104], [226, 190, 136], elev);
      return mix3(c, [168, 160, 138], cold * 0.7);         // desert → cold desert
    },
    bump(n, x, y, z) {
      const h = painters.earth.height(n, x, y, z);
      return clamp(0.5 + h * 1.4, 0, 1);
    },
    /** G = roughness, B = metalness. Oceans are glossy so they catch the sun. */
    rough(n, x, y, z) {
      const h = painters.earth.height(n, x, y, z);
      const lat = Math.abs(y);
      const ice = lat > 0.86;
      if (h < 0.02) return [0, 0.32, 0];
      if (ice) return [0, 0.55, 0];
      return [0, 0.92, 0];
    },
    /** City lights: clustered on land, near coasts, in temperate latitudes. */
    night(n, x, y, z) {
      const h = painters.earth.height(n, x, y, z);
      if (h < 0.02) return [0, 0, 0];
      const lat = Math.abs(y);
      if (lat > 0.78) return [0, 0, 0];
      const habit = smoothstep(0.7, 0.25, lat) * smoothstep(0.0, 0.06, h) * (1 - smoothstep(0.35, 0.6, h));
      const cluster = fbm(n, x * 7 + 3, y * 7, z * 7, 4);
      const fine = fbm(n, x * 26, y * 26, z * 26, 3);
      const coast = smoothstep(0.02, 0.10, h) * (1 - smoothstep(0.10, 0.22, h)) * 0.5;
      let d = (cluster * 0.6 + fine * 0.5 + coast) * habit;
      d = smoothstep(0.16, 0.46, d);
      return [255 * d, 198 * d, 110 * d];
    },
    clouds(n, x, y, z) {
      const w = fbm(n, x * 2.2 + 40, y * 2.2, z * 2.2, 4) * 0.6;
      const c = fbm(n, x * 3.4 + w * 1.4, y * 4.2, z * 3.4 + w * 1.4, 6);
      const band = Math.cos(Math.asin(clamp(y, -1, 1)) * 5.5) * 0.06;   // ITCZ + storm tracks
      const t = c + band;
      const a = smoothstep(0.02, 0.34, t) * 235;
      return [255, 255, 255, a];
    }
  },

  // ── Mars ────────────────────────────────────────────────────────────────
  mars: {
    color(n, x, y, z) {
      const lat = Math.abs(y);
      const cap = 0.90 + fbm(n, x * 5, y * 5, z * 5, 3) * 0.045;
      if (lat > cap) return [238, 234, 230];
      const h = fbm(n, x * 2.0, y * 2.0, z * 2.0, 6) * 0.5 + 0.5;
      const d = fbm(n, x * 8, y * 8, z * 8, 4) * 0.14;
      const v = h + d;
      if (v < 0.37) {
        const t = v / 0.37;
        return [86 + 44 * t, 54 + 24 * t, 40 + 18 * t];       // dark basaltic plains
      }
      const t = clamp((v - 0.37) / 0.46, 0, 1);
      return [150 + 78 * t, 88 + 44 * t, 54 + 26 * t];        // rusty highlands
    },
    bump(n, x, y, z) {
      const h = fbm(n, x * 2.0, y * 2.0, z * 2.0, 6) * 0.5 + 0.5;
      const r = ridged(n, x * 4.5, y * 4.5, z * 4.5, 4) * 0.22;
      return clamp(h * 0.8 + r, 0, 1);
    }
  },

  // ── The Moon: grey highlands, dark basaltic maria, bright rays ──────────
  moon: rocky({ seed: 23, f: 2.4, craters: 60, cMin: 0.03, cMax: 0.24, mare: 0.06, colors: [[64, 64, 66], [188, 186, 182]] }),

  // ── Gas giants ──────────────────────────────────────────────────────────
  jupiter: {
    color(n, x, y, z, u) {
      const lat = Math.asin(clamp(y, -1, 1));
      const warp = fbm(n, x * 3, y * 6, z * 3, 4) * 0.05;
      const turb = fbm(n, x * 7 + warp * 9, y * 24, z * 7, 4);
      const t = (lat + warp) / (Math.PI / 2);                 // −1 … 1
      const band = Math.sin(t * 12.5) * 0.5 + Math.sin(t * 27 + 1.3) * 0.22 + Math.sin(t * 5.2 + 0.7) * 0.28;
      let s = clamp(0.5 + band * 0.5 + turb * 0.24, 0, 1);
      // festoons along the equatorial belt edge
      const fest = Math.exp(-(((t - 0.12) / 0.07) ** 2)) * (0.5 + 0.5 * Math.sin(u * TAU * 11 + turb * 4));
      s = clamp(s - fest * 0.22, 0, 1);
      let c = mix3([142, 88, 56], [240, 226, 198], s);
      // polar regions are darker and bluer-grey
      const polar = smoothstep(0.62, 0.95, Math.abs(t));
      c = mix3(c, [120, 116, 112], polar * 0.75);
      // Great Red Spot at ~22° S
      let du = u - 0.63; if (du > 0.5) du -= 1; if (du < -0.5) du += 1;
      const dLon = du * TAU * Math.cos(lat), dLat = lat + 0.384;
      const d = Math.sqrt((dLon / 0.21) ** 2 + (dLat / 0.105) ** 2);
      if (d < 1.35) {
        const m = 1 - smoothstep(0.55, 1.35, d);
        const swirl = fbm(n, x * 9 + d * 3, y * 9, z * 9, 3) * 0.5 + 0.5;
        c = mix3(c, [196 + 30 * swirl, 74 + 26 * swirl, 46 + 18 * swirl], m * 0.92);
      }
      return c;
    }
  },

  saturn: {
    color(n, x, y, z) {
      const lat = Math.asin(clamp(y, -1, 1));
      const warp = fbm(n, x * 2.4, y * 5, z * 2.4, 4) * 0.03;
      const turb = fbm(n, x * 5 + warp * 6, y * 18, z * 5, 4);
      const t = (lat + warp) / (Math.PI / 2);
      const band = Math.sin(t * 15) * 0.42 + Math.sin(t * 31 + 0.9) * 0.16 + Math.sin(t * 6.5 + 2.1) * 0.3;
      const s = clamp(0.55 + band * 0.42 + turb * 0.16, 0, 1);
      let c = mix3([186, 156, 112], [242, 226, 188], s);
      // north polar hexagon: a darker, bluish-grey cap
      const polar = smoothstep(0.80, 0.97, Math.abs(t));
      c = mix3(c, [150, 152, 148], polar * 0.7);
      return c;
    }
  },

  uranus: {
    color(n, x, y, z) {
      const lat = Math.asin(clamp(y, -1, 1));
      const warp = fbm(n, x * 2, y * 4, z * 2, 3) * 0.5;
      const band = Math.sin(lat * 7 + warp) * 0.5 + 0.5;
      const turb = fbm(n, x * 3.5, y * 9, z * 3.5, 4) * 0.5 + 0.5;
      const t = 0.86 + band * 0.08 + turb * 0.06;
      const polar = smoothstep(0.6, 1.0, Math.abs(y)) * 0.08;
      return [146 * t + 20 * polar, 214 * t + 12 * polar, 226 * t + 8 * polar];
    }
  },

  neptune: {
    color(n, x, y, z, u) {
      const lat = Math.asin(clamp(y, -1, 1));
      const warp = fbm(n, x * 2.2, y * 5, z * 2.2, 4) * 0.5;
      const turb = fbm(n, x * 4.5 + warp, y * 14, z * 4.5, 4);
      const band = Math.sin(lat * 9 + warp * 0.6) * 0.5 + 0.5;
      const t = clamp(0.74 + band * 0.16 + turb * 0.14, 0, 1.2);
      let c = [40 * t, 78 * t, 204 * t];
      // Great Dark Spot at ~20° S
      let du = u - 0.36; if (du > 0.5) du -= 1; if (du < -0.5) du += 1;
      const dLon = du * TAU * Math.cos(lat), dLat = lat + 0.35;
      const d = Math.sqrt((dLon / 0.19) ** 2 + (dLat / 0.09) ** 2);
      if (d < 1.3) c = mix3(c, [20, 36, 110], (1 - smoothstep(0.5, 1.3, d)) * 0.8);
      // bright methane-ice cirrus streaks
      const cir = smoothstep(0.32, 0.52, fbm(n, x * 5 + 7, y * 22, z * 5, 4)) * smoothstep(0.75, 0.3, Math.abs(y));
      c = mix3(c, [214, 232, 255], cir * 0.55);
      return c;
    }
  },

  // ── Galilean moons ──────────────────────────────────────────────────────
  io: {
    color(n, x, y, z) {
      const s = fbm(n, x * 3.4, y * 3.4, z * 3.4, 5) * 0.5 + 0.5;
      const p = fbm(n, x * 6 + 9, y * 6, z * 6, 4) * 0.5 + 0.5;
      let c = mix3([196, 128, 34], [246, 226, 122], s);
      c = mix3(c, [232, 240, 226], smoothstep(0.62, 0.9, p) * 0.6);       // SO₂ frost
      // volcanic centres: dark patera with a red halo
      const v = fbm(n, x * 8 + 21, y * 8, z * 8, 3);
      if (v > 0.36) {
        const m = smoothstep(0.36, 0.52, v);
        c = mix3(c, [122, 42, 22], m * 0.75);
        if (v > 0.52) c = mix3(c, [28, 20, 16], smoothstep(0.52, 0.62, v));
      }
      return c;
    },
    bump(n, x, y, z) { return clamp(fbm(n, x * 3.4, y * 3.4, z * 3.4, 5) * 0.5 + 0.5, 0, 1); }
  },

  europa: {
    color(n, x, y, z) {
      const s = fbm(n, x * 4, y * 4, z * 4, 5) * 0.5 + 0.5;
      let c = mix3([196, 184, 160], [240, 236, 226], s);
      // lineae: long thin reddish fractures
      const l1 = ridged(n, x * 3.2 + 3, y * 3.2, z * 3.2, 4);
      const l2 = ridged(n, x * 5.5 + 17, y * 5.5, z * 5.5, 3);
      const crack = Math.max(smoothstep(0.86, 0.97, l1), smoothstep(0.89, 0.98, l2) * 0.7);
      c = mix3(c, [150, 96, 66], crack * 0.72);
      const mott = smoothstep(0.55, 0.8, fbm(n, x * 2.2 + 40, y * 2.2, z * 2.2, 4) * 0.5 + 0.5);
      return mix3(c, [170, 132, 104], mott * 0.3);
    },
    bump(n, x, y, z) {
      const l1 = ridged(n, x * 3.2 + 3, y * 3.2, z * 3.2, 4);
      return clamp(0.6 - smoothstep(0.86, 0.97, l1) * 0.5, 0, 1);
    }
  },

  ganymede: {
    color(n, x, y, z) {
      const terrain = fbm(n, x * 1.7 + 4, y * 1.7, z * 1.7, 5);
      const s = fbm(n, x * 5, y * 5, z * 5, 5) * 0.5 + 0.5;
      const grooved = smoothstep(0.0, 0.18, terrain);                    // light grooved terrain
      let c = mix3([74, 68, 62], [122, 114, 104], s);
      c = mix3(c, [176, 168, 156], grooved * (0.55 + 0.35 * ridged(n, x * 8, y * 8, z * 8, 3)));
      const br = smoothstep(0.72, 0.86, fbm(n, x * 11 + 30, y * 11, z * 11, 3) * 0.5 + 0.5);
      return mix3(c, [236, 232, 226], br * 0.6);                          // bright ice patches
    },
    bump(n, x, y, z) { return clamp(fbm(n, x * 5, y * 5, z * 5, 5) * 0.5 + 0.5, 0, 1); }
  },

  callisto: {
    color(n, x, y, z) {
      const s = fbm(n, x * 3, y * 3, z * 3, 5) * 0.5 + 0.5;
      let c = mix3([52, 46, 40], [104, 92, 80], s);
      const sp = smoothstep(0.70, 0.84, fbm(n, x * 15 + 5, y * 15, z * 15, 3) * 0.5 + 0.5);
      c = mix3(c, [226, 222, 214], sp * 0.85);                            // fresh ice craters
      const pal = smoothstep(0.74, 0.9, fbm(n, x * 4 + 50, y * 4, z * 4, 3) * 0.5 + 0.5);
      return mix3(c, [178, 168, 150], pal * 0.4);                         // bright palimpsests
    },
    bump(n, x, y, z) { return clamp(fbm(n, x * 6, y * 6, z * 6, 5) * 0.5 + 0.5, 0, 1); }
  },

  // ── Saturn's moons ──────────────────────────────────────────────────────
  titan: {
    color(n, x, y, z) {
      const lat = Math.asin(clamp(y, -1, 1));
      const band = Math.sin(lat * 3.2) * 0.5 + 0.5;
      const s = fbm(n, x * 2.2, y * 5, z * 2.2, 4) * 0.5 + 0.5;
      let c = mix3([168, 112, 38], [226, 170, 86], band * 0.6 + s * 0.4);
      // dark north polar hood
      c = mix3(c, [118, 78, 36], smoothstep(0.55, 0.95, y) * 0.6);
      // equatorial dune fields
      const dune = smoothstep(0.30, 0.05, Math.abs(y)) * smoothstep(0.45, 0.7, fbm(n, x * 6, y * 3, z * 6, 3) * 0.5 + 0.5);
      return mix3(c, [120, 82, 40], dune * 0.4);
    }
  },

  enceladus: {
    color(n, x, y, z) {
      const s = fbm(n, x * 4, y * 4, z * 4, 5) * 0.5 + 0.5;
      let c = mix3([214, 220, 228], [250, 252, 255], s);
      // "tiger stripe" fractures near the south pole
      const south = smoothstep(-0.55, -0.9, y);
      const stripe = smoothstep(0.80, 0.94, ridged(n, x * 6, y * 6, z * 6, 3));
      c = mix3(c, [96, 158, 206], stripe * south * 0.85);
      return c;
    },
    bump(n, x, y, z) { return clamp(fbm(n, x * 5, y * 5, z * 5, 5) * 0.5 + 0.5, 0, 1); }
  },

  iapetus: {
    color(n, x, y, z, u) {
      const s = fbm(n, x * 3.5, y * 3.5, z * 3.5, 5) * 0.5 + 0.5;
      // Cassini Regio: the dark leading hemisphere
      let du = u - 0.25; if (du > 0.5) du -= 1; if (du < -0.5) du += 1;
      const lead = smoothstep(0.30, 0.12, Math.abs(du)) * smoothstep(0.92, 0.45, Math.abs(y));
      const bright = mix3([168, 166, 160], [236, 234, 228], s);
      const dark = mix3([34, 28, 24], [72, 60, 50], s);
      return mix3(bright, dark, lead);
    },
    bump(n, x, y, z) { return clamp(fbm(n, x * 4, y * 4, z * 4, 5) * 0.5 + 0.5, 0, 1); }
  },

  mimas: rocky({ seed: 71, f: 3.0, craters: 44, cMin: 0.04, cMax: 0.2, colors: [[96, 94, 92], [196, 194, 190]] }),

  // ── Neptune / Pluto system ──────────────────────────────────────────────
  triton: {
    color(n, x, y, z) {
      const s = fbm(n, x * 3, y * 3, z * 3, 5) * 0.5 + 0.5;
      let c = mix3([196, 176, 172], [238, 224, 218], s);
      // cantaloupe terrain: dense ridged cells
      const cant = ridged(n, x * 7, y * 7, z * 7, 3);
      c = mix3(c, [150, 126, 124], smoothstep(0.45, 0.85, cant) * 0.35);
      // south polar cap with dark nitrogen streaks
      const cap = smoothstep(-0.35, -0.7, y);
      c = mix3(c, [244, 238, 232], cap * 0.7);
      const streak = smoothstep(0.62, 0.8, fbm(n, x * 9, y * 2, z * 9, 3) * 0.5 + 0.5) * cap;
      return mix3(c, [110, 86, 84], streak * 0.55);
    },
    bump(n, x, y, z) { return clamp(ridged(n, x * 7, y * 7, z * 7, 3), 0, 1); }
  },

  pluto: {
    color(n, x, y, z, u) {
      const s = fbm(n, x * 2.6, y * 2.6, z * 2.6, 6) * 0.5 + 0.5;
      let c = mix3([122, 82, 60], [206, 172, 140], s);
      // dark red equatorial maculae (Cthulhu Macula)
      const mac = smoothstep(0.55, 0.8, fbm(n, x * 2 + 14, y * 2, z * 2, 4) * 0.5 + 0.5) * smoothstep(0.42, 0.1, Math.abs(y));
      c = mix3(c, [92, 44, 30], mac * 0.75);
      // Tombaugh Regio — the bright nitrogen-ice "heart"
      let du = u - 0.52; if (du > 0.5) du -= 1; if (du < -0.5) du += 1;
      const lat = Math.asin(clamp(y, -1, 1));
      const d = Math.sqrt(((du * TAU * Math.cos(lat)) / 0.42) ** 2 + ((lat - 0.18) / 0.36) ** 2);
      if (d < 1.25) c = mix3(c, [244, 238, 228], (1 - smoothstep(0.7, 1.25, d)) * 0.9);
      return c;
    },
    bump(n, x, y, z) { return clamp(fbm(n, x * 3.5, y * 3.5, z * 3.5, 5) * 0.5 + 0.5, 0, 1); }
  },

  charon: {
    color(n, x, y, z) {
      const s = fbm(n, x * 3, y * 3, z * 3, 5) * 0.5 + 0.5;
      let c = mix3([92, 88, 86], [176, 172, 168], s);
      // Mordor Macula: dark reddish north polar cap
      const cap = smoothstep(0.62, 0.9, y + fbm(n, x * 4, y * 4, z * 4, 3) * 0.08);
      c = mix3(c, [112, 58, 44], cap * 0.8);
      // Serenity Chasma equatorial canyon
      const ch = smoothstep(0.9, 0.97, ridged(n, x * 3, y * 9, z * 3, 3)) * smoothstep(0.3, 0.05, Math.abs(y));
      return mix3(c, [58, 54, 52], ch * 0.6);
    },
    bump(n, x, y, z) { return clamp(fbm(n, x * 4, y * 4, z * 4, 5) * 0.5 + 0.5, 0, 1); }
  },

  ceres: rocky({ seed: 91, f: 3.0, craters: 54, cMin: 0.04, cMax: 0.22, colors: [[58, 56, 54], [136, 132, 128]] }),

  // ── generic families ────────────────────────────────────────────────────
  icy: rocky({ seed: 57, f: 2.8, craters: 52, cMin: 0.035, cMax: 0.22, colors: [[112, 110, 108], [226, 224, 220]] }),
  dark: rocky({ seed: 63, f: 2.8, craters: 52, cMin: 0.035, cMax: 0.22, colors: [[58, 56, 56], [152, 148, 146]] }),
  asteroid: rocky({ seed: 79, f: 3.4, craters: 34, cMin: 0.05, cMax: 0.26, colors: [[52, 46, 42], [128, 116, 104]] })
};

// Ceres gets its signature bright sodium-carbonate spots in Occator crater.
const _ceresBase = painters.ceres.color;
painters.ceres.color = function (n, x, y, z, u, v) {
  const c = _ceresBase(n, x, y, z, u, v);
  const d = Math.sqrt((x - 0.92) ** 2 + (y - 0.34) ** 2 + (z - 0.18) ** 2);
  if (d < 0.16) {
    const m = 1 - smoothstep(0.03, 0.16, d);
    return [c[0] + (250 - c[0]) * m, c[1] + (250 - c[1]) * m, c[2] + (252 - c[2]) * m];
  }
  return c;
};

/** Texture resolution per body, scaled down on small screens. */
export function texSizeFor(id, radiusKm, small) {
  const big = new Set(['earth', 'jupiter', 'saturn', 'mars', 'venus', 'mercury', 'moon']);
  const mid = new Set(['uranus', 'neptune', 'pluto', 'titan', 'io', 'europa', 'ganymede', 'callisto', 'triton', 'charon', 'iapetus']);
  let s = big.has(id) ? 1024 : mid.has(id) ? 512 : 256;
  if (radiusKm < 400) s = Math.min(s, 256);
  return small ? Math.max(128, s >> 1) : s;
}
