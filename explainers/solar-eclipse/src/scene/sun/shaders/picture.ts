import { glslFloat } from '@core/scene/shaderPatch';
import { MOON_KM } from '../../../model';
import { CORONA_MAP, FACE_MAP, LUNAR_NORTH } from '../constants';
import { FLAMES, FLAME_CELL } from '../flames';
import { MOST_GLINTS } from '../glints';
import { CORONA_SCALE } from './corona';
import { FACE_LEVEL } from './faces';
import { NOISE } from './noise';

const HALO = 2.2;

export const PICTURE_VERTEX = `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1);
}
`;

const MOON_EDGE = `
const float turn = 6.2831853;
const float moonKm = ${glslFloat(MOON_KM, 1)};
float angleOf(vec2 p) {
  return atan(-p.x, p.y);
}
vec2 turned(vec2 p, float by) {
  float s = sin(by), c = cos(by);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}
vec2 onFace(vec2 p) {
  return p / ${glslFloat(FACE_MAP.room * 2, 3)} + .5;
}
float beyondMoon(vec2 p) {
  vec2 q = p - uMoon.xy;
  float at = (angleOf(q) + uTurns.y) / turn + .5 / float(textureSize(uRim, 0).x);
  return length(q) - uMoon.z * (moonKm + textureLod(uRim, vec2(at, .5), 0.).r);
}
`;

const CORONA = `
float coronaAt(float r, float angle, float px) {
  float lod = log2(px * ${glslFloat(CORONA_MAP.full.width, 1)} / (turn * r)) - .7;
  float away = (1. - 1. / r) / ${glslFloat(1 - 1 / CORONA_MAP.reach, 6)};
  float shape = textureLod(uCorona, vec2(angle / turn, away), max(0., lod)).r;
  float fall = .0532 * pow(r, -2.5) + 1.425 * pow(r, -7.) + 2.565 * pow(r, -17.);
  float light = shape * shape * ${glslFloat(CORONA_SCALE, 1)} * pow(fall, .66);
  return pow(1. - exp(-light * uGain), .8);
}
`;

const PINK = `
vec2 pinkAt(float up, float angle, float px) {
  float spike = noise(vec2(angle * 700., 3.)) + noise(vec2(angle * 1900., 8.));
  float thick = uDepth * (.6 + .4 * spike);
  float cover = clamp((thick - up) / max(px, .0004) + .5, 0., 1.);
  float glow = cover * mix(.95, .45, clamp(up / thick, 0., 1.));
  for (int i = 0; i < ${FLAMES.length}; i++) {
    vec3 shape = uShapes[i];
    float across = (mod(angle - shape.x + turn * 1.5, turn) - turn * .5) / shape.y;
    float above = up / shape.z;
    if (abs(across) < 1. && above < 1. && above > 0.) {
      vec2 at = vec2((float(i) + .5 - across * .5) / ${glslFloat(FLAMES.length, 1)}, above);
      vec2 knot = vec2(across * shape.y / shape.z, above) * 9. + float(i) * 7.;
      if (!plain) {
        at += (vec2(noise(knot), noise(knot + 31.)) - .5) * vec2(.004, .026);
        at += (vec2(noise(knot * 3.), noise(knot * 3. + 9.)) - .5) * vec2(.003, .016);
      }
      float dense = textureLod(uFlames, at, log2(max(1., px * ${glslFloat(FLAME_CELL, 1)} / shape.z))).r;
      dense *= .5 + noise(knot * .9 + 3.);
      cover = max(cover, 1. - exp(-dense * (1. + 7. * dense)));
      glow = max(glow, dense);
    }
  }
  return vec2(cover, glow);
}
vec3 rose(float glow) {
  vec3 deep = mix(vec3(.7, .04, .2), vec3(1., .3, .45), smoothstep(.02, .42, glow));
  return mix(deep, vec3(1., .82, .85), smoothstep(.45, 1.1, glow) * .8 + uWhite * .5);
}
`;

const GLARE = `
const float haloReach = .1;
float glareAt(vec2 p, float r) {
  float glare = 0., up = abs(r - 1.);
  for (int i = 0; i < ${MOST_GLINTS}; i++) {
    vec4 glint = uGlints[i];
    if (glint.z == 0.) break;
    vec2 away = p - glint.xy;
    float flicker = 1. + .12 * sin(uTime * 9. + float(i) * 2.4);
    glare += glint.z * uReach * flicker / (dot(away, away) + glint.w);
  }
  if (!plain && glare > 0. && up < haloReach) {
    float strip = 0.;
    for (int i = -2; i < 3; i++) {
      strip += clamp(beyondMoon(turned(p / r, float(i) * (.35 * up + .0008))), 0., .0015);
    }
    glare += strip * ${glslFloat(HALO, 2)} * pow(1. - up / haloReach, 3.) / (up + .0025);
  }
  if (uStar.z > 0.) {
    vec2 away = p - uStar.xy;
    for (int i = 0; i < 5; i++) {
      float at = float(i) * .628 + .31 + .13 * sin(float(i) * 2.7);
      vec2 along = vec2(cos(at), sin(at));
      float side = abs(along.x * away.y - along.y * away.x), run = abs(dot(along, away));
      float far = uStar.w * uReach * (.55 + .5 * hash(vec2(i, 4.)));
      glare += uStar.z * exp(-side / (uStar.w * .014 + run * .004) - run / far);
    }
  }
  return glare;
}
`;

export function pictureFragment(plain: boolean): string {
  return `
varying vec2 vAt;
const bool plain = ${plain};
uniform sampler2D uRim, uFaces, uCorona, uFlames;
uniform vec3 uMoon, uShapes[${FLAMES.length}];
uniform vec2 uTurns;
uniform vec4 uGlints[${MOST_GLINTS}], uStar;
uniform float uGain, uFilter, uOutline, uSky, uFace, uDepth, uWhite, uTime, uReach;
${NOISE}${MOON_EDGE}${CORONA}${PINK}${GLARE}
void main() {
  vec2 p = vAt;
  float px = length(vec2(dFdx(p.x), dFdy(p.y))) * .7071;
  float r = length(p), up = r - 1., angle = angleOf(p) + uTurns.x;
  float gap = beyondMoon(p);
  float open = clamp(gap / max(px, fwidth(gap)) + .5, 0., 1.);
  float disc = clamp(.5 - up / px, 0., 1.);
  float face = texture(uFaces, onFace(turned(p, uTurns.x))).r / ${glslFloat(FACE_LEVEL, 2)};
  float shine = disc * (.4 + .6 * sqrt(max(0., 1. - r * r))) * face;
  vec3 col = vec3(0);

  if (uFilter < 1.) {
    if (open > 0.) {
      float light = max(coronaAt(max(r, 1.), angle, px), 1. - exp(-shine * open * 60.));
      vec3 pearl = mix(vec3(.9, .945, 1.), vec3(1., .985, .955), light) * light;
      col = (pearl + uSky * vec3(.04, .07, .14) * (1. - pearl)) * open;
      if (r < 1.2) {
        vec2 pink = pinkAt(up, angle, px);
        col = mix(col, rose(pink.y), pink.x * open * (1. - uWhite * .6) * (1. - disc));
      }
    }
    if (uFace > 0.) {
      vec2 q = turned((p - uMoon.xy) / (uMoon.z * moonKm), uTurns.y - ${glslFloat(LUNAR_NORTH, 5)});
      col += (1. - open) * uFace * texture(uFaces, onFace(q)).g * vec3(.17, .21, .29);
    }
    col = 1. - (1. - col) * exp(-glareAt(p, r) * vec3(1., .96, .895));
  }
  vec3 filtered = vec3(pow(shine, .28), .76 * pow(shine, .62), .35 * pow(shine, 1.15)) * open;
  if (uFilter > 0.) filtered = 1. - (1. - filtered) * exp(-glareAt(p, r) * vec3(1., .5, .13));
  float hair = clamp(1.2 - abs(up) / px, 0., 1.) * (1. - open) * uOutline * (1. - .3 * uFilter);
  vec3 line = mix(vec3(1., .72, .32), vec3(.38, .45, .56), uFilter);
  col = mix(mix(col, filtered, uFilter), line, hair);
  gl_FragColor = vec4(col + (hash(gl_FragCoord.xy) - .5) / 170., 1);
}
`;
}
