import type { MapWindow } from '@core/earth/landMasks';
import { AIR as SKY_TONES, GROUND } from '../../theme';
import { f, toneOf } from './glsl';

export const LAUNCH_WINDOW: MapWindow = { west: -94, east: -54, south: 16, north: 36 };
export const LAUNCH_SHORES = [52, 36, 24, 14, 7, 3] as const;
export const CLOUD_KM = 1.5;

const { west, east, south, north } = LAUNCH_WINDOW;

const direction = (latN: number, lonE: number): string => {
  const [lat, lon] = [(latN * Math.PI) / 180, (lonE * Math.PI) / 180];
  const spot = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  return `vec3(${spot.map(f).join(', ')})`;
};

export const NOISE_GLSL = /* glsl */ `
uniform highp sampler3D uNoise;
vec4 noiseLod(vec3 at, float lod) { return textureLod(uNoise, at, max(lod, 0.)); }
`;

export const EARTH_GLSL = /* glsl */ `
uniform sampler2D uWorld;
uniform sampler2D uLaunchMap;
uniform sampler2D uBiomes;
uniform sampler2D uCities;
const vec3 STORM_A = ${direction(47, -56)};
const vec3 STORM_B = ${direction(24, -47)};
const vec3 STORM_C = ${direction(-36, 8)};
const vec3 STORM_D = ${direction(38, -140)};
const vec3 STORM_E = ${direction(-28, 78)};
const vec3 SEA_DEEP = ${toneOf('#0b2d4d')};
const vec3 SEA_SHALLOW = ${toneOf('#2f8f9c')};
const vec3 CLOUD_LIT = ${toneOf(SKY_TONES.cloud)};
const vec3 CITY = ${toneOf('#ffb45a')};

float lodOf(float km, float scale) { return log2(max(km * scale * ${f(64 / 6378)}, 1e-4)); }

vec2 mapAt(vec3 g) {
  return vec2(atan(g.y, g.x) * .1591549 + .5, asin(clamp(g.z, -1., 1.)) * .3183099 + .5);
}
vec2 coastAt(vec2 at, float km) {
  float lod = log2(max(km * ${f(2048 / 40074)}, 1e-3));
  vec2 wide = textureLod(uWorld, at, max(lod, 0.)).rg;
  vec2 degrees = (at - .5) * vec2(360., 180.);
  vec2 inside = smoothstep(vec2(0.), vec2(2.), degrees - vec2(${f(west)}, ${f(south)}))
    * smoothstep(vec2(0.), vec2(2.), vec2(${f(east)}, ${f(north)}) - degrees);
  float near = inside.x * inside.y;
  if (near <= 0.) return wide;
  vec2 spot = (degrees - vec2(${f(west)}, ${f(south)})) / vec2(${f(east - west)}, ${f(north - south)});
  return mix(wide, textureLod(uLaunchMap, spot, max(lod + 3.2, 0.)).rg, near);
}

vec3 whirl(vec3 at, vec3 centre, float size, float turn) {
  float r = distance(at, centre) / size;
  float angle = turn * exp(-r * r * 1.5) / (r + .32);
  float c = cos(angle);
  return at * c + cross(centre, at) * sin(angle) + centre * dot(centre, at) * (1. - c);
}

const mat3 ASLANT = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);
vec3 cityLights(vec3 g, float lamps, vec4 fine, float km) {
  vec3 at = ASLANT * g;
  vec4 town = noiseLod(at * 67. + fine.rgb * .35, lodOf(km, 67.));
  vec4 street = noiseLod(at.zxy * 157. + town.rgb * .3, lodOf(km, 157.));
  float grain = town.r * .55 + street.g * .45;
  float rare = mix(.71, .43, smoothstep(0., .75, lamps));
  float sparks = smoothstep(rare, rare + .14, grain);
  float veins = pow(1. - abs(street.r * 2. - 1.), 9.) * smoothstep(.12, .6, lamps * (.5 + town.b));
  float uneven = .35 + 1.5 * smoothstep(.35, .7, fine.a);
  float near = (sparks * sparks * (.35 + 2.6 * lamps * lamps) + veins * .35 * lamps) * uneven + .10 * lamps * lamps;
  float power = mix(near, lamps * lamps * 1.05, smoothstep(5., 22., km));
  vec3 warm = mix(CITY * vec3(1., .82, .62), vec3(1., .86, .66), smoothstep(.25, 1.6, near));
  return warm * power * 2.1;
}

struct Weather { vec3 spot; float cover; };
Weather weatherAt(vec3 g, float km) {
  vec3 p = whirl(g, STORM_A, .17, .95);
  p = whirl(p, STORM_B, .15, .9);
  p = whirl(p, STORM_C, .18, -.95);
  p = whirl(p, STORM_D, .2, 1.);
  p = whirl(p, STORM_E, .17, -.9);
  vec4 wide = noiseLod(p * .62 + .13, lodOf(km, .62));
  p += (wide.rgb - .5) * .16;
  float north = abs(g.z);
  float belts = .16 * exp(-pow((north - .08) / .1, 2.)) + .1 * smoothstep(.45, .72, north) - .2 * exp(-pow((north - .4) / .15, 2.));
  return Weather(p, belts + (wide.a - .5) * .9 + (wide.r - .5) * 1.4);
}

float cloudThick(Weather sky, vec3 g, vec3 shift, float km) {
  vec4 mid = noiseLod((sky.spot + shift) * vec3(1.5, 1.5, 2.3) + .41, lodOf(km, 1.9));
  vec4 close = noiseLod((mix(sky.spot, g, .45) + shift) * vec3(4.6, 4.6, 6.8) + mid.rgb * .12, lodOf(km, 5.6));
  float thick = sky.cover + (mid.g - .5) * .8 + (mid.b - .5) * .6 + (close.r - .5);
  if (km < 60.) {
    vec4 fine = noiseLod((mix(sky.spot, g, .8) + shift) * 19., lodOf(km, 19.));
    thick += ((fine.r - .5) * .62 + (fine.a - .5) * .3) * smoothstep(60., 20., km);
  }
  if (km < 8.) {
    vec4 tiny = noiseLod((g + shift) * 97., lodOf(km, 97.));
    thick += ((tiny.r - .5) * .8 + (tiny.a - .5) * .25) * smoothstep(8., 2., km);
  }
  if (km < .8) {
    vec4 near = noiseLod((g + shift) * 531., lodOf(km, 531.));
    thick += ((near.r - .5) * .7 + (near.a - .5) * .2) * smoothstep(.8, .2, km);
  }
  if (km < .16) {
    vec4 wisp = noiseLod((g + shift) * 2900., lodOf(km, 2900.));
    thick += ((wisp.r - .5) * .62 + (wisp.a - .5) * .25) * smoothstep(.16, .04, km);
  }
  return thick;
}
`;

export const SITE = {
  shoreX: 400,
  beach: 34,
  calm: 260,
} as const;

export const SITE_GLSL = /* glsl */ `
uniform vec2 uPadAt;
const vec3 FLATS = ${toneOf(GROUND.flats)};
const vec3 SAND = ${toneOf(GROUND.sand)};
const vec3 WATER = ${toneOf(GROUND.water)};
const vec3 SEA = ${toneOf(GROUND.sea)};
const vec3 CONCRETE = ${toneOf(GROUND.concrete)};

struct Land { vec3 tone; float water; float bump; float open; };

float siteLod(float size, float unit) { return log2(max(unit * 64. / size, 1e-4)); }
vec4 siteNoise(vec2 m, float size, float unit) {
  return noiseLod(vec3(m / size, .37), siteLod(size, unit));
}
float shoreAt(float z, float unit) {
  float far = siteNoise(vec2(z, 91.), 9000., unit).r - .5;
  float near = siteNoise(vec2(z, 17.), 1300., unit).r - .5;
  return ${f(SITE.shoreX)} + 1100. * far * smoothstep(600., 5000., abs(z)) + 46. * near;
}
float lineAt(float d, float half_, float unit) { return (1. - smoothstep(half_, half_ + unit * 1.2 + .4, abs(d))) * min(1., half_ * 2. / max(unit, .01)); }

Land landAt(vec2 m, float unit) {
  float shore = m.x - shoreAt(m.y, unit);
  vec4 wide = siteNoise(m, 5200., unit);
  vec4 patch_ = siteNoise(m + wide.rg * 200., 830., unit);
  vec4 bush = siteNoise(m, 121., unit);
  vec4 leaf = siteNoise(m, 27., unit);
  float green = clamp(.5 + (patch_.r - .5) * 1.6 + (bush.r - .5) * .9, 0., 1.);
  vec3 scrub = mix(vec3(.052, .068, .024), vec3(.13, .15, .055), green);
  vec3 grass = mix(vec3(.15, .16, .065), vec3(.24, .215, .11), clamp(.5 + (patch_.b - .5) * 2. + (leaf.r - .5), 0., 1.));
  float woody = smoothstep(.44, .62, patch_.g * .6 + bush.g * .4 + (wide.b - .5) * .4);
  vec3 tone = mix(grass, scrub, woody);
  vec4 blade = siteNoise(m, 5.3, unit);
  tone *= .62 + .5 * leaf.g + .3 * blade.r;
  float round_ = length(m);
  float lagoonBed = wide.r * .62 + patch_.r * .38 + .09 * smoothstep(500., 1500., -m.y) + .05 * smoothstep(300., 1200., -m.x) - .5 * smoothstep(420., 250., round_);
  float lagoon = smoothstep(.555, .575, lagoonBed) * smoothstep(-90., -150., shore);
  float mud = smoothstep(.52, .56, lagoonBed) * smoothstep(-60., -150., shore) * step(300., round_);
  tone = mix(tone, vec3(.2, .17, .105), mud * .7);
  float ring = lineAt(round_ - 268., 3.5, unit);
  float road = lineAt(m.x + 292. + 40. * (wide.g - .5) * smoothstep(300., 2000., abs(m.y)), 4.5, unit) * step(150., abs(m.y));
  float crawler = max(lineAt(m.y - 14., 5.5, unit), lineAt(m.y + 14., 5.5, unit)) * step(m.x, -200.);
  float causeway = lineAt(m.y - .55 * m.x - 900., 5., unit) * step(m.x, 250.);
  float paved = clamp(max(max(ring, road), max(crawler, causeway)), 0., 1.);
  lagoon *= 1. - paved;
  tone = mix(tone, vec3(.24, .22, .18) * (.8 + .4 * leaf.r), paved * .85);
  float dune = smoothstep(-52., -20., shore + (bush.r - .5) * 40.);
  vec3 sand = SAND * (.82 + .3 * leaf.r);
  tone = mix(tone, sand, dune);
  float wet = smoothstep(-6., 4., shore + (patch_.a - .5) * 14.);
  tone = mix(tone, sand * .45, wet * dune);
  float sea = smoothstep(2., 8., shore);
  float shallow = exp(-max(shore, 0.) / 210.);
  vec3 water = mix(vec3(.006, .048, .092), vec3(.045, .24, .25), shallow * .9);
  water = mix(water, vec3(.028, .044, .04), lagoon * (1. - sea));
  float surf = 0.;
  if (shore > -4. && shore < 170.) {
    float set = shore + 26. * (patch_.r - .5) + 9. * (bush.r - .5);
    surf = smoothstep(.62, .95, sin(set * .115)) * smoothstep(140., 20., shore) * smoothstep(.42, .6, bush.g + .25 * (leaf.r - .5));
    surf = max(surf, smoothstep(7., 3., abs(shore - 4.)) * .8);
  }
  float whole = max(sea, lagoon);
  tone = mix(tone, water, whole);
  tone = mix(tone, vec3(.8), clamp(surf, 0., 1.) * sea);
  float bump = (bush.g * 1.8 + leaf.r * .8) * woody * (1. - paved) * (1. - dune);
  return Land(tone, whole * (1. - surf * .8), bump, max(paved, dune));
}
`;
