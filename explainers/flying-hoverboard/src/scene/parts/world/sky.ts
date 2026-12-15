import {
  BackSide,
  Color,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  UniformsLib,
  UniformsUtils,
  Vector3,
  Vector4,
} from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { MaterialLibrary } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import { glslFloat } from '@core/scene/shaderPatch';
import { LOOK, PALETTE, SUN_DIRECTION } from './look';

export const SKY_DOME = {
  segments: [32, 16],
  renderOrder: -1000,
  hazeBand: 0.01,
  glowFalloff: 2.2,
  bandFalloff: 3.5,
  lineFalloff: 16,
  cloud: { lift: 0.12, scale: [1.3, 3.1], cover: [0.48, 0.86], band: [0.02, 0.18] },
} as const;

const f = (value: number) => glslFloat(value, 4);

export function tone(hex: string, strength: number): Vector4 {
  return new Vector4(...new Color(hex).toArray(), strength);
}
const { cloud } = SKY_DOME;

const VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = clip.xyww;
}
`;

const FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uCloud;
uniform vec3 uSun;
uniform vec4 uShape;
uniform vec4 uBand;
uniform vec4 uLine;
varying vec3 vDirection;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  vec3 direction = normalize(vDirection);
  float up = max(direction.y, 0.0);
  vec3 sky = mix(uHorizon, uZenith, pow(up, uShape.x));
  sky = mix(sky, uBand.rgb, exp(-up * ${f(SKY_DOME.bandFalloff)}) * uBand.a);
  sky = mix(sky, uLine.rgb, exp(-up * ${f(SKY_DOME.lineFalloff)}) * uLine.a);
  vec2 bearing = normalize(direction.xz + vec2(0.00001));
  float toward = max(dot(bearing, normalize(uSun.xz)), 0.0);
  sky = mix(sky, uGlow, pow(toward, uShape.z) * exp(-up * ${f(SKY_DOME.glowFalloff)}) * uShape.y);
  vec2 plane = direction.xz / (up + ${f(cloud.lift)});
  float shape = noise(plane * ${f(cloud.scale[0])}) * 0.6 + noise(plane * ${f(cloud.scale[1])} + 7.0) * 0.4;
  float cover = smoothstep(${f(cloud.cover[0])}, ${f(cloud.cover[1])}, shape)
    * smoothstep(${f(cloud.band[0])}, ${f(cloud.band[1])}, up);
  sky = mix(sky, uCloud, cover * uShape.w);
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - smoothstep(-${f(SKY_DOME.hazeBand)}, 0.0, direction.y));
  gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
}
`;

export function createSkyDome(materials: MaterialLibrary, tracker: ResourceTracker): Mesh {
  const { sky } = LOOK;
  const material = tracker.track(
    new ShaderMaterial({
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        uZenith: { value: new Color(PALETTE.zenith) },
        uHorizon: { value: new Color(PALETTE.horizon) },
        uGlow: { value: new Color(sky.glow) },
        uCloud: { value: new Color(sky.cloudTint) },
        uSun: { value: new Vector3(...SUN_DIRECTION) },
        uShape: { value: new Vector4(sky.curve, sky.glowStrength, sky.glowSpread, sky.clouds) },
        uBand: { value: tone(sky.band, sky.bandStrength) },
        uLine: { value: tone(sky.line, sky.lineStrength) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: BackSide,
      depthTest: false,
      depthWrite: false,
      fog: true,
      toneMapped: false,
    }),
  );
  materials.register(UNDIMMED_GROUP, material);
  const dome = new Mesh(tracker.track(new SphereGeometry(1, ...SKY_DOME.segments)), material);
  dome.name = 'sky';
  dome.frustumCulled = false;
  dome.renderOrder = SKY_DOME.renderOrder;
  return dome;
}
