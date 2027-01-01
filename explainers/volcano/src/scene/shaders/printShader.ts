import { f } from './glsl';
import { SLOPE } from '../constants';

export const PRINT_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

export const PRINT_FRAGMENT = /* glsl */ `
uniform sampler2D uTone;
uniform sampler2D uHeight;
uniform float uToneShare;
varying vec2 vAt;
float heightAt(vec2 at) { return mix(textureLod(uHeight, at, 0.).r, textureLod(uTone, at, 0.).r, uToneShare); }
void main() {
  float here = heightAt(vAt);
  vec2 slope = vec2(heightAt(vAt + vec2(${f(SLOPE.step)}, 0.)), heightAt(vAt + vec2(0., ${f(SLOPE.step)}))) - here;
  gl_FragColor = vec4(textureLod(uTone, vAt, 0.).r, textureLod(uHeight, vAt, 0.).r, slope * ${f(SLOPE.gain)} + ${f(SLOPE.level)});
}
`;
