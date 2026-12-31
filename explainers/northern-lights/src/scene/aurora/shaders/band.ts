export const NOISE = /* glsl */ `
float chance(vec2 cell) {
  vec3 q = fract(cell.xyx * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 at) {
  vec2 cell = floor(at), part = at - cell;
  part *= part * (3. - 2. * part);
  return mix(mix(chance(cell), chance(cell + vec2(1., 0.)), part.x), mix(chance(cell + vec2(0., 1.)), chance(cell + 1.), part.x), part.y);
}
`;

export const BAND_VERTEX = /* glsl */ `
attribute vec4 aAt;
uniform mat4 uClip;
uniform vec3 uEye;
uniform vec4 uGlobe;
varying vec3 vWay;
varying vec4 vAt;
void main() {
  vWay = position - uEye;
  vAt = aAt;
  vAt.w *= smoothstep(FROM_KM, FULL_KM, length(uGlobe.xyz) - EARTH);
  vec4 clip = uClip * vec4(vWay, 1.);
  gl_Position = vAt.w > 0. ? vec4(clip.xy, 0., clip.w) : vec4(2., 2., 2., 1.);
}
`;

export const BAND_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform vec4 uGlobe;
uniform mat4 uTints;
uniform float uLift;
uniform float uShimmer;
uniform float uRed;
varying vec3 vWay;
varying vec4 vAt;
${NOISE}
float line(vec2 at, float sharp) {
  return pow(1. - abs(2. * noise(at) - 1.), sharp);
}
void main() {
  float away = length(vWay);
  vec3 way = vWay / away;
  float closest = dot(uGlobe.xyz, way);
  float inside = closest * closest - uGlobe.w;
  if (closest > 0. && inside > 0. && closest - sqrt(inside) < away) discard;
  vec3 up = normalize(vWay - uGlobe.xyz);
  float across = max(abs(dot(up, way)), .32);
  float share = vAt.y;
  float night = vAt.w;
  float slow = uShimmer * .02;
  vec2 at = vec2(vAt.x * 3.1, share * 1.8) + 40.;
  vec2 bend = vec2(noise(at * 1.3 + slow), noise(at * 1.3 + 17. - slow)) - .5;
  vec2 curl = vec2(noise(at * 5. - slow * 2.), noise(at * 5. + 31. + slow * 2.)) - .5;
  at += bend * .3 + curl * vec2(.12, .05 + .11 * night * night);
  share = (at.y - 40.) / 1.8;
  if (vAt.z > .5) {
    float wide = smoothstep(-.42, .0, share) * smoothstep(1.4, .5, share);
    float under = smoothstep(-.02, .34, share) * smoothstep(1.3, .8, share);
    float much = wide * wide * (1. - .8 * under) * (.15 + 1.2 * noise(at * vec2(1.3, 3.) + 9.));
    float exposed = max(uTints[0].g, max(uTints[1].r, 1e-4));
    gl_FragColor = vec4(uTints[1].rgb / exposed * (uLift * uRed * night * much / across), 1.);
    return;
  }
  float ragged = .72 + .5 * noise(vec2(at.x * 1.9, 3.)) + .3 * (noise(vec2(at.x * 7., slow)) - .5);
  float low = smoothstep(-.12, .2, share);
  float high = smoothstep(ragged + .08, ragged - .35, share);
  float broad = noise(vec2(at.x * .7 + slow, at.y * 2.6));
  float cloud = noise(vec2(at.x * 2. - slow, at.y * 9.));
  float grain = noise(vec2(at.x * 6. + slow, at.y * 24.));
  float mottle = broad * .52 + cloud * .3 + grain * .18;
  float veil = .09 + pow(smoothstep(.2, .95, mottle), 1.6);
  float threads = line(vec2(at.x * .8, at.y * 5. + slow * 2.), 22.) * smoothstep(.35, .7, noise(vec2(at.x * 1.7, at.y * 2.) + 5.))
    + .8 * line(vec2(at.x * 1.3 + 9., at.y * 9. - slow * 2.), 16.) * smoothstep(.4, .7, noise(at * 1.4 + 21.))
    + .5 * line(vec2(at.x * 2.4 + 3., at.y * 17. + slow * 3.), 10.) * smoothstep(.45, .75, noise(at * 1.9 + 11.));
  float light = low * high * (veil * .55 + threads * (.5 + veil) * 1.2) * night;
  gl_FragColor = vec4(uTone * (light / across), 1.);
}
`;
