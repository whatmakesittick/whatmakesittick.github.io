export const AURORA_FILM = /* glsl */ `
vec3 unmixed(vec3 light) {
  float red = smoothstep(.55, 1.8, light.r / max(light.g, 1e-5));
  float both = red * (1. - red);
  vec3 low = vec3(min(light.r, .25 * light.g + max(light.b - .35 * light.g, 0.)), light.gb);
  vec3 high = vec3(light.r, .16 * light.g, max(light.b, min(.24 * light.r, .8 * light.g)));
  vec3 clean = mix(low, high, red);
  clean.b += 3. * both * max(min(light.r, light.g) - light.b, 0.);
  return clean * (1. - 1.2 * both);
}
vec3 exposed(vec3 light) {
  float full = max(max(light.r, light.g), max(light.b, 1e-5));
  vec3 tint = light / full;
  float seen = 1. - exp(-full * (.72 + .24 * min(full, 1.2)));
  vec3 deep = tint * (.4 + .6 * tint);
  float burnt = smoothstep(2., 14., full);
  return seen * mix(deep, .7 + .3 * tint, burnt * .7);
}
vec3 auroraFilm(vec3 light) {
  return exposed(unmixed(light));
}
`;
