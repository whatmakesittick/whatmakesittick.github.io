import { EVENING_GLSL } from './evening';

export const SEA_GLSL = /* glsl */ `
${EVENING_GLSL}
vec3 hazeAt(vec3 d) {
  float sunny = .5 + .5 * dot(d, uGlowWay);
  return mix(mix(uSkyLow, uSkyGlow, sunny * sunny), eveningSky(0., sunny) * .9, uEvening * .85);
}

vec3 skyMirror(vec3 d, vec3 up) {
  float rise = max(dot(d, up), 0.);
  vec3 sky = mix(hazeAt(d), uSkyHigh, 1. - exp(-rise * 3.2));
  return mix(sky, eveningSky(rise, .5 + .5 * dot(d, uGlowWay)), uEvening * .85);
}

vec2 waveOf(vec2 m, float size, float turn, float unit) {
  float c = cos(turn);
  float s = sin(turn);
  vec2 at = vec2(m.x * c - m.y * s, m.x * s + m.y * c);
  vec2 slope = siteNoise(at + uTime * size * .012, size, unit).rg - .5;
  return slope * (1. - smoothstep(size * .004, size * .016, unit));
}
vec3 swellAt(vec2 m, float unit) {
  vec2 slope = waveOf(m, 41., .4, unit) * .24 + waveOf(m * vec2(1., .6), 173., 1.1, unit) * .16
    + waveOf(m * vec2(.8, 1.), 977., 2.3, unit) * .1 + waveOf(m, 5300., .7, unit) * .09 + waveOf(m, 31000., 1.9, unit) * .07;
  return normalize(vec3(slope.x, 1., slope.y));
}

vec3 seaLit(vec3 body, vec3 n, vec3 d, vec3 sunIn, vec3 fill, float rough, float spark) {
  vec3 mirror = reflect(d, n);
  float facing = max(dot(-d, n), .02);
  float fresnel = .02 + .98 * pow(1. - facing, 5.) * (1. - rough * .55);
  vec3 bright = skyMirror(normalize(mirror + uUp * rough * .5), uUp) * fresnel;
  float shine = max(dot(mirror, uSun), 0.);
  float wide = mix(420., 46., rough);
  float glint = (pow(shine, wide) * (wide + 2.) * .006 + pow(shine, wide * .18) * .05) * spark;
  return body * (sunIn * max(dot(n, uSun), 0.) + fill) * .3183 + bright + sunIn * glint * (.25 + fresnel * 2.);
}

const vec3 OPEN_DEEP = vec3(.006, .026, .05);
vec3 openSea(vec2 m, vec3 n, vec3 d, vec3 sunIn, vec3 fill, float unit) {
  float broad = siteNoise(m, 2100., unit).r;
  vec3 body = OPEN_DEEP * (.8 + .5 * broad);
  float rough = mix(.25, .72, smoothstep(.05, 8., unit));
  vec3 lit = seaLit(body, n, d, sunIn, fill, rough, 1.);
  float lift = max(dot(normalize(d.xz + 1e-5), n.xz), 0.);
  return lit + vec3(.012, .06, .065) * lift * (sunIn * .25 + fill);
}
`;
