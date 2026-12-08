/**
 * GLSL shaders.
 *
 * Everything here is written for three.js' logarithmic depth buffer: custom
 * ShaderMaterials must include the logdepthbuf chunks themselves or they will
 * depth-test against the wrong values.
 */
import * as THREE from 'three';

export const OCC_MAX = 8;

/** Uniforms shared by every lit material. The Sun never moves. */
export const SHARED = {
  uSunPos: { value: new THREE.Vector3(0, 0, 0) }
};

const LOG_V_PARS = `
#include <common>
#include <logdepthbuf_pars_vertex>
`;
const LOG_V = `
  #include <logdepthbuf_vertex>
`;
const LOG_F_PARS = `
#include <common>
#include <logdepthbuf_pars_fragment>
`;
const LOG_F = `
  #include <logdepthbuf_fragment>
`;

// ── Sun ────────────────────────────────────────────────────────────────────
export function makeSunMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `${LOG_V_PARS}
      varying vec3 vObj;
      varying vec3 vWorldN;
      varying vec3 vWorldPos;
      void main(){
        vObj = normalize(position);
        vWorldN = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        ${LOG_V}
      }`,
    fragmentShader: `${LOG_F_PARS}
      uniform float uTime;
      varying vec3 vObj;
      varying vec3 vWorldN;
      varying vec3 vWorldPos;

      float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float vnoise(vec3 p){
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z);
      }
      float fbm(vec3 p){
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.07 + 3.1; a *= 0.5; }
        return s;
      }
      float fbm3(vec3 p){
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 3; i++){ s += a * vnoise(p); p = p * 2.07 + 3.1; a *= 0.5; }
        return s;
      }
      // convection granules: nearest feature point in a 2x2x2 neighbourhood.
      // (a full 3x3x3 search costs 3.4x more for a barely visible difference)
      float cells(vec3 p){
        vec3 i = floor(p - 0.5), f = p - i;
        float d = 1.0;
        for (int x = 0; x <= 1; x++)
        for (int y = 0; y <= 1; y++)
        for (int z = 0; z <= 1; z++){
          vec3 g = vec3(float(x), float(y), float(z));
          vec3 o = vec3(hash(i + g), hash(i + g + 17.0), hash(i + g + 41.0));
          d = min(d, length(g + o - f));
        }
        return d;
      }

      void main(){
        ${LOG_F}
        vec3 p = normalize(vObj);
        float t = uTime;

        float gran  = cells(p * 30.0 + vec3(0.0, t * 0.05, 0.0));
        float fine  = fbm(p * 22.0 + vec3(t * 0.07, -t * 0.04, t * 0.03));
        float super = fbm3(p * 4.2 + vec3(t * 0.006, 5.0, 0.0));

        // sunspot groups, confined to a mid-latitude belt
        float lat = abs(p.y);
        float belt = smoothstep(0.62, 0.30, lat) * smoothstep(0.02, 0.12, lat);
        float spotField = fbm3(p * 3.1 + vec3(7.2, 2.9, 11.3));
        float spot = smoothstep(0.62, 0.72, spotField) * belt;
        float umbra = smoothstep(0.68, 0.76, spotField) * belt;

        vec3 N = normalize(vWorldN);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float mu = max(dot(N, V), 0.0);

        float raw = gran * 0.42 + fine * 0.36 + super * 0.26;
        float heat = smoothstep(0.22, 0.72, raw);
        heat = mix(heat, heat * 1.16, smoothstep(0.5, 0.78, super));

        // Authored saturated and below 1.0 on purpose: ACES Filmic desaturates
        // anything bright toward white, so a "physically white" photosphere
        // comes out as a flat cream disc. Deep amber survives the tone curve.
        vec3 hot  = vec3(1.00, 0.78, 0.34);
        vec3 warm = vec3(0.95, 0.46, 0.09);
        vec3 cool = vec3(0.52, 0.12, 0.02);
        vec3 col = mix(cool, hot, heat);
        col = mix(col, warm, 0.42 * (1.0 - heat));

        // Eddington-style limb darkening
        float limb = 0.30 + 0.70 * pow(mu, 0.55);
        col *= limb;
        // faculae brighten toward the limb
        col += vec3(1.0, 0.80, 0.46) * 0.14 * smoothstep(0.6, 0.15, mu) * smoothstep(0.45, 0.7, fine);

        col *= 1.0 - spot * 0.66;
        col *= 1.0 - umbra * 0.32;

        // stays under 1.0 so the tone mapper preserves the granulation
        // instead of clipping the whole disc to white; bloom adds the glare
        col *= 0.96;
        gl_FragColor = vec4(col, 1.0);
      }`
  });
}

// ── Atmosphere ─────────────────────────────────────────────────────────────
/**
 * Halo shell rendered on the back faces of a sphere slightly larger than the
 * planet. Brightness is anchored at the planet's limb and fades to nothing at
 * the shell's edge, and only the sunward side glows.
 *
 * Two things make this look right rather than like a hard-edged disc:
 *
 * 1. The falloff is parameterised by *screen-space radius*, not by cos(angle).
 *    On a sphere cos collapses from its limb value to 0 over the last ~1% of
 *    the radius, so a "smooth" gradient in cos space renders as a crisp-edged
 *    translucent disc. Radius space gives an even fade.
 *
 * 2. Everything is computed in the mesh's own object space. Gas giants are
 *    oblate, so in world space the shell is an ellipsoid and the planet is a
 *    different ellipsoid, and no single radius describes the gap between them.
 *    In object space both are true spheres, so the maths is exact and the
 *    halo hugs the limb all the way round instead of opening a dark gap at
 *    the poles.
 */
export function makeAtmosphereMaterial(color, intensity, shellScale) {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.BackSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
      uShellScale: { value: shellScale },
      uSunPos: SHARED.uSunPos
    },
    vertexShader: `${LOG_V_PARS}
      uniform vec3 uSunPos;
      varying vec3 vPosL;
      varying vec3 vCamL;
      varying vec3 vNormalL;
      varying mat3 vNM;
      varying vec3 vSunDir;
      void main(){
        vPosL = position;
        vNormalL = normal;

        // Decompose modelMatrix into rotation * non-uniform scale, so the
        // camera can be brought into object space without a mat4 inverse.
        vec3 sc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        mat3 R = mat3(modelMatrix[0].xyz / sc.x, modelMatrix[1].xyz / sc.y, modelMatrix[2].xyz / sc.z);
        vec3 centre = modelMatrix[3].xyz;
        vCamL = ((cameraPosition - centre) * R) / sc;

        // inverse-transpose, to carry object-space directions back to world
        vNM = R * mat3(1.0 / sc.x, 0.0, 0.0,  0.0, 1.0 / sc.y, 0.0,  0.0, 0.0, 1.0 / sc.z);
        vSunDir = normalize(uSunPos - centre);

        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
        ${LOG_V}
      }`,
    fragmentShader: `${LOG_F_PARS}
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uShellScale;
      varying vec3 vPosL;
      varying vec3 vCamL;
      varying vec3 vNormalL;
      varying mat3 vNM;
      varying vec3 vSunDir;
      void main(){
        ${LOG_F}
        vec3 V = normalize(vCamL - vPosL);
        vec3 N = normalize(vNormalL);

        // nv is negative on back faces. The ray's perpendicular distance from
        // the centre, as a fraction of the shell radius, is sqrt(1 - nv^2).
        float nv = dot(N, V);
        float sn = sqrt(max(1.0 - nv * nv, 0.0));
        // 1 at the planet's limb, 0 at the shell's silhouette
        float t = clamp((1.0 - sn) / (1.0 - 1.0 / uShellScale), 0.0, 1.0);
        float a = pow(t, 2.2);

        // sunward test evaluated where the ray passes closest to the centre.
        // The window is deliberately tighter than the surface lighting's: a
        // Lambert sphere lit head-on goes dark at its own limb, and a halo that
        // stayed at full strength there reads as a black gap between the planet
        // and its glow.
        vec3 perp = N - nv * V;
        vec3 Nc = normalize(vNM * (perp / max(sn, 1e-4)));
        float day = smoothstep(-0.25, 0.45, dot(Nc, vSunDir));
        gl_FragColor = vec4(uColor, a * uIntensity * day);
      }`
  });
}

// ── Rings ──────────────────────────────────────────────────────────────────
/**
 * Ring material. Lighting is analytical: the planet casts a hard-edged shadow
 * across the rings, and the rings look brighter from the sunlit face than from
 * the unlit one (where only diffuse transmission reaches the eye).
 */
export function makeRingMaterial(tex, opacity) {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTex: { value: tex },
      uOpacity: { value: opacity },
      uCenter: { value: new THREE.Vector3() },
      uRadius: { value: 1 },
      uSunPos: SHARED.uSunPos
    },
    vertexShader: `${LOG_V_PARS}
      varying vec2 vUv;
      varying vec3 vW;
      varying vec3 vNw;
      void main(){
        vUv = uv;
        vNw = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        ${LOG_V}
      }`,
    fragmentShader: `${LOG_F_PARS}
      uniform sampler2D uTex;
      uniform float uOpacity;
      uniform vec3 uCenter;
      uniform float uRadius;
      uniform vec3 uSunPos;
      varying vec2 vUv;
      varying vec3 vW;
      varying vec3 vNw;
      void main(){
        ${LOG_F}
        vec4 t = texture2D(uTex, vec2(vUv.x, 0.5));
        if (t.a < 0.004) discard;

        vec3 toSun = normalize(uSunPos - vW);
        vec3 V = normalize(cameraPosition - vW);
        vec3 n = normalize(vNw);

        // planet shadow: does the ray toward the Sun hit the planet?
        vec3 oc = uCenter - vW;
        float tc = dot(oc, toSun);
        float shadow = 1.0;
        if (tc > 0.0) {
          float d = sqrt(max(dot(oc, oc) - tc * tc, 0.0));
          shadow = smoothstep(uRadius * 0.975, uRadius * 1.03, d);
        }

        // lit face vs unlit face, and how high the Sun sits above the ring plane
        float sSun = dot(n, toSun);
        float sCam = dot(n, V);
        float litFace = step(0.0, sSun * sCam);
        float lit = mix(0.26, 1.0, litFace) * mix(0.62, 1.0, pow(abs(sSun), 0.6));
        // forward scattering: backlit dust glows toward the observer
        float fwd = pow(max(dot(-V, toSun), 0.0), 4.0) * (1.0 - t.a) * 0.9;

        vec3 col = t.rgb * (lit * shadow + fwd);
        gl_FragColor = vec4(col, t.a * uOpacity * mix(0.30, 1.0, shadow));
      }`
  });
}

// ── Stars ──────────────────────────────────────────────────────────────────
export function makeStarMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: 1 } },
    vertexShader: `${LOG_V_PARS}
      attribute float aSize;
      attribute vec3 aColor;
      uniform float uPx;
      varying vec3 vCol;
      void main(){
        vCol = aColor;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPx;
        ${LOG_V}
      }`,
    fragmentShader: `${LOG_F_PARS}
      varying vec3 vCol;
      void main(){
        ${LOG_F}
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, r);
        gl_FragColor = vec4(vCol, a * a);
      }`
  });
}

// ── Belts ──────────────────────────────────────────────────────────────────
/** Keplerian dust belt. Orbital angle is supplied per-particle from the CPU. */
export function makeBeltMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uMix: { value: 0 },
      uPx: { value: 1 },
      uRefDist: { value: 500 }
    },
    vertexShader: `${LOG_V_PARS}
      attribute float aTheta;
      attribute vec4 aOrbit;   // rExplore, rTrue, tan(incl), node
      attribute vec2 aLook;    // size, brightness
      uniform float uMix;
      uniform float uPx;
      uniform float uRefDist;
      varying float vB;
      void main(){
        float r = mix(aOrbit.x, aOrbit.y, uMix);
        float th = aTheta;
        vec3 p = vec3(cos(th) * r, r * aOrbit.z * sin(th - aOrbit.w), sin(th) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 1e-4);
        float px = aLook.x * uPx * sqrt(uRefDist / d);
        gl_PointSize = clamp(px, 1.0, 5.0 * uPx);
        vB = aLook.y * clamp(px, 0.35, 1.0);
        ${LOG_V}
      }`,
    fragmentShader: `${LOG_F_PARS}
      uniform vec3 uColor;
      varying float vB;
      void main(){
        ${LOG_F}
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.1, r);
        gl_FragColor = vec4(uColor, a * vB);
      }`
  });
}

// ── Comet tail ─────────────────────────────────────────────────────────────
export function makeTailMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: 1 } },
    vertexShader: `${LOG_V_PARS}
      attribute vec3 aColor;
      attribute float aSize;
      uniform float uPx;
      varying vec3 vCol;
      void main(){
        vCol = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 1e-4);
        gl_PointSize = clamp(aSize * uPx * 220.0 / d, 1.0, 26.0 * uPx);
        ${LOG_V}
      }`,
    fragmentShader: `${LOG_F_PARS}
      varying vec3 vCol;
      void main(){
        ${LOG_F}
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, r);
        gl_FragColor = vec4(vCol, a * a * 0.55);
      }`
  });
}

// ── Analytic lighting for standard materials ───────────────────────────────
const LIT_PARS = `
  #define OCC_MAX ${OCC_MAX}
  varying vec3 vLitWorldPos;
  uniform vec3 uSunPos;
  uniform vec4 uOcc[OCC_MAX];
  uniform int uOccN;
  uniform vec3 uRingC;
  uniform vec3 uRingNrm;
  uniform float uRingIn;
  uniform float uRingOut;
  uniform sampler2D uRingTex;
  uniform float uRingOn;
  uniform sampler2D uNightTex;
  uniform float uNightOn;
  uniform vec3 uAtmoColor;
  uniform float uAtmoAmt;

  // Fraction of sunlight reaching p past a spherical occluder.
  float litSphereShadow(vec3 p, vec3 sunPos, vec3 c, float r){
    if (r <= 0.0) return 1.0;
    vec3 d = normalize(sunPos - p);
    vec3 oc = c - p;
    float t = dot(oc, d);
    if (t <= 0.0) return 1.0;
    float d2 = dot(oc, oc) - t * t;
    if (d2 > r * r * 1.3) return 1.0;
    return smoothstep(r * 0.93, r * 1.10, sqrt(max(d2, 0.0)));
  }

  // Fraction of sunlight reaching p past the planet's ring plane.
  float litRingShadow(vec3 p, vec3 sunPos){
    vec3 d = normalize(sunPos - p);
    float denom = dot(d, uRingNrm);
    if (abs(denom) < 1e-5) return 1.0;
    float t = dot(uRingC - p, uRingNrm) / denom;
    if (t <= 0.0) return 1.0;
    float r = length(p + d * t - uRingC);
    if (r < uRingIn || r > uRingOut) return 1.0;
    float a = texture2D(uRingTex, vec2((r - uRingIn) / (uRingOut - uRingIn), 0.5)).a;
    return 1.0 - a * 0.88;
  }
`;

const LIT_MAIN = `
  {
    vec3 litToSun = normalize(uSunPos - vLitWorldPos);
    float litShadow = 1.0;
    for (int i = 0; i < OCC_MAX; i++){
      if (i >= uOccN) break;
      litShadow *= litSphereShadow(vLitWorldPos, uSunPos, uOcc[i].xyz, uOcc[i].w);
    }
    if (uRingOn > 0.5) litShadow *= litRingShadow(vLitWorldPos, uSunPos);

    vec3 litN = inverseTransformDirection(normal, viewMatrix);
    vec3 litV = normalize(cameraPosition - vLitWorldPos);
    float litDay = smoothstep(-0.10, 0.20, dot(litN, litToSun));

    outgoingLight *= litShadow;

    // in-scattered light along the limb on the day side
    float litRim = pow(1.0 - clamp(dot(litN, litV), 0.0, 1.0), 3.2);
    outgoingLight += uAtmoColor * litRim * litDay * uAtmoAmt;

    // city lights, visible only on the night side
    if (uNightOn > 0.5) {
      outgoingLight += texture2D(uNightTex, vMapUv).rgb * (1.0 - litDay) * litShadow * 1.4;
    }
  }
`;

/**
 * Patch a MeshStandardMaterial with analytic eclipses and shadowing:
 *  - `occluders`: array of THREE.Vector4 (world xyz, radius) that can shadow it
 *  - `ring`: { center, normal, inner, outer, tex } — its own ring shadows it
 *  - `nightTex`: emissive city-lights map shown on the night side
 *  - `atmo`: [color, amount] — limb scattering on the day side
 * Returns the uniforms object so the caller can update it every frame.
 */
export function injectLighting(mat, opts = {}) {
  const occ = [];
  for (let i = 0; i < OCC_MAX; i++) occ.push(opts.occluders && opts.occluders[i] ? opts.occluders[i] : new THREE.Vector4(0, 0, 0, 0));

  const u = {
    uSunPos: SHARED.uSunPos,
    uOcc: { value: occ },
    uOccN: { value: Math.min(opts.occluders ? opts.occluders.length : 0, OCC_MAX) },
    uRingC: { value: opts.ring ? opts.ring.center : new THREE.Vector3() },
    uRingNrm: { value: opts.ring ? opts.ring.normal : new THREE.Vector3(0, 1, 0) },
    uRingIn: { value: opts.ring ? opts.ring.inner : 0 },
    uRingOut: { value: opts.ring ? opts.ring.outer : 0 },
    uRingTex: { value: opts.ring ? opts.ring.tex : null },
    uRingOn: { value: opts.ring ? 1 : 0 },
    uNightTex: { value: opts.nightTex || null },
    uNightOn: { value: opts.nightTex ? 1 : 0 },
    uAtmoColor: { value: new THREE.Color(opts.atmo ? opts.atmo[0] : '#000000') },
    uAtmoAmt: { value: opts.atmo ? opts.atmo[1] : 0 }
  };
  mat.userData.lit = u;

  const key = `lit:${opts.ring ? 1 : 0}${opts.nightTex ? 1 : 0}${opts.occluders ? 1 : 0}${opts.atmo ? 1 : 0}`;
  mat.customProgramCacheKey = () => key;

  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLitWorldPos;')
      .replace('#include <project_vertex>',
        '#include <project_vertex>\n\tvLitWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + LIT_PARS)
      .replace('#include <opaque_fragment>', LIT_MAIN + '\n#include <opaque_fragment>');
  };
  mat.needsUpdate = true;
  return u;
}
