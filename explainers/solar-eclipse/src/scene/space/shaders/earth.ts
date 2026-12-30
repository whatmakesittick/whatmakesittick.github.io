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
uniform sampler2D uCities;
uniform vec4 uTrackBox;
uniform float uDressed;
uniform float uDrift;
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

void main() {
  vec3 n = normalize(vOut);
  vec3 g = normalize(vGround);
  vec3 toEye = normalize(cameraPosition - vPlace);
  float up = n.z;
  float facing = max(dot(n, toEye), 0.);
  float left = leftAt(vPlace);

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
  vec4 sky = textureGrad(uWeather, at + drift, across, down);
  float close = textureGrad(uWeather, tiled(at + drift, 7.), across * 7., down * 7.).b - .5;
#ifdef PLAIN
  float tiny = 0.;
#else
  float tiny = textureGrad(uWeather, tiled(at + drift, 31.), across * 31., down * 31.).b - .5;
#endif
  land *= 1. + close * .45 + tiny * .18;

  vec3 sun = sunAt(up);
  vec3 fill = vec3(.05, .085, .15) * smoothstep(-.12, .35, up);
  vec3 sea = mix(DEEP, SHELF, shelf * .75) + max(picture - vec3(.0035, .0035, .033), 0.) * water * .5;
  vec3 half_ = normalize(toEye + vec3(0., 0., 1.));
  float shine = max(dot(half_, n), 0.);
  float rough = 1. + (close + tiny) * .5;
  float glint = (pow(shine, 60.) * .1 + pow(shine, 420.) * .34) * rough;
  float mirror = .02 + .98 * pow(1. - facing, 5.);
  sea = sea * (sun * max(up, 0.) + fill) + sun * glint * smoothstep(0., .2, up) + fill * mirror * .25;
  vec3 ground = mix(land * (sun * max(up, 0.) + fill), sea, water);

  vec2 beyond = wrapped(mapAt(normalize(g + normalize(uSun - g * up + 1e-4) * .0055)) - at);
  float ahead = textureGrad(uWeather, at + drift + beyond, across, down).r;
  float grain = close * .42 + tiny * .17;
  float thick = sky.r + grain;
  float body = max(thick - .4, 0.);
  float cover = 1. - exp(-body * body * 26. - body * 1.2);
  float veil = 1. - exp(-max(sky.g + close * .3 + tiny * .1, 0.) * .85);
  float all = 1. - (1. - cover) * (1. - veil);
  float relief = clamp((sky.r - ahead) * 2.6 + grain * .5, -.45, .5);
  ground *= 1. - .55 * smoothstep(.4, .75, ahead) * smoothstep(0., .25, up);
  vec3 white = CLOUD * (sun * (.16 + .95 * max(up, 0.)) * (.74 + .24 * min(body * 3., 1.) + relief * (1.15 - .6 * up)) + fill * 1.5);
  vec3 light = mix(ground, white, all);

  float amount = .03 / (facing + .045);
  float rim = 1. - facing;
  light = light * exp(-LIMB * amount * .2) + airGlow(amount, up, 0.) * mix(.3, .95, rim * rim * rim * rim * rim);
  light *= eclipsed(left);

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
