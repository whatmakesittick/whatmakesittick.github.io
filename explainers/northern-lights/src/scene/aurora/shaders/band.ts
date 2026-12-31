export const BAND_VERTEX = /* glsl */ `
attribute float aLight;
uniform mat4 uClip;
uniform vec3 uEye;
varying vec3 vWay;
varying float vLight;
void main() {
  vWay = position - uEye;
  vLight = aLight;
  vec4 clip = uClip * vec4(vWay, 1.);
  gl_Position = vec4(clip.xy, 0., clip.w);
}
`;

export const BAND_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform vec4 uGlobe;
varying vec3 vWay;
varying float vLight;
void main() {
  float away = length(vWay);
  vec3 way = vWay / away;
  float closest = dot(uGlobe.xyz, way);
  float inside = closest * closest - uGlobe.w;
  if (closest > 0. && inside > 0. && closest - sqrt(inside) < away) discard;
  vec3 up = normalize(vWay - uGlobe.xyz);
  float across = max(abs(dot(up, way)), .4);
  gl_FragColor = vec4(uTone * (vLight / across), 1.);
}
`;
