export const EVENING_GLSL = /* glsl */ `
uniform float uEvening;
vec3 eveningSky(float rise, float sunny) {
  float glow = sunny * sunny;
  vec3 low = mix(vec3(1.02, .60, .37), vec3(1.7, .92, .42), glow);
  vec3 middle = mix(vec3(.66, .56, .52), vec3(1.1, .82, .56), glow);
  vec3 blue = mix(vec3(.19, .36, .64), vec3(.36, .45, .60), glow);
  vec3 top = vec3(.045, .15, .40);
  vec3 sky = mix(low, middle, smoothstep(0., .085, rise));
  sky = mix(sky, blue, smoothstep(.04, .25, rise));
  return mix(sky, top, smoothstep(.2, .75, rise));
}
`;
