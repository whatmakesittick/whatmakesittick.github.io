export const AURORA_FILM = /* glsl */ `
vec3 auroraFilm(vec3 light) {
  float full = max(max(light.r, light.g), max(light.b, 1e-5));
  vec3 tint = light / full;
  float seen = 1. - exp(-.95 * pow(full, 1.15));
  vec3 deep = pow(tint, vec3(1.55));
  float burnt = smoothstep(1.6, 11., full);
  return seen * mix(deep, .72 + .28 * tint, burnt * .9);
}
`;
