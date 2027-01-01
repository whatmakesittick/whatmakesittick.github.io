import { AIR_GLSL, f } from './glsl';

export const PASS_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

export const RELIEF_FRAGMENT = /* glsl */ `
uniform sampler2D uOld;
uniform sampler2D uNew;
uniform float uShare;
uniform vec2 uCell;
varying vec2 vAt;
float raw(vec2 at) { return mix(texture(uOld, at).r, texture(uNew, at).r, uShare); }
void main() {
  vec2 t = 1. / vec2(textureSize(uNew, 0));
  float a = raw(vAt + vec2(-t.x, -t.y));
  float b = raw(vAt + vec2(0., -t.y));
  float c = raw(vAt + vec2(t.x, -t.y));
  float d = raw(vAt + vec2(-t.x, 0.));
  float e = raw(vAt + vec2(t.x, 0.));
  float g = raw(vAt + vec2(-t.x, t.y));
  float h = raw(vAt + vec2(0., t.y));
  float i = raw(vAt + vec2(t.x, t.y));
  float here = raw(vAt);
  vec2 slope = vec2(c + 2. * e + i - a - 2. * d - g, g + 2. * h + i - a - 2. * b - c) / (8. * uCell);
  float round_ = 0.;
  for (int side = 0; side < 8; side++) {
    float turn = float(side) * .7853982;
    round_ += raw(vAt + vec2(cos(turn), sin(turn)) * t * (side % 2 == 0 ? 5. : 9.));
  }
  gl_FragColor = vec4(here, slope, here - round_ / 8.);
}
`;

const SUN_REACH = 46;
const NEAREST = 0.14;

export const SHADE_FRAGMENT = /* glsl */ `
${AIR_GLSL}
uniform sampler2D uRelief;
uniform vec4 uBox;
varying vec2 vAt;
float landAt(vec2 p) { return texture(uRelief, (p - uBox.xy) * uBox.zw).r; }
void main() {
  vec2 p = uBox.xy + vAt / uBox.zw;
  float ground = landAt(p) + .015;
  float sunny = step(0., uSun.y);
  float grow = pow(${f(SUN_REACH / NEAREST)}, 1. / float(STEPS));
  float far = ${f(NEAREST)};
  for (int i = 0; i < STEPS; i++) {
    float over = ground + uSun.y * far - landAt(p + uSun.xz * far);
    sunny = min(sunny, .5 + over / far * 26.);
    far *= grow;
  }
  vec3 fire = (uFires[0].xyz + uFires[1].xyz) * .005;
  vec2 to = fire.xz - p;
  float lit = 1.;
  for (int i = 1; i < STEPS; i++) {
    float share = float(i) / float(STEPS);
    share *= share;
    float over = mix(ground, fire.y * 1.3, share) - landAt(p + to * share);
    lit = min(lit, .5 + over / (length(to) * share + .1) * 9.);
  }
  gl_FragColor = vec4(clamp(sunny, 0., 1.), clamp(lit, 0., 1.), 0., 1.);
}
`;
