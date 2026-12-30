import { BOOSTER, ENGINE } from '../../model/scale';
import { FIRE } from '../../theme';
import { AROUND_GLSL } from './around';
import { OUTPUT_GLSL, f, toneOf } from './glsl';

export const PLUME_VERTEX = /* glsl */ `
uniform float uLength;
uniform float uTopWide;
uniform float uWide;
varying vec3 vLocal;
varying vec3 vEye;
void main() {
  float share = -position.y;
  float wide = mix(uTopWide, uWide, share);
  vLocal = vec3(position.x * wide, position.y * uLength, position.z * wide * .92);
  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vLocal, 1.);
}
`;

export const PLUME_FRAGMENT = /* glsl */ `
uniform highp sampler3D uNoise;
uniform float uLength;
uniform float uTopWide;
uniform float uWide;
uniform float uBoosters;
uniform vec4 uEngines;
uniform float uSpread;
uniform float uTime;
uniform float uSmoky;
uniform float uInside;
uniform float uAfar;
uniform vec3 uSunTone;
uniform vec3 uSun;
uniform vec3 uUp;
varying vec3 vLocal;
varying vec3 vEye;
${AROUND_GLSL}
const vec3 HOT = ${toneOf(FIRE.core)};
const vec3 MIDDLE = ${toneOf(FIRE.middle)};
const vec3 EDGE = mix(${toneOf(FIRE.edge)}, ${toneOf(FIRE.middle)}, .42);
const vec3 HYDROGEN = ${toneOf(FIRE.hydrogen)};
const vec3 DIAMOND = ${toneOf(FIRE.diamond)};
const float SIDE = ${f(BOOSTER.offset)};
const float ENGINE_AT = ${f(ENGINE.spacing)};

vec2 coneHits(vec3 o, vec3 d) {
  float slope = (uWide - uTopWide) / uLength;
  float w = uTopWide - slope * o.y;
  float k = -slope * d.y;
  float a = dot(d.xz, d.xz) - k * k;
  float b = dot(o.xz, d.xz) - w * k;
  float c = dot(o.xz, o.xz) - w * w;
  float gap = b * b - a * c;
  float topAt = (0. - o.y) / d.y;
  float endAt = (-uLength - o.y) / d.y;
  vec2 slab = vec2(min(topAt, endAt), max(topAt, endAt));
  if (gap < 0.) return a > 0. ? vec2(1., -1.) : slab;
  float q = sqrt(gap);
  if (a > 0.) return vec2(max((-b - q) / a, slab.x), min((-b + q) / a, slab.y));
  vec2 gone = vec2(-b + q, -b - q) / a;
  return slab.x < gone.x ? vec2(slab.x, min(gone.x, slab.y)) : vec2(max(gone.y, slab.x), slab.y);
}

void main() {
  if (gl_FrontFacing == (uInside > .5)) discard;
  vec3 d = normalize(vLocal - vEye);
  vec2 hits = coneHits(vEye, d);
  float from = max(hits.x, 0.);
  float to = hits.y;
  if (to <= from) discard;
  float stride = (to - from) / float(PLUME_STEPS);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec3 light = vec3(0.);
  float clear = 1.;
  float open_ = uSpread - 1.;
  for (int i = 0; i < PLUME_STEPS; i++) {
    vec3 p = vEye + d * (from + (float(i) + jitter) * stride);
    float s = -p.y;
    float share = s / uLength;
    float run = uTime * 95.;
    if (uBoosters > .003) {
      float wide = 1.55 + s * (.052 + .05 * open_) + open_ * .9 * (1. - exp(-s * .12));
      vec2 a = p.xz - vec2(-SIDE - s * .012 * open_, 0.);
      vec2 b = p.xz - vec2(SIDE + s * .012 * open_, 0.);
      vec2 near = dot(a, a) < dot(b, b) ? a : b;
      float side = dot(a, a) < dot(b, b) ? 0. : .5;
      vec3 q = vec3(near / wide * .33 + side, (s + run) * .021);
      vec4 rough = texture(uNoise, q);
      vec4 curl = texture(uNoise, vec3(p.xz * .043 + side, (s + run * .8) * .041) + rough.rgb * .1);
      float turbulence = (rough.r - .5) * 1.1 + (curl.r - .5) * .9;
      float dist = length(near) / wide;
      float torn = dist + turbulence * (.24 + .85 * smoothstep(0., .5, share));
      float body = smoothstep(1.15, .35, torn);
      float hot = smoothstep(.75, .0, torn) ;
      float cool = exp(-s / mix(34., 13., clamp(open_ * .3, 0., 1.)));
      float thin = 1. / (1. + open_ * 1.1 + open_ * open_ * .5);
      vec3 flame = mix(EDGE, MIDDLE, smoothstep(.15, .65, hot * (.4 + cool)));
      flame = mix(flame, HOT * 1.25, smoothstep(.3, .95, hot * (.35 + cool * 1.15)));
      float ends = smoothstep(1., .62, share);
      float burn = ends * body * (cool * 1.5 + .22 * exp(-s / 70.)) * (.55 + 1.3 * hot) * uBoosters * thin;
      float soot = ends * body * smoothstep(12., 60., s) * uSmoky * .16 * uBoosters;
      float lit = .45 + .55 * clamp(.5 + turbulence - .6 * dot(near / wide, uSun.xz), 0., 1.);
      vec3 smoke = vec3(.86, .82, .78) * (uSunTone * .3183 * lit * 1.1 + aroundAt(uUp, 1.) * vec3(.5, .42, .36)) + EDGE * exp(-s / 30.) * 1.6;
      float dense = burn * .34 + soot;
      float take = 1. - exp(-dense * stride);
      vec3 shine = (flame * burn * 3.1 * .34 + smoke * soot) / max(dense, 1e-4);
      light += clear * shine * take;
      clear *= 1. - take;
    }
    float engines = 0.;
    vec3 blue = vec3(0.);
    for (int e = 0; e < 4; e++) {
      float fire = uEngines[e];
      if (fire < .003) continue;
      vec2 at = vec2(e < 2 ? -1. : 1., e == 0 || e == 3 ? 1. : -1.) * ENGINE_AT;
      vec2 off = p.xz - at * (1. + s * .004 * open_);
      float wide = 1.02 + s * .018 + open_ * (.22 + s * .06);
      float dist = length(off) / wide;
      float body = exp(-dist * dist * 2.2);
      float rim = exp(-pow((dist - .85) / .22, 2.));
      float cell = s / 5.2 - .42;
      float knot = pow(.5 + .5 * cos(6.2831853 * cell), 10.) * exp(-dist * dist * 9.) * exp(-s / 15.) * step(.05, s) * smoothstep(2., .4, open_) / (1. + open_ * 1.8);
      float along = exp(-s / (15. + 5. * open_)) / (1. + mix(open_ * .75, min(open_, 1.) * .4, uAfar));
      blue += (mix(HYDROGEN, vec3(.62, .66, 1.), .45) * (body * .13 + rim * .04) * along + DIAMOND * knot * .5 + HOT * mix(exp(-s * .45) * .2, exp(-s * 1.1) * .5, uAfar) * body) * fire;
    }
    float brim = length(p.xz) / mix(uTopWide, uWide, share);
    light += clear * smoothstep(1., .6, brim) * blue * stride * mix(.2, mix(.075, .16, uAfar), clamp(open_ * .4, 0., 1.)) * smoothstep(1., .55, share);
  }
  gl_FragColor = vec4(light, 1.);
  ${OUTPUT_GLSL}
  gl_FragColor.a = 1. - clear;
}
`;
