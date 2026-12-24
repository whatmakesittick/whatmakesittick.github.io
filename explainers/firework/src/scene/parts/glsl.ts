export const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) { return soft(p) * .55 + soft(p * 2.3 + 7.) * .3 + soft(p * 5.1 + 3.) * .15; }
`;

export const FIRE_TONE = `
vec3 fireTone(float heat) {
  vec3 tone = mix(vec3(.6, .13, .02), vec3(1., .5, .16), smoothstep(.06, .5, heat));
  return mix(tone, vec3(1., .84, .54), smoothstep(.46, 1., heat));
}
`;

export const SPOT_VERTEX = `
varying vec3 vSpot;
void main() {
  vSpot = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

export const WORLD_VERTEX = `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const FACING_VERTEX = `
uniform float uBehind;
varying vec2 vSpot;
void main() {
  vSpot = position.xy;
  float size = length(modelMatrix[0].xyz);
  vec4 seen = modelViewMatrix * vec4(0., 0., position.z, 1.);
  seen.xy += position.xy * size;
  gl_Position = projectionMatrix * seen;
  vec4 behind = projectionMatrix * (seen - vec4(0., 0., size * uBehind, 0.));
  gl_Position.z = behind.z / behind.w * gl_Position.w;
}
`;

export const UPRIGHT_VERTEX = `
varying vec2 vSpot;
void main() {
  vSpot = position.xy;
  float size = length(modelMatrix[0].xyz);
  vec4 middle = modelMatrix * vec4(0., position.y, 0., 1.);
  vec3 away = cameraPosition - middle.xyz;
  vec2 across = normalize(vec2(away.z, -away.x));
  middle.xz += across * position.x * size;
  gl_Position = projectionMatrix * viewMatrix * middle;
}
`;
