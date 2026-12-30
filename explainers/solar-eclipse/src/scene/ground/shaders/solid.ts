import { KIND } from '../finishes';
import { AIR_GLSL, AMBIENT_GLSL, TONE_GLSL } from './air';
import { f } from './glsl';
import { SHADE_GLSL } from './shade';

export const SOLID_VERTEX = /* glsl */ `
attribute vec4 aTone;
varying vec3 vAt;
varying vec3 vNormal;
varying vec3 vTone;
varying float vKind;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  vAt = world.xyz;
  vNormal = mat3(modelMatrix) * normal;
  vTone = pow(aTone.rgb, vec3(2.2));
  vKind = aTone.a * 255.;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const is = (kind: number) => `abs(kind - ${f(kind)}) < .5`;

export const SOLID_FRAGMENT = /* glsl */ `
varying vec3 vAt;
varying vec3 vNormal;
varying vec3 vTone;
varying float vKind;
uniform sampler2D uNoise;
uniform float uLamp;
uniform float uFlash;
${TONE_GLSL}
${AIR_GLSL}
${AMBIENT_GLSL}
${SHADE_GLSL}
vec2 onFace(vec3 at, vec3 n) {
  vec3 a = abs(n);
  if (a.y > .7) return at.xz;
  return vec2(dot(at.xz, normalize(vec2(-n.z, n.x))), at.y);
}
void main() {
  float kind = floor(vKind + .5);
  vec3 n = normalize(vNormal);
  vec3 to = cameraPosition - vAt;
  float far = length(to);
  vec3 view = to / far;
  float side = dot(n, view) < 0. ? -1. : 1.;
  n *= side;
  vec3 tone = vTone;
  vec2 face = onFace(vAt, n);
  vec4 coarse = texture2D(uNoise, face * .043);
  vec4 fine = texture2D(uNoise, face * .61);
  float shine = 0.;
  float through_ = 0.;
  vec3 own = vec3(0.);
  if (${is(KIND.plaster)}) {
    float streak = texture2D(uNoise, vec2(face.x * .31, face.y * .017)).b;
    tone *= 1. - .2 * smoothstep(.5, .85, streak) * smoothstep(.45, .75, coarse.b) - .07 * (fine.b - .5);
    n = normalize(n + vec3(0., (fine.g - .5) * .12, 0.));
  } else if (${is(KIND.stone)}) {
    vec2 block = face / vec2(.74, .34);
    float row = floor(block.y);
    block.x += .5 * mod(row, 2.) + .3 * fract(sin(row * 12.9) * 437.5);
    vec2 cell = fract(block);
    vec2 gap = min(cell, 1. - cell) * vec2(.74, .34);
    float joint = smoothstep(.004, .02, min(gap.x, gap.y) + (fine.b - .5) * .012);
    float each = fract(sin(dot(floor(block), vec2(12.99, 78.23))) * 43758.5);
    if (abs(n.y) > .7) joint = 1.;
    tone *= (.62 + .38 * joint) * (.82 + .3 * each) * (.72 + .56 * fine.b) * (.85 + .3 * coarse.b);
    n = normalize(n + vec3(fine.r - .5, fine.g - .5, fine.r - .5) * .4);
  } else if (${is(KIND.metal)}) {
    shine = .55;
  } else if (${is(KIND.window)}) {
    shine = .5;
    own = vec3(1., .5, .17) * uLamp * (.25 + 1.5 * smoothstep(.4, .7, coarse.b)) * 1.5 / uGain;
  } else if (${is(KIND.lens)}) {
    shine = .8;
    own = vec3(1., .93, .78) * (uLamp * 1.4 + uFlash * 6.) / uGain;
  } else if (${is(KIND.leaf)}) {
    through_ = .55;
    tone *= .45 + 1.1 * fine.b;
    n = normalize(n + vec3(fine.r - .5, fine.g - .5, .5 - fine.r) * 1.3);
  }
  float sunny = dot(n, uSun);
  float reach = sunReaches(vAt);
  vec3 direct = uSunTone * uLeft * reach * (max(sunny, 0.) * smoothstep(-.02, .1, dot(normalize(vNormal) * side, uSun)) + through_ * max(-sunny, 0.)) / PI;
  vec3 light = tone * (direct + aroundAt(n));
  if (shine > 0.) {
    vec3 back = reflect(-view, n);
    float grazing = pow(1. - max(dot(n, view), 0.), 5.);
    vec3 sky = skyMap(vec3(back.x, abs(back.y), back.z)).rgb * (back.y < 0. ? .4 : 1.);
    light += sky * mix(shine * .22, 1., grazing) * shine;
    light += uSunTone * uLeft * reach * pow(max(dot(back, uSun), 0.), 90.) * shine * 1.2;
  }
  float km = far * .001;
  light = (light + own) * through(km) + airBefore(-to.xz, km);
  gl_FragColor = vec4(seen(light), 1.);
  #include <colorspace_fragment>
}
`;
