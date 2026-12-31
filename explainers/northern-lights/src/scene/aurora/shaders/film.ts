export const AURORA_FILM = /* glsl */ `
vec3 unmixed(vec3 light) {
  float yellow = max(min(light.r, light.g) - light.b, 0.);
  float green = smoothstep(-.42, .26, (light.g - light.r) / max(light.g + light.r, 1e-5));
  return light - yellow * vec3(.86 * green, .8 - .8 * green, .3 * green - .3);
}
vec3 auroraFilm(vec3 light) {
  light = unmixed(light);
  float full = max(max(light.r, light.g), max(light.b, 1e-5));
  vec3 tint = light / full;
  float seen = 1. - exp(-full * (.72 + .24 * min(full, 1.2)));
  vec3 deep = tint * (.4 + .6 * tint);
  float burnt = smoothstep(2., 14., full);
  return seen * mix(deep, .7 + .3 * tint, burnt * .9);
}
`;
