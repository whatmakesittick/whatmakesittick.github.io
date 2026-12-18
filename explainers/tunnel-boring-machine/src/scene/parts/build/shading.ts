import { Color, Matrix4 } from 'three';
import type { MeshStandardMaterial, Vector4 } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { SEGMENTS } from '../../../model/layout';
import { THEME } from '../../../theme';

export const STREAK_ROW = 0.05;
export const PIECE_COUNT = SEGMENTS.length + 1;

export interface StreakUniforms {
  readonly uStreak: { value: number };
  readonly uPoolPhase: { value: number };
}

export interface PoolSpot {
  readonly angle: number;
  readonly width: number;
}

function poolShape(spot: PoolSpot | undefined): string {
  if (!spot) return '1.0';
  const a = spot.angle.toFixed(3);
  return `(0.2 + 0.8 * exp(-pow(abs(mod(vPoolAngle - ${a} + 3.14159, 6.28318) - 3.14159) / ${spot.width.toFixed(3)}, 2.0)))`;
}

export function streaked(
  material: MeshStandardMaterial,
  uniforms: StreakUniforms,
  key: string,
  period: number,
  glow: number,
  spot?: PoolSpot,
): MeshStandardMaterial {
  return chainShaderPatch(material, `build-streak-${key}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vPoolZ;\nvarying float vPoolAngle;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 poolAt = vec4(transformed, 1.0);
vPoolAngle = atan(-objectNormal.y, -objectNormal.x);
#ifdef USE_INSTANCING
  poolAt = instanceMatrix * poolAt;
#endif
vPoolZ = (modelMatrix * poolAt).z;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vPoolZ;\nvarying float vPoolAngle;\nuniform float uStreak;\nuniform float uPoolPhase;',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
#ifdef USE_MAP
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * texture2D(map, vec2(vMapUv.x, ${STREAK_ROW})).rgb, uStreak);
#endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float poolWave = 0.5 + 0.5 * cos(6.2831853 * (vPoolZ - uPoolPhase) / ${period.toFixed(1)});
totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * diffuseColor.rgb * ${glow.toFixed(3)} * pow(poolWave, 6.0) * ${poolShape(spot)} * (1.0 - 0.6 * uStreak);`,
      );
  });
}

export interface LampUniforms {
  readonly uLamps: { value: Vector4[] };
}

export interface LampLook {
  readonly gain: number;
  readonly wrap: number;
  readonly shine: number;
  readonly spec: number;
  readonly gloss?: string;
}

function lampTerm(i: number, look: LampLook): string {
  const f = (value: number) => value.toFixed(3);
  return `{
  vec3 toLamp = vLampAt${i} + vViewPosition;
  float lampD = length(toLamp);
  vec3 lampL = toLamp / lampD;
  float lampFall = 1.0 / (1.0 + lampD * lampD / (uLamps[${i}].w * uLamps[${i}].w));
  float lampLit = clamp((dot(normal, lampL) + ${f(look.wrap)}) / ${f(1 + look.wrap)}, 0.0, 1.0);
  vec3 lampH = normalize(lampL + normalize(vViewPosition));
  float lampSpec = pow(max(dot(normal, lampH), 0.0), ${f(look.shine)}) * ${f(look.spec)} * lampGloss;
  totalEmissiveRadiance += uLampTint * lampFall * (diffuseColor.rgb * lampLit * ${f(look.gain)} + lampSpec);
}`;
}

export function lampLit(
  material: MeshStandardMaterial,
  key: string,
  uniforms: LampUniforms,
  look: LampLook,
): MeshStandardMaterial {
  const count = uniforms.uLamps.value.length;
  const ids = Array.from({ length: count }, (_, i) => i);
  const varyings = ids.map((i) => `varying vec3 vLampAt${i};`).join('\n');
  return chainShaderPatch(material, `build-lamp-${key}`, (shader) => {
    shader.uniforms.uLamps = uniforms.uLamps;
    shader.uniforms.uLampTint = { value: new Color(THEME.lampWarm) };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform vec4 uLamps[${count}];\n${varyings}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\n${ids.map((i) => `vLampAt${i} = (modelViewMatrix * vec4(uLamps[${i}].xyz, 1.0)).xyz;`).join('\n')}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform vec3 uLampTint;\nuniform vec4 uLamps[${count}];\n${varyings}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\nfloat lampGloss = ${look.gloss ?? '1.0'};\n${ids.map((i) => lampTerm(i, look)).join('\n')}`,
      );
  });
}

export interface PieceUniforms {
  readonly uPieces: { value: Matrix4[] };
}

export function pieceMatrices(): PieceUniforms {
  return { uPieces: { value: Array.from({ length: PIECE_COUNT }, () => new Matrix4()) } };
}

export function posed(
  material: MeshStandardMaterial,
  uniforms: PieceUniforms,
): MeshStandardMaterial {
  return chainShaderPatch(material, 'build-pieces', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float piece;\nuniform mat4 uPieces[${PIECE_COUNT}];`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nmat4 pieceM = uPieces[int(piece + 0.5)];\nobjectNormal = mat3(pieceM) * objectNormal;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed = (pieceM * vec4(transformed, 1.0)).xyz;',
      );
  });
}
