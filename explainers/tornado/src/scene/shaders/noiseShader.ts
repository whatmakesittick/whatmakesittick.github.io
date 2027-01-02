export const COVER_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

export const NOISE_FRAGMENT = /* glsl */ `
precision highp int;
uniform float uSlice;
varying vec2 vAt;
uvec3 hashed(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  return v;
}
vec3 dice(ivec3 cell, int period, uint seed) {
  ivec3 home = ((cell % period) + period) % period;
  return vec3(hashed(uvec3(home) + uvec3(seed, seed * 7u, seed * 13u)) >> 8u) / 16777216.;
}
float domes(vec3 at, int period, uint seed) {
  vec3 p = at * float(period);
  ivec3 cell = ivec3(floor(p));
  vec3 part = fract(p);
  float nearest = 4.;
  for (int n = 0; n < 27; n++) {
    ivec3 off = ivec3(n % 3, (n / 3) % 3, n / 9) - 1;
    vec3 to = vec3(off) + .15 + .7 * dice(cell + off, period, seed) - part;
    nearest = min(nearest, dot(to, to));
  }
  return 1. - min(nearest, 1.);
}
float swell(vec3 at, int period, uint seed) {
  vec3 p = at * float(period);
  ivec3 cell = ivec3(floor(p));
  vec3 part = fract(p);
  vec3 ease = part * part * part * (part * (part * 6. - 15.) + 10.);
  float sum = 0.;
  for (int n = 0; n < 8; n++) {
    ivec3 off = ivec3(n & 1, (n >> 1) & 1, n >> 2);
    vec3 slope = dice(cell + off, period, seed) * 2. - 1.;
    vec3 share = mix(1. - ease, ease, vec3(off));
    sum += dot(slope, part - vec3(off)) * share.x * share.y * share.z;
  }
  return sum;
}
void main() {
  vec3 at = vec3(vAt, uSlice);
  float billow = domes(at, 4, 11u) * .58 + domes(at, 8, 12u) * .28 + domes(at, 16, 13u) * .14;
  float swirl = swell(at, 4, 21u) * .55 + swell(at, 8, 22u) * .28 + swell(at, 16, 23u) * .15 + swell(at, 32, 24u) * .08;
  float knobs = domes(at, 12, 31u) * .6 + domes(at, 25, 32u) * .4;
  float grain = swell(at, 14, 41u) * .6 + swell(at, 30, 42u) * .4;
  gl_FragColor = clamp(vec4((billow - .25) * 1.45, swirl * 1.15 + .5, (knobs - .2) * 1.4, grain * 1.1 + .5), 0., 1.);
}
`;
