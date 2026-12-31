import { FLOOR_SAMPLES_M, TALLEST_M } from '../constants';
import { AIR_GLSL, DICE_GLSL, FIRE_GLSL, GRAIN_GLSL, SCALE_GLSL, f } from './glsl';

const [FLOOR_NEAR_M, FLOOR_FAR_M] = FLOOR_SAMPLES_M;

const FLIGHT_GLSL = /* glsl */ `
uniform highp sampler3D uNoise;
uniform float uHeight;
uniform float uFoot;
uniform float uVent;
uniform float uSwing;
uniform float uHeat;
uniform float uSeed;
uniform vec2 uLean;
uniform vec2 uView;
uniform float uPixel;
const float JETS = 8.;
float lull(float at, float lane) {
  return textureLod(uNoise, vec3(at * .031, lane * .377 + uSeed * .13, .37), 0.).g * 2. - 1.;
}
float fallen(float seconds, float limit) {
  float x = GRAVITY * seconds / limit;
  return limit * limit / GRAVITY * (x + log(1. + exp(-2. * x)) - .6931472);
}
`;

const FOLD_GLSL = /* glsl */ `
vec2 tiltOf(float seed) { return vec2(cos(seed * 2.4), sin(seed * 2.4)); }
float foldAt(float turn, float drop) {
  return texture(uNoise, vec3(turn * 1.7, drop * .0016, uSeed * .31)).g - .5;
}
`;

export const CLOT_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
${FLIGHT_GLSL}
${FOLD_GLSL}
varying vec3 vTone;
varying vec4 vShape;
varying float vCover;
void main() {
  float id = position.x;
  float late = position.y;
  float frail = pow(position.z, 5.5);
  float lap = mix(27.5, 46., smoothstep(.15, .7, frail));
  float turn = floor(uTime / lap + late);
  float born = (turn - late) * lap;
  float age = uTime - born;
  vec4 a = dice(vec2(id, turn + uSeed));
  vec4 b = dice(vec2(id + 7.3, turn * 1.7 + uSeed));
  float jet = floor(a.x * JETS);
  float stray = step(.55, a.y);
  float turnBy = jet * 2.399963 + uSeed + .7 * lull(born * .3, jet + 20.);
  vec2 lane = vec2(cos(turnBy), sin(turnBy)) * sqrt((jet + .3) / JETS);
  float spin = a.z * 6.2831853;
  vec2 wide = vec2(cos(spin), sin(spin)) * sqrt(a.w);
  vec2 way = mix(lane * .86 + wide * .3, wide * mix(.92, 1.3, a.w * a.w * a.w), stray);
  float aside = length(way);
  float swing = lull(born, jet) * .8 + lull(born * 3.1, jet + 9.) * .4;
  float speed = .99 * sqrt(2. * GRAVITY * uHeight) * (1. - .15 * aside * aside - .11 * dot(way, tiltOf(uSeed))) * (1. + uSwing * swing);
  speed *= mix(.5, 1.03, pow(b.x, mix(.27, .2, frail))) + .06 * step(.985, b.y);
  float apex = speed / GRAVITY;
  float falling = max(age - apex, 0.);
  float rising = min(age, apex);
  float limit = mix(80., 9., pow(frail, .4)) * mix(.8, 1.15, b.z);
  float up = speed * rising - .5 * GRAVITY * rising * rising - fallen(falling, limit);
  float whole = 2. * sqrt(2. * uHeight / GRAVITY);
  vec2 drift = way * uVent + (way * (uFoot - uVent) + uLean * uHeight) * age / whole;
  drift += uWind * falling * frail * (.7 + .6 * b.y);
  vec3 swirl = textureLod(uNoise, vec3(way * .35, born * .021) + uSeed * .17, 0.).gra - .5;
  vec3 at = vec3(drift.x, up, drift.y) + swirl * vec3(1.6, .8, 1.6) * min(age, 12.) * min(uHeight / 120., 1.);
  float drop = age > apex ? -limit * tanh(GRAVITY * falling / limit) : speed - GRAVITY * age;
  vec3 speedAt = vec3(way.x * uFoot / whole, drop, way.y * uFoot / whole);
  vec4 here = projectionMatrix * modelViewMatrix * vec4(at * METRE, 1.);
  vec4 next = projectionMatrix * modelViewMatrix * vec4((at + speedAt * .04) * METRE, 1.);
  vec2 run = (next.xy / next.w - here.xy / here.w) * uView * .5;
  float rag = step(.97, a.y) * smoothstep(.4, .9, aside);
  float lump = mix(.32, 1.15, b.w * b.w * b.w) * (1. + 1.4 * rag) * mix(1., .5, sqrt(frail));
  lump *= mix(.4, 1., clamp(uHeight / 160., 0., 1.));
  float size = lump * METRE * uPixel / here.w;
  float shown = max(size, 1.1);
  vec2 torn = vec2(cos(b.z * 40.), sin(b.z * 40.)) * shown * (.1 + .8 * fract(b.y * 9.));
  run += torn * sign(dot(run, torn) + 1e-4);
  float pull = length(run);
  float reach = shown * 1.25 + min(pull, shown * 2.6);
  vec2 along = pull > .01 ? run / pull : vec2(0., 1.);
  float cooling = mix(.02, .044, aside * aside) * mix(1.3, .75, b.w) + .09 * frail;
  float bright = 1.02 - age * cooling + .3 * (b.y - .5) - .12 * aside + .3 * lull(born * .4 + 60., jet + 4.);
  bright += 1.1 * foldAt(atan(drift.y, drift.x) / 6.2831853, up + uTime * 42.) * smoothstep(0., .5, aside);
  bright -= .2 * smoothstep(.35, 1., up / max(uHeight, 1.)) * (1. - .7 * uNight);
  bright += uHeat + .24 * exp(-max(up, 0.) / 13.);
  float among = smoothstep(1.1, .5, length(drift) / uFoot);
  float felt = mix(bright, max(bright, .46 * among + .14 * b.y), uNight);
  vTone = fireTone(felt * mix(.77, 1.12, uNight));
  vShape = vec4(along, reach / shown, fract(b.x * 7. + b.z));
  vCover = min(size / shown, 1.) * mix(1., smoothstep(-.35, .1, bright), uNight);
  float alive = step(.0001, uHeight) * step(-60., up) * step(0., here.w);
  gl_Position = alive > .5 ? here : vec4(2., 2., 2., 1.);
  gl_PointSize = reach + 1.;
}
`;

export const CLOT_FRAGMENT = /* glsl */ `
uniform highp sampler3D uNoise;
varying vec3 vTone;
varying vec4 vShape;
varying float vCover;
void main() {
  vec2 at = (gl_PointCoord - .5) * vec2(2., -2.);
  vec2 q = vec2(dot(at, vec2(vShape.y, -vShape.x)) * vShape.z, dot(at, vShape.xy));
  float rough = textureLod(uNoise, vec3(q * vec2(.035, .035 * vShape.z), vShape.w * 3.), 0.).a - .5;
  float edge = .84 - length(q) + rough * 2.1;
  float cover = clamp(edge / max(fwidth(edge), .001) + .5, 0., 1.) * vCover;
  if (cover < .1) discard;
  vec3 tone = vTone * (.8 + .5 * smoothstep(0., .8, edge) + rough * .5);
  gl_FragColor = vec4(tone, cover);
}
`;

export const BODY_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
uniform float uHeight;
uniform float uFoot;
uniform vec2 uLean;
varying vec2 vAt;
varying float vTurn;
varying float vLean;
const float BELOW = 30.;
void main() {
  vec3 middle = modelMatrix[3].xyz;
  vec2 away = cameraPosition.xz - middle.xz;
  vec2 across = normalize(vec2(away.y, -away.x));
  vLean = dot(across, uLean) * uHeight;
  vTurn = atan(across.y, across.x) / 6.2831853;
  vAt = vec2(position.x * (uFoot * 1.25 + abs(vLean)) + vLean * .5, mix(-BELOW, uHeight * 1.08, position.y));
  float low = 1. - clamp(vAt.y / uHeight, 0., 1.);
  vec2 drift = across * vAt.x + normalize(away) * uFoot * .85 * low * low * low;
  vec3 at = middle + vec3(drift.x, vAt.y, drift.y) * METRE;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}
`;

export const BODY_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${FIRE_GLSL}
uniform highp sampler3D uNoise;
uniform float uHeight;
uniform float uFoot;
uniform float uVent;
uniform float uHeat;
uniform float uSeed;
varying vec2 vAt;
varying float vTurn;
varying float vLean;
${FOLD_GLSL}
float speckle(vec2 at, float finest, float layer) {
  return textureLod(uNoise, vec3(at * vec2(.05, .034) * finest, layer), 0.).a * .62 + texture(uNoise, vec3(at * vec2(.0145, .0075), layer + .4)).a * .38;
}
void main() {
  float h = clamp(vAt.y / uHeight, 0., 1.);
  float back = sqrt(1. - h);
  float wide = (uVent + (uFoot - uVent) * (1. + back) * .5) * .9;
  float x = (vAt.x - vLean * (1. + back) * .5) / wide;
  float bulge = asin(clamp(x, -.999, .999)) / 6.2831853;
  float turn = bulge + vTurn;
  vec2 shell = vec2(turn * 300., vAt.y + uTime * 42.);
  vec2 heart = vec2(vAt.x + vTurn * 300., vAt.y - uTime * 55.);
  float fold = foldAt(turn, shell.y);
  float jet = texture(uNoise, vec3(vAt.x * .009 + uSeed, heart.y * .0021, .7)).g;
  float finest = min(1., .95 / max(fwidth(vAt.y), .001));
  float near = speckle(shell, finest, uSeed * .23);
  float deep = mix(.5, speckle(heart, finest, uSeed * .23 + .5), mix(.6, 1., finest));
  float open = 1. - x * x;
  float crown = texture(uNoise, vec3(vAt.x * .015 + uSeed, uTime * .06, .2)).g - .5;
  float top = 1.06 - .4 * x * x - .2 * x * dot(vec2(cos(vTurn * 6.2831853), sin(vTurn * 6.2831853)), tiltOf(uSeed)) + crown * .24 + (jet - .5) * .2;
  float ends = (top - h) * 4.;
  float solid = min(open * 1.5 - 2. * smoothstep(60., 25., uHeight), ends) + (near - .5) * mix(3.8, 2., clamp(ends, 0., 1.)) + fold * .25;
  float cover = clamp((solid - .66) / max(fwidth(solid), .02) + .5, 0., 1.);
  if (cover < .1) discard;
  float hot = .22 + .7 * open + 1.3 * (jet - .5) - .12 * h + (deep - .5) * .9;
  float cool = .1 + .42 * open + (near - .5) * 1.1 + fold * 1.1;
  float veil = smoothstep(.34, .6, near + fold * .5 - .12 * open);
  float bright = mix(hot, cool, veil * .7) + uHeat + .24 * exp(-max(vAt.y, 0.) / 13.);
  vec3 tone = fireTone(bright * mix(.77, 1.12, uNight));
  gl_FragColor = vec4(tone, cover);
}
`;

export const SPARK_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
attribute vec2 floors;
uniform float uHeight;
uniform float uFoot;
uniform float uHeat;
uniform float uSeed;
uniform vec2 uView;
uniform float uPixel;
varying vec3 vTone;
varying vec4 vShape;
varying float vCover;
const float LAP = 3.4;
void main() {
  float turn = floor(uTime / LAP + position.y);
  float age = uTime - (turn - position.y) * LAP;
  vec4 a = dice(vec2(position.x, turn + uSeed));
  vec4 b = dice(vec2(position.x + 3.1, turn + uSeed));
  float force = sqrt(clamp(uHeight / ${f(TALLEST_M)}, 0., 1.4));
  float ring = mix(mix(.2, .62, force), mix(.85, 1.18, force), pow(a.x, .7));
  float far = uFoot * ring;
  vec2 way = vec2(cos(position.z), sin(position.z));
  float ground = mix(floors.x, floors.y, clamp((far - ${f(FLOOR_NEAR_M)}) / ${f(FLOOR_FAR_M - FLOOR_NEAR_M)}, 0., 1.2));
  float rise = mix(3., 17., a.y * a.y * a.y) * (.35 + .65 * force);
  vec2 aside = (way * a.z + (b.xy - .5) * 1.4) * rise * .55;
  float up = rise * age - .5 * GRAVITY * age * age;
  vec2 drift = way * far + aside * age;
  vec4 here = projectionMatrix * modelViewMatrix * vec4(vec3(drift.x, ground + up, drift.y) * METRE, 1.);
  float next = up + (rise - GRAVITY * age) * .05;
  vec4 then = projectionMatrix * modelViewMatrix * vec4(vec3(drift.x + aside.x * .05, ground + next, drift.y + aside.y * .05) * METRE, 1.);
  vec2 run = (then.xy / then.w - here.xy / here.w) * uView * .5;
  float size = mix(.4, 1.5, b.z * b.z) * (.3 + .7 * force) * METRE * uPixel / here.w;
  float shown = max(size, 1.);
  float pull = length(run);
  float reach = shown * 1.2 + min(pull, shown * 3.);
  float bright = 1.12 - age * mix(.12, .4, b.w) - .25 * a.w + uHeat;
  vTone = fireTone(bright * mix(.84, 1.12, uNight));
  vShape = vec4(pull > .01 ? run / pull : vec2(0., 1.), reach / shown, b.x);
  vCover = min(size / shown, 1.);
  float alive = step(1., uHeight) * step(-1.5, up) * step(0., here.w) * step(b.y, .25 + force);
  gl_Position = alive > .5 ? here : vec4(2., 2., 2., 1.);
  gl_PointSize = reach + 1.;
}
`;

export const HALO_VERTEX = /* glsl */ `
${SCALE_GLSL}
uniform float uHeight;
varying vec2 vAt;
void main() {
  vAt = position.xy;
  vec4 seen = modelViewMatrix * vec4(0., uHeight * .42 * METRE, 0., 1.);
  seen.xy += position.xy * vec2(1.5, 1.7) * (uHeight * .55 + 90.) * METRE;
  gl_Position = projectionMatrix * seen;
}
`;

export const HALO_FRAGMENT = /* glsl */ `
${GRAIN_GLSL}
uniform float uNight;
uniform float uPower;
varying vec2 vAt;
void main() {
  float far = length(vAt * vec2(1.35, 1.));
  float glow = exp(-far * far * 5.) * smoothstep(1., .55, length(vAt));
  vec3 tone = vec3(.16, .026, .006) * glow + vec3(.075, .008, .002) * exp(-far * far * 1.8) * smoothstep(1., .4, length(vAt));
  tone *= smoothstep(-.34, .2, vAt.y);
  gl_FragColor = vec4(max(tone * uNight * uPower + grainAt(gl_FragCoord.xy), 0.), 1.);
}
`;

export const DOME_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
uniform highp sampler3D uNoise;
uniform float uDome;
uniform float uVent;
uniform float uSeed;
varying vec3 vWell;
varying vec3 vTurn;
float domeAt(vec2 at) {
  float r = length(at);
  float body = pow(max(1. - r * r, 0.), .7);
  float boil = textureLod(uNoise, vec3(at * .16 + uSeed, uTime * .035), 0.).g - .5;
  float lumps = textureLod(uNoise, vec3(at * .37 + uSeed, uTime * .06), 0.).r - .5;
  return uDome * body * (1. + boil * 1.3 + lumps * .16) - 3. * smoothstep(.93, 1., r);
}
void main() {
  vec2 at = position.xz;
  float up = domeAt(at);
  float side = uVent * 1.25;
  vec2 gap = vec2(.05, 0.);
  vec3 n = normalize(vec3(up - domeAt(at + gap.xy), .05 * side, up - domeAt(at + gap.yx)));
  vWell = vec3(at, up);
  vTurn = n;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vec3(at.x * side, up, at.y * side) * METRE, 1.);
}
`;

export const DOME_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${FIRE_GLSL}
uniform highp sampler3D uNoise;
uniform float uHeat;
uniform float uSeed;
varying vec3 vWell;
varying vec3 vTurn;
void main() {
  float r = length(vWell.xy);
  vec2 way = vWell.xy / max(r, .001);
  float slide = r * 1.1 - uTime * .16;
  float tears = texture(uNoise, vec3(way * r * .55, uTime * .02 + uSeed)).b;
  float streak = texture(uNoise, vec3(way * 1.1, slide * .3)).a;
  float skin = texture(uNoise, vec3(way * r * .3 - way * uTime * .015, uTime * .012)).g;
  float bright = 1.3 - .34 * r * r + (skin - .5) * .8 + (streak - .5) * .2 - smoothstep(.3, .05, tears) * .2;
  bright += .22 * (vTurn.y - .8) + uHeat;
  gl_FragColor = vec4(fireTone(bright * mix(.8, 1.1, uNight)), 1.);
}
`;
