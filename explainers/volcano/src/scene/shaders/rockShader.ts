import {
  FEEDER,
  FIRST_BUBBLES_M,
  FRAGMENTATION_M,
  MAIN,
  PIPE,
  UPPER,
  VENTS,
  toUnits,
} from '../../model';
import { MANTLE_ARROW } from '../../model';
import type { Body, Stretch } from '../../model';
import { ROCK } from '../../theme';
import { PIT_PROFILE } from '../geometry/pitProfile';
import {
  AIR_GLSL,
  FIRELIGHT_GLSL,
  FIRE_GLSL,
  LAND_GLSL,
  PHOTO_GLSL,
  RIM_GLSL,
  SCALE_GLSL,
  SKY_GLSL,
  UNIT_M,
  f,
  rgb,
  vec,
} from './glsl';

const SUNK = 1.7;
const INTO_THE_MUSH = 2;
const PIT_LAST = PIT_PROFILE.elevationsM.length - 1;

function bodyOf({ center, soaked, core }: Body): string {
  return `${vec(...center)}, ${vec(...soaked)}, ${vec(...core)}`;
}

function endsOf({ from, to }: Stretch, reach: number): string {
  const [way, up] = [to[0] - from[0], to[1] - from[1]];
  const share = reach / Math.hypot(way, up);
  const [across, over] = [way * share, up * share];
  return `${vec(from[0] - across, from[1] - over)}, ${vec(to[0] + across, to[1] + over)}`;
}

export const BLOCK_VERTEX = /* glsl */ `
uniform float uCut;
uniform vec4 uBlock;
uniform vec2 uUp;
varying vec3 vAt;
varying vec3 vFace;
void main() {
  vec3 share = position + .5;
  vAt = vec3(mix(uBlock.x, uBlock.y, share.x), mix(uUp.x, uUp.y, share.y), mix(uBlock.z, uCut, share.z));
  vFace = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}
`;

const PIPE_GLSL = /* glsl */ `
float pipeShare(float depth) { return clamp((depth - ${f(toUnits(PIPE.straightM))}) / ${f(toUnits(PIPE.endM - PIPE.straightM))}, 0., 1.); }
float pipeX(float depth) {
  float s = pipeShare(depth);
  return ${f(PIPE.lean)} * s * s * (3. - 2. * s);
}
float pipeLean(float depth) {
  float s = pipeShare(depth);
  return ${f((PIPE.lean * 6) / toUnits(PIPE.endM - PIPE.straightM))} * s * (1. - s);
}
float pipeWide(float depth) { return mix(${f(PIPE.mouthRadius)}, ${f(PIPE.radius)}, smoothstep(0., ${f(toUnits(PIPE.mouthM))}, depth)); }
`;

const ROCK_GLSL = /* glsl */ `
uniform sampler2D uPit;
uniform float uFill;
uniform float uRising;
uniform float uRun;
${PIPE_GLSL}

const mat3 TURN = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);

struct Stone {
  vec3 tone;
  vec2 bump;
  float gloss;
};

float pitAt(float x) { return texture(uPit, vec2((x - ${f(toUnits(PIT_PROFILE.fromM))}) / ${f(toUnits(PIT_PROFILE.stepM) * PIT_LAST)} * ${f(PIT_LAST / (PIT_LAST + 1))} + ${f(0.5 / (PIT_LAST + 1))}, .5)).r; }
float lotOf(float id) { return fract(sin(id * 127.1 + 3.7) * 43758.5453); }

float dikeAt(vec3 p, float depth, float bend, float pixel, float every, float share) {
  float sheet = p.x + p.y * .1 + bend;
  float id = floor(sheet / every);
  float across = abs(fract(sheet / every) - .2 - .6 * lotOf(id)) * every;
  float wide = .05 + .1 * lotOf(id + 9.);
  float upTo = 3. + 24. * lotOf(id + 31.);
  return smoothstep(wide + pixel, wide - pixel * .5, across) * step(1. - share, lotOf(id + 57.)) * smoothstep(upTo, upTo + 2., depth) * min(1., 1.6 * wide / pixel);
}

struct Grain {
  float tone;
  float height;
  vec2 slope;
};

Grain grainOf(sampler2D stone, vec2 at, float steep) {
  vec4 print = texture(stone, at);
  return Grain(print.r, print.g, slopeOf(print) * vec2(steep, -steep));
}

Grain blend(Grain a, Grain b, float share) { return Grain(mix(a.tone, b.tone, share), mix(a.height, b.height, share), mix(a.slope, b.slope, share)); }

Grain scaled(sampler2D stone, vec2 at, float pixel, float lot, float steep) {
  Grain wide = blend(grainOf(stone, at * .083, steep), grainOf(stone, at * .057 + vec2(.37, .61), steep), smoothstep(.42, .58, lot));
  Grain near = blend(grainOf(stone, at * .41 + .2, steep), grainOf(stone, at * .29 + vec2(.13, .47), steep), smoothstep(.45, .55, lot));
  Grain both = Grain(wide.tone * .5 + near.tone * .5 , wide.height * .5 + near.height * .5, wide.slope * .7 + near.slope * .7);
  Grain vast = grainOf(stone, at * .019 + .55, steep);
  Grain broad = Grain(wide.tone * (.45 + vast.tone), wide.height * .6 + vast.height * .4, wide.slope * .6 + vast.slope * .8);
  Grain far = blend(both, broad, smoothstep(.02, .07, pixel));
  float closer = smoothstep(.012, .004, pixel);
  if (closer > 0.) {
    Grain fine = grainOf(stone, at * 1.9 + vec2(.7, .2), steep);
    far = blend(far, Grain(far.tone * (.55 + .9 * fine.tone), far.height * (.6 + .8 * fine.height), far.slope * .6 + fine.slope * .8), closer);
  }
  return far;
}

Stone stoneAt(vec3 p, float aside, float depth, float pixel) {
  vec4 roll = texture(uNoise, p * vec3(.0062, .004, .0062) + vec3(.3, .1, .6));
  vec4 lump = texture(uNoise, p * vec3(.07, .1, .07) + vec3(.1, .6, .9));
  vec4 bend = texture(uNoise, vec3(aside * .021, p.y * .034, .4));
  float level = p.y + p.x * .03 + (roll.g - .5) * 7. + (bend.g - .5) * 1.1;
  float massive = smoothstep(12., 25., depth + (roll.r - .4) * 14. + (lump.g - .5) * 7.);
  vec3 tone = vec3(0.);
  vec2 slope = vec2(0.);
  float height = .5;
  if (massive < 1.) {
    Grain beds = scaled(uLayers, vec2(aside + bend.a * 1.5, -level * 1.35), pixel, roll.a * .5 + lump.a * .5, 15.);
    vec4 pack = texture(uNoise, vec3(aside * .008, level * .13, .2));
    vec4 thin = texture(uNoise, vec3(aside * .03, level * .62, .7));
    vec3 flow = mix(${rgb('#3a3735')}, ${rgb('#6d6761')}, smoothstep(.3, .75, pack.g * .6 + thin.g * .4));
    flow = mix(flow, ${rgb('#6a3a28')}, smoothstep(.58, .74, thin.a * .7 + pack.b * .5) * .55);
    flow = mix(flow, ${rgb('#22201f')}, smoothstep(.6, .72, thin.r) * .6);
    tone = flow * (.18 + 1.75 * beds.tone * beds.tone + .35 * beds.tone);
    slope = beds.slope;
    height = beds.height;
  }
  if (massive > 0.) {
    vec2 at = turned(vec2(aside, p.y), .35) + (lump.gr - .5) * 1.2;
    Grain blocks = scaled(uBlocks, at, pixel, roll.a * .4 + lump.a * .6, 17.);
    vec3 deep = mix(${rgb('#2c2a2a')}, ${rgb('#5a5552')}, smoothstep(.25, .75, lump.g * .5 + roll.g * .5));
    deep = mix(deep, ${rgb('#4a3329')}, smoothstep(.5, .8, bend.r) * .5) * (.14 + 1.5 * blocks.tone * blocks.tone + .3 * blocks.tone);
    float edge = clamp(massive * 1.6 - .3 + (blocks.height - height) * .8, 0., 1.);
    tone = mix(tone, deep, edge);
    slope = mix(slope, blocks.slope, edge);
    height = mix(height, blocks.height, edge);
  }
  float way = (roll.a - .5) * 3. + (lump.g - .5) * .8 + (bend.a - .5) * .6;
  float dike = max(dikeAt(p, depth, way, pixel, 8.7, .4), .7 * dikeAt(p, depth, way + 31., pixel, 5.3, .22));
  tone = mix(tone, ${rgb('#34302e')} * (.4 + 1.1 * height), dike * .55);
  tone *= .8 + .4 * lump.a;
  Stone stone;
  stone.tone = tone * (.35 + .95 * smoothstep(.05, .6, height));
  stone.bump = slope;
  stone.gloss = .12 + .3 * height;
  return stone;
}

Stone filling(vec3 p, float aside, float over, float pixel) {
  vec4 lump = texture(uNoise, p * vec3(.09, .16, .09) + vec3(.5, .1, .3));
  float level = p.y + (lump.g - .5) * .16;
  Grain beds = scaled(uLayers, vec2(aside * .7, -level * 3.2), pixel, lump.a, 9.);
  vec4 pack = texture(uNoise, vec3(p.x * .012, level * .42, .4));
  Stone stone;
  stone.tone = mix(${rgb(ROCK.crust)}, ${rgb(ROCK.crustOld)}, .12 + .5 * smoothstep(.3, .7, pack.g)) * (.3 + 1.5 * beds.tone * beds.tone);
  stone.bump = beds.slope;
  stone.gloss = .4;
  return stone;
}

vec2 bodyAt(vec3 p, vec3 middle, vec3 soaked, vec3 core, vec4 broad) {
  vec3 q = p - middle;
  float bent = (broad.g - .5) * .62 + (broad.r - .5) * .3;
  return vec2(1. - smoothstep(.3, 1.3, length(q / soaked) + bent * .7), 1. - length(q / core) + bent * .7);
}

struct Mush {
  float glow;
  float heat;
  float dark;
};

Mush mushAt(vec2 at, float soaked, float core, float pixel) {
  vec4 bend = texture(uNoise, vec3(at * .05, .3));
  vec2 flow = at + (bend.ga - .5) * 1.1;
  vec2 drift = vec2(uTime * .006, -uTime * .004);
  float crack = max(texture(uCrust, turned(flow, .9) * .21).r, .9 * texture(uCrust, turned(flow, -.5) * .47 + .3).r);
  float melt = texture(uMelt, turned(flow, .6) * .13 + drift).r * .55 + texture(uMelt, turned(flow, -1.1) * .31 - drift * 2.3 + .4).r * .45;
  float fine = texture(uMelt, turned(flow, 2.1) * .97 + drift * 4.).r;
  melt += (fine - .55) * .35 * smoothstep(.05, .015, pixel);
  float rich = clamp(.4 * soaked + .72 * smoothstep(-.9, .45, core), 0., 1.);
  float mostly = smoothstep(.45, .8, rich);
  float grain = mix(crack, melt, mostly);
  float limit = mix(mix(.95, .28, smoothstep(.1, .7, soaked)), mix(.75, -.1, smoothstep(.45, .95, rich)), mostly);
  Mush mush;
  mush.glow = smoothstep(limit - .16, limit + .2, grain) * smoothstep(.02, .2, soaked);
  mush.heat = .34 + .5 * rich + .6 * (melt - .55) + .16 * smoothstep(-.1, .6, core) - .16 * (1. - mush.glow);
  mush.dark = smoothstep(.05, .5, soaked);
  return mush;
}

struct Melt {
  float heat;
  float glow;
};

void pour(inout Melt melt, float heat, float glow) {
  melt.heat = mix(melt.heat, max(melt.heat, heat), glow);
  melt.glow = max(melt.glow, glow);
}

Melt vesselAt(vec2 p, vec2 from, vec2 to, float radius, float pixel, float speed) {
  vec2 way = to - from;
  float long_ = length(way);
  way /= long_;
  vec2 q = p - from;
  float s = dot(q, way);
  float apart = dot(q, vec2(-way.y, way.x));
  if (abs(apart) > 6. || s < -.4 || s > long_ + .4) return Melt(0., 0.);
  float bend = sin(clamp(s / long_, 0., 1.) * 3.14159) * .55 + (texture(uNoise, vec3(s * .06, .3, .8)).g - .5) * .8;
  float aside = abs(apart - bend);
  float wide = max(radius * (.8 + .5 * texture(uNoise, vec3(s * .11, .7, .1)).g), pixel * 1.2);
  float ends = smoothstep(-.4, .6, s) * smoothstep(-.4, .6, long_ - s);
  float pulse = texture(uNoise, vec3(.3, (s - aside * .6 - uTime * speed) * .075, .5)).g;
  float body = (1. - smoothstep(wide - pixel, wide + pixel, aside)) * ends;
  float halo = exp(-max(aside - wide, 0.) * 1.6) * ends * .42;
  float drift = texture(uMelt, vec2((s - uTime * speed) * .21, (apart - bend) * .5)).r - .55;
  Melt melt;
  melt.heat = mix(.3, .62 + .42 * pulse + .7 * drift - .22 * smoothstep(.3, 1., aside / wide), body);
  melt.glow = max(body, halo * .5);
  return melt;
}

Melt conduitAt(vec2 p, float pixel, out float wall) {
  float depth = -p.y;
  float lean = pipeLean(depth);
  float aside = abs(p.x - pipeX(depth)) / sqrt(1. + lean * lean);
  wall = 0.;
  if (aside > 4. || depth > 14.6) return Melt(0., 0.);
  float opens = smoothstep(12.7, 14.4, depth);
  float gnarl = texture(uNoise, vec3(sign(p.x - pipeX(depth)) * .3 + .4, depth * .19, .3)).g + .4 * texture(uNoise, vec3(sign(p.x - pipeX(depth)) * .2 + .7, depth * .71, .8)).g - .7;
  float wide = max(pipeWide(depth) * (1. + .75 * gnarl * smoothstep(0., .5, depth)), pixel * 1.15) * (1. + 1.6 * opens * opens);
  float across = aside / wide;
  float soft = pixel * .7 + .5 * wide * opens;
  float joins = smoothstep(14.4, 13.3, depth);
  float in_ = (1. - smoothstep(wide - soft, wide + soft, aside)) * joins;
  float round_ = sqrt(max(1. - across * across, 0.));
  float way = ${f(1.45)} * (1. - exp(-depth / 2.5)) - depth - uRun;
  float side = (p.x - pipeX(depth)) / wide;
  float stream = texture(uMelt, vec2(way * .31, side * .11 + .2)).r;
  float fleck = texture(uMelt, vec2(way * .83, side * .27 + .6)).r;
  vec4 shred = texture(uNoise, vec3(side * .17, way * .42, .7));
  float torn = smoothstep(${f(toUnits(FRAGMENTATION_M) + 0.12)}, ${f(toUnits(FRAGMENTATION_M) - 0.12)}, depth) * smoothstep(.5, 1., uRising);
  float foamy = smoothstep(${f(toUnits(FIRST_BUBBLES_M))}, ${f(toUnits(FRAGMENTATION_M))}, depth) * smoothstep(.1, .5, uRising);
  float awake = smoothstep(0., .9, uRising);
  float heat = mix(.24, .98, sqrt(awake)) * (.74 + .26 * round_) + ((stream - .55) * .8 + (fleck - .55) * .45) * (.35 + .65 * awake);
  heat += foamy * .2 * smoothstep(.45, .7, shred.r);
  heat = mix(heat, .4 + 1. * smoothstep(.4, .7, shred.a * .6 + shred.g * .2 + fleck * .25), torn * .8);
  float halo = exp(-max(aside - wide, 0.) * 5.) * (.08 + .3 * awake) * smoothstep(14.6, 12., depth) * step(0., depth);
  wall = (1. - smoothstep(wide * 1.05, wide * 1.35 + pixel, aside)) * (1. - in_) * joins * (1. - opens);
  Melt melt;
  melt.heat = mix(.2 + .25 * awake, heat, in_);
  melt.glow = max(in_, halo);
  return melt;
}
`;

const [NORTH_X] = VENTS.north;

export const ROCK_FRAGMENT = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${SKY_GLSL}
${LAND_GLSL}
${RIM_GLSL}
${FIRE_GLSL}
${FIRELIGHT_GLSL}
${PHOTO_GLSL}
${ROCK_GLSL}
varying vec3 vAt;
varying vec3 vFace;
void main() {
  float top = soilAt(inBox(vAt.xz));
  float depth = top - vAt.y;
  float cover = clamp(depth / max(fwidth(depth), 1e-4) + .5, 0., 1.);
  if (cover < .1) discard;
  vec3 look = vAt - cameraPosition;
  float far = length(look);
  vec3 d = look / far;
  vec3 face = normalize(vFace);
  float pixel = max(length(fwidth(vAt)) * .7, 1e-4);
  vec3 p = vAt;
  p.y -= liftAt(vAt.xz) * smoothstep(-30., -1., vAt.y);
  vec4 broad = texture(uNoise, p * vec3(.021, .03, .021) + vec3(.3, .1, .6));
  float aside = abs(face.x) > .5 ? -p.z * sign(face.x) : p.x;
  Stone stone = stoneAt(p, aside, depth, pixel);
  float front = step(.5, face.z);
  float floor_ = pitAt(p.x) + (broad.a - .5) * .1;
  float over = p.y - floor_;
  float dug = front * smoothstep(.0, .1, landAt(vec2(p.x, 0.)) - floor_);
  float filled = dug * smoothstep(-.5 * pixel, .5 * pixel, over);
  float rim = dug * smoothstep(max(.09, 1.3 * pixel), .0, abs(over));
  if (filled > 0.) {
    Stone young = filling(p, aside, over, pixel);
    stone.tone = mix(stone.tone, young.tone, filled);
    stone.bump = mix(stone.bump, young.bump, filled);
  }
  stone.tone = mix(stone.tone, ${rgb(ROCK.layer)} * .9, rim * .55);
  vec3 slant = d / max(-dot(d, face), .35);
  Melt melt = Melt(0., 0.);
  vec3 upperCore = ${vec(...UPPER.core)} * mix(.84, 1.1, uFill);
  vec2 upper = bodyAt(p, ${vec(...UPPER.center)}, ${vec(...UPPER.soaked)}, upperCore, broad);
  vec2 lower = bodyAt(p, ${bodyOf(MAIN)}, broad);
  float full = lower.x > upper.x ? 1. : uFill;
  float baked = max(upper.x * mix(.88, 1., uFill), lower.x);
  if (baked > .01) {
    vec3 sunk = p + slant * ${f(SUNK)} * .5;
    vec4 torn = texture(uNoise, TURN * p * .055 + .3);
    float core = max(upper.y, lower.y) + (torn.g - .5) * .5;
    Mush mush = mushAt(vec2(aside, p.y), clamp(baked + (torn.a - .5) * .5 * baked, 0., 1.), core, pixel);
    Mush under = mushAt(vec2(aside, p.y) + (sunk.xy - p.xy) + 7.3, baked, core, pixel);
    float open_ = smoothstep(.1, .7, core + .5 * baked);
    melt.heat = max(mush.heat, mix(0., under.heat - .1, under.glow * open_)) * mix(.84, 1., full);
    melt.glow = max(mush.glow, under.glow * open_ * .8);
    stone.tone = mix(stone.tone, stone.tone * vec3(.62, .5, .46), mush.dark);
  }
  float welded = front * smoothstep(1.5, .5, abs(p.x)) * smoothstep(.55, .1, depth);
  stone.tone = mix(stone.tone, mix(vec3(.05, .028, .022), vec3(.16, .06, .035), smoothstep(.35, .65, texture(uNoise, vec3(p.x * .5, depth * 2.6, .2)).g)) * (.4 + 1.1 * stone.gloss * 2.4), welded * .8);
  float wall = 0.;
  float open_ = 0.;
  float onFace = front * smoothstep(1., .2, uCut);
  if (onFace > 0.) {
    Melt pipe = conduitAt(p.xy, pixel, wall);
    pour(melt, pipe.heat, pipe.glow * onFace);
    Melt feeder = vesselAt(p.xy, ${endsOf(FEEDER, INTO_THE_MUSH)}, .3, pixel, 1.1);
    pour(melt, feeder.heat, feeder.glow * onFace);
    Melt mantle = vesselAt(p.xy, ${vec(MANTLE_ARROW.from[0], MANTLE_ARROW.from[1] - 2)}, ${vec(MANTLE_ARROW.to[0], -43.5)}, .34, pixel, 1.1);
    pour(melt, mantle.heat, mantle.glow * onFace);
    vec2 fork = p.xy - vec2(${f(NORTH_X)} * (1. - smoothstep(0., 2.2, -p.y)), p.y);
    float branch = exp(-abs(fork.x) * 5.) * smoothstep(2.4, 1.8, -p.y) * smoothstep(0., .5, -p.y);
    pour(melt, .34, branch * .3 * uRising * onFace);
    float ragged = texture(uNoise, vec3(p.xy * 1.7, .4)).g - .5;
    float lining = smoothstep(.16, .0, depth + ragged * .22) * smoothstep(.72, .4, abs(p.x)) * uRising;
    pour(melt, .42 + .4 * lining, lining * onFace);
    open_ = pipe.glow * step(-.6, p.y);
  }
  vec3 tone = stone.tone;
  tone = mix(tone, tone * vec3(1.5, .8, .6), smoothstep(.05, .5, baked) * .6);
  tone *= 1. - .6 * wall;
  vec3 across = abs(face.x) > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
  vec3 n = normalize(face - across * stone.bump.x + vec3(0., stone.bump.y, 0.));
  vec3 lamp = normalize(vec3(-.55, .68, .5));
  float shiny = pow(max(dot(n, normalize(lamp - d)), 0.), 22.) * stone.gloss;
  vec3 light = vec3(1., .93, .86) * (max(dot(n, lamp), 0.) * 2.1 + .12) + shiny * .7;
  light += uSunTone * max(dot(n, uSun), 0.) * .5 + uSkyTone * (.35 + .35 * n.y);
  light += fireOn(vAt * ${UNIT_M}, n, .3) * 3.;
  float near = mix(.55, 1., uFill) * exp(-1.25 * max(length((p - ${vec(...UPPER.center)}) / ${vec(...UPPER.soaked)}) - .5, 0.));
  near += 1.5 * exp(-1.15 * max(length((p - ${vec(...MAIN.center)}) / ${vec(...MAIN.soaked)}) - .5, 0.));
  light += vec3(1., .3, .06) * near * 2.6 * (.55 + .8 * max(n.y * sign(${f(MAIN.center[1])} - p.y) * -1., 0.) + .3 * stone.bump.x);
  vec3 color = tone * light;
  color = mix(color, color * .25 + fireTone(melt.heat), clamp(melt.glow, 0., 1.));
  float line = (1. - smoothstep(.4, 1.3, depth / max(fwidth(depth), 1e-4))) * (1. - max(open_, .75 * smoothstep(.7, .5, abs(vAt.x)) * onFace * uRising));
  float soil = smoothstep(.16, .02, depth) * (1. - clamp(melt.glow, 0., 1.));
  color = mix(color, color * .55, soil * (1. - line));
  color = mix(color, ${rgb(ROCK.edge)} * .55, line * .8);
  color = mix(color, skyAt(d), smoothstep(-52., -60.5, vAt.y) * .55);
  gl_FragColor = vec4(color, cover);
}
`;
