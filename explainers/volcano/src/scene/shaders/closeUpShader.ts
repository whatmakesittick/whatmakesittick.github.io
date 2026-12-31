import { MAGMA, ROCK } from '../../theme';
import { AIR_GLSL, DICE_GLSL, FIRE_GLSL, shown } from './glsl';

export const CLOSE_UP_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

export const CLOSE_UP_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
uniform float uShare;
uniform float uTorn;
uniform float uDepthM;
varying vec2 vAt;
struct Foam { float wall; float round_; vec2 off; float id; };
Foam foamAt(vec2 at, float grow) {
  vec2 cell = floor(at);
  float first = 9.;
  float second = 9.;
  vec2 off = vec2(0.);
  float id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = cell + vec2(x, y);
    vec4 r = dice(c + 11.7);
    vec2 middle = c + .5 + (r.xy - .5) * .8;
    vec2 q = at - middle;
    float far = length(q) - (r.z - .5) * .3;
    if (far < first) { second = first; first = far; off = q; id = r.w; }
    else second = min(second, far);
  }
  return Foam(second - first, first, off, id);
}
void main() {
  float r = length(vAt);
  float pixel = fwidth(r);
  float speed = mix(.12, 1.1, smoothstep(320., 20., uDepthM));
  vec2 at = vAt * 1.6;
  at.y -= uTime * speed;
  float size = mix(5.2, 2.1, smoothstep(.05, .8, uShare));
  Foam foam = foamAt(at * size, uShare);
  float grow = sqrt(clamp(uShare, 0., 1.));
  float bubble = min(foam.wall - mix(.5, .02, uShare), mix(-.3, .75, grow) - foam.round_);
  float soft = size * pixel * 2.;
  float inside = smoothstep(-soft, soft, bubble) * step(.001, uShare);
  vec4 swirl = texture(uNoise, vec3(at * .13, uTime * .01));
  vec3 melt = fireTone(.78 + (swirl.g - .5) * .5 + (swirl.a - .5) * .12);
  float edge = smoothstep(.0, .3, bubble);
  vec3 hollow = mix(${shown(MAGMA.bubble)}, fireTone(.62), smoothstep(0., .5, edge)) * mix(1., .5, edge);
  vec2 shine = foam.off + vec2(.16, -.18);
  hollow += smoothstep(.1, .02, length(shine)) * .5;
  vec3 tone = mix(melt, hollow, inside);
  float rim = smoothstep(1. - pixel * 1.2, 1. - pixel * 2.4, r);
  tone *= 1. - .55 * smoothstep(.72, 1., r);
  tone = mix(${shown(ROCK.edge)}, tone, smoothstep(.975 + pixel, .975 - pixel, r));
  gl_FragColor = vec4(tone, rim);
}
`;
