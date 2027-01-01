import { FIELD } from '../../../theme';
import { NOSE_RE, SHOCK_RE } from '../../../model';
import { COVER_VERTEX, GRAIN, PLASMA_TONE, f, tone } from './glsl';

export { COVER_VERTEX };

export const SHRINK_FRAGMENT = /* glsl */ `
uniform sampler2D uFrom;
uniform vec2 uStep;
varying vec2 vAt;
void main() {
  vec3 sum = texture2D(uFrom, vAt + uStep * vec2(-1., -1.)).rgb
    + texture2D(uFrom, vAt + uStep * vec2(1., -1.)).rgb
    + texture2D(uFrom, vAt + uStep * vec2(-1., 1.)).rgb
    + texture2D(uFrom, vAt + uStep * vec2(1., 1.)).rgb;
  gl_FragColor = vec4(min(sum * .25, 24.), 1.);
}
`;

export const GROW_FRAGMENT = /* glsl */ `
uniform sampler2D uFrom;
uniform sampler2D uOwn;
uniform vec2 uStep;
uniform float uKeep;
uniform float uGain;
varying vec2 vAt;
void main() {
  vec3 near = texture2D(uFrom, vAt + uStep * vec2(-1., 0.)).rgb
    + texture2D(uFrom, vAt + uStep * vec2(1., 0.)).rgb
    + texture2D(uFrom, vAt + uStep * vec2(0., -1.)).rgb
    + texture2D(uFrom, vAt + uStep * vec2(0., 1.)).rgb;
  vec3 far = texture2D(uFrom, vAt + uStep * vec2(-.7, -.7)).rgb
    + texture2D(uFrom, vAt + uStep * vec2(.7, -.7)).rgb
    + texture2D(uFrom, vAt + uStep * vec2(-.7, .7)).rgb
    + texture2D(uFrom, vAt + uStep * vec2(.7, .7)).rgb;
  gl_FragColor = vec4((texture2D(uOwn, vAt).rgb + (near + far) * .125 * uKeep) * uGain, 1.);
}
`;

const RAY = /* glsl */ `
uniform mat4 uBack;
uniform vec3 uEye;
varying vec2 vAt;
vec3 rayAt(vec2 at) {
  vec4 far = uBack * vec4(at * 2. - 1., 1., 1.);
  return normalize(far.xyz / far.w - uEye);
}
`;

export const PLASMA_FRAGMENT = /* glsl */ `
${RAY}
uniform float uNose;
uniform float uTravel;
uniform float uStretch;
uniform vec4 uKnot;
uniform vec4 uJet;
uniform vec4 uBubble;
uniform float uCut;
uniform vec4 uGlow[2];
float puff(vec3 ray, vec3 middle, vec3 size) {
  vec3 from = (uEye - middle) / size;
  vec3 way = ray / size;
  float a = dot(way, way);
  float b = dot(from, way);
  return 1.7725 / sqrt(a) * exp(b * b / a - dot(from, from));
}
${PLASMA_TONE}
float sheetAt(float x) { return -2.781 * tanh(abs(x) / 9.); }
vec2 through(float reach, vec3 ray) {
  float open = 2.3 * reach;
  float a = ray.y * ray.y + ray.z * ray.z;
  float b = uEye.y * ray.y + uEye.z * ray.z - open * .5 * ray.x;
  float c = uEye.y * uEye.y + uEye.z * uEye.z - open * (uEye.x + reach);
  float root = b * b - a * c;
  return root <= 0. ? vec2(0.) : vec2(-b - sqrt(root), -b + sqrt(root)) / max(a, 1e-5);
}
float noise(vec2 at) {
  vec2 cell = floor(at);
  vec2 in_ = at - cell;
  in_ *= in_ * (3. - 2. * in_);
  vec4 corner = fract(sin(vec4(0., 1., 57., 58.) + cell.x + cell.y * 57.) * 43758.5453);
  return mix(mix(corner.x, corner.y, in_.x), mix(corner.z, corner.w, in_.x), in_.y);
}
void main() {
  vec3 ray = rayAt(vAt);
  vec3 light = vec3(0.);
  vec2 shock = through(uNose * ${f(SHOCK_RE / NOSE_RE)}, ray);
  vec2 shield = through(uNose, ray);
  float path = max(shock.y - shock.x, 0.) - max(shield.y - shield.x, 0.);
  float middle = (uEye + ray * (shock.x + shock.y) * .5).x;
  light += vec3(.55, .2, .11) * path * .00042 * exp(-pow(max(middle + uNose, 0.) / 14., 1.5));

  float at = 0.;
  float x = 15.;
  float thick = 1.5;
  for (int round_ = 0; round_ < 3; round_ += 1) {
    thick = mix(2.4, mix(1.4, .55, uStretch), smoothstep(5., 15., x));
    vec2 from = vec2((uEye.y - sheetAt(x)) / thick, uEye.z / 9.);
    vec2 way = vec2(ray.y / thick, ray.z / 9.);
    at = -dot(from, way) / dot(way, way);
    x = uEye.x + ray.x * at;
  }
  vec3 here = uEye + ray * at;
  vec3 heart = vec3(x, sheetAt(x), 0.);
  float cloud = puff(ray, heart, vec3(1e3, thick, 8.)) * .7 + puff(ray, heart, vec3(1e3, thick * .38, 5.)) * 1.5;
  float thread = puff(ray, heart, vec3(1e3, .09, 1.1));
  float grain = .5 + noise(vec2(here.x * .35 + here.z * .2, here.y * 2.2 + here.z * .5)) * noise(vec2(here.x * .12, here.z * .3 + 7.)) + .35 * noise(vec2(here.x * .8 + uTravel, here.y * 5.));
  float down = smoothstep(4., 12., x) * exp(-max(x - 10., 0.) / 20.);
  float cleared = 1. - uCut * exp(-pow((x - uKnot.x) / 5., 2.)) * .55;
  float heat = cloud * grain * down * cleared * .021;
  heat += thread * uStretch * uStretch * (1. - uCut) * smoothstep(9., 18., x) * smoothstep(36., 21., x) * .62;

  vec3 knot = vec3(uKnot.x, uKnot.y, 0.);
  heat += uKnot.z * (puff(ray, knot, vec3(.5, .34, 3.)) * 1.1 + puff(ray, knot, vec3(2., .9, 3.)) * .12 + puff(ray, knot, vec3(5., 3., 5.)) * .016);
  if (uJet.z > 0.) {
    float front = puff(ray, vec3(uJet.x + .5, sheetAt(uJet.x), 0.), vec3(.8, 1.2, 3.4));
    float middle_ = (uJet.x + uKnot.x) * .5;
    float half_ = max((uKnot.x - uJet.x) * .5, .4);
    float body = puff(ray, vec3(middle_, sheetAt(middle_), 0.), vec3(half_ * 1.05, .6, 3.4));
    heat += uJet.z * (front * .12 + body * .1 * (.5 + noise(vec2(here.x * .9 - uTravel * 2., here.y * 3.))));
  }
  if (uBubble.z > 0.) {
    vec3 core_ = vec3(uBubble.x, sheetAt(uBubble.x), 0.);
    float body = puff(ray, core_, vec3(uBubble.w, uBubble.y, 6.));
    float core = puff(ray, core_, vec3(uBubble.w * .4, uBubble.y * .4, 5.));
    heat += uBubble.z * (body * .032 * (.6 + .8 * noise(vec2(here.x * .6, here.y * 1.6))) + core * .06);
  }
  light += plasmaTone(heat);

  light += ${tone(FIELD.closed)} * puff(ray, vec3(0.), vec3(3.6, 2., 3.6)) * .0016;
  for (int pole = 0; pole < 2; pole += 1) {
    vec3 spot = uGlow[pole].xyz;
    light += ${tone('#5cf0a0')} * uGlow[pole].w * (puff(ray, spot, vec3(.22)) * 1.2 + puff(ray, spot, vec3(.75)) * .16);
  }
  gl_FragColor = vec4(light, 1.);
}
`;

export const FINAL_FRAGMENT = /* glsl */ `
${RAY}
uniform sampler2D uSharp;
uniform sampler2D uSoft;
${GRAIN}
void main() {
  vec3 ray = rayAt(vAt);
  float sunward = -ray.x;
  vec3 light = mix(vec3(.00035, .0008, .0032), vec3(.0011, .0026, .0085), smoothstep(-.7, .55, sunward));
  float near = max(sunward, 0.);
  light += vec3(1., .86, .66) * (.035 * pow(near, 4.) + .4 * pow(near, 70.) + 30. * smoothstep(.99994, .99997, sunward));
  light += texture2D(uSharp, vAt).rgb + texture2D(uSoft, vAt).rgb;
  vec2 aside = vAt - .5;
  light *= 1. - .5 * dot(aside, aside);
  vec3 seen = 1. - exp(-light * 1.6);
  gl_FragColor = vec4(seen, 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grainAt(gl_FragCoord.xy) - .5) / 255.;
}
`;
