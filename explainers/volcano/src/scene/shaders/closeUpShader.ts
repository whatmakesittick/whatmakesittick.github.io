import { DRAWING, ROCK } from '../../theme';
import { AIR_GLSL, DICE_GLSL, FIRE_GLSL, PHOTO_GLSL, shown } from './glsl';

export const CLOSE_UP_VERTEX = /* glsl */ `
uniform float uRadius;
varying vec2 vAt;
void main() {
  vAt = position.xy;
  vec4 seen = modelViewMatrix * vec4(0., 0., 0., 1.);
  seen.xy += position.xy * uRadius;
  gl_Position = projectionMatrix * seen;
}
`;

const FOAM_GLSL = /* glsl */ `
struct Foam {
  float wall;
  vec2 off;
  float size;
  float lot;
};

float meltedInto(float a, float b, float k) {
  float h = clamp(.5 + .5 * (b - a) / k, 0., 1.);
  return mix(b, a, h) - k * h * (1. - h);
}

Foam foamAt(vec2 at, float grow, float gap) {
  vec2 cell = floor(at);
  vec3 spots[9];
  float best = 99.;
  int mine = 0;
  float lot = 0.;
  for (int i = 0; i < 9; i++) {
    vec2 c = cell + vec2(i % 3 - 1, i / 3 - 1);
    vec4 r = dice(c + 11.7);
    vec2 q = at - (c + .5 + (r.xy - .5) * .72);
    float w = .2 + .42 * r.z * r.z;
    float power = dot(q, q) - w * w;
    spots[i] = vec3(q, w);
    if (power < best) { best = power; mine = i; lot = r.w; }
  }
  vec3 here = spots[mine];
  float wall = 9.;
  for (int i = 0; i < 9; i++) {
    if (i == mine) continue;
    vec2 q = spots[i].xy;
    float power = dot(q, q) - spots[i].z * spots[i].z;
    wall = min(wall, (power - best) / (2. * max(distance(q, here.xy), .001)));
  }
  float size = here.z * grow;
  return Foam(meltedInto(size - length(here.xy), wall - gap, .09), here.xy, size, lot);
}
`;

const SPRAY_GLSL = /* glsl */ `
vec2 dropsAt(vec2 at, float melt, float pixel, float layer) {
  vec2 cell = floor(at);
  float inside = -9.;
  float hot = 0.;
  for (int i = 0; i < 9; i++) {
    vec2 c = cell + vec2(i % 3 - 1, i / 3 - 1);
    vec4 r = dice(c + 31.3 + layer * 17.);
    vec2 q = at - (c + .5 + (r.xy - .5) * .8);
    float shred = step(.66, r.w);
    float size = sqrt(melt * mix(.25, 1.75, r.z) / 3.3);
    vec2 bend = textureLod(uNoise, vec3((at + r.zw * 9.) * .09, layer * .37 + .2), 0.).ga - .5;
    q += bend * vec2(.5, .2) * (.35 + shred);
    float tail = mix(1.9, 1.1, smoothstep(-size, 0., q.y));
    vec2 shape = mix(vec2(.86, 1.15 * tail), vec2(.42, 2.4), shred) * size;
    float lumps = textureLod(uNoise, vec3((at + r.xy * 7.) * .16, layer * .37), 0.).g - .5;
    float over = (1. - length(q / shape) + lumps * 1.7) * shape.x;
    if (over > inside) { inside = over; hot = r.z; }
  }
  return vec2(smoothstep(-pixel, pixel, inside), clamp(inside * 5. + .3 + .3 * hot, 0., 1.));
}
`;

const CRYSTAL_GLSL = /* glsl */ `
vec3 crystalAt(vec2 at, float pixel) {
  vec2 cell = floor(at);
  vec4 r = dice(cell + 5.1);
  vec2 q = at - cell - .5 - (r.xy - .5) * .3;
  float turn = r.z * 6.28;
  q = vec2(q.x * cos(turn) + q.y * sin(turn), q.y * cos(turn) - q.x * sin(turn));
  vec2 a = abs(q);
  float edge = min(.17 - a.x, .27 - a.y - a.x * .62);
  float facet = .72 + .5 * step(0., q.x * .6 + q.y) * step(a.y, .16) + .2 * step(q.x, 0.);
  return vec3(smoothstep(-pixel, pixel, edge) * step(.55, r.w), facet, smoothstep(.0, .035, edge));
}
`;

export const CLOSE_UP_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
${FOAM_GLSL}
${SPRAY_GLSL}
${CRYSTAL_GLSL}
${PHOTO_GLSL}
uniform float uShare;
uniform float uTorn;
uniform float uRise;
varying vec2 vAt;

vec3 meltTone(vec2 at) {
  vec4 swirl = texture(uNoise, vec3(at * .16 + vec2(0., uTime * .01), uTime * .012));
  float flow = texture(uMelt, at * .17 + (swirl.ga - .5) * .2 + vec2(uTime * .004, 0.)).r;
  float fine = texture(uMelt, turned(at, 1.2) * .46 + (swirl.ga - .5) * .3).r;
  return fireTone(.72 + (flow - .55) * .7 + (fine - .55) * .35 + (swirl.g - .5) * .3 + .1 * uShare);
}

vec3 foamTone(vec2 at, float pixel) {
  vec2 q = at * 3.1;
  q += (texture(uNoise, vec3(q * .06, uTime * .006)).ga - .5) * .5;
  float grow = 1.6 * sqrt(uShare) + 1.51 * uShare * uShare * uShare * uShare;
  float gap = .055 - .0175 * min(grow, 2.);
  Foam foam = foamAt(q, grow, gap);
  float soft = pixel * 3.1;
  float inside = smoothstep(-soft, soft, foam.wall) * step(.004, uShare);
  vec3 melt = meltTone(at);
  vec3 crystal = crystalAt(at * 1.7 + 3.4, pixel * 1.7);
  vec3 green = mix(vec3(.05, .07, .012), vec3(.2, .24, .04) * crystal.y, crystal.z) + melt * vec3(.2, .3, .1);
  melt = mix(melt, green, crystal.x * .92);
  float deep = clamp(foam.wall / max(foam.size * .8, .05), 0., 1.);
  vec2 way = foam.off / max(length(foam.off), .001);
  float side = dot(way, normalize(vec2(.5, -.8)));
  float edge = 1. - deep;
  vec3 hollow = meltTone(at - foam.off * .95) * mix(.5, .62, foam.lot);
  hollow = mix(hollow, fireTone(.42), smoothstep(.45, .95, edge) * .9);
  hollow += fireTone(1.08) * .85 * smoothstep(.25, 1., side) * smoothstep(.45, .72, edge) * smoothstep(.98, .8, edge);
  vec2 glint = (foam.off + vec2(.34, -.38) * foam.size) / max(foam.size, .01);
  hollow += vec3(1.5, 1.2, .9) * smoothstep(.13, .05, length(glint * vec2(1., 1.25)));
  float rim = smoothstep(soft * 1.6 + .012, .0, abs(foam.wall)) * step(.004, uShare);
  return mix(mix(melt, hollow, inside), fireTone(1.12), rim * .45);
}

vec3 sprayTone(vec2 at, float pixel) {
  vec4 gas = texture(uNoise, vec3(at.x * .12, at.y * .05 - uRise * .02, uTime * .02));
  vec3 tone = fireTone(.2 + .42 * gas.g + .2 * smoothstep(.45, .75, gas.r));
  float melt = clamp(1. - uShare, .02, .3) * .5;
  for (int layer = 0; layer < 2; layer++) {
    float near = float(layer);
    float size = mix(3.6, 2.2, near);
    vec2 q = (at - vec2(near * .7, uRise * mix(.7, 1.15, near))) * size;
    vec2 drop = dropsAt(q, melt, pixel * size, near);
    float mist = texture(uNoise, vec3(q * vec2(.31, .1) + 3., near * .3 + .6)).a;
    tone = mix(tone, fireTone(.34 + .2 * near), smoothstep(.7, .9, mist) * .5);
    float speck = texture(uNoise, vec3(q * .21, near * .3)).a - .5;
    tone = mix(tone, fireTone(mix(.18, .62, drop.y) + mix(.05, .3, near) + speck * .3), drop.x * mix(.8, 1., near));
  }
  return tone;
}

void main() {
  float r = length(vAt);
  float pixel = max(fwidth(vAt.x), fwidth(vAt.y));
  vec2 at = vAt * (1. + .08 * r * r);
  float burst = texture(uNoise, vec3(at * .22 + vec2(0., -uRise * .05), .5)).g;
  float torn = smoothstep(-.06, .06, uTorn * 1.3 - .15 - burst) * step(.001, uTorn);
  vec2 risen = at - vec2(0., uRise);
  vec3 tone = torn < 1. ? foamTone(risen, pixel) : vec3(0.);
  if (torn > 0.) tone = mix(tone, sprayTone(at, pixel), torn);
  tone *= 1. - .5 * smoothstep(.62, 1., r);
  tone += vec3(.1, .09, .08) * smoothstep(.5, 1., dot(vAt, vec2(-.6, .75))) * smoothstep(1., .8, r);
  tone = mix(${shown(ROCK.edge)}, tone, smoothstep(.975 + pixel, .975 - pixel, r));
  gl_FragColor = vec4(tone, smoothstep(1., 1. - pixel * 1.5, r));
}
`;

export const POINTER_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

export const POINTER_FRAGMENT = /* glsl */ `
uniform float uFrom;
uniform float uSlope;
varying vec2 vAt;
void main() {
  float pixel = max(fwidth(vAt.x), fwidth(vAt.y));
  float half_ = max(.011, pixel * .6);
  float ring = abs(length(vAt) - uFrom);
  float line = vAt.x > uFrom ? abs(vAt.y - uSlope * vAt.x) : 9.;
  float away = min(ring, line);
  float share = 1. - smoothstep(half_, half_ + pixel, away);
  float rim = 1. - smoothstep(half_ + pixel, half_ + pixel * 2.5, away);
  if (rim < .02) discard;
  gl_FragColor = vec4(mix(${shown(ROCK.crust)}, ${shown(DRAWING.line)}, share), max(share * .95, rim * .7));
}
`;
