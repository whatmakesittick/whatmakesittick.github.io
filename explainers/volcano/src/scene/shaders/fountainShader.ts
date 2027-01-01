import { TALLEST_M } from '../constants';
import { AIR_GLSL, DICE_GLSL, FIRE_GLSL, LAND_GLSL, RIM_GLSL, SCALE_GLSL, f } from './glsl';

const FOUNTAIN_GLSL = /* glsl */ `
uniform float uHeight;
uniform float uFoot;
uniform float uVent;
uniform float uSwing;
uniform float uSeed;
uniform vec2 uLean;
uniform vec2 uView;
uniform float uPixel;
const float TURN = 6.2831853;
vec2 tiltOf(float seed) { return vec2(cos(seed * 2.4), sin(seed * 2.4)); }
`;

const SPRAY_GLSL = /* glsl */ `
vec3 sprayTone(float heat, float up) {
  return fireTone(heat) * mix(vec3(1.), vec3(2.1, 1.25, 1.7), (1. - uNight) * smoothstep(-20., 90., up));
}
`;

const AHEAD_GLSL = /* glsl */ `
float aheadOfCut(float z) { return step(uCut + .001, z) * uRoom; }
`;

const FLIGHT_GLSL = /* glsl */ `
const float JETS = 7.;
const float SHUTTER = .019;
float lull(float at, float lane) {
  return textureLod(uNoise, vec3(at * .031, lane * .377 + uSeed * .13, .37), 0.).g * 2. - 1.;
}
float fallen(float seconds, float limit) {
  float x = GRAVITY * seconds / limit;
  return limit * limit / GRAVITY * (x + log(1. + exp(-2. * x)) - .6931472);
}
vec3 coldTone(float dark) { return vec3(.034, .027, .024) * dark * (uSkyTone + .5 * uSunTone); }
`;

const LAP_S = 24;

export const CLOT_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
${FOUNTAIN_GLSL}
${FLIGHT_GLSL}
${SPRAY_GLSL}
${AHEAD_GLSL}
varying vec3 vTone;
varying vec4 vShape;
varying float vCover;
void main() {
  float id = position.x;
  float late = position.y;
  float turn = floor(uTime / ${f(LAP_S)} + late);
  float born = (turn - late) * ${f(LAP_S)};
  float age = uTime - born;
  vec4 a = dice(vec2(id, turn + uSeed));
  vec4 b = dice(vec2(id + 7.3, turn * 1.7 + uSeed));
  vec4 c = dice(vec2(id + 3.9, turn * 2.3 + uSeed));
  float jet = floor(a.x * JETS);
  float turnBy = jet * 2.399963 + uSeed + .5 * lull(born * .3, jet + 20.);
  vec2 lane = vec2(cos(turnBy), sin(turnBy)) * sqrt((jet + .2) / JETS);
  float spin = a.z * TURN;
  float stray = step(.62, a.y);
  float wild = sqrt(-log(1. - a.w * .985));
  vec2 wide = vec2(cos(spin), sin(spin)) * wild;
  vec2 way = mix(lane * .98 + wide * .22, wide * .7, stray);
  vec2 strand = textureLod(uNoise, vec3(way * .42 + uSeed * .21, born * .016), 0.).ga - .5;
  vec2 thread = textureLod(uNoise, vec3(way * 1.7 + uSeed * .4, born * .05), 0.).ga - .5;
  way += strand * .6 + thread * .2;
  float aside = length(way);
  float swing = lull(born, jet) * .8 + lull(born * 4.3, jet + 9.) * .6 + lull(born * 15., jet + 3.) * .35 * (1. - stray);
  float speed = sqrt(2. * GRAVITY * uHeight) * (1. - .035 * aside * aside - .05 * dot(way, tiltOf(uSeed)) - .1 * (1. - stray) * fract(jet * .618 + uSeed * .37));
  speed *= (1. + uSwing * swing) * mix(.4, 1.04, pow(b.x, .33)) + .05 * step(.985, b.y);
  float small = b.w;
  float grain = .11 * exp(2.5 * pow(small, 4.));
  float limit = 20. + 48. * sqrt(grain);
  float apex = speed / GRAVITY;
  float falling = max(age - apex, 0.);
  float rising = min(age, apex);
  float up = speed * rising - .5 * GRAVITY * rising * rising - fallen(falling, limit) - 32. * exp(-age * 5.);
  float whole = 2. * sqrt(2. * uHeight / GRAVITY);
  float flight = age / whole;
  vec2 drift = way * uVent + (way * (uFoot - uVent) + uLean * uHeight) * flight * (.84 + .16 * flight);
  drift += uWind * falling * mix(.5, .08, sqrt(grain));
  vec3 swirl = textureLod(uNoise, vec3(way * .35, born * .021) + uSeed * .17, 0.).gra - .5;
  vec3 at = vec3(drift.x, up, drift.y) + swirl * vec3(1.7, .8, 1.7) * min(age, 12.) * min(uHeight / 120., 1.);
  float drop = age > apex ? -limit * tanh(GRAVITY * falling / limit) : speed - GRAVITY * age;
  vec3 speedAt = vec3(way.x * uFoot / whole, drop, way.y * uFoot / whole);
  vec4 here = projectionMatrix * modelViewMatrix * vec4(at * METRE, 1.);
  vec4 next = projectionMatrix * modelViewMatrix * vec4((at + speedAt * SHUTTER) * METRE, 1.);
  vec2 run = (next.xy / next.w - here.xy / here.w) * uView * .5;
  float rag = step(.975, a.y) * smoothstep(.45, .9, aside);
  float size = grain * (1. + 1.6 * rag) * mix(.45, 1., clamp(uHeight / 160., 0., 1.)) * METRE * uPixel / here.w;
  float least = 1.2 * clamp(uHeight * METRE * uPixel / here.w / 260., .75, 1.25);
  float shown = max(size, least);
  vec2 torn = vec2(cos(b.z * 40.), sin(b.z * 40.)) * shown * (.1 + .7 * fract(b.y * 9.)) * smoothstep(2.5, 6., shown);
  run += torn * sign(dot(run, torn) + 1e-4);
  float pull = length(run);
  float reach = shown * 1.1 + min(pull, shown * 2.2);
  vec2 along = pull > .01 ? run / pull : vec2(0., 1.);
  float cooling = mix(.017, .007, sqrt(grain)) * (1. + 1.3 * aside * aside);
  float heat = 1.06 - age * cooling + .1 * (c.x - .5) - .1 * aside * aside + .12 * lull(born * .5 + 60., jet + 4.) + .3 * strand.x - .45 * step(.93, c.y) * c.z;
  heat += .1 * exp(-max(up, 0.) / 12.);
  vTone = sprayTone(min(heat, 1.12), up) + coldTone(.6 + .8 * c.w);
  vShape = vec4(along, reach / shown, fract(b.x * 7. + b.z));
  vCover = shown;
  float cut = aheadOfCut(modelMatrix[3].z + at.z * METRE) * step(.05, falling) * step(smoothstep(20., 190., up), c.w);
  float alive = step(1., uHeight) * step(-60., up) * step(0., here.w) * step(size, uView.y * .016) * (1. - cut);
  gl_Position = alive > .5 ? here : vec4(2., 2., 2., 1.);
  gl_PointSize = reach * 1.12 + .5;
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
  float cover = 1.;
  vec3 tone = vTone;
  if (vCover > 2.4) {
    vec4 rough = textureLod(uNoise, vec3(q * vec2(.06, .06 * vShape.z) + vShape.w * 5., vShape.w * 3.), 0.);
    float edge = .74 - length(q) + (rough.a - .5) * 1.7 + (rough.g - .5) * .8;
    edge = min(edge, (.97 - length(at)) * 1.6);
    cover = clamp(edge / max(fwidth(edge), .001) + .5, 0., 1.);
    float close = clamp((vCover - 2.4) * .25, 0., 1.);
    float fine = textureLod(uNoise, vec3(q * vec2(.21, .21 * vShape.z) + vShape.w * 9., vShape.w), 0.).a - .5;
    tone *= mix(vec3(1.), exp(close * vec3(3.2, 4.6, 6.) * ((rough.g - .5) * 1.3 + fine * .9 - .34 * smoothstep(.42, 0., edge))), close);
  } else cover = clamp((1. - abs(q.x)) * vCover * .5 + .5, 0., 1.);
  if (cover < .1) discard;
  gl_FragColor = vec4(tone, cover);
}
`;

const TEPHRA_LAP_S = 64;

export const CINDER_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
${LAND_GLSL}
${RIM_GLSL}
${FOUNTAIN_GLSL}
${FLIGHT_GLSL}
varying vec3 vTone;
varying vec4 vShape;
varying float vCover;
void main() {
  float turn = floor(uTime / ${f(TEPHRA_LAP_S)} + position.y);
  float age = uTime - (turn - position.y) * ${f(TEPHRA_LAP_S)};
  vec4 a = dice(vec2(position.x + .7, turn + uSeed));
  vec4 b = dice(vec2(position.x + 5.9, turn + uSeed));
  float limit = mix(6., 19., a.x * a.x);
  float from = mix(.25, 1.08, pow(a.y, .6));
  float rises = 12. * (1. - exp(-age * .5)) * from;
  float up = uHeight * from + rises - limit * age;
  vec2 way = vec2(cos(position.z), sin(position.z)) * sqrt(a.w) * mix(1.05, .7, from);
  vec3 swirl = textureLod(uNoise, vec3(way * .3, age * .012) + b.x * .4, 0.).gra - .5;
  vec2 drift = way * uFoot + uWind * age * mix(.6, 1.25, b.y) + swirl.xz * min(age, 24.) * 7.;
  vec4 middle = modelMatrix * vec4(0., 0., 0., 1.);
  float ground = (soilAt(middle.xz + drift * METRE) - middle.y) / METRE;
  vec4 here = projectionMatrix * modelViewMatrix * vec4(vec3(drift.x, up + swirl.y * min(age, 20.), drift.y) * METRE, 1.);
  float size = .12 * exp(2.4 * b.z * b.z * b.z) * METRE * uPixel / here.w;
  float shown = max(size, 1.15);
  float spin = b.w * TURN + age * mix(-3., 3., a.z);
  vTone = fireTone(.62 - age * .09 * (.6 + b.w)) + coldTone(.6 + .7 * b.w);
  vShape = vec4(cos(spin), sin(spin), 1.3, b.x);
  vCover = shown;
  float thin = step(fract(b.x * 13.7), clamp(size * 1.6, .03, 1.));
  float alive = step(40., uHeight) * step(ground, up) * step(0., here.w) * thin;
  gl_Position = alive > .5 ? here : vec4(2., 2., 2., 1.);
  gl_PointSize = shown * 1.3;
}
`;

export const BODY_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${FOUNTAIN_GLSL}
varying vec2 vAt;
varying float vWide;
varying float vAway;
varying float vSlice;
varying float vAhead;
void main() {
  vAt = vec2(position.x * 2. - 1., position.y * 1.14 - .03);
  float h = clamp(vAt.y, 0., 1.);
  vec4 middle = modelMatrix * vec4(0., 0., 0., 1.);
  vec2 toward = cameraPosition.xz - middle.xz;
  vAway = smoothstep(.9, 2.2, length(toward) / (uFoot * METRE) - position.z * 1.5);
  vSlice = position.z;
  toward = normalize(toward);
  middle.xz += toward * position.z * uFoot * METRE;
  vWide = uVent + (uFoot - uVent) * mix(1., .5, h);
  vec2 off = vec2(toward.y, -toward.x) * vAt.x * vWide * 1.7 + uLean * uHeight * h * (1. - .5 * h);
  vec4 world = middle + vec4(vec3(off.x, vAt.y * uHeight, off.y) * METRE, 0.);
  vAhead = (world.z - uCut) * uRoom;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const BODY_FRAGMENT = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
${FOUNTAIN_GLSL}
${SPRAY_GLSL}
varying vec2 vAt;
varying float vWide;
varying float vAway;
varying float vSlice;
varying float vAhead;
vec2 drops(vec2 at, float cell, float seed) {
  vec2 p = at / (cell * vec2(1., 1.7));
  p.y += 61. * dice(vec2(floor(p.x), seed)).x;
  vec2 place = floor(p);
  vec4 h = dice(place + seed * 17.3);
  vec2 off = fract(p) - .5 - (h.xy - .5) * .6;
  float wide = .16 + .34 * h.z * h.z;
  return vec2(smoothstep(wide, wide * .35, length(off)), h.w);
}
vec2 spray(vec2 at, float cell, float seed) {
  vec2 up = drops(at - vec2(0., uTime * 44.), cell, seed);
  vec2 down = drops(at + vec2(cell * .4, uTime * 37.), cell, seed + 4.);
  vec2 slow = drops(at + vec2(-cell * .3, uTime * 11.), cell * 1.5, seed + 9.);
  return vec2(max(up.x * (.5 + .5 * up.y), max(down.x * (.5 + .5 * down.y), slow.x * (.4 + .6 * slow.y))), (up.y + down.y + slow.y) / 3.);
}
void main() {
  if (vAway <= 0.) discard;
  float q = vAt.x * 1.7;
  float up = vAt.y * uHeight;
  float across = q * vWide + vSlice * 390.;
  vec4 broad = texture(uNoise, vec3(across * .0042 + uSeed * .31, up * .0009 - uTime * .02, uTime * .012));
  vec4 rising = texture(uNoise, vec3(across * .021 + uSeed, up * .0022 - uTime * .13, uTime * .01 + .3));
  vec4 falls = texture(uNoise, vec3(across * .033 + uSeed * .7, up * .0028 + uTime * .1, .7));
  float streak = .55 * rising.g + .45 * falls.g;
  float fingers = texture(uNoise, vec3(across * .0115 + uSeed, uTime * .03, .2)).g - .5 + .5 * (texture(uNoise, vec3(across * .035 + uSeed, uTime * .05, .6)).g - .5);
  float top = .9 - .55 * fingers - .07 * q * q;
  float dense = exp(-q * q * q * q * 1.1) * smoothstep(top + .1, top - .16, vAt.y) * smoothstep(-.03, .04, vAt.y);
  dense *= .5 + .9 * smoothstep(.25, .75, streak + .35 * (broad.g - .5));
  if (dense < .004) discard;
  float level = log2(max(2.6 / (gl_FragCoord.w * uPixel * METRE), .5));
  float whole = floor(level);
  float next = smoothstep(.65, 1., level - whole);
  vec2 dots = spray(vec2(across, up), exp2(whole), uSeed + vSlice * 5.);
  if (next > 0.) dots = mix(dots, spray(vec2(across, up), exp2(whole + 1.), uSeed + vSlice * 5.), next);
  float cover = 1. - exp(-dense * mix(4.2, 1.5, abs(vSlice) * 1.6));
  cover = clamp(smoothstep(.0, .75, cover + (dots.x - .45) * 1.1 * (1. - cover * cover)) * smoothstep(.02, .3, cover), 0., 1.);
  cover *= mix(1., smoothstep(20., 190., up), smoothstep(0., .05, vAhead));
  float heat = .69 + .16 * min(dense, 1.2) + .36 * (streak - .5) + .2 * (broad.a - .5) + .04 * vAt.y;
  heat += .42 * (dots.x - .38) + .1 * (dots.y - .5) + .16 * exp(-max(up, 0.) / 45.) * exp(-q * q * 3.);
  gl_FragColor = vec4(sprayTone(heat, up), cover * .97 * vAway);
}
`;

const JET = { lowM: -48, mostM: 230, share: 0.6, wide: 0.21, spreads: 0.15, room: 1.9 } as const;

export const JET_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${FOUNTAIN_GLSL}
varying vec2 vAt;
varying float vShare;
varying float vLevel;
void main() {
  float top = min(uHeight * ${f(JET.share)}, ${f(JET.mostM)});
  float up = mix(${f(JET.lowM)}, top, position.y + .5);
  vec4 middle = modelMatrix * vec4(0., 0., 0., 1.);
  float wide = ${f(JET.wide)} + ${f(JET.spreads)} * max(up, 0.) * METRE;
  vAt = vec2(position.x * ${f(2 * JET.room)}, up * METRE);
  vShare = max(up, 0.) / top;
  vec3 sight = cameraPosition - middle.xyz;
  vLevel = smoothstep(.72, .4, abs(sight.y) / length(sight));
  vec2 toward = normalize(sight.xz);
  float onFace = uRoom * step(abs(middle.z - uCut), .1);
  toward = normalize(mix(toward, vec2(0., 1.), onFace * smoothstep(1.2, 0., up * METRE)));
  vec2 off = vec2(toward.y, -toward.x) * vAt.x * wide + toward * .02;
  gl_Position = projectionMatrix * viewMatrix * (middle + vec4(off.x, up * METRE, off.y, 0.));
}
`;

export const JET_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${FIRE_GLSL}
uniform sampler2D uMelt;
uniform float uRun;
uniform float uPower;
varying vec2 vAt;
varying float vShare;
varying float vLevel;
void main() {
  float way = ${f(1.45)} * (1. - exp(vAt.y / 2.5)) + vAt.y - uRun;
  float side = vAt.x;
  float stream = texture(uMelt, vec2(way * .31, side * .11 + .2)).r;
  float fleck = texture(uMelt, vec2(way * .83, side * .27 + .6)).r;
  vec4 shred = texture(uNoise, vec3(side * .17, way * .42, .7));
  vec4 rag = texture(uNoise, vec3(side * .5, way * .9, .2));
  float streak = shred.a * .6 + shred.g * .2 + fleck * .25;
  float heat = .56 + .8 * smoothstep(.38, .68, streak) + (stream - .55) * .4;
  float edge = abs(side) + (rag.g - .5) * (.5 + 1.1 * vShare) + (shred.g - .5) * .5;
  float cover = smoothstep(1.05, .45 - .3 * vShare, edge);
  cover *= smoothstep(vShare * 1.1 - .4, vShare * 1.1 + .05, streak * .8 + rag.a * .4);
  cover *= smoothstep(1., .55, vShare) * smoothstep(.0, .12, uPower) * smoothstep(-.48, -.3, vAt.y) * vLevel;
  gl_FragColor = vec4(fireTone(heat + .12 * (1. - abs(side)) - .25 * vShare), cover);
}
`;

export const MIDST_VERTEX = /* glsl */ `
${SCALE_GLSL}
${FOUNTAIN_GLSL}
varying vec3 vWay;
varying float vIn;
varying float vLeft;
void main() {
  vec3 from = (cameraPosition - (modelMatrix * vec4(0., 0., 0., 1.)).xyz) / METRE;
  float up = max(from.y, 0.);
  vIn = smoothstep(1.5, .5, length(from.xz) / uFoot) * smoothstep(.85, .1, up / uHeight);
  vLeft = uHeight - up;
  vec4 far = inverse(projectionMatrix) * vec4(position.xy * 2., 1., 1.);
  vWay = (inverse(viewMatrix) * vec4(far.xyz / far.w, 0.)).xyz;
  gl_Position = vIn > .01 ? vec4(position.xy * 2., .99999, 1.) : vec4(2., 2., 2., 1.);
}
`;

export const MIDST_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${FIRE_GLSL}
${FOUNTAIN_GLSL}
varying vec3 vWay;
varying float vIn;
varying float vLeft;
void main() {
  vec3 way = normalize(vWay);
  float out_ = length(way.xz);
  float path = min(uFoot * .9 / max(out_, .05), vLeft / max(way.y, .05));
  vec2 above = way.xz / max(way.y + .35, .2);
  vec4 broad = texture(uNoise, vec3(above * .35, uTime * .05));
  vec4 fine = texture(uNoise, vec3(above * 1.3 + broad.ga * .2, uTime * .11 + .4));
  float dense = path * (.3 + 1.4 * smoothstep(.3, .75, .6 * broad.g + .4 * fine.g)) * .02;
  float cover = 1. - exp(-dense);
  gl_FragColor = vec4(fireTone(.38 + .4 * cover + .9 * (fine.g - .5)), cover * vIn);
}
`;

export const SPARK_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
${LAND_GLSL}
${RIM_GLSL}
${FOUNTAIN_GLSL}
${AHEAD_GLSL}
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
  float ring = mix(.45, 1.1, a.x);
  float far = uFoot * ring;
  vec2 way = vec2(cos(position.z), sin(position.z));
  vec4 middle = modelMatrix * vec4(0., 0., 0., 1.);
  float rise = mix(2., 19., a.y * a.y) * (.35 + .65 * force);
  vec2 aside = (way * a.z + (b.xy - .5) * 1.4) * rise * .55;
  float up = rise * age - .5 * GRAVITY * age * age;
  vec2 drift = way * far + aside * age;
  float ground = (soilAt(middle.xz + way * far * METRE) - middle.y) / METRE;
  vec4 here = projectionMatrix * modelViewMatrix * vec4(vec3(drift.x, ground + up, drift.y) * METRE, 1.);
  float next = up + (rise - GRAVITY * age) * .012;
  vec4 then = projectionMatrix * modelViewMatrix * vec4(vec3(drift.x + aside.x * .012, ground + next, drift.y + aside.y * .012) * METRE, 1.);
  vec2 run = (then.xy / then.w - here.xy / here.w) * uView * .5;
  float size = .1 * exp(2.6 * b.z * b.z * b.z) * (.3 + .7 * force) * METRE * uPixel / here.w;
  float shown = max(size, 1.1);
  float pull = length(run);
  float reach = shown * 1.1 + min(pull, shown * 2.);
  float bright = 1.12 - age * mix(.12, .4, b.w) - .25 * a.w;
  vTone = fireTone(bright);
  vShape = vec4(pull > .01 ? run / pull : vec2(0., 1.), reach / shown, b.x);
  vCover = shown;
  float alive = step(1., uHeight) * step(-1.5, up) * step(0., here.w) * step(b.y, .25 + force) * step(.5, bright) * (1. - aheadOfCut(middle.z + drift.y * METRE));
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
uniform float uNight;
uniform float uPower;
varying vec2 vAt;
void main() {
  float far = length(vAt * vec2(1.35, 1.));
  float glow = exp(-far * far * 5.) * smoothstep(1., .55, length(vAt));
  vec3 tone = vec3(.16, .026, .006) * glow + vec3(.075, .008, .002) * exp(-far * far * 1.8) * smoothstep(1., .4, length(vAt));
  tone *= smoothstep(-.34, .2, vAt.y);
  gl_FragColor = vec4(max(tone * uNight * uPower, 0.), 1.);
}
`;

export const EMBER_VERTEX = /* glsl */ `
${SCALE_GLSL}
uniform float uHeight;
uniform vec2 uView;
uniform float uPixel;
uniform vec2 uOpen;
varying vec2 vAt;
varying float vShare;
const float LEAST = .021;
void main() {
  vAt = position.xy;
  vec4 middle = modelMatrix * vec4(0., uHeight * .45 * METRE, 0., 1.);
  vec4 seen = viewMatrix * middle;
  float tall = uHeight * METRE * uPixel / -seen.z / uView.y;
  vec2 toward = normalize(cameraPosition.xz - middle.xz);
  vShare = smoothstep(.05, .02, tall) * smoothstep(-.35, .1, dot(toward, uOpen));
  seen.xy += position.xy * max(LEAST, tall) * uView.y * -seen.z / uPixel;
  gl_Position = projectionMatrix * seen;
}
`;

export const EMBER_FRAGMENT = /* glsl */ `
uniform float uNight;
varying vec2 vAt;
varying float vShare;
void main() {
  float far = dot(vAt, vAt);
  float edge = smoothstep(1., .5, far);
  vec3 tone = vec3(1., .3, .05) * exp(-far * 4.5) * .75 + vec3(.9, .62, .24) * exp(-far * 22.);
  gl_FragColor = vec4(tone * edge * vShare * mix(.55, 1., uNight), 1.);
}
`;

export const DOME_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${LAND_GLSL}
${RIM_GLSL}
uniform float uDome;
uniform float uDomeWide;
uniform float uSeed;
uniform vec2 uLip;
varying vec3 vWell;
varying vec3 vTurn;
float domeAt(vec2 at) {
  float r = length(at);
  float body = pow(max(1. - r * r, 0.), .55);
  float boil = textureLod(uNoise, vec3(at * .16 + uSeed, uTime * .035), 0.).g - .5;
  float lumps = textureLod(uNoise, vec3(at * .37 + uSeed, uTime * .06), 0.).r - .5;
  return uDome * body * (1. + boil * 1.3 + lumps * .16) - 3. * smoothstep(.93, 1., r);
}
void main() {
  vec2 at = position.xz;
  float up = domeAt(at);
  vec2 gap = vec2(.05, 0.);
  vec3 n = normalize(vec3(up - domeAt(at + gap.xy), .05 * uDomeWide, up - domeAt(at + gap.yx)));
  vWell = vec3(at, up);
  vTurn = n;
  vec4 world = modelMatrix * vec4(vec3(at.x, 0., at.y) * uDomeWide * METRE, 1.);
  vec4 middle = modelMatrix * vec4(0., 0., 0., 1.);
  world.y = soilAt(middle.xz + uLip) + (up + 1.5) * METRE;
  if (uRoom > .5 && world.z > uCut) {
    float deep = clamp(at.y / sqrt(max(1. - at.x * at.x, .0004)), 0., 1.);
    world.z = uCut + .003;
    world.y = mix(world.y, min(world.y, soilAt(world.xz) - .02), deep);
  }
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const DOME_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${FIRE_GLSL}
uniform float uSeed;
varying vec3 vWell;
varying vec3 vTurn;
void main() {
  float r = length(vWell.xy);
  vec4 broad = textureLod(uNoise, vec3(vWell.xy * .13, uTime * .02 + uSeed), 0.);
  vec2 q = vWell.xy * (.55 + .1 * r) + (broad.ga - .5) * .7;
  vec4 skin = texture(uNoise, vec3(q * .42, uTime * .012 + uSeed));
  vec4 creased = texture(uNoise, vec3(q * 1.3 + skin.ga * .3, uTime * .02));
  float patches = smoothstep(.46, .62, skin.g + (creased.g - .5) * .3 + .16 * r * r - .05);
  float bright = 1.12 + (creased.a - .5) * .45 - patches * (.6 + .5 * (creased.g - .5)) * smoothstep(1., .75, r);
  bright += .85 * (max(vTurn.y, .5) - .96) * smoothstep(1., .8, r) - .12 * smoothstep(.8, 1., r);
  gl_FragColor = vec4(fireTone(bright * mix(.8, 1.1, uNight)), 1.);
}
`;

export const FLAME_VERTEX = /* glsl */ `
${SCALE_GLSL}
uniform float uFlame;
varying vec2 vAt;
void main() {
  vAt = position.xy;
  vec4 seen = modelViewMatrix * vec4(0., 0., 0., 1.);
  seen.xy += position.xy * vec2(38., 58.) * METRE * (.5 + .5 * uFlame);
  gl_Position = projectionMatrix * seen;
}
`;

export const FLAME_FRAGMENT = /* glsl */ `
${AIR_GLSL}
uniform float uFlame;
uniform float uSeed;
varying vec2 vAt;
void main() {
  float up = vAt.y;
  float lane = floor(vAt.x * 1.5 + .5);
  float mine = fract(lane * .618 + uSeed * .27);
  float flares = textureLod(uNoise, vec3(lane * .31 + uSeed, uTime * .11, .4), 0.).g;
  float tall = (.3 + .5 * mine + .9 * (flares - .4)) * (1. - .2 * abs(lane));
  vec4 lick = texture(uNoise, vec3(vAt.x * .8 + uSeed, up * .5 - uTime * .6, uTime * .1 + mine));
  float x = vAt.x * 1.5 - lane - (mine - .5) * .4 + (lick.g - .5) * 1.8 * up;
  float h = up / tall;
  float body = 1. - abs(x) / max((.2 + .22 * mine) * pow(max(1. - h, 0.), .7) * (.5 + lick.r), .001);
  float glow = clamp(body * 1.6, 0., 1.) * smoothstep(0., .1, h) * smoothstep(1., .45, h) * step(abs(lane), 1.);
  vec3 tone = mix(vec3(.12, .34, 1.), vec3(1., .66, .26), smoothstep(.15, .6, h + (lick.a - .5) * .5));
  gl_FragColor = vec4(tone * glow * uFlame * mix(.5, 1.25, uNight), 1.);
}
`;
