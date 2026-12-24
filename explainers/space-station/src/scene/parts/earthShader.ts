import { glslFloat } from '@core/scene/shaderPatch';
import { EARTH } from '../../model/layout';
import { RAMP } from './spaceShader';

const DIGITS = 6;
const f = (value: number): string => glslFloat(value, DIGITS);

const KM = EARTH.radius / 1000;
const LIFT = EARTH.height / EARTH.radius;
const DRIFT_PER_SECOND = 0.0073;
const START = 13;

export const EARTH_VERTEX = /* glsl */ `
varying vec3 vRay;
void main() {
vRay = position;
gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}
`;

const CONSTANTS = /* glsl */ `
const float KM = ${f(KM)};
const float EYE = ${f(1 + LIFT)};
const float EYE_POWER = ${f(2 * LIFT + LIFT * LIFT)};
const float LIGHT = 1.5;
const float AIR = 7.5;
const float THIN = 0.024;
const vec2 LAND_SHIFT = vec2(0.36, 0.52);
const vec3 MOONLIT = vec3(0.0135, 0.0215, 0.0345);
const vec3 MOONLIT_SEA = vec3(0.0011, 0.0032, 0.0085);
const vec2 MOON_SIDE = vec2(-0.707, -0.707);
const vec3 LIMB = vec3(1.9, 3.5, 6.6);
const vec3 EXTINCTION = vec3(0.034, 0.088, 0.175);
`;

const AIR_AND_SUN = /* glsl */ `
vec3 sunAt(float mu, float km) {
float low = (KM + km) * sqrt(max(0.0, 1.0 - mu * mu)) - KM;
float column = mu > 0.0
? exp(-km / AIR) / (mu + THIN)
: min(400.0, exp(-low / AIR) * 2.0 / THIN - exp(-km / AIR) / (THIN - mu));
return exp(-EXTINCTION * column);
}
vec3 airGlow(float amount, vec3 n, vec3 d, float km) {
float mu = dot(n, uSun);
float ahead = max(dot(d, uSun), 0.0);
float phase = 0.62 + 0.25 * ahead * ahead + 0.9 * pow(ahead, 24.0);
vec3 dusk = vec3(0.15, 0.24, 0.44) * 0.2 * smoothstep(-0.22, 0.02, mu);
vec3 sunny = sunAt(mu, km);
float toward = smoothstep(-0.25, 0.35, dot(d, uSun));
vec3 pale = vec3(1.0, 0.95, 0.92) * dot(sunny, vec3(0.3, 0.4, 0.3)) * smoothstep(-0.08, 0.16, mu);
sunny = mix(pale, sunny, toward);
return (1.0 - exp(-LIMB * amount)) * LIGHT * phase * (sunny + dusk) * vec3(0.86, 0.95, 1.0);
}
`;

const CLOUDS = /* glsl */ `
vec2 turned(vec2 p, float a) {
float c = cos(a);
float s = sin(a);
return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}
vec2 storm(vec2 p, vec2 centre, float size, float turn) {
vec2 q = p - centre;
float r = length(q) / size;
return centre + turned(q, turn * exp(-r * r * 1.6) / (r + 0.35));
}
float cloudAt(vec2 g, out float thin, out float body) {
#ifdef SOFT
vec4 wide = texture2D(uField, g * 0.105 + 0.31);
vec2 p = g + (wide.rb - 0.5) * 0.3;
vec4 mid = texture2D(uField, p * 0.42 + 0.17);
vec4 fine = texture2D(uField, turned(p, 0.42) * vec2(2.6, 3.7));
float cover = 0.8 + (wide.a - 0.5) * 1.5 + (mid.r - 0.5) * 0.75;
float grain = (fine.r - 0.5) * 1.1 + (fine.b - 0.5) * 0.45 + (mid.g - 0.5) * 0.36;
thin = 0.0;
#else
vec2 p = storm(g, vec2(1.25, -1.05), 0.6, 1.5);
p = storm(p, vec2(-1.9, 1.5), 0.8, -1.3);
vec4 wide = texture2D(uField, p * 0.105 + 0.31);
p += (wide.rb - 0.5) * 0.34;
vec4 mid = texture2D(uField, turned(p, 0.5) * vec2(0.34, 0.5) + 0.17);
vec2 blown = p + (mid.rb - 0.5) * 0.05;
vec2 windA = turned(blown, 0.42);
vec2 windB = turned(blown, -0.75);
float shift = smoothstep(0.4, 0.6, wide.g);
vec4 street = mix(texture2D(uField, windA * 0.8), texture2D(uField, windB * 0.95 + 0.4), shift);
vec4 puffs = mix(texture2D(uField, windA * vec2(2.6, 3.7)), texture2D(uField, windB * vec2(2.9, 3.4)), shift);
vec4 fine = texture2D(uField, turned(blown, 1.1) * 8.3);
vec4 grit = texture2D(uField, turned(g, 0.42) * vec2(19.0, 23.0));
float cover = 0.8 + (wide.a - 0.5) * 1.5 + (mid.r - 0.5) * 0.75;
float grain = (puffs.r - 0.5) * 0.62 + (puffs.b - 0.5) * 0.3 + (street.g - 0.5) * 0.36 + (fine.r - 0.5) * 0.6 + (fine.b - 0.5) * 0.24 + (grit.r - 0.5) * 0.34;
thin = smoothstep(0.42, 0.95, street.g + (puffs.r - 0.5) * 0.5 + (fine.r - 0.5) * 0.4) * smoothstep(0.44, 0.7, wide.b) * 0.3;
#endif
body = cover + grain - 0.93;
#ifndef SOFT
float puff = max(fine.r * 0.6 + grit.r * 0.42 - 0.64, 0.0) * smoothstep(0.44, 0.62, wide.r);
body = max(body, 0.0) + min(body, 0.0) * (1.0 - smoothstep(0.0, 0.1, puff)) + puff * 1.5;
#endif
return smoothstep(0.0, 0.3, body) * (0.55 + 0.45 * smoothstep(0.05, 0.6, body + grain * 0.6));
}
`;

const GROUND = /* glsl */ `
vec3 groundAt(vec2 g, float mu, vec3 n, vec3 d, float clear) {
vec4 shape = texture2D(uField, g * 0.082 + LAND_SHIFT);
#ifdef SOFT
vec4 detail = shape.gbar;
vec4 close = detail;
#else
vec4 detail = texture2D(uField, g * 0.9 + 0.4);
vec4 close = texture2D(uField, turned(g, 0.8) * 4.7);
#endif
float height = shape.a + (detail.a - 0.5) * 0.12 + (close.a - 0.5) * 0.05;
float land = smoothstep(0.605, 0.612, height);
float shallow = smoothstep(0.588, 0.61, height);
vec3 sea = mix(vec3(0.006, 0.026, 0.066), vec3(0.012, 0.046, 0.1), detail.r * 0.4 + shape.r * 0.6);
sea = mix(sea, vec3(0.03, 0.17, 0.22), shallow * shallow * 0.6);
float dry = smoothstep(0.4, 0.66, shape.g * 0.45 + detail.r * 0.35 + close.a * 0.25);
vec3 soil = mix(vec3(0.062, 0.1, 0.02), vec3(0.46, 0.345, 0.115), dry);
soil = mix(soil, vec3(0.2, 0.145, 0.045), smoothstep(0.5, 0.75, detail.b * 0.5 + close.b * 0.5));
soil *= 0.45 + detail.r * 0.45 + close.r * 0.7;
#ifdef SOFT
vec3 glint = vec3(0.0);
#else
float shine = max(dot(reflect(d, n), uSun), 0.0);
vec3 glint = vec3(1.0, 0.93, 0.8) * (pow(shine, 40.0) * 0.22 + pow(shine, 260.0) * 0.5) * clear * smoothstep(0.0, 0.2, mu);
#endif
return mix(sea + glint, soil, land);
}
vec3 townsAt(vec2 g) {
#ifdef SOFT
return vec3(0.0);
#else
vec4 shape = texture2D(uField, g * 0.082 + LAND_SHIFT);
vec4 region = texture2D(uField, turned(g, 0.8) * 1.7);
vec4 town = texture2D(uField, turned(g, 0.3) * 5.3);
vec4 street = texture2D(uField, g * 21.0);
float inland = smoothstep(0.604, 0.61, shape.a);
float coast = 1.0 - smoothstep(0.61, 0.635, shape.a);
float crowd = region.r * 0.55 + town.r * 0.75 + 0.1 * coast;
float city = smoothstep(0.8, 1.08, crowd);
float village = smoothstep(0.62, 0.9, crowd) * pow(max(street.r * 1.7 - 0.75, 0.0), 3.0);
return vec3(1.0, 0.56, 0.18) * inland * (village * 0.3 + city * city * (0.2 + 1.1 * street.r * street.r));
#endif
}
`;

export const EARTH_FRAGMENT = /* glsl */ `
uniform sampler2D uField;
uniform vec3 uSun;
uniform float uTime;
uniform float uInfrared;
varying vec3 vRay;
${CONSTANTS}
${RAMP}
${AIR_AND_SUN}
${CLOUDS}
${GROUND}
void main() {
vec3 d = normalize(vRay);
float b = EYE * d.y;
float root = b * b - EYE_POWER;
bool hit = b < 0.0 && root > 0.0;
float reach = -b - sqrt(max(root, 0.0));
vec3 n = normalize(vec3(0.0, EYE, 0.0) + d * reach);
vec2 g = n.xz * KM * 0.001 + vec2(${f(START)} + uTime * ${f(DRIFT_PER_SECOND)}, 0.0);
float mu = dot(n, uSun);
float peak = b < 0.0 ? max(0.0, (EYE * sqrt(max(0.0, 1.0 - d.y * d.y)) - 1.0) * KM) : 1000.0;
vec3 color = vec3(0.0);
float warm = 0.0;
float blur = fwidth(peak);
if (hit) {
float thin;
float body;
float cloud = cloudAt(g, thin, body);
float slope = 0.0;
float shade = 1.0;
#ifndef SOFT
float other;
float ahead;
vec2 toSun = uSun.xz / max(length(uSun.xz), 0.05);
float cover = cloudAt(g + mix(MOON_SIDE, toSun, smoothstep(-0.16, -0.06, mu)) * 0.011, other, ahead);
slope = body - ahead;
shade = 1.0 - 0.5 * cover * (1.0 - smoothstep(0.2, 0.8, mu));
#endif
float up = max(dot(n, -d), 0.0);
vec3 lit = sunAt(mu, 1.0) * pow(max(mu, 0.0), 0.85);
#ifdef SOFT
vec3 top = lit;
#else
vec3 top = sunAt(mu, 9.0) * pow(max(mu + 0.01, 0.0), 0.8);
#endif
vec3 blue = vec3(0.26, 0.38, 0.62) * 0.16 * smoothstep(-0.2, 0.3, mu);
vec3 ground = groundAt(g, mu, n, d, 1.0 - cloud) * (lit * shade + blue);
float low = 1.0 - clamp(mu * 1.6, 0.0, 1.0);
float relief = clamp(0.4 + 0.42 * smoothstep(0.05, 1.0, body) - low * 0.05 + slope * (2.6 + low * 2.4), 0.16, 1.25);
vec3 white = vec3(0.70, 0.71, 0.72) * (top * mix(vec3(0.82, 0.94, 1.12) * relief, vec3(relief), min(relief, 1.0)) + blue * 1.4);
float deck = clamp(cloud + thin * (1.0 - cloud), 0.0, 1.0);
color = (mix(ground, white, deck) + mix(MOONLIT_SEA, MOONLIT * relief, deck)) * LIGHT;
if (mu < 0.02) color += townsAt(g) * (1.0 - deck * 0.85) * smoothstep(0.02, -0.12, mu);
float amount = pow(THIN / (up + THIN), 1.12);
color *= exp(-LIMB * amount * 0.95);
color += airGlow(amount, n, d, 5.0);
warm = 0.14 - cloud * 0.02 - (1.0 - smoothstep(0.0, 0.3, up)) * 0.02;
} else if (peak < 160.0) {
vec3 side = normalize(vec3(d.x, 0.0, d.z)) * sqrt(max(0.0, 1.0 - d.y * d.y)) * -d.y + vec3(0.0, 1.0 - d.y * d.y, 0.0);
color = airGlow(exp(-peak / AIR), normalize(side), d, peak + 5.0);
float below = 92.0 - peak;
float soft = 5.0 + blur * 1.5;
float line = exp(-below * below / (soft * soft)) * 5.0 / soft + 0.3 * smoothstep(-soft, soft, below) * exp(-max(below, 0.0) / 24.0);
color += vec3(0.1, 0.17, 0.07) * 0.1 * line * (1.0 - smoothstep(-0.25, -0.05, dot(normalize(side), uSun)));
warm = 0.12 * exp(-peak / 14.0);
}
float disc = dot(d, uSun);
if (disc > 0.99 && !hit) {
float apart = acos(min(disc, 1.0));
vec3 through = exp(-EXTINCTION * exp(-peak / AIR) * 78.0);
color += through * vec3(1.0, 0.97, 0.9) * (30.0 * smoothstep(0.0052, 0.0044, apart) + 0.5 * exp(-apart * 110.0) + 0.05 * exp(-apart * 28.0));
}
gl_FragColor = vec4(color, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
if (uInfrared > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, infraredRamp(warm), uInfrared);
}
`;
