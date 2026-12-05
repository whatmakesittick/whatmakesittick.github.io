import { Color, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';

const DIGITS = 3;
const FALLBACK_STRETCH_M = 0.0005;
const GAUSS_FALLOFF = 2.2;
const NOISE_CELLS = 4.2;
const NOISE_FLOOR = 0.12;
const NOISE_GAIN = 1.5;
const NOISE_LOW = 0.12;
const NOISE_HIGH = 0.85;
const SEED_SCALE = 17.3;
const LIT_GAIN = 1.3;
const LIGHT_TINT = '#fffaf0';
const SHADOW_TINT = '#8a99ae';
const MAX_ALPHA = 0.92;
const FOG_SHARE = 0.3;
const HASH_A = 127.1;
const HASH_B = 311.7;
const HASH_SCALE = 43758.5453;

const VERTEX = /* glsl */ `
attribute vec3 aCentre;
attribute vec3 aStretch;
attribute float aWidth;
attribute float aAlpha;
attribute float aSeed;
attribute float aShade;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
varying float vShade;
varying float vLit;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(aCentre, 1.0);
  vec2 stretch = (modelViewMatrix * vec4(aStretch, 0.0)).xy;
  float reach = length(stretch);
  vec2 along = reach > ${glslFloat(FALLBACK_STRETCH_M, 4)} ? stretch / reach : vec2(1.0, 0.0);
  vec2 across = vec2(-along.y, along.x);
  float lengthM = aWidth + reach;
  vec2 offset = along * position.x * lengthM + across * position.y * aWidth;
  mvPosition.xy += offset;
  vLit = clamp(0.5 + offset.y / (lengthM + aWidth), 0.0, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = position.xy * 2.0;
  vAlpha = aAlpha;
  vSeed = aSeed;
  vShade = aShade;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uLight;
uniform vec3 uShadow;
varying float vLit;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
varying float vShade;
#include <fog_pars_fragment>

const float GAUSS = ${glslFloat(GAUSS_FALLOFF, DIGITS)};
const float CELLS = ${glslFloat(NOISE_CELLS, DIGITS)};
const float FLOOR = ${glslFloat(NOISE_FLOOR, DIGITS)};
const float LOW = ${glslFloat(NOISE_LOW, DIGITS)};
const float HIGH = ${glslFloat(NOISE_HIGH, DIGITS)};
const float MAX_ALPHA = ${glslFloat(MAX_ALPHA, DIGITS)};
const float FOG_SHARE = ${glslFloat(FOG_SHARE, DIGITS)};
const float GAIN = ${glslFloat(NOISE_GAIN, DIGITS)};

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(${glslFloat(HASH_A, DIGITS)}, ${glslFloat(HASH_B, DIGITS)}))) * ${glslFloat(HASH_SCALE, DIGITS)});
}

float valueNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
    mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  float r2 = dot(vUv, vUv);
  float edge = exp(-GAUSS);
  float blob = max(0.0, (exp(-GAUSS * r2) - edge) / (1.0 - edge));
  float wisp = valueNoise(vUv * CELLS + vSeed * ${glslFloat(SEED_SCALE, DIGITS)});
  float alpha = clamp(blob * (FLOOR + GAIN * smoothstep(LOW, HIGH, wisp)) * vAlpha, 0.0, MAX_ALPHA);
  vec3 lit = mix(uShadow, uLight, clamp(vLit * ${glslFloat(LIT_GAIN, DIGITS)} * vShade, 0.0, 1.0));
  gl_FragColor = vec4(lit * uColor, alpha);
  #ifdef USE_FOG
  float fogMix = smoothstep(fogNear, fogFar, vFogDepth) * FOG_SHARE;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogMix);
  #endif
}
`;

export function createBlowMaterial(tint: string): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uColor: { value: new Color(tint) },
        uLight: { value: new Color(LIGHT_TINT) },
        uShadow: { value: new Color(SHADOW_TINT) },
      },
    ]),
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
}
