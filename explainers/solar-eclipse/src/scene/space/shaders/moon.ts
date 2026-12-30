import { MOON } from '../../../theme';
import { DEVELOP, DITHER, FINISH, MAPPED, toneOf } from './glsl';

export const MOON_VERTEX = /* glsl */ `
varying vec3 vPlace;
varying vec3 vGround;
varying mat3 vTurn;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.);
  vPlace = place.xyz;
  vGround = normal;
  vTurn = mat3(modelMatrix);
  gl_Position = projectionMatrix * viewMatrix * place;
}
`;

export const MOON_FRAGMENT = /* glsl */ `
uniform sampler2D uColour;
uniform sampler2D uRelief;
uniform sampler2D uColourWas;
uniform sampler2D uReliefWas;
uniform float uDressed;
varying vec3 vPlace;
varying vec3 vGround;
varying mat3 vTurn;
${DITHER}
${DEVELOP}
${MAPPED}
const vec3 EARTHSHINE = ${toneOf(MOON.earthshine)};
const vec2 TEXEL = vec2(1. / 1440., 1. / 720.);

float heightAt(sampler2D map, vec2 at, vec2 across, vec2 down) {
  return textureGrad(map, at, across, down).r;
}
vec2 slopeAt(sampler2D map, vec2 at, vec2 reach, vec2 across, vec2 down) {
  float here = heightAt(map, at, across, down);
  return vec2(heightAt(map, at + vec2(reach.x, 0.), across, down), heightAt(map, at - vec2(0., reach.y), across, down)) - here;
}
void main() {
  vec3 g = normalize(vGround);
  vec2 at = mapAt(g);
  vec2 across = wrapped(dFdx(at));
  vec2 down = wrapped(dFdy(at));
  float squeeze = max(sqrt(1. - g.y * g.y), .12);
  vec2 pixel = max(vec2(length(vec2(across.x, down.x)), length(vec2(across.y, down.y))) * .8, TEXEL * vec2(1. / squeeze, 1.) * .7);
  vec2 slope = slopeAt(uRelief, at, pixel, across, down) / (pixel * vec2(squeeze, .5)) * .0068;
  float fine = 5.;
  vec2 fold = vec2(1., sign(.5 - fract(at.y * fine * 1.136)) * -1.);
  slope += fold * slopeAt(uRelief, tiled(at, vec2(fine)), pixel * fine, across * fine, down * fine) / (pixel * vec2(squeeze, .5)) * .0015;
  vec3 colour = textureGrad(uColour, at, across, down).rgb;
  if (uDressed < 1.) colour = mix(textureGrad(uColourWas, at, across, down).rgb, colour, uDressed);
  vec3 east = normalize(cross(vec3(0., 1., 0.), g));
  vec3 north = cross(g, east);
  vec3 bent = normalize(g - (east * slope.x + north * slope.y));
  vec3 n = normalize(vTurn * bent);
  vec3 smooth_ = normalize(vTurn * g);
  vec3 toEye = normalize(cameraPosition - vPlace);
  float lit = max(n.z, 0.) * smoothstep(-.06, .08, smooth_.z);
  float seen = max(dot(smooth_, toEye), .05);
  float dusty = lit / (lit + seen) * 1.1 + lit * .45;
  colour = pow(colour, vec3(1.75)) * vec3(1.3, 1.25, 1.17);
  vec3 light = colour * dusty * 1.15;
  light += colour * EARTHSHINE * (.012 + .05 * max(-n.z, 0.));
  gl_FragColor = vec4(developed(light), 1.);
  ${FINISH}
}
`;
