import { Color, DoubleSide, ShaderMaterial } from 'three';
import { WATER_LIGHT_GLSL } from '../sea/waterLight';
import type { WaterLightUniforms } from '../sea/waterLight';

const LOOK = {
  bodyDeep: '#3a120c',
  bodyWarm: '#5a1f14',
  gleam: '#f0d9cf',
  self: '#6a1f2a',
  flash: '#bfe0ff',
} as const;

const MOTION = {
  armPeriodS: 1.6,
  armWavesAlongArm: 0.9,
  armAmplitudeM: 0.04,
  armBunch: 0.15,
  finPeriodS: 2,
  finAmplitudeM: 0.014,
  finLagPerM: 5,
  finRootX: 0.33,
  finRootHalfM: 0.04,
  finSpanM: 0.07,
  mantlePeriodS: 2.4,
  mantleSqueeze: 0.1,
  mantleSqueezeShare: 0.18,
} as const;

const SHADING = {
  speckleCellsPerM: 90,
  speckleDensity: 0.55,
  speckleStrength: 0.45,
  speckleAverage: 0.14,
  speckleNearM: 3,
  speckleFarM: 8,
  bodyArcRadiusM: 0.06,
  mottleScale: 41,
  bellyLift: 1.15,
  gleamTopStart: 0.3,
  gleamTopEnd: 0.95,
  gleamGain: 0.8,
  gleamShine: 48,
  selfGain: 0.05,
  selfRimGain: 0.3,
  selfRimPower: 2,
  glowFogShare: 0.45,
  flashGain: 0.5,
  flashMantleShare: 0.6,
  eyeColor: 0.012,
  eyeGlintShine: 160,
  eyeGlintGain: 0.5,
  lampGlintShine: 90,
} as const;

function glslFloat(value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

function glslConstants(values: Record<string, number>): string {
  return Object.entries(values)
    .map(([name, value]) => `const float ${name} = ${glslFloat(value)};`)
    .join('\n');
}

const VERTEX = /* glsl */ `
attribute float aBend;
attribute float aArm;
attribute float aFin;
attribute float aMantle;
attribute float aEye;
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;
varying vec3 vNormalL;
varying vec4 vTag;

const float tau = 6.28318530718;
${glslConstants(MOTION)}

float mantlePulse(float time) {
  float phase = fract(time / mantlePeriodS);
  float squeeze = smoothstep(0.0, mantleSqueezeShare, phase);
  float refill = smoothstep(mantleSqueezeShare, 1.0, phase);
  return squeeze * (1.0 - refill);
}

void main() {
  float pulse = mantlePulse(uTime);
  vec3 p = position;
  p.yz *= 1.0 - mantleSqueeze * pulse * aMantle;
  p.yz *= 1.0 - armBunch * pulse * aBend;

  float tip = aBend * aBend * armAmplitudeM;
  float wave = tau * (uTime / armPeriodS - aBend * armWavesAlongArm + aArm);
  p.y += tip * sin(wave);
  p.z += tip * cos(wave * 0.85 + 1.3);

  float edge = clamp((abs(position.z) - finRootHalfM) / finSpanM, 0.0, 1.0);
  p.y += aFin * edge * finAmplitudeM * sin(tau * (uTime / finPeriodS - (position.x - finRootX) * finLagPerM));

  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vLocal = position;
  vNormalL = normal;
  vTag = vec4(aBend, aFin, aMantle, aEye);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${WATER_LIGHT_GLSL}
uniform float uPresence;
uniform float uFlash;
uniform vec3 uBodyDeep;
uniform vec3 uBodyWarm;
uniform vec3 uGleam;
uniform vec3 uSelf;
uniform vec3 uFlashColor;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;
varying vec3 vNormalL;
varying vec4 vTag;

${glslConstants(SHADING)}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float speckle(vec2 uv) {
  vec2 q = uv * speckleCellsPerM;
  vec2 cell = floor(q);
  vec2 local = fract(q) - 0.5;
  vec2 jitter = vec2(hash21(cell), hash21(cell + 19.7)) - 0.5;
  float size = mix(0.18, 0.42, hash21(cell + 7.1));
  float spot = 1.0 - smoothstep(size * 0.6, size, length(local - jitter * 0.4));
  return spot * step(hash21(cell + 3.3), speckleDensity);
}

vec3 bodyAlbedo(float fin, float viewDistance) {
  vec2 uv = mix(vec2(vLocal.x, atan(vLocal.z, vLocal.y) * bodyArcRadiusM), vLocal.xz, fin);
  float mottle = 0.5 + 0.5 * sin(uv.x * mottleScale + sin(uv.y * mottleScale * 1.3) * 2.0);
  vec3 color = mix(uBodyDeep, uBodyWarm, mottle);
  color *= mix(1.0, bellyLift, smoothstep(0.1, -0.6, vNormalL.y) * (1.0 - fin));
  float resolved = 1.0 - smoothstep(speckleNearM, speckleFarM, viewDistance);
  float spots = mix(speckleAverage, speckle(uv), resolved);
  return color * (1.0 - speckleStrength * spots);
}

void main() {
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  vec3 view = normalize(cameraPosition - vWorld);
  float viewDistance = length(cameraPosition - vWorld);
  float fin = vTag.y;
  float mantle = (1.0 - fin) * smoothstep(0.05, 0.35, vTag.z);
  float eye = step(0.5, vTag.w);

  vec3 albedo = mix(bodyAlbedo(fin, viewDistance), vec3(eyeColor), eye);
  float light = lightAt(vWorld.y);
  float facing = max(dot(n, view), 0.0);
  float wrap = clamp((dot(n, uSunDir) + 0.45) / 1.45, 0.0, 1.0);
  vec3 hemi = mix(uWaterDown * 0.5, uWaterUp, smoothstep(-0.6, 1.0, n.y)) * uAmbient;
  vec2 sunPlane = vWorld.xz - uSunDir.xz / max(uSunDir.y, 0.2) * vWorld.y;
  float caustic = causticAt(sunPlane * 0.9) * uCaustics * max(dot(n, uSunDir), 0.0);
  float lampFall = 1.0 / (1.0 + pow(viewDistance / uLampReach, 2.0));

  vec3 sunLight = uSunColor * light * (wrap * 0.8 + caustic * 1.4);
  vec3 lit = albedo * (sunLight + hemi);
  lit += uLampColor * lampFall * albedo * facing;

  float top = smoothstep(gleamTopStart, gleamTopEnd, vNormalL.y) * mantle;
  vec3 halfway = normalize(uSunDir + view);
  float sheen = pow(1.0 - facing, 3.0) * 0.6 + pow(max(dot(n, halfway), 0.0), gleamShine);
  vec3 incoming = uSunColor * light * wrap + hemi + uLampColor * lampFall * facing;
  lit += uGleam * incoming * sheen * top * gleamGain;

  float glint = pow(max(dot(n, halfway), 0.0), eyeGlintShine) * light
    + pow(facing, lampGlintShine) * lampFall;
  lit += uSunColor * glint * eyeGlintGain * eye;

  float rim = pow(1.0 - facing, selfRimPower) * selfRimGain;
  vec3 selfGlow = uSelf * (selfGain + rim) * (1.0 - eye);
  float glow = uFlash * flashGain * (1.0 - flashMantleShare + flashMantleShare * mantle) * (0.55 + 0.45 * facing);
  selfGlow += uFlashColor * glow * (1.0 - eye * 0.7);
  float glowFog = exp(-viewDistance * uExtinction * glowFogShare);

  gl_FragColor = vec4(throughWater(lit, vWorld) + selfGlow * glowFog, uPresence);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class SquidMaterial extends ShaderMaterial {
  constructor(light: WaterLightUniforms) {
    super({
      uniforms: {
        ...light,
        uTime: { value: 0 },
        uPresence: { value: 1 },
        uFlash: { value: 0 },
        uBodyDeep: { value: new Color(LOOK.bodyDeep) },
        uBodyWarm: { value: new Color(LOOK.bodyWarm) },
        uGleam: { value: new Color(LOOK.gleam) },
        uSelf: { value: new Color(LOOK.self) },
        uFlashColor: { value: new Color(LOOK.flash) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: true,
      side: DoubleSide,
    });
  }

  setTime(seconds: number): void {
    this.uniforms.uTime.value = seconds;
  }

  setLook(presence: number, flash: number): void {
    this.uniforms.uPresence.value = presence;
    this.uniforms.uFlash.value = flash;
  }
}
