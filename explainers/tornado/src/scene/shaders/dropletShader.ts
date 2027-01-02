export const DROPLET_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

export const DROPLET_FRAGMENT = /* glsl */ `
uniform float uWet;
uniform float uWide;
uniform float uRide;
uniform vec2 uMist;
const vec3 MIST = vec3(.94, .98, 1.02);
const float RUSH = 2.6;
const float LONG = 1.7;
const float STREAK = .2;
varying vec2 vAt;
float hashed(vec2 cell) { return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453); }
float streaks(vec2 off, float spokes, float seed) {
  float turn = (atan(off.y, off.x) / 6.28319 + .5) * spokes;
  float spoke = floor(turn);
  float own = hashed(vec2(spoke, seed));
  float along = log(max(length(off), .02)) * LONG - uRide * RUSH * (.7 + .6 * own) + own * 9.;
  float drop = hashed(vec2(spoke, floor(along) + seed));
  float across = abs(fract(turn) - .5) * 2.;
  float run = fract(along);
  return step(1. - .4 * uWet, drop) * smoothstep(1., .1, across) * smoothstep(0., .25, run) * smoothstep(1., .45, run);
}
void main() {
  vec2 off = (vAt - .5) * vec2(uWide, 1.);
  float fine = streaks(off, 260., 3.) * .6 + streaks(off, 150., 11.) * .5;
  float wet = STREAK * uWet * fine * smoothstep(.06, .4, length(off));
  float mist = uMist.x * (1. - wet);
  if (wet + mist < .004) discard;
  vec3 pale = MIST * (1.06 - .24 * length(vAt - vec2(.5, .6)));
  gl_FragColor = vec4(pale * (.62 * wet + uMist.y * mist) / (wet + mist), wet + mist);
}
`;
