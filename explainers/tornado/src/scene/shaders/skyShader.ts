import { BOX_GLSL } from './bakeShader';
import { AIR_GLSL, LIT_GLSL, SKY_GLSL } from './fieldShader';

export const SKY_VERTEX = /* glsl */ `
varying vec3 vWay;
uniform mat4 uSkyRays;
void main() {
  vec4 end = uSkyRays * vec4(position.xy, 1., 1.);
  vWay = end.xyz / end.w;
  gl_Position = vec4(position.xy, .99999, 1.);
}
`;

export const SKY_FRAGMENT = /* glsl */ `
${BOX_GLSL}
${SKY_GLSL}
${LIT_GLSL}
${AIR_GLSL}
uniform highp sampler3D uNoise;
uniform float uStormTime;
const float NEAR_HORIZON = .035;
const vec3 THIN_BLUE = vec3(.42, .6, .86);
float wisps(vec2 at, float fine) {
  vec2 drawn = at * vec2(.35, 1.1) + uStormTime * vec2(.00004, .0);
  vec4 broad = textureLod(uNoise, vec3(drawn * .09, .3), fine);
  vec4 thin = textureLod(uNoise, vec3(drawn * .4 + broad.rg * .22, .7), fine + 1.);
  return smoothstep(.52, .78, broad.g * .62 + thin.g * .38);
}
varying vec3 vWay;
void main() {
  vec3 d = normalize(vWay);
  vec3 tone = skyAt(d);
  float high = smoothstep(5000., 14000., cameraPosition.y);
  tone *= mix(vec3(1.), THIN_BLUE, high * smoothstep(0., .35, d.y));
  float above = smoothstep(.03, .22, d.y) * (1. - high) * (1. - .85 * uGlass);
  if (above > 0.) tone = mix(tone, vec3(.94, .96, .98), .42 * above * wisps(d.xz / (d.y + .08), 1.));
  float veiled = uDamp.x > 0. ? 1. - clearAir(dampAhead(cameraPosition, d)) : 0.;
  if (veiled > 0.) tone = mix(tone, airAhead(cameraPosition, d, DAMP_REACH), veiled * smoothstep(NEAR_HORIZON, 0., d.y));
  gl_FragColor = vec4(tone, 1.);
}
`;
