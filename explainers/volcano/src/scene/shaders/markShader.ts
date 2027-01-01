import { LAND_GLSL } from './glsl';

export const DRAPED_VERTEX = /* glsl */ `
${LAND_GLSL}
uniform float uOver;
varying vec2 vAt;
varying vec2 vPlace;
void main() {
  vAt = uv;
  vec4 world = modelMatrix * vec4(position.x, 0., position.z, 1.);
  vPlace = position.xz;
  world.y = landAt(inBox(world.xz)) + uOver;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const RING_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uShare;
uniform float uRadius;
uniform float uThick;
uniform float uDashes;
varying vec2 vPlace;
void main() {
  float r = length(vPlace);
  float pixel = max(fwidth(r), 1e-4);
  float thick = max(uThick, pixel * 1.1);
  float line = 1. - smoothstep(thick - pixel, thick + pixel, abs(r - uRadius));
  float dash = uDashes > 0. ? smoothstep(.32, .28, abs(fract(atan(vPlace.y, vPlace.x) / 6.2831853 * uDashes) - .5)) : 1.;
  float share = line * dash * uShare;
  if (share < .01) discard;
  gl_FragColor = vec4(uTone, share);
}
`;

export const FLAT_VERTEX = /* glsl */ `
varying vec3 vTurn;
void main() {
  vTurn = normalMatrix * normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

export const FLAT_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uShare;
varying vec3 vTurn;
void main() {
  float light = dot(normalize(vTurn), normalize(vec3(-.55, .5, .67)));
  gl_FragColor = vec4(uTone * (.8 + .32 * light), uShare);
}
`;

export const LEVEL_VERTEX = /* glsl */ `
${LAND_GLSL}
varying vec2 vPlace;
varying float vRise;
varying float vFar;
void main() {
  vec2 at = vec2(position.x, 0.);
  vRise = liftAt(at);
  vPlace = vec2(position.x, position.y + (position.y > 0. ? 1. : -1.) * abs(vRise));
  float level = texture(uRelief, onMap(at)).r;
  vec4 seen = modelViewMatrix * vec4(position.x, level + vPlace.y, position.z, 1.);
  vFar = -seen.z;
  gl_Position = projectionMatrix * seen;
}
`;

export const LEVEL_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uShare;
uniform float uThick;
uniform float uDash;
uniform float uFill;
varying vec2 vPlace;
varying float vRise;
varying float vFar;
void main() {
  float pixel = max(fwidth(vPlace.y), 1e-4);
  float thick = min(uThick, pixel) * .5 + pixel * .5;
  float line = 1. - smoothstep(thick - pixel * .5, thick + pixel * .5, abs(vPlace.y));
  float soft = fwidth(vPlace.x) / uDash;
  float dash = smoothstep(.3 + soft, .3 - soft, abs(fract(vPlace.x / uDash) - .5));
  float up = vPlace.y * sign(vRise);
  float gap = clamp(up / pixel + .5, 0., 1.) * clamp((abs(vRise) - up) / pixel + .5, 0., 1.);
  float share = max(line * dash * uShare, gap * uFill * .35) * smoothstep(16., 32., vFar);
  if (share < .02) discard;
  gl_FragColor = vec4(uTone, share);
}
`;

export const RULER_VERTEX = /* glsl */ `
uniform float uPixel;
uniform float uBeside;
void main() {
  vec4 foot = modelViewMatrix * vec4(0., position.y, 0., 1.);
  foot.x += uBeside + position.x;
  float half_ = max(position.z, .8 * -foot.z / uPixel);
  foot.xy += uv * half_;
  gl_Position = projectionMatrix * foot;
}
`;

export const RULER_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uShare;
void main() { gl_FragColor = vec4(uTone, uShare); }
`;

export const DOT_VERTEX = /* glsl */ `
uniform float uSize;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  gl_PointSize = uSize;
}
`;

export const DOT_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uShare;
void main() {
  float far = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(uTone, smoothstep(1., .7, far) * uShare);
}
`;
