import { f } from './glsl';

export const BAND = 0.62;

export const SHELL_VERTEX = /* glsl */ `
uniform float uReach;
uniform vec2 uView;
varying vec3 vPlace;
varying vec3 vOut;
varying float vAngle;
varying float vInward;
varying float vScale;
vec2 ringAt(float angle) {
  float reach = uReach * pow(2. / (1. + cos(angle)), .6);
  return vec2(-reach * cos(angle), reach * sin(angle));
}
vec2 outAt(float angle) {
  float grows = .6 * tan(angle * .5);
  return normalize(vec2(-cos(angle) - grows * sin(angle), sin(angle) - grows * cos(angle)));
}
void main() {
  float angle = position.x;
  vec2 ring = ringAt(angle);
  vec2 out_ = outAt(angle);
  float aside = max(length(cameraPosition.yz), 1e-3);
  float meets = (ring.y - out_.x * (cameraPosition.x - ring.x) / max(out_.y, 1e-4)) / aside;
  float rim = acos(clamp(meets, -1., 1.));
  float turn = atan(cameraPosition.z, cameraPosition.y) + position.z * rim * (1. - position.y);
  vec2 round_ = vec2(cos(turn), sin(turn));
  angle += position.y * 1.1 * exp(-angle * angle * 2.4);
  ring = ringAt(angle);
  out_ = outAt(angle);
  vPlace = vec3(ring.x, ring.y * round_);
  vOut = vec3(out_.x, out_.y * round_);
  vAngle = angle;
  vInward = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vPlace, 1.);
  vScale = projectionMatrix[1][1] * uView.y * .5 / gl_Position.w * max(ring.y, uReach) * .5 / max(uView.y / 600., 1.);
}
`;

export const SHELL_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform vec4 uLook;
varying vec3 vPlace;
varying vec3 vOut;
varying float vAngle;
varying float vInward;
varying float vScale;
void main() {
  float facing = abs(dot(normalize(vOut), normalize(cameraPosition - vPlace)));
  float inside = facing * facing * vScale;
  float edge = smoothstep(0., 1.4, inside);
  float line = exp(-inside / uLook.y);
  float glass = exp(-facing * uLook.w);
  float fades = exp(-pow(vAngle / uLook.z, 3.)) * smoothstep(${f(BAND)}, ${f(BAND * 0.4)}, vInward);
  float ripple = .8 + .2 * sin(vAngle * 23. + sin(vAngle * 61.) * 1.3);
  gl_FragColor = vec4(uTone * (uLook.x * line * ripple + .02 * glass) * fades * edge, 1.);
}
`;
