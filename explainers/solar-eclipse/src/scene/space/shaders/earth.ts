import { LAND, SPACE } from '../../../theme';
import { LEFT_AT } from '../../shadowGlsl';
import { DEVELOP, DITHER, FINISH, MAPPED, toneOf } from './glsl';
import { SUNLIGHT } from './light';

export const EARTH_VERTEX = /* glsl */ `
varying vec3 vPlace;
varying vec3 vOut;
varying vec3 vGround;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.);
  vPlace = place.xyz;
  vGround = normal;
  vOut = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * place;
}
`;

export const EARTH_FRAGMENT = /* glsl */ `
uniform sampler2D uWhole;
uniform sampler2D uTrack;
uniform sampler2D uWholeWas;
uniform sampler2D uTrackWas;
uniform sampler2D uWeather;
uniform sampler2D uWeatherWas;
uniform sampler2D uCities;
uniform vec4 uTrackBox;
uniform float uDressed;
uniform float uDrift;
uniform float uBold;
uniform vec3 uSun;
varying vec3 vPlace;
varying vec3 vOut;
varying vec3 vGround;
${LEFT_AT}
${DITHER}
${DEVELOP}
${SUNLIGHT}
const vec3 DEEP = vec3(.0045, .021, .058);
const vec3 SHELF = vec3(.018, .085, .115);
const vec3 ICE = vec3(.56, .64, .7);
const float SOFT = 3.;
const vec2 STREAKS = vec2(5., 8.);
const vec2 FLECKS = vec2(19., 31.);
const vec2 BLOWN = vec2(.0034, .0012);
const vec3 LAMP = ${toneOf(SPACE.cityLight)};
const vec3 CLOUD = ${toneOf(LAND.cloud)};

${MAPPED}
vec3 pictureAt(sampler2D whole, sampler2D track, vec2 at, vec2 across, vec2 down) {
  vec3 wide = textureGrad(whole, at, across, down).rgb;
  vec2 degrees = vec2(at.x - .5, .5 - at.y) * vec2(360., 180.);
  vec2 inside = smoothstep(vec2(0.), vec2(1.5), degrees - uTrackBox.xy)
    * smoothstep(vec2(0.), vec2(1.5), uTrackBox.zw - degrees);
  float near = inside.x * inside.y;
  if (near <= 0.) return wide;
  vec2 size = uTrackBox.zw - uTrackBox.xy;
  vec2 spot = vec2(degrees.x - uTrackBox.x, uTrackBox.w - degrees.y) / size;
  vec2 scale = vec2(360., 180.) / size;
  return mix(wide, textureGrad(track, spot, across * scale, down * scale).rgb, near);
}

vec4 skyAt(vec2 at, vec2 across, vec2 down) {
  vec4 sky = textureGrad(uWeather, at, across, down);
  return uDressed < 1. ? mix(textureGrad(uWeatherWas, at, across, down), sky, uDressed) : sky;
}

void main() {
  vec3 n = normalize(vOut);
  vec3 g = normalize(vGround);
  vec3 toEye = normalize(cameraPosition - vPlace);
  float up = n.z;
  float facing = max(dot(n, toEye), 0.);
  float left = pow(leftAt(vPlace), uBold);

  vec2 at = mapAt(g);
  vec2 across = wrapped(dFdx(at));
  vec2 down = wrapped(dFdy(at));

  vec3 picture = pictureAt(uWhole, uTrack, at, across, down);
  if (uDressed < 1.) picture = mix(pictureAt(uWholeWas, uTrackWas, at, across, down), picture, uDressed);
  vec3 tint = sqrt(picture);
  float water = smoothstep(-.03, .1, tint.b - tint.r) * (1. - smoothstep(.5, .8, tint.r));
  vec3 shore = sqrt(textureLod(uWhole, at, 4.2).rgb);
  float shelf = smoothstep(.02, .42, max(shore.r, shore.g) - .04) * water;

  float bright = dot(picture, vec3(.3, .55, .15));
  vec3 land = mix(vec3(bright), picture, .88) * vec3(1.02, .88, .7) / (1. + .95 * bright);
  vec2 drift = vec2(uDrift, 0.);
  float close = textureGrad(uWeather, tiled(at + drift, STREAKS), across * STREAKS * SOFT, down * STREAKS * SOFT).b - .5;
#ifdef PLAIN
  float tiny = 0.;
#else
  float tiny = textureGrad(uWeather, tiled(at + drift, FLECKS), across * FLECKS, down * FLECKS).b - .5;
#endif
  land *= 1. + close * .45 + tiny * .18;
  vec4 sky = skyAt(at + drift + close * BLOWN, across, down);

  vec3 sun = sunAt(up);
  vec3 fill = vec3(.05, .085, .15) * smoothstep(-.12, .35, up);
  vec3 sea = mix(DEEP, SHELF, shelf * .75) + max(picture - vec3(.0035, .0035, .033), 0.) * water * .5;
  vec3 half_ = normalize(toEye + vec3(0., 0., 1.));
  float shine = max(dot(half_, n), 0.);
  float rough = 1. + close * 1.6 + tiny * .8;
  float glint = (pow(shine, 14.) * .042 + pow(shine, 70.) * .05) * rough;
  float mirror = .02 + .98 * pow(1. - facing, 5.);
  sea = sea * (sun * max(up, 0.) + fill) + sun * vec3(1., .94, .82) * glint * smoothstep(0., .2, up) + fill * mirror * .25;
  vec3 ground = mix(land * (sun * max(up, 0.) + fill), sea, water);
  float ice = sky.g * water * (.82 + tiny * .5 + close * .5);
  ground = mix(ground, ICE * (sun * max(up, 0.) + fill), clamp(ice, 0., 1.));

  vec2 beyond = wrapped(mapAt(normalize(g + normalize(uSun - g * up + 1e-4) * .0055)) - at);
  float ahead = skyAt(at + drift + beyond, across * 2., down * 2.).r;
  float body = sky.r;
  float grain = close * .8 + tiny * .16;
  float thick = body + grain * (.08 * smoothstep(.0, .12, body) + 1.9 * body * (1. - body));
  float all = smoothstep(.04, .86, thick) * .97;
  float low = clamp(sky.a * 1.15 + grain * .9 * sky.a, 0., 1.) * water * (1. - .6 * shelf) * .45;
  all = 1. - (1. - all) * (1. - low);
  float relief = clamp((body - ahead) * 1.5 + grain * .6, -.45, .5);
  ground *= 1. - .6 * smoothstep(.15, .75, ahead) * smoothstep(0., .25, up);
  vec3 white = CLOUD * (sun * (.16 + .95 * max(up, 0.)) * (.8 + .18 * body + relief * (1.1 - .6 * up)) + fill * 1.5);
  vec3 light = mix(ground, white, all);

  float amount = .03 / (facing + .045);
  float rim = 1. - facing;
  light = light * exp(-LIMB * amount * .2) + airGlow(amount, up, 0.) * mix(.3, .95, rim * rim * rim * rim * rim);
  light *= eclipsed(left);
  light += vec3(.034, .0165, .0085) * rimAt(left) * smoothstep(0., .3, up);

  float dark = smoothstep(.04, -.12, up);
  float lamps = dark + .025 * smoothstep(.003, .0, left);
  if (lamps > 0.) {
    float town = textureGrad(uCities, at, across, down).r * uDressed;
    town *= .45 + 3. * max(close * .7 + tiny * .8 + .12, 0.);
    light += LAMP * town * (.35 + town) * lamps * (1. - all * .85) * 1.5;
    light += vec3(.0012, .0022, .005) * dark * (1. + 3. * all);
  }
  gl_FragColor = vec4(developed(light), 1.);
  ${FINISH}
}
`;
