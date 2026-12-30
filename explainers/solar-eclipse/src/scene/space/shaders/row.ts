import { DITHER, FINISH, f } from './glsl';

export const ARRIVING = 3;

export const ROW_VERTEX = /* glsl */ `
uniform vec3 uStep;
uniform float uCounted;
varying vec2 vAt;
varying float vPower;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vBack;
void main() {
  vec3 centre = uStep * position.z;
  vec3 toEye = cameraPosition - centre;
  float away = length(toEye);
  vBack = toEye / away;
  vRight = normalize(cross(vec3(0., 1., 0.), vBack));
  vUp = cross(vBack, vRight);
  float arrived = clamp((uCounted - position.z + 1.) / ${f(ARRIVING)}, 0., 1.);
  vPower = arrived * arrived * (3. - 2. * arrived);
  vAt = position.xy * 1.15;
  float silhouette = 1. / sqrt(max(1. - 1. / (away * away), .05));
  vec3 place = centre + (vRight * vAt.x + vUp * vAt.y) * silhouette;
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.);
}
`;

export const ROW_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uPower;
uniform float uDots;
varying vec2 vAt;
varying float vPower;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vBack;
${DITHER}
void main() {
  float r = length(vAt);
  float pixel = fwidth(r);
  vec3 out_ = normalize(vRight * vAt.x + vUp * vAt.y + vBack * sqrt(max(1. - r * r, 0.)));
  float lit = smoothstep(-.1, .9, out_.z);
  float half_ = .3 + .2 * uDots;
  float line = smoothstep(half_ + .5, half_ - .5, abs(r - 1.) / pixel);
  float light = line * (.2 + .24 * lit);
  gl_FragColor = vec4(uTone * light * vPower * uPower, 1.);
  ${FINISH}
}
`;
