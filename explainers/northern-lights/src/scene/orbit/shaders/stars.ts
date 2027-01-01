export const STARS_VERTEX = /* glsl */ `
attribute vec2 aLook;
uniform vec2 uView;
uniform vec3 uEye;
uniform sampler2D uPicture;
varying vec3 vTone;
void main() {
  vec3 way = normalize(mat3(modelMatrix) * position);
  float closest = -dot(uEye, way);
  float beside = length(uEye + way * closest);
  float clear = closest > 0. ? smoothstep(1.004, 1.03, beside) : 1.;
  float bright = pow(10., -.24 * aLook.x);
  vec4 here = projectionMatrix * vec4(mat3(viewMatrix) * way, 1.);
  vec3 veil = textureLod(uPicture, here.xy / here.w * .5 + .5, 0.).rgb;
  clear *= exp(-2.2 * max(veil.r, max(veil.g, veil.b)));
  vec3 tint = mix(vec3(.64, .78, 1.), vec3(1., .96, .9), smoothstep(-.2, .5, aLook.y));
  vTone = mix(tint, vec3(1., .7, .45), smoothstep(.6, 1.7, aLook.y)) * (.22 + 2. * bright) * clear;
  gl_PointSize = (2.2 + 1.7 * bright) * max(uView.y / 600., 1.);
  gl_Position = here.w <= 0. || clear < .01 ? vec4(2., 2., 2., 1.) : vec4(here.xy, 0., here.w);
}
`;

export const STARS_FRAGMENT = /* glsl */ `
varying vec3 vTone;
void main() {
  vec2 at = gl_PointCoord * 2. - 1.;
  gl_FragColor = vec4(vTone * exp(-dot(at, at) * 3.2), 1.);
  #include <colorspace_fragment>
}
`;
