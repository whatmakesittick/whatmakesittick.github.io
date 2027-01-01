import { LAND_GLSL, ROAD } from '../geometry/land';
import { BOX_GLSL } from './bakeShader';
import { LIT_GLSL, SKY_GLSL } from './fieldShader';
import { f } from './text';

export const GROUND_LIGHT_GLSL = /* glsl */ `
${BOX_GLSL}
${SKY_GLSL}
${LIT_GLSL}
uniform highp sampler3D uNoise;
uniform float uTime;
uniform vec4 uAxis;
uniform vec4 uWhirl;
uniform vec4 uFunnel;
vec3 landLight(vec3 p, vec3 n, float through) {
  vec3 at = vec3(p.x, max(p.y, 40.), p.z);
  vec3 off = (at - BOX_FROM) / BOX_SIZE;
  float inside = smoothstep(0., .04, min(min(off.x, off.z), min(1. - off.x, 1. - off.z)));
  vec4 lit = mix(vec4(0., 1., 1., 1.), litAt(at), inside);
  float sun = .9 * exp(-lit.r * 1.3) + .03;
  float facing = max(mix(dot(n, TO_SUN), .75, through), 0.);
  return SUN_TONE * 3.1 * sun * facing + vec3(.34, .5, .82) * lit.g * .8 + vec3(.52, .6, .66) * lit.b * .72;
}
vec2 inflow(vec2 p) {
  vec2 to = uAxis.xy - p;
  float r = length(to);
  vec2 way = normalize(to + vec2(to.y, -to.x) * 1.1 * smoothstep(900., 200., r));
  float core = uFunnel.x * 1.2;
  return way * (7. + uWhirl.z * min(r / core, core / r) * 1.6);
}
`;

export const GROUND_VERTEX = /* glsl */ `
${LAND_GLSL}
const float SNAP = 8.;
varying vec3 vP;
varying vec3 vN;
void main() {
  vec2 at = position.xz + floor(cameraPosition.xz / SNAP) * SNAP;
  float high = landAt(at);
  vP = vec3(at.x, high, at.y);
  vN = normalize(vec3(high - landAt(at + vec2(SNAP, 0.)), SNAP, high - landAt(at + vec2(0., SNAP))));
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const GROUND_FRAGMENT = /* glsl */ `
${GROUND_LIGHT_GLSL}
${LAND_GLSL}
uniform sampler2D uTurf;
uniform sampler2D uDirt;
uniform float uHung;
varying vec3 vP;
varying vec3 vN;
float speck(vec2 at) { return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453); }
vec4 wavy(vec2 at) { return texture(uNoise, vec3(at, .37)); }
void main() {
  vec3 to = vP - cameraPosition;
  float far = length(to);
  vec3 d = to / far;
  vec2 p = vP.xz;
  vec3 turf = pow(texture2D(uTurf, p / 7.3).rgb, vec3(2.2));
  vec3 wide = pow(texture2D(uTurf, p.yx / 61. + .3).rgb, vec3(2.2));
  float broad = wavy(p / 2600.).g;
  float patch_ = wavy(p / 540. + .4).g;
  float clump = wavy(p / 46. + .2).g;
  float dry = clamp(.38 + (broad - .5) * 1.4 + (patch_ - .5) * 1.5 + (clump - .5) * .5, 0., 1.);
  float fine = dot(turf, vec3(.35, .5, .15)) / .115;
  float rough = dot(wide, vec3(.35, .5, .15)) / .115;
  float near = smoothstep(260., 20., far);
  vec3 tone = mix(vec3(.072, .096, .038), vec3(.145, .132, .07), dry);
  tone *= mix(1., fine, .35 + .5 * near) * mix(1., rough, .5);
  float road = abs(p.x - roadX(p.y)) - ${f(ROAD.half)};
  float ragged = (clump - .5) * 1.1 + (fine - 1.) * .25 * near;
  float bare = smoothstep(.3, -.25, road + ragged * 1.3);
  float track = abs(abs(p.x - roadX(p.y)) - 1.05);
  float crown = smoothstep(.45, .95, track) * smoothstep(.2, -.9, road);
  vec3 dirt = pow(texture2D(uDirt, p / 2.6).rgb, vec3(2.2)) * vec3(.78, .74, .72);
  dirt *= mix(.86, 1.12, smoothstep(.55, .1, track));
  dirt = mix(dirt, tone * 1.1, crown * smoothstep(.45, .62, clump + (fine - 1.) * .2) * .8);
  tone = mix(tone, dirt, bare);
  vec2 field = p / 1609. + vec2(.21, .1);
  vec2 cell = floor(field);
  vec2 part = fract(field) - .5;
  float kind = speck(cell + 3.);
  float open_ = smoothstep(2600., 4200., length(p));
  float pivot = smoothstep(.485, .478, length(part)) * step(.8, kind);
  float strip = step(kind, .1) * step(max(abs(part.x), abs(part.y)), .47);
  tone = mix(tone, mix(vec3(.05, .09, .025), vec3(.15, .13, .065), step(.9, kind)) * mix(1., rough, .3), pivot * open_);
  tone = mix(tone, mix(vec3(.13, .098, .068), vec3(.14, .13, .06), step(.5, fract(part.x * 9.))) * mix(1., rough, .3), strip * open_);
  float line = max(abs(part.x), abs(part.y));
  float soft = max(fwidth(field.x) + fwidth(field.y), 1e-5);
  float edge = smoothstep(.4965 - soft, .4965 + soft, line) * min(1., .004 / soft);
  tone = mix(tone, vec3(.25, .2, .14), edge * open_ * .7);
  vec2 wind = inflow(p);
  float gust = wavy(p / 95. - normalize(wind) * uTime * .09).g;
  float sheen = smoothstep(.45, .75, gust) * (1. - bare) * clamp(length(wind) / 26., .1, 1.) * smoothstep(1800., 30., far);
  vec3 n = normalize(vN + vec3((clump - .5) * .25, 0., (patch_ - .5) * .2));
  vec3 light = landLight(vP, n, .35 * (1. - bare));
  float backlit = pow(max(dot(d, TO_SUN), 0.), 3.);
  tone *= 1. + .5 * sheen + .5 * backlit * (1. - bare);
  tone = mix(tone, tone * vec3(1.12, 1.06, .9), smoothstep(40., 500., far));
  gl_FragColor = vec4(hazed(tone * light, d, far), 1.);
}
`;

export const GRASS_VERTEX = /* glsl */ `
${GROUND_LIGHT_GLSL}
${LAND_GLSL}
attribute vec4 aPlace;
uniform float uRoom;
uniform float uTall;
uniform float uFade;
varying vec3 vTone;
void main() {
  vec2 eye = cameraPosition.xz;
  vec2 at = eye + mod(aPlace.xy * uRoom - eye + uRoom * .5, uRoom) - uRoom * .5;
  float away = length(at - eye);
  vec4 wild = texture(uNoise, vec3(at / 46. + .2, .37));
  float off = abs(at.x - roadX(at.y));
  float keep = max(smoothstep(${f(ROAD.half - 0.5)}, ${f(ROAD.half + 0.5)}, off + (wild.g - .5) * 1.6), .4 * step(off, .42) * step(.48, wild.g));
  float size = uTall * (.55 + .9 * aPlace.z) * (.55 + wild.g) * keep;
  size *= smoothstep(uRoom * .5, uRoom * .38, away) * smoothstep(uFade, uFade * 1.6 + .1, away);
  float turn = aPlace.w * 6.283;
  vec3 v = position;
  v.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * v.xz;
  float up = v.y;
  vec3 p = vec3(at.x, 0., at.y) + v * vec3(.9 + .6 * aPlace.z, 1., .9 + .6 * aPlace.z) * size;
  vec2 wind = inflow(at);
  float speed = length(wind);
  float gust = texture(uNoise, vec3(at / 95. - wind / speed * uTime * .09, .37)).g;
  float flutter = sin(uTime * (7. + 5. * aPlace.z) + aPlace.w * 40. + at.x * 2.) * .12;
  float bend = clamp(speed / 42. * (.5 + gust) + flutter * min(speed / 20., 1.), 0., 1.25);
  p.xz += wind / speed * bend * up * up * size;
  p.y = up * size * (1. - .42 * bend * bend * up);
  p.y += landAt(at);
  vec3 n = normalize(vec3(-wind.x / speed * .3, 1., -wind.y / speed * .3));
  vec3 light = landLight(p, n, .45);
  float dry = clamp(aPlace.z * .55 + .18 + (wild.g - .5) * 1.1, 0., 1.);
  vec3 tone = mix(vec3(.08, .112, .036), vec3(.2, .178, .088), dry * dry);
  vec3 d = normalize(p - cameraPosition);
  tone *= mix(.62, 1.08, up) * (1. + .9 * pow(max(dot(d, TO_SUN), 0.), 2.) + .35 * smoothstep(.45, .75, gust));
  vTone = hazed(tone * light, d, away);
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
  gl_FragColor = vec4(hazed(vTone * light * (.75 + .5 * grain), to / far, far), 1.);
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
  gl_FragColor = vec4(hazed(vec3(.12) * light, to / far, far), vCover * .9);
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
  gl_FragColor = vec4(hazed(tone * light, to / far, far), 1.);
}
`;

export const DEBRIS_VERTEX = /* glsl */ `
${GROUND_LIGHT_GLSL}
attribute vec4 aFlight;
attribute vec4 aKind;
uniform vec4 uDust;
varying vec3 vTone;
void main() {
  float core = uFunnel.x;
  float r = core * (.7 + 3.2 * aFlight.x * aFlight.x);
  float omega = uWhirl.z * .8 * core / (core * core + r * r);
  float turn = aFlight.y * 6.2832 - omega * uTime;
  float bob = .5 + .5 * sin(uTime * (.25 + .3 * aFlight.w) + aFlight.w * 40.);
  float high = uDust.z * 1.5 * aFlight.z * aFlight.z * (.4 + .6 * bob) * exp(-aFlight.x);
  vec3 spot = vec3(uAxis.x + cos(turn) * r, high + 1., uAxis.y + sin(turn) * r);
  float a = uTime * (2. + 5. * aKind.w) + aKind.w * 30.;
  float b = uTime * (1.5 + 3. * aKind.z) + aKind.z * 20.;
  mat2 one = mat2(cos(a), sin(a), -sin(a), cos(a));
  mat2 two = mat2(cos(b), sin(b), -sin(b), cos(b));
  vec3 v = position * vec3(aKind.x, .12, aKind.y);
  vec3 n = normal;
  v.xy = one * v.xy;
  n.xy = one * n.xy;
  v.yz = two * v.yz;
  n.yz = two * n.yz;
  vec3 p = spot + v;
  vec3 to = p - cameraPosition;
  vec3 tone = mix(vec3(.09, .07, .05), mix(vec3(.3, .25, .19), vec3(.5), step(.85, aKind.w)), step(.55, aKind.z));
  vTone = hazed(tone * landLight(p, n, .3), normalize(to), length(to));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  if (uDust.x <= aFlight.w * .6) gl_Position = vec4(2., 2., 2., 1.);
}
`;
