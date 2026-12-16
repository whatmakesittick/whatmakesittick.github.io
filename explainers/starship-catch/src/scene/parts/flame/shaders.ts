import { glslFloat } from '@core/scene/shaderPatch';
import { DUST, FLAME, GLOW, VAPOUR } from './constants';

const DIGITS = 3;
const DIAMOND = { spacing: 1.9, first: 0.7 } as const;
const BOWL = { spread: 10, dip: 13, sweep: 24, path: 45, flashSweep: 0.75 } as const;

const SHARED = /* glsl */ `
const float PI = 3.14159265;
const float SPACING = ${glslFloat(DIAMOND.spacing, DIGITS)};
const float FIRST = ${glslFloat(DIAMOND.first, DIGITS)};
const float COVER = ${glslFloat(FLAME.cover, DIGITS)};
`;

const NOISE = /* glsl */ `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int octave = 0; octave < 3; octave++) {
    value += amplitude * noise(p);
    p *= 2.03;
    amplitude *= 0.5;
  }
  return value;
}
`;

const OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const BILLBOARD = /* glsl */ `
vec3 billboard(vec3 centre, float size) {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  return centre + (right * position.x + up * position.y) * size;
}
`;

const FLOW_VARYINGS = /* glsl */ `
varying vec3 vView;
varying vec3 vNormal;
varying vec3 vAxis;
varying vec2 vRing;
varying float vDistance;
varying float vShare;
`;

export const CORE_VERTEX = /* glsl */ `
uniform float uLength;
uniform float uExit;
uniform float uSpread;
uniform float uPush;
uniform float uBend;
varying float vHeat;
${FLOW_VARYINGS}
${SHARED}
void main() {
  vec3 base = instanceMatrix[3].xyz;
  vHeat = instanceColor.r;
  float share = pow(max(-position.y, 0.0), 1.5);
  float distance = share * uLength * vHeat;
  float cell = distance / SPACING - FIRST;
  float pinch = 1.0 - 0.3 * pow(cos(PI * cell), 2.0) * step(-0.5, cell) * (1.0 - smoothstep(6.0, 14.0, distance));
  float radius = uExit * pinch + distance * uSpread;
  float swing = distance * share * 0.5;
  vec3 local = vec3(base.x + position.x * radius, base.y - distance, base.z + position.z * radius);
  local.xz += base.xz / max(length(base.xz), 0.5) * uPush * swing;
  local.y += uPush * swing * 0.9;
  local.x += uBend * swing;
  vec4 view = modelViewMatrix * vec4(local, 1.0);
  vView = -view.xyz;
  vNormal = normalMatrix * vec3(position.x, 0.0, position.z);
  vAxis = normalMatrix * vec3(0.0, 1.0, 0.0);
  vRing = position.xz;
  vDistance = distance;
  vShare = share;
  gl_Position = projectionMatrix * view;
}
`;

export const CORE_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uGain;
uniform float uSee;
uniform float uMethane;
uniform vec3 uThroat;
uniform vec3 uCore;
uniform vec3 uTail;
varying float vHeat;
${FLOW_VARYINGS}
${SHARED}
${NOISE}
void main() {
  vec3 toward = normalize(vView);
  float axial = abs(dot(normalize(vAxis), toward));
  float facing = max(abs(dot(normalize(vNormal), toward)), axial);
  float body = facing * facing;
  float cell = vDistance / SPACING - FIRST;
  float throat = exp(-vDistance * 0.9);
  float diamond = pow(0.5 + 0.5 * cos(2.0 * PI * cell), 8.0) * step(-0.5, cell) * (1.0 - smoothstep(5.0 + 3.0 * uMethane, 13.0 + 7.0 * uMethane, vDistance)) * body * (1.0 - smoothstep(0.4, 0.8, axial));
  float flicker = 0.75 + 0.5 * fbm(vRing * 2.0 + vec2(vDistance * 0.15 - uTime * 12.0));
  vec3 colour = mix(uTail, uCore, exp(-vShare * (7.0 - 4.5 * uMethane)));
  colour = mix(colour, uThroat, clamp(throat + diamond, 0.0, 1.0));
  float glow = ((0.08 + 0.34 * exp(-vShare * 2.5)) * (1.0 - 0.65 * uMethane) + 0.5 * throat + 0.9 * diamond) * body * (1.0 - smoothstep(0.5, 1.0, vShare)) * flicker;
  float light = glow * uGain * vHeat * mix(uSee, 1.0, clamp(throat + diamond, 0.0, 1.0));
  gl_FragColor = vec4(colour * light, min(1.0, light * COVER));
  ${OUTPUT}
}
`;

export const ENVELOPE_VERTEX = /* glsl */ `
uniform float uLength;
uniform float uRadius;
uniform float uPush;
uniform float uBend;
uniform float uTime;
uniform float uFlash;
uniform float uMethane;
varying vec3 vWorld;
${FLOW_VARYINGS}
${SHARED}
vec2 profile(float share) {
  float plain = uRadius * (1.0 + 0.35 * sin(PI * min(share * 1.6, 1.0))) + share * uLength * 0.07;
  float bowl = uRadius + ${glslFloat(BOWL.spread, DIGITS)} * pow(share, 0.6);
  float rise = ${glslFloat(BOWL.sweep, DIGITS)} * (1.0 - ${glslFloat(BOWL.flashSweep, DIGITS)} * uFlash) * share * share - ${glslFloat(BOWL.dip, DIGITS)} * 4.0 * share * (1.0 - share);
  return vec2(mix(plain, bowl, uPush), mix(-share * uLength, rise, uPush));
}
void main() {
  float share = max(-position.y, 0.0);
  vec2 here = profile(share);
  vec2 slope = profile(share + 0.01) - here;
  vec2 across = normalize(vec2(-slope.y, slope.x));
  float angle = atan(position.z, position.x);
  float wobble = sin(angle * 5.0 + share * 9.0 - uTime * 4.0) * sin(angle * 3.0 - share * 6.0 + uTime * 3.0);
  float radius = here.x * (1.0 + (0.06 + 0.2 * uPush + 0.1 * uFlash) * wobble * smoothstep(0.0, 0.2, share));
  radius *= (1.0 + 0.6 * uFlash * smoothstep(0.0, 0.3, share)) * (1.0 - 0.4 * uMethane);
  vec3 local = vec3(position.x * radius, here.y, position.z * radius);
  local.x += uBend * share * share * uLength * 0.6;
  vec4 world = modelMatrix * vec4(local, 1.0);
  vWorld = world.xyz;
  vec4 view = viewMatrix * world;
  vView = -view.xyz;
  vNormal = normalMatrix * vec3(position.x * across.x, across.y, position.z * across.x);
  vAxis = normalMatrix * vec3(0.0, 1.0, 0.0);
  vRing = position.xz;
  vDistance = mix(-here.y, share * ${glslFloat(BOWL.path, DIGITS)}, uPush);
  vShare = share;
  gl_Position = projectionMatrix * view;
}
`;

export const ENVELOPE_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uGain;
uniform float uPush;
uniform float uSee;
uniform float uHead;
uniform float uFlash;
uniform float uMethane;
uniform vec3 uFlame;
uniform vec3 uPink;
uniform vec3 uHot;
varying vec3 vWorld;
${FLOW_VARYINGS}
${SHARED}
${NOISE}
void main() {
  vec3 toward = normalize(vView);
  float facing = max(abs(dot(normalize(vNormal), toward)), abs(dot(normalize(vAxis), toward)) * (1.0 - 0.85 * uPush));
  float rim = pow(1.0 - facing, 1.5);
  float turbulence = fbm(vRing * (1.5 + 2.5 * uPush) + vec2(vDistance * (0.07 + 0.08 * uPush) - uTime * 6.0));
  float streaks = fbm(vRing * 5.0 + vec2(vDistance * 0.025 - uTime * 9.0));
  float tongues = smoothstep(0.25 + 0.2 * uPush, 0.75, turbulence);
  vec3 colour = mix(uHot, uFlame, smoothstep(0.0, 0.3, vShare + 0.2 * (turbulence - 0.5) - 0.2 * uPush));
  colour = mix(colour, uPink, smoothstep(0.5, 1.0, vShare));
  colour = mix(colour, mix(uPink, uFlame, smoothstep(0.25, 0.85, vShare)), uMethane);
  float near = mix(0.15, 1.0, smoothstep(15.0, 60.0, length(vWorld - cameraPosition)));
  float shape = smoothstep(0.0, uHead, vShare) * (1.0 - smoothstep(0.3 - 0.15 * uPush, 1.0, vShare));
  float pulse = 0.6 + 0.8 * noise(vec2(vDistance * 0.05 - uTime * 2.5, vShare * 3.0));
  float edge = smoothstep(0.0, 0.5 + 0.3 * uPush, facing + 0.4 * (turbulence - 0.5));
  float lip = 1.0 - uPush * smoothstep(0.3, 0.75, vShare + 1.1 * (0.5 - fbm(vRing * 3.5 + vec2(-uTime * 3.0, vShare))));
  float fade = mix(1.0, ${glslFloat(FLAME.tailShare, DIGITS)}, smoothstep(0.2, 1.0, vShare));
  float glow = (0.24 * pow(facing, 0.8) + 0.16 * rim * streaks) * (0.3 + 1.2 * tongues) * edge * lip * shape * near * pulse * fade;
  float torn = mix(1.0, 2.4 * smoothstep(0.4, 0.65, turbulence), uFlash);
  float light = glow * uGain * uSee * torn * (1.0 + 1.5 * uFlash) * (1.0 - 0.35 * uMethane);
  gl_FragColor = vec4(colour * light, min(1.0, light * COVER * fade));
  ${OUTPUT}
}
`;

export const GLOW_VERTEX = /* glsl */ `
uniform float uFlash;
varying vec2 vPlace;
varying float vHeat;
varying float vAfter;
varying float vFar;
varying float vHalo;
${BILLBOARD}
void main() {
  vec3 centre = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vHalo = step(0.001, instanceColor.b);
  float distance = length(cameraPosition - centre);
  vHeat = instanceColor.r;
  vAfter = instanceColor.g;
  float reach = clamp(${glslFloat(GLOW.perMetre, DIGITS)} * distance, ${glslFloat(GLOW.min, DIGITS)}, ${glslFloat(GLOW.max, DIGITS)});
  float size = mix(mix(${glslFloat(GLOW.afterSize, DIGITS)}, reach * (1.0 + 1.5 * uFlash), vHeat), instanceColor.b * (1.0 + uFlash), vHalo);
  vFar = smoothstep(${glslFloat(GLOW.near, DIGITS)}, ${glslFloat(GLOW.far, DIGITS)}, distance);
  vPlace = position.xy * 2.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(billboard(centre, size), 1.0);
}
`;

export const GLOW_FRAGMENT = /* glsl */ `
uniform float uShare;
uniform float uSee;
uniform vec3 uFlame;
uniform vec3 uHot;
uniform vec3 uEmber;
uniform float uFlash;
varying vec2 vPlace;
varying float vHeat;
varying float vAfter;
varying float vFar;
varying float vHalo;
void main() {
  float spread = dot(vPlace, vPlace);
  float halo = exp(-spread * 5.0) * (1.0 - smoothstep(0.6, 1.0, spread));
  float core = exp(-spread * 30.0);
  core *= 1.0 - vHalo;
  float burn = mix(mix(0.05, 0.9, vFar) * uShare, ${glslFloat(GLOW.haloGain, DIGITS)} * (0.3 + vFar), vHalo);
  vec3 colour = mix(uFlame, uHot, core * vHeat) * vHeat * burn * uSee * (1.0 + 2.0 * uFlash);
  colour += mix(uEmber, uFlame, vAfter * vAfter) * vAfter * (1.0 - vHeat) * 0.9;
  gl_FragColor = vec4(colour * (0.6 * halo + 0.6 * core), 1.0);
  ${OUTPUT}
}
`;

export const PUFF_VERTEX = /* glsl */ `
uniform vec3 uHit;
uniform vec3 uRoot;
uniform float uWarm;
uniform vec3 uSun;
attribute vec4 aPuff;
attribute vec4 aTone;
varying vec2 vPlace;
varying vec4 vTone;
varying float vSeed;
varying float vWarm;
varying vec2 vLight;
varying vec2 vSun;
${BILLBOARD}
void main() {
  vPlace = position.xy * 2.0;
  vTone = aTone;
  vSeed = float(gl_InstanceID) * 7.31;
  vec3 centre = (modelMatrix * vec4(aPuff.xyz, 1.0)).xyz;
  vec3 toward = uHit - centre;
  vec3 root = uRoot - centre;
  if (dot(root, root) < dot(toward, toward)) toward = root;
  float reach = length(toward);
  vWarm = min(1.0, uWarm * ${glslFloat(DUST.warmGain, DIGITS)} * exp(-reach / ${glslFloat(DUST.warmFade, DIGITS)}));
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vLight = vec2(dot(toward, right), dot(toward, up)) / max(reach, 0.001);
  vSun = vec2(dot(uSun, right), dot(uSun, up));
  gl_Position = projectionMatrix * viewMatrix * vec4(billboard(centre, aPuff.w), 1.0);
}
`;

export const PUFF_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uFlame;
varying vec2 vPlace;
varying vec4 vTone;
varying float vSeed;
varying float vWarm;
varying vec2 vLight;
varying vec2 vSun;
${NOISE}
void main() {
  vec2 p = vPlace * 1.8 + vec2(vSeed, vSeed * 0.37 + uTime * 0.08);
  float billow = fbm(p);
  float lobes = noise(vPlace * 1.3 + vSeed * 1.7);
  float spread = length(vPlace);
  float cover = smoothstep(0.95, 0.45, spread + (billow - 0.5) * 1.2 + (lobes - 0.5) * 0.5) * smoothstep(1.0, 0.6, spread);
  float relief = billow - fbm(p - vSun * 0.35);
  float sunlit = clamp(0.45 + 0.45 * dot(vPlace, vSun) + relief * 3.0, 0.0, 1.0);
  float facing = clamp(0.5 + 0.5 * dot(vPlace, vLight) + (billow - fbm(p - vLight * 0.3)) * 2.5, 0.0, 1.0);
  float top = smoothstep(-1.0, 1.0, vPlace.y + (billow - 0.5) * 0.8);
  vec3 air = mix(vec3(0.44, 0.5, 0.62), vec3(1.08, 1.02, 0.9), sunlit * (0.65 + 0.35 * top));
  vec3 shade = vTone.rgb * air * (0.62 + 0.5 * billow);
  vec3 fire = uFlame * vWarm * (0.3 + 0.7 * facing) * (0.4 + billow);
  shade = shade * (1.0 - 0.55 * vWarm) + fire * (vTone.rgb + 0.15);
  gl_FragColor = vec4(shade, vTone.a * cover);
  ${OUTPUT}
}
`;

export const SHEET_VERTEX = /* glsl */ `
varying vec2 vShare;
varying vec3 vWorld;
void main() {
  vShare = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const SHEET_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uGain;
uniform vec3 uCentre;
uniform vec3 uFlame;
uniform vec3 uHot;
uniform vec3 uEmber;
varying vec2 vShare;
varying vec3 vWorld;
${NOISE}
void main() {
  vec2 offset = vWorld.xz - uCentre.xz;
  vec2 direction = offset / max(length(offset), 0.001);
  float lip = vShare.y;
  float rush = fbm(direction * 5.0 + vec2(lip * 3.0 - uTime * 3.5));
  float tongues = smoothstep(0.42, 0.8, fbm(direction * 8.0 + vec2(lip * 1.5 - uTime * 2.2, 0.0)));
  float edge = 0.35 + 0.65 * fbm(direction * 2.6 + vec2(uTime * 0.5, 3.0));
  float reach = 1.0 - smoothstep(edge * 0.45, edge, lip + 0.25 * (rush - 0.5));
  float heat = lip + 0.3 * (rush - 0.5);
  vec3 colour = mix(uHot, uFlame, smoothstep(0.05, 0.45, heat));
  colour = mix(colour, uEmber, smoothstep(0.4, 0.9, heat));
  float glow = (0.12 + 0.88 * tongues) * (0.35 + rush) * reach * smoothstep(0.05, 0.3, lip);
  gl_FragColor = vec4(colour * glow * uGain, 1.0);
  ${OUTPUT}
}
`;

const VAPOUR_VARYINGS = /* glsl */ `
uniform vec3 uWind;
varying float vAlong;
varying float vEdge;
varying vec2 vRing;
`;

export const COLLAR_VERTEX = /* glsl */ `
${VAPOUR_VARYINGS}
void main() {
  float along = position.y;
  float radius = ${glslFloat(VAPOUR.collar.radius, DIGITS)} + ${glslFloat(VAPOUR.collar.flare, DIGITS)} * pow(along, 0.7);
  vec3 local = vec3(position.x * radius, ${glslFloat(VAPOUR.collar.base, DIGITS)}, position.z * radius) + uWind * along * ${glslFloat(VAPOUR.collar.length, DIGITS)};
  vec4 view = modelViewMatrix * vec4(local, 1.0);
  vec3 normal = normalize(normalMatrix * vec3(position.x, 0.0, position.z));
  vEdge = 0.45 + 0.55 * (1.0 - abs(dot(normal, normalize(-view.xyz))));
  vAlong = along;
  vRing = position.xz * 2.5;
  gl_Position = projectionMatrix * view;
}
`;

export const STREAK_VERTEX = /* glsl */ `
${VAPOUR_VARYINGS}
void main() {
  float along = position.y;
  vec3 start = instanceMatrix[3].xyz;
  vec4 world = modelMatrix * vec4(start + uWind * along * ${glslFloat(VAPOUR.streak.length, DIGITS)}, 1.0);
  vec3 flow = normalize(mat3(modelMatrix) * uWind);
  vec3 side = normalize(cross(flow, cameraPosition - world.xyz));
  world.xyz += side * position.x * ${glslFloat(VAPOUR.streak.width, DIGITS)} * (1.0 + 3.0 * along);
  vAlong = along;
  vEdge = 1.0 - 4.0 * position.x * position.x;
  vRing = vec2(position.x * 3.0 + float(gl_InstanceID) * 5.3, 0.0);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const VAPOUR_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uStrength;
uniform vec3 uTone;
${VAPOUR_VARYINGS}
${NOISE}
void main() {
  float wisp = fbm(vRing + vec2(vAlong * 2.5 - uTime * 4.0, vAlong));
  float shape = smoothstep(0.0, 0.15, vAlong) * (1.0 - smoothstep(0.25, 1.0, vAlong));
  float alpha = uStrength * shape * vEdge * smoothstep(0.3, 0.8, wisp + 0.15 * (1.0 - vAlong)) * ${glslFloat(VAPOUR.gain, DIGITS)};
  gl_FragColor = vec4(uTone * (0.8 + 0.3 * wisp), alpha);
  ${OUTPUT}
}
`;
