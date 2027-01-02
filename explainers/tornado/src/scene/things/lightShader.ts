import { GROUND_LIGHT_GLSL } from '../shaders/groundShader';

export const THING_LIGHT_GLSL = /* glsl */ `
${GROUND_LIGHT_GLSL}
const vec3 OPEN_SKY = vec3(.49, .3, .82);
vec3 thingLight(vec3 p, vec3 n, float open_) {
  vec4 lit = airLitAt(vec3(p.x, max(p.y, 40.), p.z));
  float sun = .92 * exp(-lit.r * 1.2) + .03;
  vec3 direct = SUN_TONE * 3.1 * sun * max(dot(n, uSun), 0.);
  vec3 above = vec3(.34, .5, .82) * lit.g * .8 * (.5 + .5 * n.y);
  vec3 low = vec3(.74, .76, .72) * lit.b * (.34 + .5 * max(dot(n, OPEN_SKY), 0.) + .26 * n.y);
  vec3 under = vec3(.045, .06, .025) * (.5 - .5 * n.y);
  return (direct * smoothstep(.3, .9, open_) + (above + low + under) * open_) * duskLight();
}
vec3 mirrored(vec3 p, vec3 d, float rough) {
  vec4 lit = airLitAt(vec3(p.x, max(p.y, 40.), p.z));
  vec4 swirl = texture(uNoise, d * 1.7 + .2);
  float up = d.y + (swirl.g - .5) * .16;
  vec3 strip = vec3(1.02, 1., .95) * mix(.75, 1., lit.b);
  vec3 cloud = vec3(.2, .24, .3) * mix(.7, 1.5, swirl.r) * (.6 + lit.b);
  vec3 land = vec3(.035, .05, .02) * (.6 + lit.b);
  vec3 above = mix(strip, cloud, smoothstep(.16 - rough * .2, .42 + rough * .4, up));
  return mix(land, above, smoothstep(-.02 - rough * .3, .02 + rough * .3, d.y));
}
vec3 seen(vec3 tone, vec3 p) {
  vec3 to = p - cameraPosition;
  float far = length(to);
  return throughAir(tone, cameraPosition, to / far, far);
}
`;
