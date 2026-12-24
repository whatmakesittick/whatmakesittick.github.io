import { DoubleSide } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import type { MaterialFinish, PartGroup } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { PartId } from '../../ids';

export type PartName = PartGroup<PartId>;

export interface PartContext extends MeshContext<PartName> {
  readonly textures: SceneTextures;
  readonly software: boolean;
  readonly stillness: boolean;
}

export function part(
  context: PartContext,
  group: PartName,
  geometry: BufferGeometry,
  finish: MaterialFinish,
): Mesh {
  return finishMesh(context, geometry, group, finish);
}

export const BOTH_SIDES = { side: DoubleSide } as const;
