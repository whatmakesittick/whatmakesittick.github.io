export const WEATHER_VERTEX = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0., 1.); }
`;

export const WEATHER_FRAGMENT = /* glsl */ `
uniform sampler2D uClouds;
uniform vec2 uSize;
uniform float uRough;
vec3 cornerAt(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx) * 2. - 1.;
}
float noiseAt(vec3 p) {
  vec3 i = floor(p);
  vec3 r = p - i;
  vec3 u = r * r * r * (r * (r * 6. - 15.) + 10.);
  vec2 o = vec2(0., 1.);
  return mix(
    mix(mix(dot(cornerAt(i), r), dot(cornerAt(i + o.yxx), r - o.yxx), u.x),
      mix(dot(cornerAt(i + o.xyx), r - o.xyx), dot(cornerAt(i + o.yyx), r - o.yyx), u.x), u.y),
    mix(mix(dot(cornerAt(i + o.xxy), r - o.xxy), dot(cornerAt(i + o.yxy), r - o.yxy), u.x),
      mix(dot(cornerAt(i + o.xyy), r - o.xyy), dot(cornerAt(i + 1.), r - 1.), u.x), u.y), u.z);
}
const mat3 TURN = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
float cloudy(vec3 p, int octaves, float gain) {
  float all = 0.;
  float weight = 1.;
  for (int i = 0; i < octaves; i++) {
    all += weight * noiseAt(p);
    p = TURN * p * 2.07 + 3.7;
    weight *= gain;
  }
  return all;
}
void main() {
  vec2 at = gl_FragCoord.xy / uSize;
  float latitude = (.5 - at.y) * 3.14159265;
  float longitude = (at.x - .5) * 6.2831853;
  vec3 g = vec3(cos(latitude) * cos(longitude), sin(latitude), -cos(latitude) * sin(longitude));
  float wide = cloudy(g * 3.1 + 5., 3, .55);
  float middle = cloudy(g * vec3(9., 13., 9.) + wide * 1.6, 5, .6);
  float thread = cloudy(g * vec3(5., 9., 5.) + wide * 1.5 + 21., 5, .6);
  float fine = cloudy(g * 24. + vec3(middle, thread, wide) * 5., 5, .5);

  float seen = texture2D(uClouds, at + vec2(wide, middle) * .012 * uRough).r;
  float drawn = smoothstep(.16, .8, seen + (middle * .9 + fine * .35) * smoothstep(.02, .3, seen));
  float cover = mix(seen, drawn, uRough);

  float degrees_ = latitude * 57.29578;
  float beyond = smoothstep(55., 64., degrees_ + middle * 9.) + smoothstep(-52., -59., degrees_ + middle * 9.);
  float quiet = smoothstep(-.12, .75, wide * .7 + thread * .9 + fine * .22) * .62;
  cover = max(cover, quiet * beyond);

  float north = degrees_ - 79.5 - 3.2 * cos(longitude - .7);
  float south = -degrees_ - 62.5 - 2. * cos(longitude + 2.);
  float ice = smoothstep(-1., 1.6, max(north, south) + wide * 5. + middle * 4.);
  float field = smoothstep(-.12, .5, wide * .8 + middle * .5) * smoothstep(63., 45., abs(degrees_));
  float cells = smoothstep(-.12, .75, fine * .8 + cloudy(g * 71. + middle * 3., 3, .6) * .7);
  vec2 dry = (vec2(longitude * 57.29578, degrees_) - vec2(22., 30.)) / vec2(42., 17.);
  float low = field * cells * smoothstep(.75, 1.3, dot(dry, dry));
  gl_FragColor = vec4(cover, ice * (.8 + .35 * middle), .5 + .55 * fine, low);
}
`;
