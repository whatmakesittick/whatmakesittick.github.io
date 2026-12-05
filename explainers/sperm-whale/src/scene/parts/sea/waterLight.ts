import { Color, Vector3 } from 'three';
import type { IUniform } from 'three';
import type { SeaMood } from './mood';

const SUN_DIRECTION = new Vector3(0.3, 1, -0.5).normalize();
const LIGHT_FALLOFF_PER_M = 0.035;
const LAMP_REACH_M = 13;
const LAMP_COLOR = '#9fc4ff';
const LAMP_GAIN = 1.2;

export const WATER_LIGHT_GLSL = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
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
uniform float uCameraDepthY;
uniform vec3 uLampColor;
uniform float uLampReach;

const float HAZE_LIFT = 0.3;

vec3 waterColor(vec3 dir) {
  vec3 low = mix(uWaterSide, uWaterDown, smoothstep(0.0, -0.85, dir.y));
  return mix(low, uWaterUp, smoothstep(0.05, 0.95, dir.y));
}

float lightAt(float y) {
  return exp(clamp(y - uCameraDepthY, -40.0, 40.0) * uLightFalloff);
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

vec3 throughWater(vec3 color, vec3 worldPos) {
  vec3 ray = worldPos - cameraPosition;
  float reach = length(ray);
  vec3 dir = ray / max(reach, 1e-4);
  float fog = 1.0 - exp(-reach * uExtinction);
  vec3 haze = waterColor(normalize(vec3(dir.x, dir.y * HAZE_LIFT, dir.z)));
  haze += uSunColor * shaftPattern(dir) * uShafts * 0.35;
  return mix(color, haze, fog);
}
`;

export interface WaterLightUniforms {
  readonly uSunDir: IUniform<Vector3>;
  readonly uSunColor: IUniform<Color>;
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
  readonly uCameraDepthY: IUniform<number>;
  readonly uLampColor: IUniform<Color>;
  readonly uLampReach: IUniform<number>;
}

export class WaterLight {
  readonly uniforms: WaterLightUniforms = {
    uSunDir: { value: SUN_DIRECTION.clone() },
    uSunColor: { value: new Color() },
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
    uCameraDepthY: { value: 0 },
    uLampColor: { value: new Color(LAMP_COLOR) },
    uLampReach: { value: LAMP_REACH_M },
  };
  private readonly lampBase = new Color(LAMP_COLOR);

  apply(mood: SeaMood, cameraY: number): void {
    const u = this.uniforms;
    u.uSunColor.value.copy(mood.sun);
    u.uWaterUp.value.copy(mood.up);
    u.uWaterSide.value.copy(mood.side);
    u.uWaterDown.value.copy(mood.down);
    u.uAmbient.value = mood.ambient;
    u.uExtinction.value = mood.extinctionPerM;
    u.uCaustics.value = mood.caustics;
    u.uShafts.value = mood.shafts;
    u.uSurface.value = mood.surface;
    u.uCameraDepthY.value = cameraY;
    u.uLampColor.value.copy(this.lampBase).multiplyScalar(mood.lamp * LAMP_GAIN);
  }

  advance(seconds: number): void {
    this.uniforms.uSeaTime.value += seconds;
  }
}
