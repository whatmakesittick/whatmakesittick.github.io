import { TILT_TOP } from '../../../model';
import { DITHER, FINISH, f } from './glsl';

export const LINE_VERTEX = /* glsl */ `
attribute float aAlong;
attribute float aSide;
uniform vec2 uPath;
uniform vec2 uView;
uniform float uDots;
uniform float uWide;
varying float vAlong;
varying float vSide;
varying float vNear;
varying float vHeight;
vec3 placeAt(float along) {
#ifdef STRAIGHT
  return vec3(0., 0., mix(uPath.x, uPath.y, along));
#else
  float turn = along * 6.2831853;
  return vec3(uPath.x * sin(turn), ${f(TILT_TOP)} * sin(turn + uPath.y), uPath.x * cos(turn));
#endif
}
void main() {
  mat4 toClip = projectionMatrix * viewMatrix;
  vec3 place = placeAt(aAlong);
  vec4 here = toClip * vec4(place, 1.);
  vec4 next = toClip * vec4(placeAt(aAlong + .002), 1.);
  vec2 run = (next.xy / next.w - here.xy / here.w) * uView;
  vec2 along = normalize(run + 1e-6);
  float reach = uWide * 4. + 1.;
  here.xy += vec2(-along.y, along.x) * aSide * reach * uDots / uView * 2. * here.w;
  vAlong = aAlong;
  vSide = aSide * reach;
  vHeight = place.y;
  vNear = dot(place, normalize(cameraPosition)) / max(uPath.x, 1.);
  gl_Position = here;
}
`;

export const LINE_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uPower;
uniform float uWide;
varying float vAlong;
varying float vSide;
varying float vNear;
varying float vHeight;
${DITHER}
void main() {
  float away = abs(vSide);
  float core = 1. - smoothstep(uWide - .5, uWide + .5, away);
  float glow = exp(-away * 1.1 / uWide) * .16;
#ifdef STRAIGHT
  float power = mix(.9, .12, smoothstep(0., .62, vAlong)) * smoothstep(1., .8, vAlong);
#else
  float dash = smoothstep(.0, .08, abs(fract(vAlong * 90.) - .5) - .2);
  float power = mix(.32, 1., smoothstep(-.7, .8, vNear)) * mix(dash * .7, 1., smoothstep(-.06, .06, vHeight));
#endif
  gl_FragColor = vec4(uTone * (core + glow) * power * uPower, 1.);
  ${FINISH}
}
`;
