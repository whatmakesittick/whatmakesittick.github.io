import { Color, MeshStandardMaterial, Vector3 } from 'three';
import type { IUniform, MeshStandardMaterialParameters } from 'three';
import { registered } from '@core/scene/meshes';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { OrbitReading } from '../../ids';
import type { PartContext, SceneGroup } from './context';
import { CUT_BODY, CUT_HEAD, OPENNESS_UNIFORM } from './cut';
import { insertAfter } from './shaderInserts';
import type { Insert } from './shaderInserts';
import {
  EARTH_BODY,
  FRAGMENT_HEAD,
  INFRARED_BODY,
  METALNESS_OR_GLOW_BODY,
  NEAR_DISSOLVE_BODY,
  ROUGHNESS_BODY,
  SUN_BODY,
  VERTEX_BODY,
  VERTEX_HEAD,
} from './spaceShader';

export interface SpaceUniforms {
  readonly uSun: IUniform<Vector3>;
  readonly uEarthshine: IUniform<Color>;
  readonly uSunlight: IUniform<number>;
  readonly uSweep: IUniform<number>;
  readonly uInfrared: IUniform<number>;
  readonly uGlow: IUniform<number>;
  readonly uTime: IUniform<number>;
  readonly uCut: IUniform<number>;
  readonly uSpill: IUniform<number>;
  readonly uNight: IUniform<number>;
}

export const SUN_INTENSITY = 5.4;
const EARTHSHINE = new Color(0.52, 0.64, 0.8);
const EXPOSURE = { day: 1.05, dark: 2.6 } as const;
const PATCH_KEY = 'space';
const SOFTWARE_FLAG = 'SOFT';
export const CUT_FLAG = 'CUT';
export const SPILL_FLAG = 'SPILL';
export const NEAR_FLAG = 'NEAR';
const CUT: Insert = ['#include <clipping_planes_fragment>', CUT_BODY];
const NEAR: Insert = ['#include <clipping_planes_fragment>', NEAR_DISSOLVE_BODY];

export function createSpaceUniforms(): SpaceUniforms {
  return {
    uSun: { value: new Vector3(0, 1, 0) },
    uEarthshine: { value: EARTHSHINE.clone() },
    uSunlight: { value: SUN_INTENSITY },
    uSweep: { value: 0 },
    uInfrared: { value: 0 },
    uGlow: { value: 1 },
    uTime: { value: 0 },
    uCut: { value: 0 },
    uSpill: { value: 0 },
    uNight: { value: 0 },
  };
}

type Daylight = Pick<OrbitReading, 'dawn' | 'sunlight'>;

export function exposureAt({ dawn, sunlight }: Daylight): number {
  return EXPOSURE.day + (EXPOSURE.dark - EXPOSURE.day) * Math.max(dawn, 1 - sunlight);
}

export function lampLevel(daylight: Daylight): number {
  return EXPOSURE.day / exposureAt(daylight);
}

export function spaceMaterial(
  context: PartContext,
  group: SceneGroup,
  parameters: MeshStandardMaterialParameters = {},
  flags: readonly string[] = [],
  glow: IUniform<number> = context.space.uGlow,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    ...parameters,
  });
  const isCut = flags.includes(CUT_FLAG);
  const defines = context.software ? [...flags, SOFTWARE_FLAG] : flags;
  material.defines = {
    ...material.defines,
    ...Object.fromEntries(defines.map((flag) => [flag, ''])),
  };
  chainShaderPatch(material, PATCH_KEY, (shader) => {
    Object.assign(shader.uniforms, context.space, { uGlow: glow });
    shader.vertexShader = insertAfter(
      shader.vertexShader,
      ['#include <common>', VERTEX_HEAD],
      ['#include <project_vertex>', VERTEX_BODY],
    );
    shader.fragmentShader = insertAfter(
      shader.fragmentShader,
      ['#include <common>', isCut ? FRAGMENT_HEAD + CUT_HEAD : FRAGMENT_HEAD],
      ...(isCut ? [CUT] : []),
      ...(flags.includes(NEAR_FLAG) ? [NEAR] : []),
      ['#include <roughnessmap_fragment>', ROUGHNESS_BODY],
      ['#include <metalnessmap_fragment>', METALNESS_OR_GLOW_BODY],
      ['#include <lights_fragment_begin>', SUN_BODY],
      ['#include <lights_fragment_maps>', EARTH_BODY],
      ['#include <dithering_fragment>', INFRARED_BODY],
    );
  });
  if (isCut) material.userData[OPENNESS_UNIFORM] = context.space.uCut;
  return registered(context, group, material);
}
