import { KIND } from '../finishes';
import { f } from './glsl';
import { UPRIGHT_GLSL } from './upright';
import { LIGHT_GLSL } from './light';

export const SOLID_VERTEX = /* glsl */ `
attribute vec4 aTone;
varying vec3 vAt;
varying vec3 vNormal;
varying vec3 vPaint;
varying float vKind;
${UPRIGHT_GLSL}
void main() {
  vAt = position;
  vNormal = normal;
  vPaint = aTone.rgb;
  vKind = aTone.a * 255.;
  gl_Position = projectionMatrix * viewMatrix * vec4(upright(position), 1.);
}
`;

const is = (kind: number) => `abs(kind - ${f(kind)}) < .5`;

export const SOLID_FRAGMENT = /* glsl */ `
varying vec3 vAt;
varying vec3 vNormal;
varying vec3 vPaint;
varying float vKind;
uniform sampler2D uNoise, uPicture, uGlow;
uniform float uScreen;
${LIGHT_GLSL}
void main() {
  float kind = floor(vKind + .5);
  vec3 n = normalize(vNormal);
  vec3 to = cameraPosition - vAt;
  float far = length(to);
  vec3 view = to / far;
  vec3 tone = pow(vPaint, vec3(2.2));
  if (${is(KIND.window)}) {
    float pane = smoothstep(.0, .5, texture2D(uNoise, vAt.xy * .21).b);
    gl_FragColor = vec4(tone * (.75 + .5 * pane) * mix(1., .8, uEye), 1.);
    #include <colorspace_fragment>
    return;
  }
  if (${is(KIND.lamp)}) {
    gl_FragColor = vec4(tone, 1.);
    #include <colorspace_fragment>
    return;
  }
  if (${is(KIND.screen)}) {
    vec3 shot = texture2D(uPicture, vPaint.rg * vec2(.7, .62) + vec2(.15, .36)).rgb;
    gl_FragColor = vec4(auroraFilm(shot * uScreen) * .85 + .012, 1.);
    #include <colorspace_fragment>
    return;
  }
  vec4 fine = texture2D(uNoise, (abs(n.y) > .6 ? vAt.xz : vec2(vAt.x + vAt.z, vAt.y)) * .55);
  float crown = 0.;
  if (${is(KIND.rock)}) {
    n = normalize(n + (vec3(fine.r, fine.b, fine.g) - .5) * .7);
    tone *= .6 + .8 * fine.b;
    crown = smoothstep(.1, .34, vNormal.y - .12 * vNormal.x + (fine.a - .5) * .5);
    tone *= 1.6;
  } else if (${is(KIND.log)}) {
    tone *= .6 + .8 * fine.a;
    crown = smoothstep(.75, .95, n.y) * .7;
  } else if (${is(KIND.snow)}) {
    crown = 1.;
  }
  tone = mix(tone, vec3(.585, .674, .791), crown);
  vec3 light = tone * litBy(n);
  if (${is(KIND.metal)}) {
    float edge = pow(1. - max(dot(n, view), 0.), 3.);
    light += litBy(reflect(-view, n)) * (.05 + .3 * edge);
  }
  gl_FragColor = vec4(hazed(landFilm(light), far), 1.);
  #include <colorspace_fragment>
}
`;
