import { LAND_GLSL, PATCHES } from '../geometry/land';
import { ROAD } from '../geometry/road';
import { BOX_GLSL } from './bakeShader';
import { AIR_GLSL, LIT_GLSL, SKY_GLSL } from './fieldShader';
import { f } from './text';

const GUSTS = { cycle: 4, size: 90 } as const;

export const GROUND_LIGHT_GLSL = /* glsl */ `
${BOX_GLSL}
${SKY_GLSL}
${LIT_GLSL}
${AIR_GLSL}
uniform highp sampler3D uNoise;
uniform float uTime;
uniform vec4 uAxis;
uniform vec4 uWhirl;
uniform vec4 uFunnel;
vec3 landLight(vec3 p, vec3 n, float through) {
  vec4 lit = airLitAt(vec3(p.x, max(p.y, 40.), p.z));
  float sun = .92 * exp(-lit.r * 1.2) + .03;
  float facing = max(mix(dot(n, TO_SUN), .75, through), 0.);
  return SUN_TONE * 3.1 * sun * facing + vec3(.34, .5, .82) * lit.g * .8 * (.5 + .5 * n.y) + vec3(.74, .76, .72) * lit.b * .95;
}
vec2 inflow(vec2 p) {
  vec2 to = uAxis.xy - p;
  float r = length(to) + 1.;
  float core = uWhirl.y;
  float spin = min(r / core, core / r);
  vec2 way = normalize(to / r + vec2(to.y, -to.x) / r * 1.5 * smoothstep(1400., 200., r));
  return way * (7. + uWhirl.z * spin * .9);
}
float gustAt(vec2 p, vec2 wind) {
  float sum = 0.;
  float whole = 0.;
  for (int phase = 0; phase < 2; phase++) {
    float clock = uTime / ${f(GUSTS.cycle)} + .5 * float(phase);
    float part = fract(clock);
    float share = 1. - abs(2. * part - 1.);
    vec2 at = (p - wind * (part - .5) * ${f(GUSTS.cycle)}) / ${f(GUSTS.size)} + floor(clock) * .37 + float(phase) * .5;
    sum += (texture(uNoise, vec3(at, .37)).g - .5) * share;
    whole += share * share;
  }
  return .5 + sum / sqrt(whole);
}
`;

const TONE_GLSL = /* glsl */ `
uniform sampler2D uNearTone;
uniform sampler2D uAroundTone;
uniform sampler2D uOutsideTone;
vec4 wavy(vec2 at) { return texture(uNoise, vec3(at, .37)); }
vec3 even(vec3 tone) { return pow(tone, vec3(2.2)); }
vec3 landTone(vec2 p) {
  vec3 outside = even(texture(uOutsideTone, inPatch(OUTSIDE_BOX, p)).rgb);
  vec3 around = even(texture(uAroundTone, inPatch(AROUND_BOX, p)).rgb);
  float closer = patchShare(NEAR_BOX, p);
  vec3 tone = mix(outside, around, patchShare(AROUND_BOX, p));
  return closer > 0. ? mix(tone, even(texture(uNearTone, inPatch(NEAR_BOX, p)).rgb), closer) : tone;
}
const float PALEST = .13;
vec3 grown(vec3 tone, float patch_, float clump, float fresh) {
  tone *= mix(1., min(1., PALEST / dot(tone, vec3(.3, .6, .1))), fresh);
  float dry = clamp(.5 + (patch_ - .5) * 1.5 + (clump - .5) * 1.1, 0., 1.);
  return tone * mix(vec3(.84, .98, .8), vec3(1.3, 1.14, 1.06), mix(.45, dry, fresh));
}
`;

export const GROUND_VERTEX = /* glsl */ `
${LAND_GLSL}
varying vec3 vP;
varying vec2 vRoad;
void main() {
  vec2 at = position.xz + cameraPosition.xz;
  vRoad = roadAt(at);
  vP = vec3(at.x, gradedLandAt(at, vRoad), at.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const GROUND_FRAGMENT = /* glsl */ `
${GROUND_LIGHT_GLSL}
${LAND_GLSL}
uniform sampler2D uTurf;
${TONE_GLSL}
varying vec3 vP;
varying vec2 vRoad;
float lineAt(float off, float half_, float soft) { return smoothstep(half_ + soft, half_ - soft, abs(off)) * min(1., half_ / soft); }
vec3 asphalt(vec2 p, vec2 road, float far, float near) {
  vec4 chips = texture(uNoise, vec3(p * 1.9, .61));
  vec4 broad = wavy(p / 21.);
  vec4 stones = wavy(p / 1.7 + .3);
  float off = road.x;
  float worn = exp(-pow((abs(abs(off) - 1.85) - .8) / .42, 2.));
  vec3 tone = mix(vec3(.066, .056, .054), vec3(.1, .083, .079), broad.g) * (1. + near * ((chips.b - .45) * .9 + (stones.a - .5) * .9 + (stones.b - .45) * .5));
  tone *= 1. - .16 * worn;
  float soft = max(fwidth(off), .012);
  float long_ = max(fwidth(road.y), .01);
  float crack = smoothstep(.02 + long_, .0, abs(fract(road.y / 19. + (broad.r - .5) * .12) - .5) * 19.) * min(1., .03 / long_) * step(.35, broad.b);
  tone *= 1. - .6 * crack;
  float scuffed = .72 + .28 * smoothstep(.3, .6, chips.r);
  tone = mix(tone, vec3(.72, .71, .68), lineAt(abs(off) - ${f(ROAD.edge)}, .075, soft) * scuffed);
  float dash = smoothstep(.0, .02, .25 - abs(fract(road.y / 12.2) - .5));
  tone = mix(tone, vec3(.78, .47, .07), lineAt(off, .07, soft) * dash * scuffed);
  float shoulder = abs(off) - 4.45;
  float ribs = smoothstep(.35, .15, abs(shoulder)) * (.5 + .5 * sin(road.y * 20.9)) * smoothstep(60., 15., far);
  return tone * (1. - .45 * ribs);
}
void main() {
  vec3 to = vP - cameraPosition;
  float far = length(to);
  vec3 d = to / far;
  vec2 p = vP.xz;
  float near = smoothstep(160., 12., far);
  float closer = patchShare(NEAR_BOX, p);
  vec3 tone = landTone(p);
  vec3 turf = even(texture2D(uTurf, p / 6.1).rgb);
  vec3 wide = even(texture2D(uTurf, p.yx / 47. + .3).rgb);
  float fine = dot(turf, vec3(.35, .5, .15)) / .115;
  float rough = dot(wide, vec3(.35, .5, .15)) / .115;
  float patch_ = wavy(p / 540. + .4).g;
  float clump = wavy(p / 38. + .2).g;
  float tuft = wavy(p / 5.3 + .6).b;
  float fresh = smoothstep(2600., 200., far);
  tone = grown(tone, patch_, clump, fresh);
  tone *= mix(1., mix(.68, 1.24, tuft), fresh * .6) * mix(1., fine, .2 + .2 * near) * mix(1., rough, .35);
  vec2 wind = inflow(p);
  float gust = gustAt(p, wind);
  float strength = clamp(length(wind) / 30., .12, 1.) * smoothstep(2600., 60., far);
  tone *= 1. + (gust - .5) * 1.25 * strength;
  tone *= 1. - .28 * smoothstep(48., 14., far);
  vec3 n = vec3(0., 1., 0.);
  float step_ = mix(${f(PATCHES.near.half / 160)}, 260., 1. - closer);
  float here = landAt(p);
  n = normalize(vec3(here - landAt(p + vec2(step_, 0.)), step_, here - landAt(p + vec2(0., step_))));
  n = normalize(n + vec3((clump - .5) * .3, 0., (patch_ - .5) * .25) * fresh);
  float paved = 0.;
  float off = abs(vRoad.x);
  if (off < 16. && closer > 0.) {
    float soft = max(fwidth(vRoad.x), .02);
    float ragged = (clump - .5) * .5 + (fine - 1.) * .12;
    float gravel = smoothstep(${f(ROAD.half + 1.3)}, ${f(ROAD.half + 0.5)}, off + ragged) * closer;
    paved = smoothstep(${f(ROAD.half)} + soft, ${f(ROAD.half)} - soft, off + ragged * .12) * closer;
    tone = mix(tone, vec3(.2, .165, .135) * mix(.75, 1.25, fine * .5), gravel);
    tone = mix(tone, asphalt(p, vRoad, far, near), paved);
    n = normalize(mix(n, vec3(0., 1., 0.), paved));
  }
  vec3 light = landLight(vP, n, .4 * (1. - paved));
  float backlit = pow(max(dot(d, TO_SUN), 0.), 3.);
  tone *= 1. + .55 * backlit * (1. - paved);
  gl_FragColor = vec4(throughAir(tone * light, cameraPosition, d, far), 1.);
}
`;

export const GRASS_VERTEX = /* glsl */ `
${GROUND_LIGHT_GLSL}
${LAND_GLSL}
attribute vec4 aPlace;
uniform float uRoom;
uniform float uTall;
uniform float uFade;
${TONE_GLSL}
varying vec3 vTone;
void main() {
  vec2 eye = cameraPosition.xz;
  vec2 at = eye + mod(aPlace.xy * uRoom - eye + uRoom * .5, uRoom) - uRoom * .5;
  float away = length(at - eye);
  vec4 wild = texture(uNoise, vec3(at / 38. + .2, .37));
  float clump = wavy(at / 5.3 + .6).b;
  vec2 road = roadAt(at);
  float off = abs(road.x);
  float keep = smoothstep(${f(ROAD.half + 0.7)}, ${f(ROAD.half + 2.6)}, off + (wild.g - .5) * 1.2);
  float lush = smoothstep(7., 14., off) * smoothstep(60., 24., off);
  float size = uTall * (.5 + .7 * aPlace.z) * (.35 + .9 * clump) * (1. + .5 * lush) * keep;
  size *= smoothstep(uRoom * .5, uRoom * .36, away) * smoothstep(uFade, uFade * 1.6 + .1, away);
  float turn = aPlace.w * 6.283;
  vec3 v = position;
  v.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * v.xz;
  float up = v.y;
  float wide = (.3 + .1 * aPlace.z) * smoothstep(0., .08, size);
  vec3 p = vec3(at.x, 0., at.y) + v * vec3(wide, size, wide);
  p.y = 0.;
  vec2 wind = inflow(at);
  float speed = length(wind);
  float gust = gustAt(at, wind);
  float flutter = sin(uTime * (7. + 5. * aPlace.z) + aPlace.w * 40. + at.x * 2.) * .14;
  float bend = clamp(speed / 34. * (.25 + 1.5 * gust) + flutter * min(speed / 16., 1.), 0., 1.3);
  p.xz += wind / speed * bend * up * up * size;
  p.y = up * size * (1. - .42 * bend * bend * up);
  p.y += gradedLandAt(at, road) - .01;
  vec3 n = normalize(vec3(-wind.x / speed * .4 * bend, 1., -wind.y / speed * .4 * bend));
  vec3 light = landLight(p, n, .45);
  float seedy = smoothstep(.62, 1., up) * step(.55, aPlace.z);
  vec3 tone = grown(landTone(at), wavy(at / 540. + .4).g, wild.g, 1.) * mix(.85, 1.2, aPlace.w);
  tone = mix(tone, vec3(.3, .25, .13), seedy * .6);
  vec3 d = normalize(p - cameraPosition);
  tone *= mix(.66, 1.42, up) * (1. + .9 * pow(max(dot(d, TO_SUN), 0.), 2.) + .7 * (gust - .5));
  vTone = throughAir(tone * light, cameraPosition, d, away);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;

export const GRASS_FRAGMENT = /* glsl */ `
varying vec3 vTone;
void main() { gl_FragColor = vec4(vTone, 1.); }
`;

export const THING_VERTEX = /* glsl */ `
attribute vec3 color;
varying vec3 vP;
varying vec3 vN;
varying vec3 vTone;
void main() {
  vP = (modelMatrix * vec4(position, 1.)).xyz;
  vN = normal;
  vTone = color;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const THING_FRAGMENT = /* glsl */ `
${GROUND_LIGHT_GLSL}
varying vec3 vP;
varying vec3 vN;
varying vec3 vTone;
void main() {
  vec3 to = vP - cameraPosition;
  float far = length(to);
  vec3 n = normalize(vN);
  float grain = texture(uNoise, vP * vec3(.9, .12, .9)).a;
  vec3 light = landLight(vP, n, 0.) * (.75 + .25 * n.y);
  gl_FragColor = vec4(throughAir(vTone * light * (.75 + .5 * grain), cameraPosition, to / far, far), 1.);
}
`;

export const WIRE_VERTEX = /* glsl */ `
attribute vec3 aAlong;
attribute float aSide;
attribute float aThick;
uniform vec2 uView;
varying float vCover;
varying vec3 vP;
void main() {
  vec4 clip = projectionMatrix * viewMatrix * vec4(position, 1.);
  vec4 next = projectionMatrix * viewMatrix * vec4(position + aAlong, 1.);
  vec2 way = normalize((next.xy / max(next.w, .01) - clip.xy / max(clip.w, .01)) * uView + 1e-5);
  float pixels = aThick * projectionMatrix[1][1] * uView.y * .5 / max(clip.w, .01);
  vCover = min(pixels, 1.);
  clip.xy += vec2(-way.y, way.x) / uView * max(pixels, 1.1) * aSide * clip.w;
  vP = position;
  gl_Position = clip;
}
`;

export const WIRE_FRAGMENT = /* glsl */ `
${GROUND_LIGHT_GLSL}
varying float vCover;
varying vec3 vP;
void main() {
  vec3 to = vP - cameraPosition;
  float far = length(to);
  vec3 light = landLight(vP, vec3(0., 1., 0.), .5);
  gl_FragColor = vec4(throughAir(vec3(.12) * light, cameraPosition, to / far, far), vCover * .9);
}
`;

export const TREE_VERTEX = /* glsl */ `
attribute vec4 aLeaf;
attribute vec3 aHeart;
varying vec2 vAt;
varying vec3 vP;
varying vec3 vN;
varying float vSeed;
void main() {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vAt = position.xy;
  vec3 middle = aLeaf.xyz;
  vP = middle + (right * position.x + up * position.y) * aLeaf.w;
  vN = normalize(middle - aHeart + vec3(0., 1., 0.) + (right * position.x + up * position.y) * aLeaf.w * .8);
  vSeed = fract(dot(middle, vec3(.137, .311, .173)));
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const TREE_FRAGMENT = /* glsl */ `
${GROUND_LIGHT_GLSL}
varying vec2 vAt;
varying vec3 vP;
varying vec3 vN;
varying float vSeed;
void main() {
  vec4 leaf = texture(uNoise, vec3(vAt * .42 + vSeed * 7., vSeed));
  float shape = 1. - length(vAt) + (leaf.r - .5) * .7 + (leaf.b - .5) * .55;
  if (shape < .28) discard;
  vec3 to = vP - cameraPosition;
  float far = length(to);
  vec3 light = landLight(vP, normalize(vN), .15);
  vec3 tone = vec3(.055, .085, .022) * (.45 + 1.1 * leaf.b);
  gl_FragColor = vec4(throughAir(tone * light, cameraPosition, to / far, far), 1.);
}
`;

export const DEBRIS_VERTEX = /* glsl */ `
${GROUND_LIGHT_GLSL}
${LAND_GLSL}
attribute vec4 aFlight;
attribute vec4 aKind;
uniform vec4 uDust;
varying vec3 vTone;
void main() {
  float core = uFunnel.x;
  float r = core * (.7 + 3.2 * aFlight.x * aFlight.x);
  float omega = uWhirl.z * 1.6 * uWhirl.y / (uWhirl.y * uWhirl.y + r * r);
  float turn = aFlight.y * 6.2832 - omega * uTime;
  float bob = .5 + .5 * sin(uTime * (.25 + .3 * aFlight.w) + aFlight.w * 40.);
  float high = uDust.z * 1.5 * aFlight.z * aFlight.z * (.4 + .6 * bob) * exp(-aFlight.x);
  vec3 spot = vec3(uAxis.x + cos(turn) * r, high + 5., uAxis.y + sin(turn) * r);
  spot.y += landAt(spot.xz);
  float a = uTime * (2. + 5. * aKind.w) + aKind.w * 30.;
  float b = uTime * (1.5 + 3. * aKind.z) + aKind.z * 20.;
  mat2 one = mat2(cos(a), sin(a), -sin(a), cos(a));
  mat2 two = mat2(cos(b), sin(b), -sin(b), cos(b));
  vec3 v = position * vec3(aKind.x, .09, aKind.y);
  vec3 n = normal;
  v.xy = one * v.xy;
  n.xy = one * n.xy;
  v.yz = two * v.yz;
  n.yz = two * n.yz;
  vec3 p = spot + v;
  vec3 to = p - cameraPosition;
  vec3 tone = mix(vec3(.09, .07, .05), mix(vec3(.3, .25, .19), vec3(.5), step(.85, aKind.w)), step(.55, aKind.z));
  vTone = throughAir(tone * landLight(p, n, .3), cameraPosition, normalize(to), length(to));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  if (uDust.x <= aFlight.w * .6) gl_Position = vec4(2., 2., 2., 1.);
}
`;
