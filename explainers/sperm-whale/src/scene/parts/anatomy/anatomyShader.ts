import { WATER_LIGHT_GLSL } from '../sea/waterLight';
import { FROM_AIR_GLSL } from '../whale/skin/submergedFade';

export const ANATOMY_VERTEX = /* glsl */ `
attribute vec2 aBody;
#ifdef SHIFT
attribute vec3 aShift;
attribute vec3 aBend;
#endif
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;
varying vec2 vBody;
void main() {
  vec3 p = position;
  vec3 n = normal;
#ifdef SHIFT
  p += aShift;
  n = normalize(n + aBend);
#endif
  vBody = aBody;
  vLocal = p;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const ANATOMY_FRAGMENT = /* glsl */ `
${WATER_LIGHT_GLSL}
${FROM_AIR_GLSL}
uniform vec3 uTint;
uniform vec3 uColor;
uniform vec3 uShade;
uniform float uGlow;
uniform float uRim;
uniform float uOpacity;
uniform float uDense;
uniform vec3 uDenseColor;
uniform vec4 uPulse;
uniform vec3 uPulseColor;
uniform float uFlash;
uniform vec4 uLens;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;
varying vec2 vBody;

const float SUN_WRAP = 0.6;
const float SUN_GAIN = 0.7;
const float HEMI_GAIN = 0.8;

float lensLines(vec3 p) {
  float r2 = dot(p.yz - uLens.yz, p.yz - uLens.yz);
  float q = (p.x + uLens.w * r2) * uLens.x;
  float edge = abs(fract(q) - 0.5) * 2.0;
  float width = fwidth(q) * 2.0 + 0.06;
  return smoothstep(1.0 - width, 1.0, edge);
}

void main() {
  vec3 normal = normalize(vNormalW);
  if (!gl_FrontFacing) normal = -normal;
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = max(dot(normal, view), 0.0);
  vec3 albedo = mix(uShade, uColor, 0.35 + 0.65 * facing);
#ifdef DENSE
  albedo = mix(albedo, uDenseColor, uDense);
#endif
#ifdef LENS
  albedo = mix(albedo, uShade, lensLines(vLocal) * 0.55);
#endif
  float light = lightAt(vWorld.y);
  float wrap = clamp((dot(normal, uSunDir) + SUN_WRAP) / (1.0 + SUN_WRAP), 0.0, 1.0);
  vec3 hemi = mix(uWaterDown * 0.5, uWaterUp, smoothstep(-0.6, 1.0, normal.y)) * uAmbient;
  vec3 lit = albedo * (uSunColor * light * wrap * SUN_GAIN + hemi * HEMI_GAIN);
  float lampFall = 1.0 / (1.0 + pow(length(cameraPosition - vWorld) / uLampReach, 2.0));
  lit += uLampColor * lampFall * albedo * (0.3 + 0.7 * facing);
#ifdef WAX
  float inner = 0.3 + 1.1 * pow(facing, 1.8);
#else
  float inner = (0.3 + 0.7 * pow(facing, 1.3)) * (0.75 + 0.25 * normal.y);
#endif
  lit += albedo * uGlow * inner;
  float rim = pow(1.0 - facing, 3.0) * uRim;
  lit += mix(albedo, vec3(1.0), 0.6) * rim;
#ifdef PULSE
  float d = (vBody.x - uPulse.x) / max(uPulse.y, 1e-4);
  lit += uPulseColor * exp(-d * d) * uPulse.z * (0.35 + 0.65 * facing);
#endif
#ifdef FLASH
  lit += uPulseColor * uFlash * (0.4 + 0.6 * facing);
#endif
  float alpha = uOpacity;
#ifdef FAINT
  alpha *= 0.35 + 0.65 * pow(1.0 - facing, 1.4);
#endif
  float level = seaSwell(vWorld.xz).x;
  vec3 seen = throughWaterAt(lit, vWorld, 1.0, level);
  float sunk = uAbove * (1.0 - smoothstep(-SEE_THROUGH_WATERLINE_M, SEE_THROUGH_WATERLINE_M, vWorld.y - level));
  if (sunk > 0.0) {
    vec3 ray = normalize(vWorld - cameraPosition);
    float clear = seeThroughClear(pathFromAir(ray, level - vWorld.y));
    seen = mix(seen, mix(waterFromAir(ray), lit, clear) * vignetteAt(ray), sunk);
  }
  gl_FragColor = vec4(seen * uTint, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const GLOW_VERTEX = /* glsl */ `
attribute float aPath;
varying float vPath;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vPath = aPath;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const GLOW_FRAGMENT = /* glsl */ `
uniform vec3 uTint;
uniform vec3 uPulseColor;
uniform float uHead;
uniform float uLegStart;
uniform float uTrail;
uniform float uStrength;
varying float vPath;
varying vec3 vWorld;
varying vec3 vNormalW;

const float HEAD_WIDTH = 0.06;
const float TAIL_LENGTH = 0.3;

void main() {
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = abs(dot(normalize(vNormalW), view));
  float core = pow(facing, 1.5);
  float earlier = step(vPath, uLegStart) * uTrail;
  float ahead = vPath - uHead;
  float head = exp(-(ahead * ahead) / (HEAD_WIDTH * HEAD_WIDTH));
  float behind = step(uLegStart, vPath) * step(vPath, uHead);
  float tail = behind * exp(ahead / TAIL_LENGTH) * 0.6;
  float glow = (max(head, tail) + earlier) * uStrength * core;
  gl_FragColor = vec4(uPulseColor * glow * uTint, 1.0);
  #include <colorspace_fragment>
}
`;

export const HALO_VERTEX = /* glsl */ `
varying vec2 vUv;
uniform float uSize;
void main() {
  vUv = uv - 0.5;
  vec4 centre = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  centre.xy += position.xy * uSize;
  gl_Position = projectionMatrix * centre;
}
`;

export const HALO_FRAGMENT = /* glsl */ `
uniform vec3 uTint;
uniform vec3 uPulseColor;
uniform float uStrength;
varying vec2 vUv;
void main() {
  float r = length(vUv) * 2.0;
  float glow = exp(-r * r * 6.0) + exp(-r * r * 40.0) * 0.8;
  gl_FragColor = vec4(uPulseColor * glow * uStrength * uTint, 1.0);
  #include <colorspace_fragment>
}
`;

export const RING_FRAGMENT = /* glsl */ `
uniform vec3 uTint;
uniform vec3 uPulseColor;
uniform float uStrength;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = abs(dot(normalize(vNormalW), view));
  gl_FragColor = vec4(uPulseColor * uStrength * (0.4 + 0.6 * facing) * uTint, 1.0);
  #include <colorspace_fragment>
}
`;

export const RING_VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;
