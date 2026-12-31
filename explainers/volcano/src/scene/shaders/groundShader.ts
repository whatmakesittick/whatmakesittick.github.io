import { BLOCK, placeOf } from '../../model';
import { DRAWING, ROCK } from '../../theme';
import { OUTER } from '../constants';
import {
  AIR_GLSL,
  FIRELIGHT_GLSL,
  FIRE_GLSL,
  LAND_GLSL,
  SCALE_GLSL,
  SEEN_GLSL,
  SKY_GLSL,
  UNIT_M,
  f,
  rgb,
  shown,
  vec,
} from './glsl';
import { FLOOR_GLSL } from './lavaShader';

const [LOA_X, LOA_Y, LOA_Z] = placeOf(19.475, -155.608, 4169);

const PLAIN_GLSL = /* glsl */ `
float plainAt(vec2 p, float away) {
  float slope = max(1. - distance(p, ${vec(LOA_X, LOA_Z)}) / 300., 0.);
  float loa = ${(LOA_Y * 0.62).toFixed(2)} * slope * slope * (1.6 - .6 * slope);
  return loa - .9 - away * .012 * smoothstep(-.6, .6, p.y / (abs(p.x) + abs(p.y) + 1.));
}
`;

export const GROUND_VERTEX = /* glsl */ `
${LAND_GLSL}
${PLAIN_GLSL}
varying vec3 vAt;
void main() {
  vec2 p = position.xz;
  vec2 near = inBox(p);
  float away = distance(p, near);
  float y = texture(uRelief, onMap(near)).r;
  y = mix(y, plainAt(p, away), smoothstep(0., 26., away)) + liftAt(p);
  vAt = vec3(p.x, y, p.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}
`;

export const GROUND_FRAGMENT = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${SKY_GLSL}
${LAND_GLSL}
${SEEN_GLSL}
${FIRE_GLSL}
${FIRELIGHT_GLSL}
${FLOOR_GLSL}
uniform sampler2D uShade;
uniform sampler2D uColours;
uniform float uLaid;
varying vec3 vAt;
void main() {
  vec2 p = vAt.xz;
  vec2 near = inBox(p);
  float away = distance(p, near);
  float pixel = max(length(fwidth(p)), 1e-4);
  float cover = uCut < ${f(BLOCK.south)} ? clamp((uCut - p.y) / fwidth(p.y) + .5, 0., 1.) : 1.;
  if (away > 0.) {
    float ragged = texture(uNoise, vec3(p * .013, .2)).g;
    cover = step(away, uPlain * (.6 + .8 * ragged)) * step(.01, uPlain);
  }
  if (cover < .1) discard;
  vec3 look = vAt - cameraPosition;
  float far = length(look);
  vec3 d = look / far;
  vec4 relief = texture(uRelief, onMap(near));
  vec4 shade = texture(uShade, onMap(near));
  float inside = 1. - smoothstep(0., 7., away);
  vec4 broad = texture(uNoise, vec3(p * .031, .37));
  vec4 fine = texture(uNoise, vec3(p * .31, .61));
  vec4 grit = texture(uNoise, vec3(p * 1.9, .13));
  vec3 n = vec3(-relief.y * inside, 1., -relief.z * inside);
  float steep = length(n.xz);
  n.xz += ((fine.ga - .5) * .5 + (grit.ga - .5) * .5) * (.35 + .8 * min(steep, 1.));
  n = normalize(n);
  float mottled = .55 + .5 * broad.g + .5 * (fine.a - .5) + .5 * (grit.a - .5);
  vec3 rock = mix(${rgb(ROCK.plain)}, ${rgb(ROCK.tephra)}, smoothstep(.3, .7, broad.g));
  rock = mix(rock, ${rgb(ROCK.crustOld)}, smoothstep(.35, 1., steep));
  vec3 photo = away > 0. ? textureLod(uColours, onMap(near), 1.5 + min(away * .7, 6.)).rgb : texture(uColours, onMap(near)).rgb;
  float patches = texture(uNoise, vec3(p * .0043, .71)).g * .6 + texture(uNoise, vec3(p.yx * .0011, .33)).g * .4;
  vec3 wild = mix(${rgb(ROCK.plain)}, ${rgb('#3f4427')}, smoothstep(.38, .62, patches)) * .8;
  photo = mix(vec3(dot(photo, vec3(.3, .6, .1))), photo, .72);
  photo = mix(photo * 1.15, wild, smoothstep(4., 30., away));
  rock = mix(rock * mottled * 1.3, photo * (.45 + .75 * mottled), uLaid);
  rock *= clamp(1. + relief.a * 1.4 * inside, .45, 1.35);
  Floor floor_ = floorAt(p, relief.r, pixel);
  rock = mix(rock, floor_.tone, floor_.cover);
  vec3 light = uSunTone * max(dot(n, uSun), 0.) * mix(1., shade.r, inside);
  light += mix(uEarthTone, uSkyTone, .5 + .5 * n.y);
  light += fireReach(vAt * ${UNIT_M}, n, .35, 260000.) * mix(.1, 1., shade.g) * 7.;
  light += uRoom * (vec3(.5, .52, .6) * max(dot(n, normalize(vec3(-.5, .62, .6))), 0.) + .06);
  vec3 tone = seen(rock * light);
  tone = mix(tone, fireTone(floor_.heat * mix(.86, 1.1, uNight)), floor_.glow);
  tone = mix(hazed(tone, d, far * ${UNIT_M}), skyAt(d), smoothstep(.45, .95, length(p) / ${f(OUTER)}));
  gl_FragColor = vec4(tone, cover);
}
`;

export const GLASS_VERTEX = GROUND_VERTEX;

export const GLASS_FRAGMENT = /* glsl */ `
${LAND_GLSL}
uniform highp sampler3D uNoise;
uniform float uShare;
varying vec3 vAt;
void main() {
  vec2 p = vAt.xz;
  vec4 relief = texture(uRelief, onMap(p));
  vec3 n = normalize(vec3(-relief.y, 1., -relief.z));
  vec3 d = normalize(cameraPosition - vAt);
  float rim = pow(1. - abs(dot(n, d)), 3.);
  vec2 edge = min(p - uBox.xy, uBox.xy + 1. / uBox.zw - p);
  float line = 1. - smoothstep(.5, 1.8, min(edge.x, edge.y) / fwidth(p.x));
  float contour = abs(fract(vAt.y * 4. + .5) - .5) / max(fwidth(vAt.y * 4.), .02);
  float slope = clamp(length(relief.yz) * 1.6, 0., 1.);
  float share = .1 + .3 * rim + .3 * slope + .14 * (1. - smoothstep(.6, 1.4, contour)) + .5 * line;
  gl_FragColor = vec4(mix(vec3(.42, .5, .6), ${shown(DRAWING.line)}, .35 + .4 * line), clamp(share, 0., .8) * uShare);
}
`;
