import { SKY_GLSL } from './fieldShader';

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
${SKY_GLSL}
varying vec3 vWay;
void main() { gl_FragColor = vec4(skyAt(normalize(vWay)), 1.); }
`;
