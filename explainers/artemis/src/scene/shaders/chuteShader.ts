import { ROCKET } from '../../theme';
import { AROUND_GLSL } from './around';
import { OUTPUT_GLSL, f, toneOf } from './glsl';

export const LYING = { shrunk: 0.72, nearer: 0.84, last: 0.2 } as const;

const HANG_GLSL = /* glsl */ `
const float SHRUNK = ${f(LYING.shrunk)};
const float NEARER = ${f(LYING.nearer)};
attribute vec4 aHang;
attribute vec4 aFall;
uniform vec2 uOpen;
uniform float uSlack;
uniform float uTime;
uniform float uSeaY;
vec3 hungAt(vec3 local) {
  float down = smoothstep(aFall.z, aFall.z + .62, uSlack);
  float rest = mix(.22, .3, aFall.z * ${f(1 / LYING.last)});
  float sunk = down * down;
  local *= mix(vec3(1.), vec3(SHRUNK, mix(NEARER, 1., aFall.z * ${f(1 / LYING.last)}), SHRUNK), sunk);
  float turn = mix(aHang.x, aFall.x, down);
  float sway = sin(uTime * .7 + aHang.x * 3.) * .012;
  float tilt = mix(aHang.y + sway, aFall.y, sunk);
  float c = cos(tilt);
  float s = sin(tilt);
  vec3 p = vec3(local.x, local.y * c - local.z * s, local.y * s + local.z * c);
  float ct = cos(turn);
  float st = sin(turn);
  p = vec3(p.x * ct + p.z * st, p.y, -p.x * st + p.z * ct);
  float over = p.y - uSeaY;
  float lying = sunk * smoothstep(8., 40., length(p.xz));
  float folds = (sin(p.x * .9 + aHang.x) * sin(p.z * .7) + .6 * sin(p.x * .31 + p.z * .43)) * .55;
  p.y = mix(p.y, uSeaY + max(over, 0.) * rest + .3 + folds * (1. - rest), lying);
  p.xz += vec2(sin(p.z * .4), cos(p.x * .37)) * lying * 1.3 * (1. - rest);
  return p;
}
float openOf() { return aFall.w < .5 ? uOpen.x : uOpen.y; }
vec3 canopyAt(float turn, float rise, float open_) {
  float angle = rise * 1.5707963;
  float gore = abs(sin(turn * 12.));
  float wide = mix(.13, 1., open_) * pow(cos(angle), .82) * (1. + (.035 * gore - .02) * (1. - rise));
  float tall = mix(.95, .66, open_) * sin(angle) + .02 * gore * (1. - rise);
  return vec3(cos(turn) * wide * aHang.w, aHang.z + tall * aHang.w, sin(turn) * wide * aHang.w);
}
`;

export const CANOPY_VERTEX = /* glsl */ `
${HANG_GLSL}
varying vec3 vWorld;
varying vec3 vOut;
varying vec2 vAt;
varying float vSeed;
void main() {
  float open_ = openOf();
  float turn = position.x;
  float rise = position.y;
  vec3 at = canopyAt(turn, rise, open_);
  vec3 aside = canopyAt(turn + .02, rise, open_);
  vec3 up = canopyAt(turn, min(rise + .02, 1.), open_);
  vec3 down = canopyAt(turn, max(rise - .02, 0.), open_);
  vec3 here = hungAt(at);
  vec3 across = hungAt(aside) - here;
  vec3 along = hungAt(up) - hungAt(down);
  vOut = normalize(cross(along, across) + 1e-6);
  vec4 world = modelMatrix * vec4(here, 1.);
  vWorld = world.xyz;
  vAt = position.xy;
  vSeed = aHang.x;
  gl_Position = open_ < .002 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * world;
}
`;

export const CANOPY_FRAGMENT = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uUp;
uniform vec3 uSunTone;
uniform highp sampler3D uNoise;
varying vec3 vWorld;
varying vec3 vOut;
varying vec2 vAt;
varying float vSeed;
const vec3 ORANGE = ${toneOf(ROCKET.chute)};
const vec3 WHITE = ${toneOf(ROCKET.chuteWhite)};
${AROUND_GLSL}
float pick(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 toEye = normalize(cameraPosition - vWorld);
  vec3 n = normalize(vOut);
  if (dot(n, toEye) < 0.) n = -n;
  float gores = vAt.x * 3.8197186 + .25;
  float gore = floor(gores);
  float rows = vAt.y * 9.;
  float row = floor(rows);
  float chance = pick(vec2(gore + floor(vSeed * 7.), row));
  float isWhite = step(.5, fract(gore * .5 + .01));
  if (chance > .93 && row < 6.) isWhite = 1. - isWhite;
  vec3 cloth = mix(ORANGE * .86, WHITE * .92, isWhite);
  float pane = step(.955, pick(vec2(gore * 3.1 + vSeed, row + 9.))) * step(1., row) * step(row, 5.);
  vec2 inside = abs(vec2(fract(gores), fract(rows)) - .5);
  float seam = max(smoothstep(.47, .5, inside.x), smoothstep(.45, .5, inside.y) * .7);
  cloth *= 1. - .22 * seam;
  cloth *= .9 + .2 * texture(uNoise, vWorld * .06).r;
  float sunny = dot(n, uSun);
  float through = max(-sunny, 0.) * .62;
  vec3 light = uSunTone * .3183 * (max(sunny, 0.) + cloth * through * 1.5) + aroundAt(n, .9) * .85 + aroundAt(-n, .9) * cloth * .35;
  float crown = smoothstep(.965, .975, vAt.y);
  if (crown > .5) discard;
  vec3 colour = cloth * light;
  gl_FragColor = vec4(colour, 1.);
  ${OUTPUT_GLSL}
  float cover = mix(1., .25, pane);
  gl_FragColor = vec4(gl_FragColor.rgb * cover, cover);
}
`;

export const CORD_VERTEX = /* glsl */ `
${HANG_GLSL}
varying float vBright;
void main() {
  float open_ = openOf();
  vec3 end = canopyAt(position.x, 0., open_);
  vec3 split = vec3(0., aHang.z * .2, 0.);
  vec3 at = position.y < .5 ? mix(vec3(0.), split, position.y * 2.) : mix(split, end, position.y * 2. - 1.);
  vBright = position.y;
  vec4 world = modelMatrix * vec4(hungAt(at), 1.);
  gl_Position = open_ < .002 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * world;
}
`;

export const CORD_FRAGMENT = /* glsl */ `
uniform vec3 uSunTone;
uniform vec3 uSkyLow;
varying float vBright;
void main() {
  vec3 colour = vec3(.8, .74, .66) * (uSunTone * .16 + uSkyLow * .5);
  float cover = vBright < .5 ? .8 : .38;
  gl_FragColor = vec4(colour, 1.);
  ${OUTPUT_GLSL}
  gl_FragColor = vec4(gl_FragColor.rgb * cover, cover);
}
`;
