export const DROPLET_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

export const DROPLET_FRAGMENT = /* glsl */ `
uniform sampler2D uOld;
uniform float uWet;
uniform float uWide;
uniform vec2 uMist;
const vec3 MIST = vec3(.94, .98, 1.02);
varying vec2 vAt;
vec3 hashed(vec2 cell) { return fract(sin(vec3(dot(cell, vec2(12.9898, 78.233)), dot(cell, vec2(39.346, 11.135)), dot(cell, vec2(73.156, 52.235)))) * 43758.5453); }
vec4 dropAt(vec2 at, float cells, float seed) {
  vec2 spread = (at - .5) * vec2(uWide, 1.);
  vec2 slid = spread * (1. + .5 * (1. - uWet));
  vec2 cell = floor(slid * cells);
  vec3 own = hashed(cell + seed);
  float grown = smoothstep(own.y * .55, own.y * .55 + .4, uWet);
  float wide = (.07 + .2 * own.z * own.z) * grown;
  vec2 off = (fract(slid * cells) - .32 - .36 * own.xy) / max(wide, 1e-3);
  float out_ = dot(off, off);
  if (own.x < .35 || wide < .01 || out_ > 1.) return vec4(0.);
  vec2 bent = at - off * (1. - .55 * out_) * wide / cells * vec2(1. / uWide, 1.) * 5.;
  vec3 seen = texture2D(uOld, clamp(bent, 0., 1.)).rgb;
  float edge = smoothstep(.55, 1., out_);
  vec2 shine = off - vec2(-.35, .45);
  vec3 tone = seen * mix(1.12, .62, edge) + .5 * exp(-dot(shine, shine) * 22.) * (.4 + seen);
  return vec4(tone, smoothstep(1., .8, out_));
}
void main() {
  vec4 near = dropAt(vAt, 5., 0.);
  vec4 far = dropAt(vAt, 11., 17.);
  vec4 drop = near.a > far.a ? near : far;
  float wet = drop.a * .92;
  float mist = uMist.x * (1. - wet);
  if (wet + mist < .004) discard;
  vec3 pale = MIST * uMist.y * (1.06 - .24 * length(vAt - vec2(.5, .6)));
  gl_FragColor = vec4((drop.rgb * wet + pale * mist) / (wet + mist), wet + mist);
}
`;
