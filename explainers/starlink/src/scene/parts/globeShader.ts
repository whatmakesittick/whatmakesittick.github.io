import { BOAT_AT } from '../../model/layout';
import { EARTH } from '../../theme';
import { NORTH_ATLANTIC } from '../geometry/landMasks';
import { DISPLAY_GLSL, EARTH_GLSL, GRAIN_GLSL, f, toneOf } from './glsl';

const { west, east, south, north } = NORTH_ATLANTIC;

export const GLOBE_VERTEX = /* glsl */ `
varying vec3 vOut;
varying vec3 vWorld;
void main() {
  vOut = position;
  vec4 world = modelMatrix * vec4(position, 1.);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const MAPS = /* glsl */ `
vec2 mapAt(vec3 ground) {
  return vec2(atan(ground.y, ground.x) * .1591549 + .5, asin(clamp(ground.z, -1., 1.)) * .3183099 + .5);
}
vec4 smoothly(sampler2D map, vec2 at, vec2 across, vec2 down) { return textureGrad(map, at, across, down); }
vec2 coastAt(vec2 at, vec2 across, vec2 down) {
  vec2 wide = smoothly(uWorld, at, across, down).rg;
  vec2 degrees = (at - .5) * vec2(360., 180.);
  vec2 inside = smoothstep(vec2(0.), vec2(2.), degrees - vec2(${f(west)}, ${f(south)}))
    * smoothstep(vec2(0.), vec2(2.), vec2(${f(east)}, ${f(north)}) - degrees);
  float near = inside.x * inside.y;
  if (near <= 0.) return wide;
  vec2 scale = vec2(${f(360 / (east - west))}, ${f(180 / (north - south))});
  vec2 spot = (degrees - vec2(${f(west)}, ${f(south)})) / vec2(${f(east - west)}, ${f(north - south)});
  return mix(wide, smoothly(uDetail, spot, across * scale, down * scale).rg, near);
}
`;

const CLOUDS = /* glsl */ `
vec3 whirl(vec3 at, vec3 centre, float size, float turn) {
  float r = distance(at, centre) / size;
  float angle = turn * exp(-r * r * 1.5) / (r + .32);
  float c = cos(angle);
  return at * c + cross(centre, at) * sin(angle) + centre * dot(centre, at) * (1. - c);
}
vec2 cloudAt(vec3 g, float fine) {
  vec3 p = whirl(g, STORM_A, .17, .95);
  p = whirl(p, STORM_B, .18, .9);
  p = whirl(p, STORM_C, .18, -.95);
  vec4 wide = texture(uNoise, p * .62 + .13);
  p += (wide.rgb - .5) * .16;
  vec4 mid = texture(uNoise, p * vec3(1.5, 1.5, 2.3) + .41);
  vec4 close = texture(uNoise, mix(p, g, .45) * vec3(4.6, 4.6, 6.8) + mid.rgb * .12);
  vec4 tiny = texture(uNoise, mix(p, g, .8) * 17.);
  float north = abs(g.z);
  float belts = .16 * exp(-pow((north - .08) / .1, 2.)) + .1 * smoothstep(.45, .72, north) - .24 * exp(-pow((north - .4) / .15, 2.));
  float cover = belts + (wide.a - .5) * .9 + (wide.r - .5) * 1.4 + (mid.g - .5) * .8;
  float grain = (mid.b - .5) * .6 + (close.r - .5) * 1. + ((tiny.r - .5) * .5 + (tiny.a - .5) * .3) * fine;
  float thick = cover + grain;
  return vec2(smoothstep(.02, .55, thick), thick);
}
`;

const { ocean } = BOAT_AT;

function direction(latN: number, lonE: number): string {
  const [latitude, longitude] = [(latN * Math.PI) / 180, (lonE * Math.PI) / 180];
  return `vec3(${f(Math.cos(latitude) * Math.cos(longitude))}, ${f(Math.cos(latitude) * Math.sin(longitude))}, ${f(Math.sin(latitude))})`;
}

export const GLOBE_FRAGMENT = /* glsl */ `
uniform sampler2D uWorld;
uniform sampler2D uDetail;
uniform sampler2D uBiomes;
uniform sampler3D uNoise;
uniform mat3 uToGround;
varying vec3 vOut;
varying vec3 vWorld;
const vec3 STORM_A = ${direction(47, -56)};
const vec3 STORM_B = ${direction(61, -34)};
const vec3 STORM_C = ${direction(-38, -38)};
const vec3 ROUTE = ${direction(ocean.latN + 7, ocean.lonE + 15)};
const vec3 SEA_NIGHT = ${toneOf(EARTH.seaNight)};
const vec3 SEA_DAY = ${toneOf(EARTH.seaDay)};
const vec3 SHALLOW = ${toneOf(EARTH.shallow)};
const vec3 LAND_NIGHT = ${toneOf(EARTH.landNight)};
${EARTH_GLSL}
${DISPLAY_GLSL}
${GRAIN_GLSL}
${MAPS}
${CLOUDS}
void main() {
  vec3 n = normalize(vOut);
  vec3 g = uToGround * n;
  vec3 view = normalize(cameraPosition - vWorld);
  float up = max(dot(n, view), 0.);
  float mu = dot(n, SUN);
  float unit = length(fwidth(vWorld));

  vec2 at = mapAt(g);
  vec2 across = dFdx(at);
  vec2 down = dFdy(at);
  across.x -= floor(across.x + .5);
  down.x -= floor(down.x + .5);
  vec2 coast = coastAt(at, across, down);
  float edge = clamp(fwidth(coast.r) * .8, .04, .5);
  float land = smoothstep(.5 - edge, .5 + edge, coast.r);
  float shallow = coast.g * coast.g;

  vec4 broad = texture(uNoise, g * 3.1);
  vec4 fine = texture(uNoise, g * 21.);
  vec3 toSun = normalize(uToGround * (SUN - n * mu) + 1e-4);
  float relief = (fine.r - texture(uNoise, (g + toSun * .0028) * 21.).r) * smoothstep(.4, .05, unit);

  vec3 biome = textureGrad(uBiomes, at, across, down).rgb;
  vec3 soil = biome * (.62 + .5 * broad.r + .42 * (fine.g - .5));
  vec3 sea = SEA_DAY * (.3 + .28 * broad.g) + SHALLOW * shallow * 1.6;

  vec3 lit = sunAt(mu, 1.) * pow(max(mu, 0.), .8) * 2.1;
  vec3 blue = vec3(.10, .2, .42) * .55 * smoothstep(-.17, .25, mu);

  float shine = max(dot(reflect(-view, n), SUN), 0.);
  float path = pow(shine, 18.) * .10 + pow(shine, 90.) * .35 + pow(shine, 700.) * .5;
  vec3 glint = sunAt(max(mu, .02), 2.) * path * (.7 + .6 * fine.r) * smoothstep(-.02, .1, mu);

  float moon = .55 + .45 * up;
  vec3 seaNight = SEA_NIGHT * (.3 + .3 * broad.g) * moon + SHALLOW * shallow * .16;
  vec3 landNight = LAND_NIGHT * (.55 + .75 * (broad.r - .3) + .5 * (fine.r - .5)) * moon;
  vec3 water = sea * (lit + blue) + glint + seaNight;
  vec3 ground = soil * (lit * (1. + relief * 7.) + blue) * 1.15 + landNight;
  vec3 colour = mix(water, ground, land);

#ifdef CLOUDS
  float detail = smoothstep(.5, .08, unit);
  vec2 here = cloudAt(g, detail);
  vec2 there = cloudAt(g + toSun * .012, detail);
  float cloud = here.x;
  float ahead = there.x;
  float calm = mix(.3, 1., smoothstep(.12, .5, distance(g, ROUTE)));
  cloud *= calm;
  float low = 1. - clamp(mu * 1.8, 0., 1.);
  float modelled = clamp(.86 + (cloud - ahead * calm) * (1.1 + low * 1.6) + clamp(here.y - there.y, -.6, .6) * .7 * cloud, .3, 1.6);
  float grazed = .5 * (mu + .02 + sqrt((mu + .02) * (mu + .02) + .0065));
  vec3 top = sunAt(mu + .035, 7.) * pow(grazed, .82) * 2.1 * smoothstep(-.12, .03, mu);
  vec3 white = vec3(.72, .74, .77) * (top * modelled + blue * 1.5) + vec3(.018, .031, .055) * moon * modelled;
  colour *= 1. - .4 * ahead * calm * smoothstep(0., .4, mu);
  colour = mix(colour, white, cloud * mix(.5, .86, smoothstep(-.1, .35, mu)));
#endif

  float amount = pow(THIN / (up + THIN), 1.1);
  colour *= exp(-LIMB * amount * .85);
  colour += airGlow(amount, n, -view, 5., 1. - smoothstep(.02, .3, up));
  gl_FragColor = vec4(developed(colour), 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb = undithered(gl_FragColor.rgb);
}
`;
