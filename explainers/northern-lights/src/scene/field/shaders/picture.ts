import { FIELD } from '../../../theme';
import { NOSE_RE, SHOCK_RE } from '../../../model';
import { COVER_VERTEX, GRAIN, f, tone } from './glsl';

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
  light += ${tone(FIELD.shock)} * path * .00062 * exp(-pow(max(middle + uNose, 0.) / 17., 1.5));
  light += ${tone(FIELD.edge)} * max(shield.y - shield.x, 0.) * .00012 * exp(-max(middle, 0.) / 26.);

  float at = 0.;
  float x = 15.;
  float thick = 1.5;
  for (int round_ = 0; round_ < 3; round_ += 1) {
    thick = mix(2.5, mix(1.5, .55, uStretch), smoothstep(5., 15., x));
    vec2 from = vec2((uEye.y - sheetAt(x)) / thick, uEye.z / 9.);
    vec2 way = vec2(ray.y / thick, ray.z / 9.);
    at = -dot(from, way) / dot(way, way);
    x = uEye.x + ray.x * at;
  }
  vec3 here = uEye + ray * at;
  float sheet = puff(ray, vec3(x, sheetAt(x), 0.), vec3(1e3, thick, 9.)) * .6 + puff(ray, vec3(x, sheetAt(x), 0.), vec3(1e3, thick * .4, 5.)) * 1.3;
  float thread = puff(ray, vec3(x, sheetAt(x), 0.), vec3(1e3, .1, 1.1));
  float grain = .55 + .9 * noise(vec2(here.x * .35 + here.z * .2, here.y * 2.2 + here.z * .5)) * noise(vec2(here.x * .12, here.z * .3 + 7.));
  float down = smoothstep(4., 13., x) * exp(-max(x - 10., 0.) / 22.);
  float cleared = 1. - uCut * exp(-pow((x - uKnot.x) / 5., 2.)) * .55;
  light += ${tone('#ff8560')} * sheet * grain * down * cleared * .012;
  light += mix(${tone(FIELD.jet)}, ${tone(FIELD.snap)}, .35) * thread * uStretch * uStretch * (1. - uCut) * smoothstep(8., 17., x) * smoothstep(33., 21., x) * .42;

  float ring = puff(ray, vec3(0., 0., 0.), vec3(4.2, 2.2, 4.2));
  light += ${tone(FIELD.closed)} * ring * .0022;

  for (int pole = 0; pole < 2; pole += 1) {
    vec3 at_ = uGlow[pole].xyz;
    light += ${tone('#5cf0a0')} * uGlow[pole].w * (puff(ray, at_, vec3(.22)) * 1.2 + puff(ray, at_, vec3(.75)) * .16);
  }
  vec3 knot = vec3(uKnot.x, uKnot.y, 0.);
light += uKnot.z * (${tone(FIELD.snap)} * puff(ray, knot, vec3(.5, .34, 3.)) * .9
    + mix(${tone(FIELD.snap)}, ${tone(FIELD.jet)}, .6) * puff(ray, knot, vec3(2., 1.1, 3.)) * .1
    + ${tone(FIELD.jet)} * puff(ray, knot, vec3(5., 3.4, 5.)) * .018);
  if (uJet.z > 0.) {
    float front = puff(ray, vec3(uJet.x + .5, sheetAt(uJet.x), 0.), vec3(.75, 1.25, 3.6));
    float middle_ = (uJet.x + uKnot.x) * .5;
    float half_ = max((uKnot.x - uJet.x) * .5, .4);
    float body = puff(ray, vec3(middle_, sheetAt(middle_), 0.), vec3(half_ * 1.05, .62, 3.4));
    light += ${tone(FIELD.jet)} * uJet.z * (front * .1 + body * .075 * (.5 + noise(vec2(here.x * .9 - uTravel * 2., here.y * 3.))));
  }
  if (uBubble.z > 0.) {
    vec3 heart = vec3(uBubble.x, sheetAt(uBubble.x), 0.);
    float body = puff(ray, heart, vec3(uBubble.w, uBubble.y, 6.));
    float core = puff(ray, heart, vec3(uBubble.w * .4, uBubble.y * .4, 5.));
    light += ${tone(FIELD.jet)} * uBubble.z * (body * .02 * (.6 + .8 * noise(vec2(here.x * .6, here.y * 1.6))) + core * .03);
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
  vec3 light = ${tone(FIELD.room)} * (.55 + .5 * smoothstep(-.6, .5, sunward));
  light += vec3(1., .82, .58) * (.05 * pow(max(sunward, 0.), 3.) + .4 * pow(max(sunward, 0.), 70.) + 30. * smoothstep(.99994, .99997, sunward));
  light += texture2D(uSharp, vAt).rgb + texture2D(uSoft, vAt).rgb;
  vec2 aside = vAt - .5;
  light *= 1. - .5 * dot(aside, aside);
  vec3 seen = 1. - exp(-light * 1.6);
  gl_FragColor = vec4(seen, 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grainAt(gl_FragCoord.xy) - .5) / 255.;
}
`;
