import { AIR_GLSL, FIRELIGHT_GLSL, SEEN_GLSL, SKY_GLSL, UNIT_M, rgb } from './glsl';

const IRON = '#4a3c33';

export const TOWER_VERTEX = /* glsl */ `
uniform float uForward;
varying vec3 vAt;
varying vec3 vPlace;
varying vec3 vTurn;
varying vec2 vGrid;
void main() {
  vGrid = uv;
  vPlace = position;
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
varying vec3 vPlace;
varying vec3 vTurn;
varying vec2 vGrid;
void main() {
  float cover = uShare;
  float corner = 1.;
  if (vGrid.x >= 0.) {
    vec2 g = vec2(fract(vGrid.x), fract(vGrid.y));
    float side = min(g.x, 1. - g.x);
    float bar = min(min(abs(g.x - g.y), abs(g.x - 1. + g.y)), min(side, g.y));
    float soft = max(fwidth(vGrid.y) + fwidth(vGrid.x), .01);
    float solid = clamp((.12 - bar) / soft + .5, 0., 1.);
    cover *= mix(solid, .85, smoothstep(.12, .5, soft));
    corner = smoothstep(.3, .1, side);
  }
  if (cover < .1) discard;
  vec3 n = normalize(gl_FrontFacing ? vTurn : -vTurn);
  vec3 look = vAt - cameraPosition;
  float far = length(look);
  vec2 away = normalize(look.xz);
  vec2 across = normalize(uSun.xz - away * dot(uSun.xz, away) * .85 + 1e-4);
  float sunward = dot(vPlace.xz, across) / (.06 + .56 * exp(-vPlace.y * 1.25));
  vec3 light = uSunTone * (max(dot(n, uSun), 0.) * .5 + smoothstep(.45, 1., sunward) * corner * 1.5);
  light += mix(uEarthTone, uSkyTone, .5 + .5 * n.y) * .7 + .03;
  light += fireOn(vAt * ${UNIT_M}, n, .3) * 9.;
  gl_FragColor = vec4(hazed(seen(${rgb(IRON)} * light), look / far, far * ${UNIT_M}), cover);
}
`;
