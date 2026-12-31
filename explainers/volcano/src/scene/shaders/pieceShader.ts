import { AIR_GLSL, FIRE_GLSL, GRAIN_GLSL } from './glsl';

const TURNING_GLSL = /* glsl */ `
const vec3 TUMBLE = normalize(vec3(.35, .9, .2));
vec3 turned(vec3 p) {
  float angle = uTime * .7;
  float c = cos(angle);
  float s = sin(angle);
  return p * c + cross(TUMBLE, p) * s + TUMBLE * dot(TUMBLE, p) * (1. - c);
}
`;

export const LUMP_VERTEX = /* glsl */ `
${AIR_GLSL}
${TURNING_GLSL}
uniform float uRagged;
uniform float uSquat;
varying vec3 vStone;
varying vec3 vSeen;
void main() {
  vec3 lumps = textureLod(uNoise, position * .17 + .3, 0.).rga - .5;
  vec3 knobs = textureLod(uNoise, position * .52 + .6, 0.).gar - .5;
  vec3 stone = position * (1. + uRagged * (lumps.y * 1.5 + knobs.x * .8));
  stone *= vec3(1.12, 1. - uSquat, .92);
  vStone = position;
  vec4 seen = modelViewMatrix * vec4(turned(stone), 1.);
  vSeen = seen.xyz;
  gl_Position = projectionMatrix * seen;
}
`;

export const LUMP_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${FIRE_GLSL}
${GRAIN_GLSL}
uniform vec3 uTone;
uniform float uGlowing;
uniform float uPores;
uniform float uPored;
uniform float uOpen;
varying vec3 vStone;
varying vec3 vSeen;
void main() {
  vec3 n = normalize(cross(dFdx(vSeen), dFdy(vSeen)));
  vec4 rough = textureLod(uNoise, vStone * .9, 0.);
  vec4 cells = textureLod(uNoise, vStone * uPores, 0.);
  n = normalize(n + (rough.rga - .5) * .8);
  float key = max(dot(n, normalize(vec3(-.45, .75, .5))), 0.);
  float light = .34 + .85 * key + .25 * max(dot(n, vec3(.7, -.1, .5)), 0.);
  float pore = smoothstep(.16, .42, cells.b);
  if (uOpen > .5 && cells.b > .17) discard;
  vec3 tone = uTone * light * (.8 + .5 * rough.g) * (1. - uPored * pore);
  if (uOpen > .5 && !gl_FrontFacing) tone *= .55;
  if (uGlowing > 0.) {
    float skin = smoothstep(.38, .62, rough.g + (cells.a - .5) * .5);
    float heat = mix(1., .34, skin) + (cells.g - .5) * .3 + .12 * key;
    tone = mix(tone, fireTone(heat), uGlowing);
  }
  gl_FragColor = vec4(tone + grainAt(gl_FragCoord.xy), 1.);
}
`;

export const HAIR_VERTEX = /* glsl */ `
${AIR_GLSL}
${TURNING_GLSL}
varying vec3 vTurn;
varying float vAlong;
void main() {
  vAlong = uv.x;
  vTurn = normalize(normalMatrix * turned(normal));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(turned(position), 1.);
}
`;

export const HAIR_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
varying vec3 vTurn;
varying float vAlong;
void main() {
  float shine = pow(max(dot(normalize(vTurn), normalize(vec3(-.3, .8, .5))), 0.), 4.);
  gl_FragColor = vec4(uTone * (.5 + .4 * vAlong) + vec3(.45, .38, .24) * shine, 1.);
}
`;
