import type { ScenePoint } from '../../model/frame';
import { horizonDip } from '../../model/layout';
import { glslFloat } from '@core/scene/shaderPatch';

const DIGITS = 5;
const f = (value: number): string => glslFloat(value, DIGITS);

const LIMB_COSINE = Math.sin(horizonDip());
const SUN_HALF_WIDTH = 0.0046;
const AIR_SCALE = 0.013;

export const NIGHT_LAMPS: readonly ScenePoint[] = [
  [2.4, 3, 4],
  [2.4, 3, -5],
  [-2.4, 3.2, 15],
  [-2.4, 3.2, -16],
  [10.6, -1.2, -5.6],
  [-4, -1.2, 4.6],
  [-14, -1.4, -2.6],
  [-25, -1.4, 3],
];
const NIGHT_LAMP_FADE = 0.22;
const EXCHANGER_LAMP = { at: [5.7, -3, -3.6], level: 4.2, fade: 0.16 } as const;

const SUNLIGHT = /* glsl */ `
vec3 sunThrough(float height) {
float air = exp(-max(height, 0.0) / ${f(AIR_SCALE)});
return smoothstep(-${f(SUN_HALF_WIDTH)}, ${f(SUN_HALF_WIDTH)}, height) * exp(-air * vec3(0.9, 2.2, 5.2));
}
float sunHeight(vec3 sun) { return asin(clamp(sun.y, -1.0, 1.0)) + ${f(horizonDip())}; }
`;

export const RAMP = /* glsl */ `
vec3 infraredRamp(float t) {
vec3 c = mix(vec3(0.030, 0.012, 0.075), vec3(0.215, 0.055, 0.390), smoothstep(0.0, 0.3, t));
c = mix(c, vec3(0.640, 0.150, 0.400), smoothstep(0.25, 0.52, t));
c = mix(c, vec3(0.945, 0.450, 0.200), smoothstep(0.42, 0.62, t));
c = mix(c, vec3(1.000, 0.760, 0.260), smoothstep(0.58, 0.74, t));
return mix(c, vec3(1.000, 0.950, 0.720), smoothstep(0.74, 1.0, t));
}
`;

export const VERTEX_HEAD = /* glsl */ `
attribute vec3 surface;
varying vec3 vSurface;
varying vec3 vSpace;
`;

export const VERTEX_BODY = /* glsl */ `
vSurface = surface;
vSpace = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

export const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vSurface;
varying vec3 vSpace;
uniform vec3 uSun;
uniform vec3 uEarthshine;
uniform float uSunlight;
uniform float uSweep;
uniform float uInfrared;
uniform float uGlow;
uniform float uNight;
#ifdef SPILL
uniform float uSpill;
#endif
${SUNLIGHT}
${RAMP}
const float BOUNCE = 0.085;
const vec3 DAWN = vec3(0.09, 0.16, 0.3);
const float DAWN_REACH = 0.12;
const vec3 MOON = vec3(0.26, 0.34, 0.5);
float groundLight(vec3 d) {
float reach = clamp((1.0 + min(d.y, 0.0)) / ${f(1 - LIMB_COSINE)}, 0.0, 1.0);
vec3 ground = normalize(vec3(d.x, 0.0, d.z) * reach * 0.5 + vec3(0.0, 1.35, 0.0));
return smoothstep(-0.16, 0.5, dot(ground, uSun));
}
float cloudBank(vec3 d) {
#ifdef SOFT
return 0.0;
#else
vec2 p = d.xz / (0.4 - d.y) * 5.0;
p += sin(p.yx * 1.7 + vec2(1.3, 0.4)) * 0.7;
return sin(p.x * 1.9 + sin(p.y * 1.3)) * sin(p.y * 2.3 + 1.0);
#endif
}
vec3 earthAt(vec3 d, float blur) {
float disc = smoothstep(${f(LIMB_COSINE)} - blur, ${f(LIMB_COSINE)} + blur, -d.y);
float haze = 1.0 - smoothstep(${f(LIMB_COSINE)}, 0.95, -d.y);
float clear = 1.0 - smoothstep(0.12, 0.45, blur);
vec3 tone = mix(uEarthshine, vec3(0.74, 0.84, 0.95), haze * 0.5 + 0.75 * clear * cloudBank(d));
return disc * groundLight(d) * tone;
}
vec3 earthOn(vec3 n) {
float c = -n.y;
float seen = max(0.0, 0.285 + 0.44 * c + 0.156 * c * c);
return PI * 2.4 * uEarthshine * groundLight(normalize(vec3(n.x, -0.9, n.z))) * (seen + BOUNCE);
}
vec3 dawnOn(vec3 n) {
float height = sunHeight(uSun) / DAWN_REACH;
vec2 toSun = uSun.xz / max(length(uSun.xz), 0.001);
return DAWN * exp(-height * height) * (0.35 + 0.65 * max(0.0, dot(n, vec3(toSun.x, -0.3, toSun.y))));
}
vec3 moonOn(vec3 n) {
return MOON * (0.22 + 0.78 * max(0.0, dot(n, vec3(-0.36, 0.86, -0.36))));
}
#ifndef SOFT
vec3 lampAt(vec3 place, vec3 n) {
vec3 to = place - vSpace;
float gap = dot(to, to);
return vec3(1.0, 0.88, 0.7) * (0.12 + 0.88 * max(0.0, dot(n, to) / sqrt(gap))) / (1.0 + gap * ${f(NIGHT_LAMP_FADE)});
}
vec3 lampsOn(vec3 n) {
return ${NIGHT_LAMPS.map((place) => `lampAt(vec3(${place.map(f).join(', ')}), n)`).join(' + ')};
}
#endif
float blockedBy(vec3 a, vec3 b, float r, vec3 n) {
vec3 ab = b - a;
vec3 q = a + ab * clamp(dot(vSpace - a, ab) / dot(ab, ab), 0.0, 1.0) - vSpace;
float l = length(q);
q /= l;
return clamp(dot(n, q) * 0.8 + 0.25, 0.0, 1.0) * min(1.0, r * r / (l * l)) * smoothstep(-0.5, 0.6, -q.y);
}
float openToEarth(vec3 n) {
#ifdef SOFT
return 1.0;
#else
float shut = blockedBy(vec3(-36.0, -4.7, 0.0), vec3(12.0, -4.7, 0.0), 2.3, n);
shut = max(shut, blockedBy(vec3(10.6, -4.7, -13.0), vec3(10.6, -4.7, 8.5), 2.3, n));
shut = max(shut, blockedBy(vec3(0.0, 0.0, -44.0), vec3(0.0, 0.0, 44.0), 2.0, n));
return 1.0 - 0.85 * shut;
#endif
}
`;

export const NEAR_DISSOLVE_BODY = /* glsl */ `
#ifndef SOFT
if (!(vSpace.x > 5.0 && vSpace.x < 9.6 && abs(vSpace.z) < 2.6)) {
#ifdef CUT
float reach = 3.0;
#else
float reach = 1.3;
#endif
float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
if (smoothstep(0.45, 1.0, distance(vSpace, cameraPosition) / reach) < grain) discard;
}
#endif
`;

export const ROUGHNESS_BODY = 'roughnessFactor = clamp(roughnessFactor * vSurface.x, 0.04, 1.0);';
export const METALNESS_OR_GLOW_BODY = /* glsl */ `
float ownNightLight = max(vSurface.y - 1.0, 0.0);
metalnessFactor *= min(vSurface.y, 1.0) * step(vSurface.y, 1.0);
totalEmissiveRadiance += diffuseColor.rgb * ownNightLight * uNight;
`;

export const SUN_BODY = /* glsl */ `
vec2 toSun = uSun.xz / max(length(uSun.xz), 0.001);
vec3 sunHere = sunThrough(sunHeight(uSun) + uSweep * dot(vSpace.xz, toSun));
reflectedLight.directDiffuse *= sunHere;
reflectedLight.directSpecular *= sunHere;
#ifdef TRANSLUCENT
reflectedLight.directDiffuse += sunHere * uSunlight * diffuseColor.rgb * 0.1 * max(0.0, -dot(inverseTransformDirection(normal, viewMatrix), uSun));
#endif
vec3 spaceNormal = inverseTransformDirection(normal, viewMatrix);
vec3 mirrored = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
float open = openToEarth(spaceNormal);
`;

export const EARTH_BODY = /* glsl */ `
iblIrradiance += earthOn(spaceNormal) * open + dawnOn(spaceNormal) + moonOn(spaceNormal);
#ifndef SOFT
if (uNight > 0.0) iblIrradiance += uNight * lampsOn(spaceNormal);
#endif
radiance += earthAt(mirrored, 0.03 + material.roughness * 0.75) * mix(open, 1.0, 0.3);
#ifdef SPILL
vec3 toLamp = vec3(${EXCHANGER_LAMP.at.map(f).join(', ')}) - vSpace;
float lampDistance = length(toLamp);
float spill = uSpill * ${f(EXCHANGER_LAMP.level)} / (1.0 + lampDistance * lampDistance * ${f(EXCHANGER_LAMP.fade)});
iblIrradiance += spill * vec3(1.0, 0.94, 0.86) * (0.25 + 0.75 * max(0.0, dot(spaceNormal, toLamp / lampDistance)));
radiance += spill * 0.12;
#endif
`;

export const INFRARED_BODY = /* glsl */ `
if (uInfrared > 0.0) {
float facing = 0.88 + 0.12 * abs(dot(normal, geometryViewDir));
float shade = 0.9 + 0.1 * dot(diffuseColor.rgb, vec3(0.33));
gl_FragColor.rgb = mix(gl_FragColor.rgb, infraredRamp(vSurface.z * uGlow * facing * shade), uInfrared);
}
`;
