import { Color, Vector3 } from 'three';
import type { Camera, IUniform } from 'three';
import { clamp, smoothstep } from '@core/math';
import type { SeaMood } from './mood';

const WATER_INDEX = 1.333;
const SUN_AZIMUTH = new Vector3(0.55, 0, 0.5).normalize();
const SUN_AIR_ELEVATION_RAD = 0.42;
const GRAVITY = 9.81;

interface SwellWave {
  readonly dir: readonly [number, number];
  readonly wavelengthM: number;
  readonly amplitudeM: number;
  readonly shift: number;
}

const SWELL: readonly SwellWave[] = [
  { dir: [0.96, 0.28], wavelengthM: 64, amplitudeM: 0.2, shift: 0 },
  { dir: [0.71, -0.7], wavelengthM: 31, amplitudeM: 0.09, shift: 1.7 },
  { dir: [-0.2, 0.98], wavelengthM: 11, amplitudeM: 0.035, shift: 4.1 },
  { dir: [0.45, 0.89], wavelengthM: 5.3, amplitudeM: 0.016, shift: 2.3 },
];

const glslNumber = (value: number) => (Number.isInteger(value) ? `${value}.0` : `${value}`);

const SWELL_SUM = SWELL.map(
  (wave) =>
    `swellWave(xz, vec2(${wave.dir.map(glslNumber).join(', ')}), ${glslNumber(wave.wavelengthM)}, ${glslNumber(wave.amplitudeM)}, ${glslNumber(wave.shift)})`,
).join(' + ');

export function seaLevelAt(x: number, z: number, seconds: number): number {
  return SWELL.reduce((sum, wave) => {
    const k = (2 * Math.PI) / wave.wavelengthM;
    const phase =
      (x * wave.dir[0] + z * wave.dir[1]) * k - Math.sqrt(GRAVITY * k) * seconds + wave.shift;
    return sum + wave.amplitudeM * Math.sin(phase);
  }, 0);
}
const SUN_GAIN = 2.6;
const SUN_EXPOSURE_POWER = 0.35;
const RED_KEEPS = { red: 0.12, green: 0.72 } as const;
const LIGHT_FALLOFF_PER_M = 0.035;
const LAMP = { reachM: 55, color: '#b4cdf5', gain: 2.4, riseM: 4, aheadM: 5 } as const;
const SKY = { zenith: '#3478c6', horizon: '#bcd5ea', haze: '#d3dfe6', warm: '#f6dcbd' } as const;
const ABOVE_BLEND_M = 0.25;

export const WATER_LIGHT_GLSL = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunAir;
uniform vec3 uSunColor;
uniform vec3 uTopLight;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyHaze;
uniform vec3 uSkyWarm;
uniform vec3 uWaterUp;
uniform vec3 uWaterSide;
uniform vec3 uWaterDown;
uniform float uAmbient;
uniform float uExtinction;
uniform float uLightFalloff;
uniform float uCaustics;
uniform float uShafts;
uniform float uSurface;
uniform float uSeaTime;
uniform float uReferenceY;
uniform float uAbove;
uniform float uCameraLift;
uniform float uVignette;
uniform vec3 uLampColor;
uniform vec3 uLampPos;
uniform float uLampReach;

const float AIR_EXTINCTION = 0.0006;
const vec3 ABSORPTION = vec3(0.05, 0.016, 0.008);
const float ABSORPTION_SOFT_M = 6.0;
const float AIR_TRANSMISSION = 0.5;
const float AIR_TINT = 0.3;
const float AIR_VIEW_EXTINCTION = 0.1;
const float AIR_DEEP = 0.7;
const vec3 AIR_ABSORPTION = vec3(0.35, 0.08, 0.05);
const float FOG_SOFT_M = 40.0;
const vec3 SURFACE_TEAL = vec3(0.02, 0.13, 0.15);
const float HAZE_CEILING = 0.12;
const float GRAVITY = ${glslNumber(GRAVITY)};

vec4 swellWave(vec2 xz, vec2 dir, float wavelength, float amplitude, float shift) {
  float k = ${glslNumber(2 * Math.PI)} / wavelength;
  float phase = dot(xz, dir) * k - sqrt(GRAVITY * k) * uSeaTime + shift;
  return vec4(amplitude * sin(phase), amplitude * k * cos(phase) * dir, 0.0);
}

vec3 seaSwell(vec2 xz) {
  return (${SWELL_SUM}).xyz;
}

vec3 waterColor(vec3 dir) {
  vec3 low = mix(uWaterSide, uWaterDown, smoothstep(0.0, -0.85, dir.y));
  return mix(low, uWaterUp, smoothstep(0.05, 0.95, dir.y));
}

vec3 skyBase(vec3 dir) {
  float rise = clamp(dir.y, 0.0, 1.0);
  vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(rise, 0.45));
  float sun = max(dot(dir, uSunAir), 0.0);
  return sky + uSunColor * (pow(sun, 900.0) * 6.0 + pow(sun, 40.0) * 0.3 + pow(sun, 5.0) * 0.14);
}

vec3 skyColor(vec3 dir) {
  float band = exp(-clamp(dir.y, 0.0, 1.0) * 12.0) * (0.575 + 0.275 * dot(dir, uSunAir));
  return mix(skyBase(dir), uSkyWarm, band);
}

float lightAt(float y) {
  return exp(clamp(min(y, 0.0) - uReferenceY, -40.0, 40.0) * uLightFalloff);
}

float causticAt(vec2 p) {
  float t = uSeaTime;
  vec2 q = p * 0.55;
  vec2 w = vec2(sin(q.y * 1.7 + t * 0.9), sin(q.x * 1.9 - t * 0.7)) * 0.9;
  float a = abs(sin(q.x * 2.3 + w.x + t * 0.6) + sin(q.y * 2.1 + w.y - t * 0.5));
  float b = abs(sin((q.x + q.y) * 1.6 - w.y + t * 0.8) + sin((q.x - q.y) * 1.8 + w.x + t * 0.4));
  float lines = (1.0 - smoothstep(0.0, 0.55, a)) + (1.0 - smoothstep(0.0, 0.55, b));
  return lines * lines * 0.5;
}

float shaftPattern(vec3 dir) {
  vec3 axis = uSunDir;
  vec3 side = normalize(cross(axis, vec3(0.0, 0.0, 1.0)));
  vec3 other = cross(axis, side);
  float around = atan(dot(dir, other), dot(dir, side));
  float t = uSeaTime * 0.12;
  float rays = 0.5 + 0.5 * sin(around * 23.0 + sin(around * 7.0 + t) * 2.0 + t);
  rays *= 0.55 + 0.45 * sin(around * 41.0 - t * 1.7 + 1.3);
  rays = pow(rays, 3.0);
  float toward = max(dot(dir, axis), 0.0);
  float blur = 1.0 - smoothstep(0.9, 0.99, toward);
  return rays * blur * pow(toward, 3.0) * smoothstep(-0.2, 0.6, dir.y);
}

float underwaterShare(float fromY, float toY) {
  if (fromY < 0.0 && toY < 0.0) return 1.0;
  if (fromY >= 0.0 && toY >= 0.0) return 0.0;
  return (fromY < 0.0 ? -fromY : -toY) / max(abs(fromY - toY), 1e-4);
}

vec3 cameraForward() {
  return -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
}

float vignetteAt(vec3 dir) {
  return 1.0 - uVignette * smoothstep(0.985, 0.86, dot(dir, cameraForward()));
}

vec3 lampLight(vec3 worldPos, vec3 normal, out float falloff) {
  vec3 toLamp = uLampPos - worldPos;
  float reach = length(toLamp);
  falloff = 1.0 / (1.0 + pow(reach / uLampReach, 2.0));
  float wrap = clamp((dot(normal, toLamp / max(reach, 1e-4)) + 0.35) / 1.35, 0.0, 1.0);
  return uLampColor * falloff * wrap;
}

vec3 throughWaterSoft(vec3 color, vec3 worldPos, float thickness, float level, float softM) {
  vec3 ray = worldPos - cameraPosition;
  float reach = length(ray);
  vec3 dir = ray / max(reach, 1e-4);
  float wet = reach * underwaterShare(cameraPosition.y - level, worldPos.y - level);
  float fromAir = step(0.0, uCameraLift) * smoothstep(0.05, 0.4, uCameraLift);
  float depthFog = wet * wet / max(wet + softM, 1e-3) * uExtinction;
  vec3 absorbed = ABSORPTION * wet * wet / (wet + ABSORPTION_SOFT_M);
  vec3 sink = uCameraLift > 0.0 ? refract(dir, vec3(0.0, 1.0, 0.0), 0.75) : dir;
  vec3 haze = waterColor(normalize(vec3(sink.x, min(sink.y, HAZE_CEILING), sink.z)));
  if (fromAir > 0.0) {
    float tinted = step(1e-3, wet);
    depthFog = mix(depthFog, wet * AIR_VIEW_EXTINCTION + AIR_TINT * tinted, fromAir);
    absorbed = mix(absorbed, AIR_ABSORPTION * wet, fromAir);
    haze = mix(haze, mix(haze * AIR_DEEP, SURFACE_TEAL, 0.6), fromAir);
    color *= mix(1.0, AIR_TRANSMISSION, fromAir * tinted);
  }
  float fog = 1.0 - exp(-depthFog * thickness);
  color *= exp(-absorbed * thickness);
  if (uShafts > 0.0) haze += uSunColor * shaftPattern(dir) * uShafts * 0.3;
  vec3 seen = mix(color, haze, fog);
  if (uAbove > 0.0) seen = mix(seen, uSkyHaze, (1.0 - exp(-(reach - wet) * AIR_EXTINCTION)) * uAbove);
  return seen * vignetteAt(dir);
}

vec3 throughWaterAt(vec3 color, vec3 worldPos, float thickness, float level) {
  return throughWaterSoft(color, worldPos, thickness, level, FOG_SOFT_M);
}

vec3 throughWater(vec3 color, vec3 worldPos) {
  return throughWaterAt(color, worldPos, 1.0, seaSwell(worldPos.xz).x);
}
`;

export interface WaterLightUniforms {
  readonly uSunDir: IUniform<Vector3>;
  readonly uSunAir: IUniform<Vector3>;
  readonly uSunColor: IUniform<Color>;
  readonly uTopLight: IUniform<Color>;
  readonly uSkyZenith: IUniform<Color>;
  readonly uSkyHorizon: IUniform<Color>;
  readonly uSkyHaze: IUniform<Color>;
  readonly uSkyWarm: IUniform<Color>;
  readonly uWaterUp: IUniform<Color>;
  readonly uWaterSide: IUniform<Color>;
  readonly uWaterDown: IUniform<Color>;
  readonly uAmbient: IUniform<number>;
  readonly uExtinction: IUniform<number>;
  readonly uLightFalloff: IUniform<number>;
  readonly uCaustics: IUniform<number>;
  readonly uShafts: IUniform<number>;
  readonly uSurface: IUniform<number>;
  readonly uSeaTime: IUniform<number>;
  readonly uReferenceY: IUniform<number>;
  readonly uAbove: IUniform<number>;
  readonly uCameraLift: IUniform<number>;
  readonly uVignette: IUniform<number>;
  readonly uLampColor: IUniform<Color>;
  readonly uLampPos: IUniform<Vector3>;
  readonly uLampReach: IUniform<number>;
}

export interface LightState {
  readonly depthM: number;
  readonly daylight: number;
  readonly redLight: number;
}

function sunInAir(): Vector3 {
  const lean = Math.cos(SUN_AIR_ELEVATION_RAD);
  return SUN_AZIMUTH.clone().multiplyScalar(lean).setY(Math.sin(SUN_AIR_ELEVATION_RAD));
}

function sunInWater(air: Vector3): Vector3 {
  const bent = Math.cos(SUN_AIR_ELEVATION_RAD) / WATER_INDEX;
  return SUN_AZIMUTH.clone()
    .multiplyScalar(bent)
    .setY(Math.sqrt(1 - bent * bent))
    .normalize()
    .multiplyScalar(Math.sign(air.y));
}

export function sunGain(daylight: number): number {
  return SUN_GAIN * Math.pow(clamp(daylight, 0, 1), SUN_EXPOSURE_POWER);
}

export function aboveShare(cameraY: number): number {
  return smoothstep(cameraY, -ABOVE_BLEND_M, ABOVE_BLEND_M);
}

export class WaterLight {
  readonly uniforms: WaterLightUniforms;
  private readonly lampBase = new Color(LAMP.color);
  private readonly redPull = new Color();
  private readonly up = new Vector3();
  private readonly forward = new Vector3();

  constructor() {
    const air = sunInAir();
    this.uniforms = {
      uSunDir: { value: sunInWater(air) },
      uSunAir: { value: air },
      uSunColor: { value: new Color() },
      uTopLight: { value: new Color() },
      uSkyZenith: { value: new Color(SKY.zenith) },
      uSkyHorizon: { value: new Color(SKY.horizon) },
      uSkyHaze: { value: new Color(SKY.haze) },
      uSkyWarm: { value: new Color(SKY.warm) },
      uWaterUp: { value: new Color() },
      uWaterSide: { value: new Color() },
      uWaterDown: { value: new Color() },
      uAmbient: { value: 1 },
      uExtinction: { value: 0.05 },
      uLightFalloff: { value: LIGHT_FALLOFF_PER_M },
      uCaustics: { value: 0 },
      uShafts: { value: 0 },
      uSurface: { value: 0 },
      uSeaTime: { value: 0 },
      uReferenceY: { value: 0 },
      uAbove: { value: 0 },
      uCameraLift: { value: 0 },
      uVignette: { value: 0 },
      uLampColor: { value: new Color() },
      uLampPos: { value: new Vector3() },
      uLampReach: { value: LAMP.reachM },
    };
  }

  apply(mood: SeaMood, state: LightState): void {
    const u = this.uniforms;
    const red = clamp(state.redLight, 0, 1);
    u.uSunColor.value
      .copy(mood.sun)
      .multiplyScalar(sunGain(state.daylight))
      .multiply(
        this.redPull.setRGB(
          RED_KEEPS.red + (1 - RED_KEEPS.red) * red,
          RED_KEEPS.green + (1 - RED_KEEPS.green) * red,
          1,
        ),
      );
    u.uTopLight.value.copy(mood.top);
    u.uWaterUp.value.copy(mood.up);
    u.uWaterSide.value.copy(mood.side);
    u.uWaterDown.value.copy(mood.down);
    u.uAmbient.value = mood.ambient;
    u.uExtinction.value = mood.extinctionPerM;
    u.uCaustics.value = mood.caustics;
    u.uShafts.value = mood.shafts;
    u.uSurface.value = mood.surface;
    u.uVignette.value = mood.vignette;
    u.uReferenceY.value = -Math.max(0, state.depthM);
    u.uLampColor.value.copy(this.lampBase).multiplyScalar(mood.lamp * LAMP.gain);
  }

  follow(camera: Camera): void {
    const u = this.uniforms;
    u.uCameraLift.value = this.heightAboveSea(camera);
    u.uAbove.value = aboveShare(u.uCameraLift.value);
    this.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    camera.getWorldDirection(this.forward);
    u.uLampPos.value
      .copy(camera.position)
      .addScaledVector(this.up, LAMP.riseM)
      .addScaledVector(this.forward, LAMP.aheadM);
  }

  heightAboveSea(camera: Camera): number {
    const { x, y, z } = camera.position;
    return y - seaLevelAt(x, z, this.uniforms.uSeaTime.value);
  }

  advance(seconds: number): void {
    this.uniforms.uSeaTime.value += seconds;
  }
}
