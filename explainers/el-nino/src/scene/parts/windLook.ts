import { TOWERS } from '../constants';
import { NOISE_GLSL, OCEAN_GLSL, SCREEN_GLSL } from './fields';

const CLOUD_BASE_Y = '.55';
const LAND_FROM_X = '12.35';

export const RIBBON_VERTEX = /* glsl */ `
${OCEAN_GLSL}
${SCREEN_GLSL}
uniform vec3 uTrade;
uniform vec3 uWesterly;
uniform vec4 uPlan;
uniform float uSpot;
uniform float uShadow;
attribute vec4 aRibbon;
attribute vec2 aLane;
attribute float aLife;
varying vec2 vUv;
varying vec4 vColour;
varying vec4 vStream;

float seenPastTowers(vec3 from) {
  vec3 toEye = cameraPosition - from;
  float seen = 1.;
  for (int i = 0; i < ${TOWERS}; i++) {
    vec4 tower = uStorms[i];
    float share = clamp(dot(tower.xy - from.xz, toEye.xz) / dot(toEye.xz, toEye.xz), 0., 1.);
    float beside = length(from.xz + toEye.xz * share - tower.xy);
    float covered = smoothstep(tower.z * 1.05, tower.z * .7, beside);
    covered *= smoothstep(${CLOUD_BASE_Y}, ${CLOUD_BASE_Y} + .35, from.y + toEye.y * share);
    seen = min(seen, 1. - covered * tower.w);
  }
  return seen;
}

void main() {
  bool burst = uPlan.w > 0.;
  float wind = airAt(aRibbon.x).g;
  float size = burst ? max(wind, uPlan.w) : abs(wind);
  float way = burst || wind > 0. ? 1. : -1.;
  float strength = clamp(size / 6.2, 0., 1.);
  strength = max(strength, uSpot * .6);
  float along = position.x + .5;
  float reach = min(mix(1.15, 3.5, strength), aLane.x);
  vec3 at = aRibbon.xyz;
  at.x += position.x * reach * way;
  float level = levelAt(waterAt(at.x), min(at.z, 0.));
  float sway = at.x * 1.25 * way - uTime * 1.5 + aRibbon.w * 40.;
  at.y += level + .055 * sin(sway);
  at.z += .11 * sin(sway * .63 + aRibbon.w * 17.);
  float hidden = burst || uShadow > .5 ? 1. : mix(seenPastTowers(at), 1., uSpot);
  vec4 world = modelMatrix * vec4(at, 1.);
  vec3 toward = normalize(cameraPosition - world.xyz);
  float wide = max(uPlan.x * mix(.72, 1.12, strength), pixelAt(world.xyz) * (burst ? 5. : 3.8)) * (1. + .3 * uSpot);
  wide = min(wide, reach * .16);
  if (uShadow > .5) {
    world.xyz = (modelMatrix * vec4(at.x + .16, level + .03, at.z + .05, 1.)).xyz;
    world.z += position.y * 2. * wide * 1.25;
  } else {
    world.xyz += normalize(cross(vec3(way, 0., 0.), toward)) * position.y * 2. * wide;
  }
  float crowd = max(mix(.4, 1., clamp(size / 6., 0., 1.)), uSpot * .62);
  float shown = burst ? 1. : smoothstep(crowd + .06, crowd - .06, aLane.y) * smoothstep(.22, .55, size);
  shown *= smoothstep(0., .2, aLife) * smoothstep(1., .76, aLife);
  shown *= mix(mix(.72, 1., strength), 1., uSpot) * uPlan.y * uPlan.z * uFade * hidden;
  shown *= smoothstep(${LAND_FROM_X}, ${LAND_FROM_X} - .5, abs(at.x));
  vUv = vec2(along, position.y * 2.);
  vColour = vec4(way < 0. ? uTrade : uWesterly, shown);
  vStream = vec4(reach, 1. - min(wide * 2.6 / reach, .4), aRibbon.w, strength);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const RIBBON_FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
${NOISE_GLSL}
uniform vec3 uHot;
uniform float uSpot;
uniform float uShadow;
uniform float uGale;
varying vec2 vUv;
varying vec4 vColour;
varying vec4 vStream;

float dartAt(vec2 at, float from, float soft) {
  float head = (1. - at.x) / (1. - from);
  float barb = from - (1. - from) * .12 * smoothstep(.3, .9, abs(at.y));
  float body = .02 + .4 * pow(clamp(at.x / from, 0., 1.), .7);
  float wide = at.x < barb ? body : pow(max(head, 0.), .8) * .78;
  return 1. - smoothstep(wide - soft, wide + soft, abs(at.y));
}
float threadAt(vec2 at, float lies, float start, float end) {
  float thin = 1. - smoothstep(.05, .17, abs(at.y - lies));
  return thin * smoothstep(start, end - .12, at.x) * smoothstep(end, end - .08, at.x);
}

void main() {
  float from = vStream.y;
  float pixel = fwidth(vUv.y);
  float tail = smoothstep(0., .8, vUv.x);
  if (uShadow > .5) {
    float shade = dartAt(vUv, from, .34) * tail * vColour.a * .2;
    if (shade < .004) discard;
    gl_FragColor = vec4(vec3(.02, .03, .06) * uTone, shade);
    return;
  }
  float core = dartAt(vUv, from, max(pixel, .16));
  float glow = dartAt(vUv * vec2(1., .6), from, .5);
  float run = vUv.x * vStream.x - uTime * mix(.9, 3.4, vStream.w);
  float flows = noise2(vec2(run * 1.3, vUv.y * 2.4 + vStream.z * 50.));
  float headed = smoothstep(from - .35, from + .1, vUv.x);
  float gusts = mix(mix(.5, 1.1, smoothstep(.2, .72, flows)), 1.1, headed);
  float beside = threadAt(vUv, .72, .1 + .2 * vStream.z, .66 + .2 * vStream.z);
  beside = max(beside, threadAt(vUv, -.76, .3 - .2 * vStream.z, .84 - .2 * vStream.z));
  beside *= .62 * smoothstep(.5, .2, pixel);
  float lit = max(core * gusts * tail, beside);
  float alpha = clamp(max(lit, glow * tail * mix(.42, .6, uGale)) * vColour.a, 0., 1.);
  if (alpha < .004) discard;
  vec3 rim = vColour.rgb * mix(vec3(.12, .17, .3), vec3(.62, .4, .2), uGale);
  vec3 bright = mix(vColour.rgb, uHot, clamp(headed * .8 + (flows - .5) * mix(.5, .9, uGale), 0., 1.));
  vec3 colour = mix(rim, bright * mix(1., 1.25, max(headed * .6, max(uSpot, uGale) * .5)), smoothstep(.08, .6, max(core, beside)));
  gl_FragColor = vec4(dimmed(colour), alpha);
  #include <colorspace_fragment>
}
`;
