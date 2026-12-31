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
  SCALE_GLSL,
  SEEN_GLSL,
  SKY_GLSL,
  UNIT_M,
  f,
  rgb,
  shown,
  vec,
} from './glsl';

const SUNK = 1.7;
const INTO_THE_MUSH = 2.6;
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

Stone stoneAt(vec3 p, float depth, float pixel) {
  vec4 roll = texture(uNoise, p * vec3(.0062, .004, .0062) + vec3(.3, .1, .6));
  vec4 lump = texture(uNoise, p * vec3(.07, .1, .07) + vec3(.1, .6, .9));
  vec4 grit = texture(uNoise, p * vec3(.4, .52, .4));
  float level = p.y + p.x * .03 + (roll.g - .5) * 8. + (lump.g - .5) * .7;
  float massive = smoothstep(13., 27., depth + (roll.r - .4) * 14. + (lump.g - .5) * 5.);
  float small = smoothstep(.35, .1, pixel);
  vec4 flows = vec4(.5);
  vec4 thin = vec4(.5);
  float edge = 1.;
  float faint = 0.;
  vec3 layered = vec3(0.);
  if (massive < 1.) {
    vec4 pack = texture(uNoise, vec3(p.x * .009, level * .11, p.z * .009 + .2));
    flows = texture(uNoise, vec3(p.x * .021 + pack.g * .2, level * .34, p.z * .021 + .5));
    thin = texture(uNoise, vec3(p.x * .055 + flows.g * .15, level * .95, p.z * .055 + .8));
    edge = flows.g - .5;
    faint = smoothstep(.42, .66, pack.a + (lump.a - .5) * .5);
    float seam = smoothstep(.045, .008, abs(edge)) * faint;
    float hair = smoothstep(.05, .01, abs(thin.g - .52)) * smoothstep(.45, .65, lump.r + .2) * small;
    float bright = (pack.g - .5) * .9 + (flows.a - .5) * .55 + (thin.g - .5) * .5 * small;
    layered = ${rgb(ROCK.face)} * (1. + 1.5 * bright);
    layered = mix(layered, ${rgb(ROCK.layer)}, smoothstep(.52, .72, pack.g + (thin.a - .5) * .3) * .7);
    layered = mix(layered, mix(${rgb(ROCK.face)}, ${rgb(ROCK.warm)}, .3), smoothstep(.0, .03, edge) * smoothstep(.1, .03, edge) * smoothstep(.42, .6, pack.b * .4 + lump.g * .6) * .75);
    layered *= (1. - .42 * seam) * (1. - .2 * hair);
  }
  vec4 blocks = vec4(.5);
  vec4 grains = vec4(.5);
  float cracks = 0.;
  vec3 deep = vec3(0.);
  if (massive > 0.) {
    vec3 q = TURN * p;
    vec4 coarse = texture(uNoise, q * .013 + vec3(.4, .3, .1));
    blocks = texture(uNoise, q * .041 + (coarse.gar - .5) * .1 + vec3(.8, .2, .4));
    grains = texture(uNoise, q * .31);
    float kind = smoothstep(.47, .53, coarse.g * .7 + blocks.g * .3);
    float joint = texture(uNoise, q * vec3(.019, .031, .019) + (blocks.gar - .5) * .05 + vec3(.1, .7, .2)).b;
    cracks = smoothstep(.02 + pixel * .06, .0, joint) * smoothstep(.45, .7, coarse.r + blocks.a * .35);
    deep = mix(${rgb(ROCK.faceDeep)} * 1.15, ${rgb(ROCK.face)} * .92, kind * .3 + .4 * smoothstep(.2, .8, blocks.a));
    deep = mix(deep, ${rgb('#3b2f2a')}, smoothstep(.45, .75, blocks.r) * .5);
    deep *= (.66 + .24 * coarse.r + .5 * mix(.5, grains.g * .4 + grains.a * .6, small)) * (1. - .3 * cracks);
  }
  vec3 tone = mix(layered, deep, massive);
  float bend = (roll.a - .5) * 3. + (lump.g - .5) * .5;
  float dike = max(dikeAt(p, depth, bend, pixel, 8.7, .4), .75 * dikeAt(p, depth, bend + 31., pixel, 5.3, .22));
  tone = mix(tone, ${rgb(ROCK.faceDeep)} * .75, dike * .7);
  tone *= .62 + .5 * grit.a + .26 * lump.a;
  float closer = smoothstep(.05, .012, pixel);
  if (closer > 0.) {
    vec4 pores = texture(uNoise, TURN * p * vec3(2.1, 2.1, 2.1) + lump.gar * .1);
    vec4 dust = texture(uNoise, TURN * p.zxy * 5.7 + pores.gar * .1);
    tone *= mix(1., (.6 + .4 * pores.a + .45 * dust.a) * (1. - .5 * smoothstep(.62, .78, pores.r) * smoothstep(.4, .7, lump.a)), closer);
    grit.ga = mix(grit.ga, grit.ga * .5 + vec2(pores.a, dust.a) * .3 + .1, closer);
  }
  Stone stone;
  stone.tone = tone;
  float ledge = (smoothstep(-.09, .0, edge) - smoothstep(.0, .09, edge)) * sign(edge) * faint;
  stone.bump = vec2((grit.a - .5) * .9 + (lump.a - .5) * .7 - cracks * massive * .3, mix(ledge * .5 + (thin.g - .5) * .9 * small + (flows.a - .5) * .5, (blocks.g - .5) * 1.1 + (grains.g - .5) * .8 * small - cracks * .3, massive) + (grit.g - .5) * .7);
  stone.gloss = .2 + .4 * lump.g;
  return stone;
}

Stone filling(vec3 p, float over, float pixel) {
  vec4 lump = texture(uNoise, p * vec3(.09, .16, .09) + vec3(.5, .1, .3));
  float level = p.y + (lump.g - .5) * .16;
  vec4 beds = texture(uNoise, vec3(p.x * .012, level * .42, .4));
  vec4 thin = texture(uNoise, vec3(p.x * .04, level * 1.5, .7));
  vec4 grit = texture(uNoise, vec3(p.x * .6, level * 1.3, .8));
  float seam = smoothstep(.05, .012, abs(beds.g - .5));
  Stone stone;
  stone.tone = mix(${rgb(ROCK.crust)}, ${rgb(ROCK.crustOld)}, .12 + .3 * smoothstep(.3, .7, beds.g) + .16 * (thin.g - .3)) * (.6 + .65 * grit.a) * (1. - .45 * seam);
  float rubble = smoothstep(.5, .0, over + (lump.a - .5) * .5);
  stone.tone = mix(stone.tone, ${rgb(ROCK.crustOld)} * (.35 + .7 * grit.g), rubble * .55);
  stone.bump = vec2((grit.a - .5) * .8, (thin.g - .5) * .7 - seam * .3);
  stone.gloss = .5;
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

Mush mushAt(vec3 p, float hot, float pixel) {
  vec4 bend = texture(uNoise, p * .11 + vec3(.1, .7, .3));
  vec4 wide = texture(uNoise, p * .052 + (bend.gar - .5) * .1 + vec3(.2, .5, .1));
  vec4 cells = texture(uNoise, p * .125 + (bend.gar - .5) * .12 + vec3(.6, .2, .9));
  vec4 grains = texture(uNoise, p * .37 + vec3(.3, .9, .2));
  float reach = smoothstep(.05, .5, hot);
  float crack = smoothstep(.04 + .07 * reach + pixel * .05, .01, wide.b + (bend.a - .5) * .06) * smoothstep(.6 - .45 * reach, .74 - .4 * reach, bend.g + .15) * smoothstep(.02, .2, hot);
  float melt = smoothstep(.3, 1.02, hot + (bend.a - .5) * .16);
  float gap = .02 + .5 * melt * melt * melt;
  float soft = .05 + pixel * .3;
  float between = smoothstep(gap + soft, gap - soft * .3, cells.b + (grains.a - .5) * .12) * smoothstep(.0, .3, melt);
  float fine = smoothstep(.55 * gap + soft, .55 * gap - soft, grains.b) * smoothstep(.25, .7, melt);
  Mush mush;
  mush.glow = max(max(crack * .9, between), fine * .75);
  mush.heat = mix(.3 + .3 * hot, .16 + .66 * hot * hot + .22 * (bend.g - .5), max(between, fine));
  mush.dark = smoothstep(.0, .35, melt) * (1. - mush.glow);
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
  float beat = fract((s - aside * 1.3 - uTime * speed) / 4.6);
  float pulse = smoothstep(.3, .85, beat) * smoothstep(1., .9, beat);
  float body = (1. - smoothstep(wide - pixel, wide + pixel, aside)) * ends;
  float halo = exp(-max(aside - wide, 0.) * 1.6) * ends * .42;
  float drift = texture(uNoise, vec3(aside * .23, s * .31 - uTime * speed * .31, .6)).g - .5;
  Melt melt;
  melt.heat = mix(.36, .6 + .38 * pulse + .5 * drift, body);
  melt.glow = max(body * (.86 + .14 * pulse), halo * (.8 + .4 * pulse));
  return melt;
}

Melt conduitAt(vec2 p, float pixel, out float wall) {
  float depth = -p.y;
  float lean = pipeLean(depth);
  float aside = abs(p.x - pipeX(depth)) / sqrt(1. + lean * lean);
  wall = 0.;
  if (aside > 4. || depth > 14.6) return Melt(0., 0.);
  float opens = smoothstep(12.7, 14.4, depth);
  float wide = max(pipeWide(depth), pixel * 1.15) * (1. + 1.6 * opens * opens);
  float across = aside / wide;
  float soft = pixel * .7 + .5 * wide * opens;
  float joins = smoothstep(14.4, 13.3, depth);
  float in_ = (1. - smoothstep(wide - soft, wide + soft, aside)) * joins;
  float round_ = sqrt(max(1. - across * across, 0.));
  float way = ${f(1.45)} * (1. - exp(-depth / 2.5)) - depth - uRun;
  float side = (p.x - pipeX(depth)) / wide;
  vec4 stream = texture(uNoise, vec3(side * .06, way * .16, .4));
  vec4 fleck = texture(uNoise, vec3(side * .21, way * .55, .7));
  float torn = smoothstep(${f(toUnits(FRAGMENTATION_M) + 0.12)}, ${f(toUnits(FRAGMENTATION_M) - 0.12)}, depth) * smoothstep(.5, 1., uRising);
  float foamy = smoothstep(${f(toUnits(FIRST_BUBBLES_M))}, ${f(toUnits(FRAGMENTATION_M))}, depth) * smoothstep(.1, .5, uRising);
  float awake = smoothstep(0., .9, uRising);
  float heat = mix(.24, .98, sqrt(awake)) * (.8 + .2 * round_) + (stream.g - .5) * .5 * awake + (fleck.a - .5) * .25 * awake;
  heat += foamy * .18 * smoothstep(.45, .7, fleck.r);
  heat = mix(heat, .35 + 1.25 * smoothstep(.42, .72, fleck.a * .6 + stream.g * .4), torn * .75);
  float halo = exp(-max(aside - wide, 0.) * 2.6) * (.12 + .4 * awake) * smoothstep(14.6, 12., depth) * step(0., depth);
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
${SEEN_GLSL}
${FIRE_GLSL}
${FIRELIGHT_GLSL}
${ROCK_GLSL}
varying vec3 vAt;
varying vec3 vFace;
void main() {
  float top = landAt(inBox(vAt.xz));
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
  Stone stone = stoneAt(p, depth, pixel);
  float front = step(.5, face.z);
  float floor_ = pitAt(p.x) + (broad.a - .5) * .1;
  float over = p.y - floor_;
  float dug = front * smoothstep(.0, .1, landAt(vec2(p.x, 0.)) - floor_);
  float filled = dug * smoothstep(-.5 * pixel, .5 * pixel, over);
  float rim = dug * smoothstep(max(.09, 1.3 * pixel), .0, abs(over));
  if (filled > 0.) {
    Stone young = filling(p, over, pixel);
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
    Mush mush = mushAt(p, baked, pixel);
    melt = Melt(mush.heat * mix(.8, 1., full), mush.glow);
    stone.tone = mix(stone.tone, ${rgb(ROCK.crust)} * (.8 + .8 * broad.a), mush.dark * .8);
    float mouth = max(upper.y, lower.y);
    vec3 sunk = p + slant * ${f(SUNK)};
    vec4 bend = texture(uNoise, sunk * vec3(.021, .03, .021) + vec3(.3, .1, .6));
    float pool = max(bodyAt(sunk, ${vec(...UPPER.center)}, ${vec(...UPPER.soaked)}, upperCore, bend).y, bodyAt(sunk, ${bodyOf(MAIN)}, bend).y);
    vec4 drift = texture(uNoise, sunk * vec3(.05, .07, .05) + vec3(0., -uTime * .004, uTime * .003));
    vec4 swirl = texture(uNoise, sunk * vec3(.09, .14, .09) + (drift.gar - .5) * .22 + vec3(uTime * .003, 0., 0.));
    vec4 torn = texture(uNoise, TURN * p * .07 + .3);
    float ragged = (torn.g - .5) * .5 + (torn.a - .5) * .28;
    float open_ = smoothstep(-.02, .04, mouth + ragged);
    float liquid = smoothstep(-.03, .06, pool + ragged * .8);
    float roof = max(bodyAt(p + vec3(0., 1.1, 0.), ${vec(...UPPER.center)}, ${vec(...UPPER.soaked)}, upperCore, broad).y, bodyAt(p + vec3(0., 1.1, 0.), ${bodyOf(MAIN)}, broad).y) + ragged;
    float shade = smoothstep(.12, -.2, roof);
    float streams = smoothstep(.3, .7, swirl.g * .65 + drift.g * .35);
    float heat = mix(.66, .86, full) + .3 * streams + .16 * smoothstep(0., .6, pool) - .42 * shade;
    float inner = mix(.5 + .34 * smoothstep(-.4, .0, pool + ragged * .8) + .16 * (swirl.a - .5) - .3 * shade, heat, liquid);
    pour(melt, inner, open_);
    melt.heat = mix(melt.heat, inner, open_);
    float closer = smoothstep(.05, .015, pixel);
    if (closer > 0.) {
      vec4 clots = texture(uNoise, p * .83 + (drift.gar - .5) * .3);
      vec4 grains = texture(uNoise, TURN * p * 2.3 + (clots.gar - .5) * .2);
      melt.heat += closer * ((clots.g - .5) * .34 + (grains.a - .5) * .26);
      melt.heat -= closer * .3 * smoothstep(.13, .05, grains.b) * smoothstep(.45, .6, clots.r);
    }
  }
  float wall = 0.;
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
  }
  vec3 tone = stone.tone;
  tone = mix(tone, ${rgb(ROCK.warm)} * (.5 + stone.gloss), smoothstep(.1, .7, baked) * .4);
  tone *= 1. - .6 * wall;
  vec3 across = abs(face.x) > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
  vec3 n = normalize(face + across * stone.bump.x * .7 + vec3(0., stone.bump.y * .8, 0.));
  vec3 lamp = normalize(vec3(-.45, .62, .75));
  float shiny = pow(max(dot(n, normalize(lamp - d)), 0.), 22.) * stone.gloss;
  vec3 light = vec3(1., .93, .86) * (max(dot(n, lamp), 0.) * 1.3 + .14) + shiny * 1.6;
  light += uSunTone * max(dot(n, uSun), 0.) * .5 + uSkyTone * (.35 + .35 * n.y);
  light += fireOn(vAt * ${UNIT_M}, n, .3) * 3.;
  float near = mix(.55, 1., uFill) * exp(-1.25 * max(length((p - ${vec(...UPPER.center)}) / ${vec(...UPPER.soaked)}) - .5, 0.));
  near += 1.5 * exp(-1.15 * max(length((p - ${vec(...MAIN.center)}) / ${vec(...MAIN.soaked)}) - .5, 0.));
  light += vec3(1., .33, .09) * near * 2.4 * (.55 + .8 * max(n.y * sign(${f(MAIN.center[1])} - p.y) * -1., 0.) + .3 * stone.bump.x);
  vec3 color = seen(tone * light);
  color = mix(color, fireTone(melt.heat * 1.06), clamp(melt.glow, 0., 1.));
  color += vec3(.07, .012, .003) * baked * baked * (1. - melt.glow);
  float line = 1. - smoothstep(.6, 1.6, depth / max(fwidth(depth), 1e-4));
  float soil = smoothstep(.16, .02, depth);
  color = mix(color, color * .55, soil * (1. - line));
  color = mix(color, ${shown(ROCK.edge)}, line * .75);
  color = mix(color, skyAt(d), smoothstep(-52., -60.5, vAt.y) * .55);
  gl_FragColor = vec4(color, cover);
}
`;
