import { CABIN } from '../../model/scale';
import { FIRE } from '../../theme';
import { OUTPUT_GLSL, f, toneOf } from './glsl';

const HEIGHT = CABIN.span[1] - CABIN.span[0];
const SHIELD = { sphere: 5.6, dip: 0.62 } as const;

export const HEAT = { ahead: 1.6, behind: 74, wide: 7 } as const;

export const HEAT_VERTEX = /* glsl */ `
varying vec3 vLocal;
varying vec3 vEye;
void main() {
  vLocal = position;
  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

export const HEAT_FRAGMENT = /* glsl */ `
uniform highp sampler3D uNoise;
uniform float uHeat;
uniform float uTime;
uniform vec3 uNoseWay;
uniform vec3 uAcross;
varying vec3 vLocal;
varying vec3 vEye;
const vec3 HOT = ${toneOf(FIRE.entryHot)};
const vec3 MIDDLE = ${toneOf(FIRE.entryMiddle)};
const vec3 EDGE = ${toneOf(FIRE.entryEdge)};

vec2 slabHits(vec3 o, vec3 d, vec3 low, vec3 high) {
  vec3 a = (low - o) / d;
  vec3 b = (high - o) / d;
  vec3 near = min(a, b);
  vec3 far = max(a, b);
  return vec2(max(max(near.x, near.y), near.z), min(min(far.x, far.y), far.z));
}

float bodyAt(vec3 p, vec3 nose) {
  float s = dot(p, nose);
  float r = length(p - nose * s);
  float dish = length(p - nose * ${f(SHIELD.sphere - SHIELD.dip)}) - ${f(SHIELD.sphere)};
  float side = (r - mix(2.5, 1.1, clamp(s / ${f(HEIGHT)}, 0., 1.))) * .92;
  return max(max(dish, side), s - ${f(HEIGHT)});
}

void main() {
  vec3 d = normalize(vLocal - vEye);
  vec2 hits = slabHits(vEye, d, vec3(-${f(HEAT.behind)}, -${f(HEAT.wide)}, -${f(HEAT.wide)}), vec3(${f(HEAT.ahead)}, ${f(HEAT.wide)}, ${f(HEAT.wide)}));
  float from = max(hits.x, 0.);
  if (hits.y <= from) discard;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float stride = (hits.y - from) / float(HEAT_STEPS);
  vec3 light = vec3(0.);
  float t = from + jitter * stride;
  for (int i = 0; i < HEAT_STEPS; i++) {
    vec3 p = vEye + d * t;
    float gap = bodyAt(p, uNoseWay);
    if (gap < .0 ) break;
    float a = -p.x;
    float r = length(p.yz);
    float run = uTime * 60.;
    vec4 flow = texture(uNoise, vec3(p.yz * .085, (a - run) * .016));
    vec4 fine = texture(uNoise, vec3(p.yz * .36, (a - run) * .031) + flow.rgb * .1);
    vec4 thread = texture(uNoise, vec3(p.yz * .92, (a - run) * .052) + fine.rgb * .08);
    float streak = clamp(.46 + (flow.r - .5) * 1.5 + (fine.r - .5) * 1.7 + (thread.r - .5) * 1.5, 0., 1.7);
    float front = smoothstep(.75, -.45, a);
    float cap = exp(-gap * gap / .13) * front + .34 * exp(-gap / .5) * front;
    float wake = max(a - 1.5, 0.);
    float skin = 2.75 + .10 * wake + (flow.g - .5) * (.5 + wake * .12);
    vec2 radial = p.yz / max(r, .01);
    float limb = smoothstep(.1, .95, abs(dot(radial, uAcross.yz)));
    float shell = exp(-pow((r - skin) / (.30 + wake * .055), 2.)) * smoothstep(-.5, 1.1, a) * exp(-wake / 11.) * mix(1., limb, smoothstep(6., 2., a));
    float neckWide = .75 + wake * .028 + 1.5 * exp(-wake / 3.);
    float neck = exp(-pow(r / neckWide, 2.) * 1.6) * smoothstep(3., 8., a) * exp(-wake / 34.);
    float veil = exp(-pow(r / (3.1 + wake * .09), 2.)) * smoothstep(0., 5., a) * exp(-wake / 18.);
    vec3 glow = HOT * cap * 2.2 * (.75 + .4 * streak);
    glow += mix(MIDDLE * 1.5, EDGE * vec3(1., .8, .55), smoothstep(1., 15., wake + (r - skin) * 4.)) * shell * .62 * streak * streak;
    glow += mix(HOT, MIDDLE, smoothstep(2., 22., wake)) * neck * .5 * (.2 + streak * streak);
    glow += mix(MIDDLE, EDGE, .5) * veil * .035 * streak;
    light += glow * stride;
    t += stride;
  }
  float low = 1. - uHeat;
  vec3 dull = vec3(1., 1. - .55 * low, 1. - .75 * low);
  gl_FragColor = vec4(light * dull * uHeat * .5, 1.);
  ${OUTPUT_GLSL}
}
`;

export const SPARK_VERTEX = /* glsl */ `
attribute vec4 aSpark;
uniform float uTime;
uniform float uHeat;
varying vec2 vAt;
varying float vBright;
void main() {
  float reach = 90.;
  float along = fract(aSpark.x + uTime * (.5 + .5 * aSpark.w)) * reach;
  float turn = aSpark.y * 6.2831853;
  float wide = 1.2 + 1.6 * aSpark.z + along * (.02 + .09 * aSpark.w * aSpark.z);
  vec3 centre = vec3(1. - along, cos(turn) * wide, sin(turn) * wide);
  vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
  vec3 aside = normalize(cross(vec3(1., 0., 0.), eye - centre));
  float span = .5 + 2.6 * aSpark.w + along * .03;
  vec3 place = centre + vec3(position.x * span, 0., 0.) + aside * position.y * (.035 + .05 * aSpark.z);
  vAt = position.xy * 2.;
  vBright = uHeat * exp(-along / 40.) * smoothstep(0., 3., along) * (.4 + aSpark.z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.);
}
`;

export const SPARK_FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying float vBright;
const vec3 HOT = ${toneOf(FIRE.entryHot)};
const vec3 MIDDLE = ${toneOf(FIRE.entryMiddle)};
void main() {
  float body = (1. - vAt.y * vAt.y) * smoothstep(-1., .8, vAt.x) * smoothstep(1., .85, vAt.x);
  gl_FragColor = vec4(mix(MIDDLE, HOT, body) * body * vBright * 2.4, 1.);
  ${OUTPUT_GLSL}
}
`;
