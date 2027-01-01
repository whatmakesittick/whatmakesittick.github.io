import { THING_LIGHT_GLSL } from './lightShader';

export const SOLID_VERTEX = /* glsl */ `
attribute vec4 aCoat;
varying vec3 vP;
varying vec3 vN;
varying vec3 vAt;
varying vec4 vCoat;
varying float vUp;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  vP = world.xyz;
  vN = mat3(modelMatrix) * normal;
  vAt = position;
  vCoat = aCoat;
  vUp = vP.y - modelMatrix[3].y;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const SOLID_FRAGMENT = /* glsl */ `
${THING_LIGHT_GLSL}
uniform float uGlow;
varying vec3 vP;
varying vec3 vN;
varying vec3 vAt;
varying vec4 vCoat;
varying float vUp;
void main() {
  vec3 n = normalize(vN);
  vec3 d = normalize(vP - cameraPosition);
  if (vCoat.a > 1.5) {
    gl_FragColor = vec4(seen(vCoat.rgb * uGlow, vP), 1.);
    return;
  }
  float grime = texture(uNoise, vAt * .45).g;
  float fine = texture(uNoise, vAt * 1.9).g;
  float dusty = smoothstep(1.3, .2, vUp) * (.25 + .5 * grime);
  vec3 tone = mix(vCoat.rgb * (.86 + .28 * fine), vec3(.17, .14, .1), dusty * .6 * step(.001, vCoat.a));
  float open_ = mix(.42, 1., smoothstep(-.1, .9, vUp + n.y * .35));
  vec3 shown = tone * thingLight(vP, n, open_);
  float gloss = vCoat.a * (1. - dusty * .7);
  if (gloss > 0.) {
    float facing = max(dot(-d, n), 0.);
    float shine = gloss * (.045 + .6 * pow(1. - facing, 5.)) + max(gloss - .8, 0.) * .5;
    shown += mirrored(vP, reflect(d, n), .15 * (1. - gloss)) * shine * open_;
  }
  gl_FragColor = vec4(seen(shown, vP), 1.);
}
`;
