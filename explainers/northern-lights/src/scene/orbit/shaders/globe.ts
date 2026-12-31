import { EARTH_KM } from '../../../model';
import { NIGHT_EARTH } from '../../../theme';
import { AURORA_FILM } from '../../aurora';
import { AIRGLOW_KM, LIFT_KM } from '../constants';
import { GRAIN, NOISE, f, tone } from './glsl';

export const GLOBE_VERTEX = /* glsl */ `
uniform mat3 uBack;
varying vec3 vWay;
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  vWay = uBack * vec3(position.xy, 1.);
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

const MAPS = /* glsl */ `
uniform sampler2D uLand;
uniform sampler2D uLights;
uniform sampler2D uNearLights;
uniform vec4 uNearBox;
uniform vec3 uTexels;
struct Spot { vec2 at; vec2 across; vec2 down; float level; };
vec2 mapAt(vec3 g) { return vec2(atan(-g.z, g.x) * ${f(1 / (2 * Math.PI))} + .5, acos(clamp(g.y, -1., 1.)) * ${f(1 / Math.PI)}); }
vec2 wrapped(vec2 step_) { return vec2(step_.x - floor(step_.x + .5), step_.y); }
vec2 frayed(vec2 at) {
  vec2 p = at * vec2(2., 1.) * 900.;
  vec2 q = sin(p.yx * 1.3 + 1.7 * sin(p * .7));
#ifndef PLAIN
  q += .6 * sin(p.yx * 3.1 + 2.3 * sin(p * 1.9 + 1.)) + .4 * sin(p.yx * 7.3 + 2. * sin(p * 5.1));
#endif
  return q * vec2(.5, 1.) * .00016;
}
Spot spotOf(vec3 g) {
  vec2 at = mapAt(g);
  vec2 across = wrapped(dFdx(at)) * GRAZING;
  vec2 down = wrapped(dFdy(at)) * GRAZING;
  vec2 wide = across * vec2(1., .5), tall = down * vec2(1., .5);
  return Spot(at, across, down, .5 * log2(max(dot(wide, wide), dot(tall, tall)) + 1e-14));
}
#ifdef PLAIN
vec4 read(sampler2D map, Spot spot, float texels, float blur) { return textureLod(map, spot.at, spot.level + texels + blur); }
#else
vec4 read(sampler2D map, Spot spot, float texels, float blur) { return textureGrad(map, spot.at, spot.across * exp2(blur), spot.down * exp2(blur)); }
#endif
float nearly(vec2 at) {
  vec2 degrees = vec2(at.x - .5, .5 - at.y) * vec2(360., 180.);
  vec2 inside = smoothstep(vec2(0.), vec2(2.), degrees - uNearBox.xy) * smoothstep(vec2(0.), vec2(2.), uNearBox.zw - degrees);
  return inside.x * inside.y;
}
Spot closer(Spot spot) {
  vec2 size = uNearBox.zw - uNearBox.xy;
  vec2 degrees = vec2(spot.at.x - .5, .5 - spot.at.y) * vec2(360., 180.);
  vec2 scale = vec2(360., 180.) / size;
  return Spot(vec2(degrees.x - uNearBox.x, uNearBox.w - degrees.y) / size, spot.across * scale, spot.down * scale, spot.level);
}
vec2 townAt(Spot spot) {
  float near = nearly(spot.at);
#ifdef PLAIN
  if (near > .5) return vec2(max(read(uNearLights, closer(spot), uTexels.z, -.6).r - .03, 0.) * 1.7, 0.);
  return vec2(max(read(uLights, spot, uTexels.y, -.6).r - .035, 0.), 0.);
#else
  vec2 town = near < 1. ? max(vec2(read(uLights, spot, uTexels.y, 0.).r, read(uLights, spot, uTexels.y, 2.8).r) - vec2(.035, .012), 0.) : vec2(0.);
  if (near <= 0.) return town;
  Spot fine = closer(spot);
  return mix(town, max(vec2(read(uNearLights, fine, uTexels.z, 0.).r, read(uNearLights, fine, uTexels.z, 3.2).r) - vec2(.03, .012), 0.) * 1.7, near);
#endif
}
`;

const GROUND = /* glsl */ `
${NOISE}
uniform vec3 uSun;
uniform mat4 uClip;
vec3 auroraOver(vec3 g) {
  vec4 clip = uClip * vec4(g * ${f(1 + LIFT_KM / EARTH_KM)}, 1.);
  vec2 at = clip.xy / clip.w * .5 + .5;
  vec2 inside = smoothstep(vec2(-.02), vec2(.12), at) * smoothstep(vec2(1.02), vec2(.88), at);
  if (inside.x * inside.y <= 0.) return vec3(0.);
#ifdef PLAIN
  vec3 sum = textureLod(uGlow, at + vec2(0., uFilm.w * .1), 0.).rgb * 3.;
#else
  vec3 sum = textureLod(uGlow, at - vec2(.045, .012), 0.).rgb + textureLod(uGlow, at + vec2(.045, -.012), 0.).rgb
    + textureLod(uGlow, at + vec2(0., .02 + uFilm.w * .25), 0.).rgb;
#endif
  sum *= inside.x * inside.y / 3.;
  return sum * sum / (sum + .5);
}
vec3 landAt(vec3 g, Spot spot) {
  vec2 at = spot.at + frayed(spot.at);
  vec3 land = read(uLand, Spot(at, spot.across, spot.down, spot.level), uTexels.x, 0.).rgb;
  if (g.y > .74) land = max(land, textureLod(uLand, at, max(spot.level + uTexels.x, 3.)).rgb * .92 * smoothstep(.74, .82, g.y));
#ifndef PLAIN
  vec2 plane = vec2(at.x * 2. * max(length(g.xz), .05), at.y);
  float stride = length(spot.down) + length(spot.across);
  vec3 seen = smoothstep(vec3(.7), vec3(.25), stride * vec3(1300., 3700., 9000.));
  vec3 flecks = (vec3(noise(plane * 1300.), noise(plane * 3700.), noise(plane * 9000.)) - .5) * seen;
  float bent = noise(plane * 900. + 3.) + .5 * noise(plane * 2100.);
  float forest = smoothstep(.6, .2, land.g) * smoothstep(.01, .06, land.g);
  float lakes = smoothstep(.0, .22, flecks.x * .6 + flecks.y * .5) * seen.x;
  float ice = smoothstep(.1, .18, land.b - land.r) * smoothstep(.3, .5, land.g);
  float leads = pow(1. - abs(2. * noise(plane * vec2(620., 380.) + bent * 2.) - 1.), 14.) * smoothstep(.5, .75, noise(plane * 260. + 31.)) * seen.x;
  land *= 1. + forest * (lakes * .5 - .14 * seen.x + flecks.y * .4 + flecks.z * .6) + (1. - forest) * (flecks.x * .1 + flecks.y * .14 + flecks.z * .12);
  land *= 1. - ice * leads * .4;
#endif
  return land;
}
vec3 groundAt(vec3 g, vec3 way, Spot spot) {
  vec3 land = landAt(g, spot);
  float snow = dot(land, vec3(.3, .5, .2));
  float facing = max(dot(g, -way), 0.);
  float rim = 1. - facing;
  float up = dot(g, uSun);
  float night = smoothstep(.02, -.13, up);
  vec3 light = ${tone(NIGHT_EARTH.sea, 0.3)} + mix(vec3(snow), land, .45) * (.3 + .7 * snow) * vec3(.0125, .0215, .043);
  light *= .55 + .45 * facing;
  vec3 lit = auroraOver(g) * uShown;
  light += lit * (land * snow + .03) * uFilm.w * vec3(.8, 1., .9);
  vec2 town = townAt(spot);
  vec3 lamp = mix(vec3(1., .44, .13), ${tone('#ffe2b0')}, smoothstep(.12, .8, town.x));
  light += (lamp * (town.x * town.x * 2.6 + town.x * .5) + vec3(1., .5, .2) * town.y * (.16 + .34 * snow)) * night * (.4 + .6 * facing);
  float day = max(up, 0.);
  vec3 sunny = mix(land * vec3(.6, .78, 1.), vec3(.10, .27, .74), .3 + .6 * rim * rim) * (1.5 * smoothstep(0., .5, up) + .06 * smoothstep(-.1, .06, up));
  vec3 dusk = vec3(.02, .045, .13) * smoothstep(-.24, .02, up);
  light += sunny * (.35 + day) + dusk * (.4 + snow);
  light += ${tone(NIGHT_EARTH.airglow, 0.0012)} * night / (facing + .12);
  light += mix(vec3(.0016, .0036, .0095), vec3(.12, .3, .8) * smoothstep(-.1, .3, up), smoothstep(-.2, .1, up)) * pow(rim, 5.);
  return light;
}
`;

const AIR = /* glsl */ `
float glowLine(float km, float wide) {
  float x = (km - ${f(AIRGLOW_KM)}) / wide;
  return x > 0. ? exp(-x * x) : .72 * exp(-x * x * .5) + .28 / (1. - .5 * x);
}
vec3 airAt(float km, float fine, vec3 over, float ahead) {
  float up = dot(over, uSun);
  float lit = smoothstep(-.14, .1, up);
  float wide = max(5., fine * .8);
  vec3 light = ${tone(NIGHT_EARTH.airglow)} * glowLine(km, wide) * (5. / wide) * mix(.055, .0, lit);
  light += vec3(.3, .05, .03) * exp(-(km - 250.) * (km - 250.) / 5600.) * .007 * (1. - lit) * ahead;
  float tall = max(9., fine * .95);
  float thick = exp(-max(km, 0.) / tall);
  light += vec3(.0022, .0052, .0145) * exp(-max(km, 0.) / max(26., fine)) * (1. - lit);
  vec3 dawn = mix(vec3(1., .34, .1) * .35, ${tone(NIGHT_EARTH.airDay)} * vec3(.5, .8, 1.15), smoothstep(-.06, .12, up));
  light += dawn * lit * (thick * 1.5 + .16 * exp(-max(km, 0.) / (tall * 4.)));
  return light;
}
`;

export const GLOBE_FRAGMENT = /* glsl */ `
uniform vec3 uEye;
uniform float uPixel;
uniform float uShown;
uniform sampler2D uPicture;
uniform sampler2D uGlow;
uniform vec4 uFilm;
uniform float uPure;
varying vec3 vWay;
varying vec2 vAt;
${GRAIN}
${MAPS}
${GROUND}
${AIR}
${AURORA_FILM}
uniform vec2 uPictureSize;
vec3 smoothly(vec2 at) {
  vec2 place = at * uPictureSize - .5;
  vec2 cell = floor(place), part = place - cell;
  vec2 low = part * (part * (.5 - part / 6.) - .5) + 1. / 6.;
  vec2 middle = part * part * (part * .5 - 1.) + 2. / 3.;
  vec2 top = part * part * part / 6.;
  vec2 first = low + middle, last = 1. - first;
  vec2 a = (cell - .5 + middle / first) / uPictureSize;
  vec2 b = (cell + 1.5 + top / last) / uPictureSize;
  return (texture2D(uPicture, a).rgb * first.x + texture2D(uPicture, vec2(b.x, a.y)).rgb * last.x) * first.y
    + (texture2D(uPicture, vec2(a.x, b.y)).rgb * first.x + texture2D(uPicture, b).rgb * last.x) * last.y;
}
vec3 filmed(vec3 light) {
  float lead = (light.g - light.r) / max(light.g + light.r, 1e-4);
  float warm = smoothstep(.85, .5, light.b / max(light.r, 1e-4));
  vec3 many = auroraFilm(light) * mix(vec3(1.), vec3(.95, .45, .6), smoothstep(-.1, -.7, lead) * warm);
  if (uPure * warm <= 0.) return many;
  float red = smoothstep(.5, -.45, lead) * warm;
  vec3 split = mix(vec3(.1, 1., .42), vec3(.95, .06, .13), red) * max(light.r, light.g) * (1. - 1.3 * red * (1. - red));
  return mix(many, auroraFilm(split), uPure * warm * smoothstep(.95, .7, lead));
}
void main() {
  vec3 way = normalize(vWay);
  float closest = -dot(uEye, way);
  vec3 nearest = uEye + way * closest;
  float beside = length(nearest);
  float fine = uPixel * max(closest, .05);
  float covered = closest > 0. ? smoothstep(fine * .6, -fine * .6, beside - 1.) : 0.;
  float root = sqrt(max(1. - beside * beside, 0.));
  vec3 over = nearest / beside;
  vec3 g = beside < 1. ? normalize(uEye + way * (closest - root)) : over;
  Spot spot = spotOf(g);
  vec3 light = vec3(.0005, .0009, .0026);
  if (closest > 0. && covered < 1.) light += airAt((beside - 1.) * ${f(EARTH_KM)}, fine * ${f(EARTH_KM)}, over, smoothstep(0., .3, closest));
  if (covered > 0.) light = mix(light, groundAt(g, way, spot), covered);
  vec3 seen = 1. - exp(-light * 2.3);
  vec3 glow = texture2D(uGlow, vAt).rgb;
  float glows = glow.r + glow.g + glow.b;
  if (glows > .002) {
    vec3 bright = (smoothly(vAt) + glow * uFilm.z) * uShown;
    float full = max(bright.r, max(bright.g, bright.b));
    vec3 aurora = filmed(bright * (full + .02) / (full + .02 + uFilm.y) * (1. + uFilm.x / (1. + full)));
    seen = 1. - (1. - seen) * (1. - aurora * smoothstep(.002, .03, glows));
  }
  gl_FragColor = vec4(seen, 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grainAt(gl_FragCoord.xy) - .5) / 255.;
}
`;
