export const AROUND_GLSL = /* glsl */ `
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uSkyGlow;
uniform vec3 uGroundTone;
uniform vec3 uGlowWay;
uniform vec3 uShade;
vec3 aroundAt(vec3 way, float blur) {
  float rise = dot(way, uUp);
  float sunny = .5 + .5 * dot(way, uGlowWay);
  vec3 low = mix(uSkyLow, uSkyGlow, sunny * sunny);
  vec3 sky = mix(low, uSkyHigh, 1. - exp(-max(rise, 0.) * 3.));
  return uShade * mix(uGroundTone, sky, smoothstep(-.05 - blur, .05 + blur, rise));
}
`;
