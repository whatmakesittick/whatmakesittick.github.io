import { DRAWING } from '../../theme';
import { AIR_GLSL, FIRELIGHT_GLSL, LAND_GLSL, SEEN_GLSL, SKY_GLSL, UNIT_M, rgb } from './glsl';

export const TOWER_VERTEX = /* glsl */ `
uniform float uForward;
varying vec3 vAt;
varying vec3 vTurn;
varying vec2 vGrid;
void main() {
  vGrid = uv;
  vTurn = normalize(mat3(modelMatrix) * normal);
  vec4 world = modelMatrix * vec4(position, 1.);
  vAt = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  vec3 toward = normalize(cameraPosition - world.xyz) * uForward;
  vec4 nearer = projectionMatrix * viewMatrix * vec4(world.xyz + toward, 1.);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
}
`;

export const TOWER_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${SKY_GLSL}
${SEEN_GLSL}
${FIRELIGHT_GLSL}
uniform float uShare;
varying vec3 vAt;
varying vec3 vTurn;
varying vec2 vGrid;
void main() {
  float cover = uShare;
  if (vGrid.x >= 0.) {
    vec2 g = vec2(fract(vGrid.x), fract(vGrid.y));
    float bar = min(min(abs(g.x - g.y), abs(g.x - 1. + g.y)), min(min(g.x, 1. - g.x), g.y));
    float soft = max(fwidth(vGrid.y) + fwidth(vGrid.x), .01);
    float solid = clamp((.11 - bar) / soft + .5, 0., 1.);
    cover *= mix(solid, .62, smoothstep(.12, .5, soft));
  }
  if (cover < .1) discard;
  vec3 n = normalize(gl_FrontFacing ? vTurn : -vTurn);
  vec3 look = vAt - cameraPosition;
  float far = length(look);
  vec3 light = uSunTone * max(dot(n, uSun), 0.) * .8 + mix(uEarthTone, uSkyTone, .5 + .5 * n.y) + .03;
  light += fireOn(vAt * ${UNIT_M}, n, .3) * 7.;
  gl_FragColor = vec4(hazed(seen(${rgb(DRAWING.steel)} * light), look / far, far * ${UNIT_M}), cover);
}
`;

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
void main() {
  vPlace = position.xy;
  float level = texture(uRelief, onMap(vec2(position.x, 0.))).r;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, level + position.y, position.z, 1.);
}
`;

export const LEVEL_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uShare;
uniform float uThick;
uniform float uDash;
varying vec2 vPlace;
void main() {
  float pixel = max(fwidth(vPlace.y), 1e-4);
  float thick = max(uThick, pixel * .8);
  float line = 1. - smoothstep(thick - pixel * .5, thick + pixel * .5, abs(vPlace.y));
  float soft = fwidth(vPlace.x) / uDash;
  float dash = smoothstep(.3 + soft, .3 - soft, abs(fract(vPlace.x / uDash) - .5));
  float share = line * dash * uShare;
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
