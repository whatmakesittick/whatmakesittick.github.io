import { FIELD, NIGHT_EARTH } from '../../../theme';
import { f, tone } from './glsl';

export const GLOBE_REACH = 1.5;

export const EARTH_VERTEX = /* glsl */ `
varying vec3 vPlace;
void main() {
  vec3 toEye = normalize(cameraPosition);
  vec3 right = normalize(cross(vec3(0., 1., 0.), toEye));
  vec3 up = cross(toEye, right);
  vPlace = (right * position.x + up * position.y) * ${f(GLOBE_REACH)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vPlace, 1.);
}
`;

export const EARTH_FRAGMENT = /* glsl */ `
uniform sampler2D uLand;
uniform mat3 uToEarth;
varying vec3 vPlace;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise(vec3 p) {
  vec3 cell = floor(p);
  vec3 in_ = p - cell;
  in_ *= in_ * (3. - 2. * in_);
  vec2 step_ = vec2(0., 1.);
  return mix(
    mix(mix(hash(cell), hash(cell + step_.yxx), in_.x), mix(hash(cell + step_.xyx), hash(cell + step_.yyx), in_.x), in_.y),
    mix(mix(hash(cell + step_.xxy), hash(cell + step_.yxy), in_.x), mix(hash(cell + step_.xyy), hash(cell + step_.yyy), in_.x), in_.y),
    in_.z);
}
float cloudAt(vec3 g) {
  vec3 warped = g * 2.6 + vec3(noise(g * 3.1), noise(g * 3.1 + 7.), noise(g * 3.1 + 13.)) * 1.3;
  return noise(warped) * .5 + noise(warped * 2.3) * .3 + noise(warped * 5.1) * .2;
}
void main() {
  vec3 ray = normalize(vPlace - cameraPosition);
  float middle = -dot(cameraPosition, ray);
  vec3 lowest = cameraPosition + ray * middle;
  float beside = length(lowest);
  float edge = fwidth(beside);
  float cover = 1. - smoothstep(1. - edge, 1. + edge * .5, beside);
  float day = smoothstep(-.25, .5, -lowest.x);
  vec3 air = ${tone(NIGHT_EARTH.airDay)} * exp(-max(beside - 1., 0.) / .045) * (.03 + .85 * day) * (1. - cover);
  vec3 light = vec3(0.);
  if (cover > 0.) {
    vec3 n = normalize(cameraPosition + ray * (middle - sqrt(max(1. - beside * beside, 0.))));
    vec3 g = uToEarth * n;
    vec2 at = vec2(atan(-g.z, g.x) * .15915494 + .5, asin(clamp(g.y, -1., 1.)) * .31830989 + .5);
    vec2 found = textureLod(uLand, at, 0.).rg;
    float land = smoothstep(.36, .6, found.r);
    float high = abs(g.y);
    float ice = smoothstep(.88, .95, high) + land * smoothstep(.76, .86, g.y);
    vec3 ground = mix(vec3(.10, .15, .045), vec3(.34, .24, .12), smoothstep(.55, .2, high) * .9);
    vec3 surface = mix(vec3(.012, .05, .14), ground, land);
    surface = mix(surface, vec3(.62, .7, .78), clamp(ice, 0., 1.));
    float cloud = smoothstep(.5, .72, cloudAt(g));
    surface = mix(surface, vec3(.8), cloud * .85);
    float up = -n.x;
    float sun = smoothstep(-.06, .22, up) * (.18 + .95 * max(up, 0.));
    vec3 warm = mix(vec3(1., .52, .26), vec3(1.), smoothstep(-.02, .35, up));
    float facing = max(dot(n, -ray), 0.);
    light = surface * sun * warm * 1.75;
    light += ${tone(NIGHT_EARTH.airDay)} * pow(1. - facing, 3.) * (.012 + .5 * smoothstep(-.15, .4, up));
    vec3 half_ = normalize(vec3(-1., 0., 0.) - ray);
    light += vec3(1., .9, .75) * pow(max(dot(n, half_), 0.), 40.) * .25 * (1. - land) * (1. - cloud) * step(0., up);
    float night = smoothstep(.05, -.12, up);
    light += night * (surface * vec3(.02, .032, .06) + ${tone(FIELD.night)} * .16);
    light += night * ${tone(NIGHT_EARTH.cityLight)} * found.g * found.g * 1.5 * (1. - cloud * .7);
  }
  gl_FragColor = vec4(light * cover + air, cover);
}
`;

export const STARS_VERTEX = /* glsl */ `
attribute vec2 aLook;
uniform vec2 uView;
varying vec3 vTone;
void main() {
  float bright = pow(10., -.26 * aLook.x);
  gl_PointSize = (2.4 + 1.8 * bright) * max(uView.y / 600., 1.);
  vec3 tint = mix(vec3(.62, .77, 1.), vec3(1., .95, .88), smoothstep(-.2, .5, aLook.y));
  vTone = mix(tint, vec3(1., .66, .4), smoothstep(.6, 1.7, aLook.y)) * (.3 + 2.6 * bright);
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
}
`;

export const STARS_FRAGMENT = /* glsl */ `
varying vec3 vTone;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vTone * exp(-r * r * 3.5) * smoothstep(1., .7, r), 1.);
}
`;
