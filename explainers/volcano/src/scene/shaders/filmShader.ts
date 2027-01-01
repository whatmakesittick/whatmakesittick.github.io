import { Color } from 'three';

const DIGITS = 6;
const CURVE = { a: 2.51, b: 0.03, c: 2.43, d: 0.59, e: 0.14 } as const;
const EXPOSURE = 0.8;

const text = (value: number): string => {
  const written = String(Number(value.toPrecision(DIGITS)));
  return /[.e]/.test(written) ? written : `${written}.`;
};

const BRIGHTEST = 0.86;

function lightBehind(tone: number): number {
  const { a, b, c, d, e } = CURVE;
  const shown = Math.min(tone, BRIGHTEST);
  const square = a - c * shown;
  const line = b - d * shown;
  return (Math.sqrt(line * line + 4 * square * e * shown) - line) / (2 * square) / EXPOSURE;
}

export function undeveloped(tone: string): Color {
  const { r, g, b } = new Color(tone);
  return new Color(lightBehind(r), lightBehind(g), lightBehind(b));
}

export const FILM_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

const SHAKE = { from: 0.5, full: 1.8, share: 0.0009 } as const;

export const DEVELOP_VERTEX = /* glsl */ `
uniform sampler2D uWide;
uniform float uClock;
varying vec2 vAt;
varying vec2 vStill;
varying float vDazzle;
void main() {
  float light = 0.;
  for (int tap = 0; tap < 16; tap++)
    light += dot(textureLod(uWide, vec2(float(tap % 4) + .5, float(tap / 4) + .5) * .25, 0.).rgb, vec3(.5, .4, .1));
  light /= 16.;
  vDazzle = 1. / (1. + .3 * max(light - .7, 0.));
  float shake = ${text(SHAKE.share)} * smoothstep(${text(SHAKE.from)}, ${text(SHAKE.full)}, light);
  vec2 turn = vec2(sin(uClock * 31.) + sin(uClock * 47.3 + 1.), sin(uClock * 37. + 2.) + sin(uClock * 53.7));
  vStill = position.xy * .5 + .5;
  vAt = position.xy * (.5 - 2. * shake) + .5 + turn * shake;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

export const SHRINK_FRAGMENT = /* glsl */ `
uniform sampler2D uImage;
uniform vec2 uTexel;
uniform float uFirst;
varying vec2 vAt;
vec3 at(float x, float y) { return min(texture2D(uImage, vAt + vec2(x, y) * uTexel).rgb, vec3(60.)); }
float calm(vec3 tone) { return 1. / (1. + uFirst * max(tone.r, max(tone.g, tone.b))); }
void main() {
  vec3 corner = at(-2., 2.);
  vec3 middle = at(0., 0.);
  vec3 a = corner;
  vec3 b = at(0., 2.);
  vec3 c = at(2., 2.);
  vec3 d = at(-2., 0.);
  vec3 f = at(2., 0.);
  vec3 g = at(-2., -2.);
  vec3 h = at(0., -2.);
  vec3 i = at(2., -2.);
  vec3 inner = (at(-1., 1.) + at(1., 1.) + at(-1., -1.) + at(1., -1.)) * .25;
  vec3 parts[5];
  parts[0] = inner;
  parts[1] = (a + b + d + middle) * .25;
  parts[2] = (b + c + middle + f) * .25;
  parts[3] = (d + middle + g + h) * .25;
  parts[4] = (middle + f + h + i) * .25;
  vec3 sum = vec3(0.);
  float whole = 0.;
  for (int part = 0; part < 5; part++) {
    float weight = calm(parts[part]) * (part == 0 ? .5 : .125);
    sum += parts[part] * weight;
    whole += weight;
  }
  gl_FragColor = vec4(sum / whole, 1.);
}
`;

export const SPREAD_FRAGMENT = /* glsl */ `
uniform sampler2D uImage;
uniform vec2 uTexel;
uniform float uShare;
varying vec2 vAt;
vec3 at(float x, float y) { return texture2D(uImage, vAt + vec2(x, y) * uTexel).rgb; }
void main() {
  vec3 tone = at(0., 0.) * 4.;
  tone += (at(-1., 0.) + at(1., 0.) + at(0., -1.) + at(0., 1.)) * 2.;
  tone += at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.);
  gl_FragColor = vec4(tone / 16., uShare);
}
`;

export const DEVELOP_FRAGMENT = /* glsl */ `
uniform sampler2D uImage;
uniform sampler2D uGlow;
uniform float uHalo;
uniform float uWhole;
uniform float uFrame;
uniform vec2 uView;
uniform float uClock;
varying vec2 vAt;
varying vec2 vStill;
varying float vDazzle;
float hotAt(vec2 at) {
  vec3 glow = texture2D(uGlow, at).rgb / uWhole;
  return smoothstep(.12, .9, glow.r - 1.4 * glow.b);
}
vec2 shimmer() {
  float hot = .5 * hotAt(vAt) + .5 * hotAt(vAt - vec2(0., .07));
  if (hot <= 0.) return vec2(0.);
  vec2 at = vStill * vec2(uView.x / uView.y, 1.) * 62.;
  float rise = uClock * 6.;
  float bend = sin(at.x * .9 + uClock * 1.7) + sin(at.y * .37 - rise * .4);
  vec2 wave = vec2(sin(at.y - rise + bend * 1.3) + .6 * sin(at.y * 2.3 + at.x * .8 - rise * 1.7), .6 * sin(at.x * 1.3 + bend * 1.7 - rise * .5));
  return wave * hot * .0009 * vec2(uView.y / uView.x, 1.);
}
float speck(vec2 at) { return fract(52.9829189 * fract(dot(at, vec2(.06711056, .00583715)))); }
void main() {
  vec3 light = mix(max(texture2D(uImage, vAt + shimmer()).rgb, 0.), texture2D(uGlow, vAt).rgb / uWhole, uHalo);
  vec2 off = (vStill - .5) * vec2(min(uView.x / uView.y, 1.), min(uView.y / uView.x, 1.));
  light *= (1. - .55 * dot(off, off)) * vDazzle * ${text(EXPOSURE)};
  vec3 tone = light * (${text(CURVE.a)} * light + ${text(CURVE.b)}) / (light * (${text(CURVE.c)} * light + ${text(CURVE.d)}) + ${text(CURVE.e)});
  tone = sRGBTransferOETF(vec4(clamp(tone, 0., 1.), 1.)).rgb;
  float grain = speck(gl_FragCoord.xy + 5.588238 * uFrame) + speck(gl_FragCoord.yx + 2.3 + 5.588238 * uFrame) - 1.;
  tone += grain * (1. / 255. + .012 * tone * (1. - tone));
  gl_FragColor = vec4(tone, 1.);
}
`;
