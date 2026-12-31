import { BLOCK } from '../../model';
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
} from './glsl';
import { FLOOR_GLSL } from './lavaShader';

const HAZE_DEEP = 9;

const HAZE_GLSL = /* glsl */ `
float thinned(float high) {
  float deep = max(high, .01) / ${f(HAZE_DEEP)};
  return (1. - exp(-deep)) / deep;
}
`;

const PLAIN_GLSL = /* glsl */ `
float plainAt(vec2 p, float away) {
  return -.6 - away * .012 * smoothstep(-.6, .6, p.y / (abs(p.x) + abs(p.y) + 1.));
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
  float y = texture(uRelief, onMap(mirrored(p))).r;
  y = mix(y, plainAt(p, away), smoothstep(1., 20., away)) + liftAt(p);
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
${HAZE_GLSL}
uniform sampler2D uShade;
uniform sampler2D uColours;
uniform float uLaid;
varying vec3 vAt;
void main() {
  vec2 p = vAt.xz;
  vec2 near = inBox(p);
  float away = distance(p, near);
  float pixel = max(sqrt(length(dFdx(p)) * length(dFdy(p))) * 1.3, 1e-4);
  float cover = uCut < ${f(BLOCK.south)} ? clamp((uCut - p.y) / fwidth(p.y) + .5, 0., 1.) : 1.;
  if (away > 0.) {
    float ragged = uPlain < ${f(OUTER)} ? noiseBy(vec3(p * .013, .2), pixel * .013).g : .5;
    cover = step(away, uPlain * (.6 + .8 * ragged)) * step(.01, uPlain);
  }
  if (cover < .1) discard;
  vec3 look = vAt - cameraPosition;
  float far = length(look);
  vec3 d = look / far;
  float inside = 1. - smoothstep(0., 12., away);
  vec4 broad = noiseBy(vec3(p * .031, .37), pixel * .031);
  vec4 fine = noiseBy(vec3(p * .31, .61 + slant(p)), pixel * .31);
  vec4 grit = pixel < .3 ? noiseBy(vec3(p * 1.9, dot(p, vec2(.43, -.61))), pixel * 1.9) : vec4(.5);
  grit = mix(vec4(.5), grit, smoothstep(.09, .03, pixel));
  vec4 relief = vec4(-1., 0., 0., 0.);
  vec4 shade = vec4(1.);
  vec3 photo = vec3(0.);
  if (inside > 0.) {
    vec2 same = onMap(mirrored(p));
    relief = textureLod(uRelief, same, 0.);
    relief.yz *= inside * mix(vec2(1.), vec2(-1.), step(.001, abs(p - near)));
    shade = textureLod(uShade, onMap(near), 0.);
    vec2 texels = vec2(textureSize(uColours, 0)) * uBox.zw;
    float spread = sqrt(length(dFdx(p) * texels) * length(dFdy(p) * texels)) * (1. + .2 * away);
    photo = textureLod(uColours, same, log2(max(spread, 1.)) - .25).rgb;
    float bright = dot(photo, vec3(.3, .6, .1));
    photo = max(mix(vec3(bright), photo, 1.15), 0.) * 1.5 + vec3(.004);
    photo /= 1. + 9. * max(max(photo.g, bright) - .06, 0.);
    photo *= mix(1., .02 / max(bright, .02), .85 * uNight);
  }
  vec3 n = vec3(-relief.y, 1., -relief.z);
  float steep = length(n.xz);
  n.xz *= 1. + .8 * smoothstep(.06, .16, pixel);
  n.xz += ((fine.ga - .5) * .5 + (grit.ga - .5) * .5) * (.35 + .8 * min(steep, 1.));
  float mottled = .55 + .5 * broad.g + .5 * (fine.a - .5) + .5 * (grit.a - .5);
  float cliff = smoothstep(.45, 1., steep) * smoothstep(.3, .08, pixel);
  if (cliff > 0.) {
    vec4 beds = noiseBy(vec3(vAt.y * 1.1 + (fine.g - .5) * .12, (p.x + p.y) * .05, .27), pixel * .8);
    float ledge = beds.g + .4 * (grit.a - .5);
    mottled *= 1. + cliff * (smoothstep(.35, .65, ledge) * 1.1 - .55);
    n.y += cliff * (beds.a - .5) * 1.6 * min(steep, 1.);
  }
  float closer = smoothstep(.075, .02, pixel);
  float worn = 1.;
  if (closer > 0.) {
    vec4 slabs = noiseBy(vec3(p.x, vAt.y, p.y) * 1.3 + vec3(fine.g * .2, dot(p, vec2(-.37, .29)), 0.), pixel * 1.3);
    vec4 stones = noiseBy(vec3(p.x, vAt.y, p.y) * 4.7 + vec3(0., dot(p, vec2(1.27, -.93)), 0.) + slabs.gar * .2, pixel * 4.7);
    float gaps = smoothstep(.2, .02, stones.b) * .5 + smoothstep(.12, .02, slabs.b) * .4;
    worn += closer * ((stones.a - .5) * 1.1 + (slabs.a - .5) * .7 - gaps);
    n.xz += closer * ((stones.ga - .5) * 1.1 + (slabs.ga - .5) * .8);
  }
  n = normalize(n);
  vec3 rock = mix(${rgb(ROCK.plain)}, ${rgb(ROCK.tephra)}, smoothstep(.3, .7, broad.g));
  rock = mix(rock, ${rgb(ROCK.crustOld)}, smoothstep(.35, 1., steep));
  vec2 margin = min(p - uBox.xy, uBox.xy + 1. / uBox.zw - p);
  float past = away > 0. ? away : -min(margin.x, margin.y);
  float beyond = smoothstep(-3., 3., past + (broad.g - .5) * 15. + (fine.g - .5) * 7.);
  if (beyond > 0.) {
    vec2 slanted = vec2(p.x * .8 + p.y * .6, p.y * .8 - p.x * .6);
    float green = noiseBy(vec3(slanted * .0031, .71), pixel * .0031).g * .5 + noiseBy(vec3(p.yx * .0113, .33), pixel * .0113).g * .3 + noiseBy(vec3(slanted.yx * .043, .5), pixel * .043).g * .2;
    vec3 wild = mix(${rgb('#3d3029')}, ${rgb('#222c1b')}, smoothstep(.4, .62, green)) * (.7 + .3 * broad.a + .4 * (fine.g - .3));
    photo = mix(photo, wild, beyond);
  }
  rock = mix(rock * mottled * .75, photo * (.45 + .75 * mottled), uLaid);
  rock *= clamp(1. + relief.a * 1.2 * inside, .55, 1.35);
  rock *= worn;
  Floor floor_ = floorAt(p, relief, pixel);
  floor_.tone *= mix(1., worn, .8);
  rock = mix(rock, floor_.tone, floor_.cover);
  n = normalize(n + vec3(floor_.bump.x, 0., floor_.bump.y) * floor_.cover * smoothstep(.14, .02, pixel));
  vec3 light = uSunTone * max(dot(n, uSun), 0.) * mix(1., shade.r, smoothstep(6., 0., away));
  light += mix(uEarthTone, uSkyTone, .5 + .5 * n.y);
  light += fireReach(vAt * ${UNIT_M}, n, .35, 700000.) * mix(.1, 1., shade.g) * 9.;
  light += uRoom * vec3(.62, .74, 1.) * mix(.35, 1.9, uNight) * (max(dot(n, normalize(vec3(-.6, .5, -.55))), 0.) * .8 + .2);
  light += vec3(.5, .62, 1.) * .65 * uNight * uNight * uNight * (1. - uRoom) * (.55 + .45 * n.y);
  vec3 tone = seen(rock * light);
  tone = mix(tone, fireTone(floor_.heat * mix(.98, 1.1, uNight)), floor_.glow);
  float clear = exp(-far * ${UNIT_M} / uHazeM * thinned(cameraPosition.y)) * smoothstep(.95, .1, length(p) / ${f(OUTER)});
  tone = mix(skyAt(d), tone, clear);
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
