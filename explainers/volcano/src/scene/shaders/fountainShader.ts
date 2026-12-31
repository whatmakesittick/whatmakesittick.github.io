import { TALLEST_M } from '../constants';
import { AIR_GLSL, DICE_GLSL, FIRE_GLSL, GRAIN_GLSL, LAND_GLSL, SCALE_GLSL, f } from './glsl';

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
float seenHeat(float bright) { return mix(bright * 1.42 - .36, bright * 1.12, uNight); }
vec2 tiltOf(float seed) { return vec2(cos(seed * 2.4), sin(seed * 2.4)); }
float foldAt(float turn, float drop) {
  return texture(uNoise, vec3(turn * 1.7, drop * .0016, uSeed * .31)).g - .5;
}
`;

const FLIGHT_GLSL = /* glsl */ `
const float JETS = 9.;
float lull(float at, float lane) {
  return textureLod(uNoise, vec3(at * .031, lane * .377 + uSeed * .13, .37), 0.).g * 2. - 1.;
}
float fallen(float seconds, float limit) {
  float x = GRAVITY * seconds / limit;
  return limit * limit / GRAVITY * (x + log(1. + exp(-2. * x)) - .6931472);
}
`;

export const CLOT_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
${FOUNTAIN_GLSL}
${FLIGHT_GLSL}
varying vec3 vTone;
varying vec4 vShape;
varying float vCover;
void main() {
  float id = position.x;
  float late = position.y;
  float frail = pow(position.z, 5.5);
  float lap = mix(27.5, 46., smoothstep(.15, .7, frail));
  frail = mix(pow(position.z, 2.8), frail, uNight);
  float turn = floor(uTime / lap + late);
  float born = (turn - late) * lap;
  float age = uTime - born;
  vec4 a = dice(vec2(id, turn + uSeed));
  vec4 b = dice(vec2(id + 7.3, turn * 1.7 + uSeed));
  float jet = floor(a.x * JETS);
  float stray = step(.6, a.y);
  float turnBy = jet * 2.399963 + uSeed + .7 * lull(born * .3, jet + 20.);
  vec2 lane = vec2(cos(turnBy), sin(turnBy)) * sqrt((jet + .3) / JETS);
  float spin = a.z * TURN;
  vec2 wide = vec2(cos(spin), sin(spin)) * sqrt(a.w);
  vec2 way = mix(lane * .9 + wide * .42, wide * mix(.95, 1.5, a.w * a.w * a.w), stray);
  float aside = length(way);
  float swing = lull(born, jet) * .8 + lull(born * 3.1, jet + 9.) * .5 - 1.3 * fract(jet * .618 + uSeed * .37);
  float speed = .99 * sqrt(2. * GRAVITY * uHeight) * (1. - .17 * aside * aside - .11 * dot(way, tiltOf(uSeed))) * (1. + uSwing * swing);
  speed *= mix(.5, 1.03, pow(b.x, mix(.24, .2, frail))) + .06 * step(.985, b.y);
  float apex = speed / GRAVITY;
  float falling = max(age - apex, 0.);
  float rising = min(age, apex);
  float limit = mix(74., 9., pow(frail, .4)) * mix(.8, 1.15, b.z);
  float up = speed * rising - .5 * GRAVITY * rising * rising - fallen(falling, limit);
  float whole = 2. * sqrt(2. * uHeight / GRAVITY);
  float flight = age / whole;
  vec2 drift = way * uVent + (way * (uFoot - uVent) + uLean * uHeight) * flight * (.62 + .38 * flight);
  drift += uWind * falling * frail * (.7 + .6 * b.y);
  vec3 swirl = textureLod(uNoise, vec3(way * .35, born * .021) + uSeed * .17, 0.).gra - .5;
  vec3 at = vec3(drift.x, up, drift.y) + swirl * vec3(1.6, .8, 1.6) * min(age, 12.) * min(uHeight / 120., 1.);
  float drop = age > apex ? -limit * tanh(GRAVITY * falling / limit) : speed - GRAVITY * age;
  vec3 speedAt = vec3(way.x * uFoot / whole, drop, way.y * uFoot / whole);
  vec4 here = projectionMatrix * modelViewMatrix * vec4(at * METRE, 1.);
  vec4 next = projectionMatrix * modelViewMatrix * vec4((at + speedAt * .04) * METRE, 1.);
  vec2 run = (next.xy / next.w - here.xy / here.w) * uView * .5;
  float rag = step(.97, a.y) * smoothstep(.4, .9, aside);
  float lump = mix(.3, 1.05, b.w * b.w * b.w) * (1. + 1.3 * rag) * mix(1., .5, sqrt(frail));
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
  bright += 1.1 * foldAt(atan(drift.y, drift.x) / TURN, up + uTime * 42.) * smoothstep(0., .5, aside);
  bright -= .2 * smoothstep(.35, 1., up / max(uHeight, 1.)) * (1. - .7 * uNight);
  bright += .24 * exp(-max(up, 0.) / 13.);
  float among = smoothstep(1.1, .5, length(drift) / uFoot);
  float felt = mix(bright, max(bright, .46 * among + .14 * b.y), uNight);
  float fullness = min(size / shown, 1.);
  float crown = smoothstep(.45, 1., up / max(uHeight, 1.));
  vTone = fireTone(seenHeat(felt) - .34 * (1. - fullness) - .24 * uNight * crown);
  vShape = vec4(along, reach / shown, fract(b.x * 7. + b.z));
  vCover = fullness * mix(1., smoothstep(-.35, .1, bright), uNight);
  float alive = step(1., uHeight) * step(-60., up) * step(0., here.w);
  gl_Position = alive > .5 ? here : vec4(2., 2., 2., 1.);
  gl_PointSize = reach + 1.;
}
`;

export const CINDER_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
${LAND_GLSL}
${FOUNTAIN_GLSL}
varying vec3 vTone;
varying vec4 vShape;
varying float vCover;
const float LAP = 58.;
void main() {
  float turn = floor(uTime / LAP + position.y);
  float age = uTime - (turn - position.y) * LAP;
  vec4 a = dice(vec2(position.x + .7, turn + uSeed));
  vec4 b = dice(vec2(position.x + 5.9, turn + uSeed));
  float limit = mix(7., 17., a.x * a.x);
  float up = uHeight * mix(.3, 1.06, sqrt(a.y)) - limit * age;
  vec2 way = vec2(cos(position.z), sin(position.z)) * sqrt(a.w) * .9;
  vec3 swirl = textureLod(uNoise, vec3(way * .3, age * .012) + b.x * .4, 0.).gra - .5;
  vec2 drift = way * uFoot + uWind * age * mix(.75, 1.35, b.y) + swirl.xz * min(age, 20.) * 5.;
  vec4 middle = modelMatrix * vec4(0., 0., 0., 1.);
  float ground = (landAt(middle.xz + drift * METRE) - middle.y) / METRE;
  vec4 here = projectionMatrix * modelViewMatrix * vec4(vec3(drift.x, up, drift.y) * METRE, 1.);
  float size = mix(.9, 2.6, b.z * b.z * b.z) * METRE * uPixel / here.w;
  float shown = max(size, 1.2);
  float spin = b.w * TURN + age * mix(-3., 3., a.z);
  vTone = fireTone(.24 - age * .06);
  vShape = vec4(cos(spin), sin(spin), 1.6, b.x);
  vCover = min(size / shown + .25, 1.) * smoothstep(.75, .2, uNight) * smoothstep(0., 3., age);
  float alive = step(40., uHeight) * step(ground, up) * step(0., here.w) * step(.1, vCover);
  gl_Position = alive > .5 ? here : vec4(2., 2., 2., 1.);
  gl_PointSize = shown * 1.6 + 1.;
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
${LAND_GLSL}
${FOUNTAIN_GLSL}
uniform float uSheer;
varying vec3 vPlace;
varying vec3 vOut;
varying vec3 vSeen;
varying float vOver;
float wideAt(float h) {
  float wide = uVent + (uFoot - uVent) * mix(1., .46, pow(h, 1.2));
  return wide * (1. - .3 * smoothstep(.72, 1., h)) * (1. + .42 * exp(-h * uHeight / 13.));
}
void main() {
  float angle = position.x * TURN;
  float h = position.y;
  vec2 way = vec2(cos(angle), sin(angle));
  float bulge = textureLod(uNoise, vec3(way * .28 + uSeed, uTime * .05 + h * .3), 0.).g - .5;
  float tall = uHeight * (1.03 - .16 * dot(way, tiltOf(uSeed)) * (1. - h));
  float wide = wideAt(h) * mix(.92, 1.24, uSheer) * (1. + bulge * .5);
  vec2 lean = uLean * uHeight * (1. - .5 * h);
  vec2 off = way * wide + lean;
  vec4 middle = modelMatrix * vec4(0., 0., 0., 1.);
  float base = (landAt(middle.xz + off * METRE) - middle.y) / METRE;
  float up = mix(base - 3., tall, h);
  float slope = (wideAt(min(h + .03, 1.)) - wideAt(max(h - .03, 0.))) / max(.06 * uHeight, 1.);
  vOut = normalize(vec3(way.x, -slope, way.y));
  vPlace = vec3(position.x, up, h);
  vOver = up - base;
  vec4 world = middle + vec4(vec3(off.x, up, off.y) * METRE, 0.);
  vSeen = cameraPosition - world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const BODY_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${FIRE_GLSL}
${FOUNTAIN_GLSL}
uniform float uSheer;
varying vec3 vPlace;
varying vec3 vOut;
varying vec3 vSeen;
varying float vOver;
float speckle(vec2 at, float finest, float layer) {
  return textureLod(uNoise, vec3(at * vec2(.06, .036) * finest, layer), 0.).a * .62 + texture(uNoise, vec3(at * vec2(.0165, .0075), layer + .4)).a * .38;
}
void main() {
  float facing = clamp(dot(normalize(vOut), normalize(vSeen)), 0., 1.);
  float open = facing * facing;
  float turn = vPlace.x;
  float h = vPlace.z;
  vec2 right = normalize(vec2(vSeen.z, -vSeen.x));
  float x = dot(vOut.xz, right) * uFoot;
  vec2 shell = vec2(turn * 330., vPlace.y + uTime * mix(42., 34., uSheer));
  vec2 heart = vec2(x + uSeed * 90., vPlace.y - uTime * 55.);
  float fold = foldAt(turn, shell.y);
  float jet = texture(uNoise, vec3(x * .009 + uSeed, heart.y * .0021, .7)).g;
  float finest = min(1., .95 / max(fwidth(vPlace.y), .001));
  float near = speckle(shell, finest, uSeed * .23 + uSheer * .37);
  float deep = mix(.5, speckle(heart, finest, uSeed * .23 + .5), mix(.6, 1., finest));
  float crown = texture(uNoise, vec3(turn * 1.1 + uSeed, uTime * .05, .2)).g;
  float tufts = texture(uNoise, vec3(turn * 1.5 + uSeed, h * .35 - uTime * .22, .6)).a;
  float ends = (.985 - .3 * smoothstep(.34, .72, crown) - .34 * (tufts - .5) * smoothstep(.45, .8, h) - h) * mix(5., 3., uSheer);
  float low = smoothstep(60., 25., uHeight) * 2.;
  float rooted = smoothstep(-1., 9., vOver + (near - .5) * 14.);
  float solid = min(open * 1.7 + .12 - low, ends) + (near - .5) * mix(3.8, 2., clamp(ends, 0., 1.)) + fold * .25;
  float sheer = (near - .5) * 3.4 + fold * 1.4 + min(ends, 1.) * .5 - .5 - low;
  solid = mix(solid, sheer, uSheer) - (1. - rooted) * 1.6;
  float cover = clamp((solid - .66) / max(fwidth(solid), .02) + .5, 0., 1.);
  if (cover < .1) discard;
  float hot = .22 + .7 * open + 1.3 * (jet - .5) - .12 * h + (deep - .5) * .9;
  float cool = .19 + .4 * open + (near - .5) * 1.1 + fold * 1.1;
  float veil = smoothstep(.34, .6, near + fold * .5 - .12 * open);
  float bright = mix(mix(hot, cool, veil * .7), cool - .06 + .2 * uNight, uSheer) + .26 * exp(-max(vOver, 0.) / 13.);
  gl_FragColor = vec4(fireTone(seenHeat(bright)), cover);
}
`;

export const SPARK_VERTEX = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
${LAND_GLSL}
${FOUNTAIN_GLSL}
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
  float ring = mix(mix(.2, .62, force), mix(.95, 1.5, force), pow(a.x, .8));
  float far = uFoot * ring;
  vec2 way = vec2(cos(position.z), sin(position.z));
  vec4 middle = modelMatrix * vec4(0., 0., 0., 1.);
  float rise = mix(3., 17., a.y * a.y * a.y) * (.35 + .65 * force);
  vec2 aside = (way * a.z + (b.xy - .5) * 1.4) * rise * .55;
  float up = rise * age - .5 * GRAVITY * age * age;
  vec2 drift = way * far + aside * age;
  float ground = (landAt(middle.xz + way * far * METRE) - middle.y) / METRE;
  vec4 here = projectionMatrix * modelViewMatrix * vec4(vec3(drift.x, ground + up, drift.y) * METRE, 1.);
  float next = up + (rise - GRAVITY * age) * .05;
  vec4 then = projectionMatrix * modelViewMatrix * vec4(vec3(drift.x + aside.x * .05, ground + next, drift.y + aside.y * .05) * METRE, 1.);
  vec2 run = (then.xy / then.w - here.xy / here.w) * uView * .5;
  float size = mix(.4, 1.5, b.z * b.z) * (.3 + .7 * force) * METRE * uPixel / here.w;
  float shown = max(size, 1.);
  float pull = length(run);
  float reach = shown * 1.2 + min(pull, shown * 3.);
  float bright = 1.12 - age * mix(.12, .4, b.w) - .25 * a.w;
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
uniform float uDome;
uniform float uDomeWide;
uniform float uSeed;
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
  world.y = max(world.y, landAt(world.xz)) + up * METRE;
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
