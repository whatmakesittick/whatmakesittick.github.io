import type { MeshStandardMaterial, Texture } from 'three';
import type { UNDIMMED_GROUP, PartGroup } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { Scheme } from '@core/theme';
import type { PartId } from '../../ids';

export interface PartContext extends MeshContext<MaterialGroup> {
  readonly textures: SceneTextures;
  readonly environment: Texture | null;
  readonly invalidate: () => void;
  readonly scheme: Scheme;
  readonly software: boolean;
}

export const WORLD_GROUP = 'backdrop' satisfies typeof UNDIMMED_GROUP;

export type MaterialGroup = PartGroup<PartId>;

export function materialOf(
  context: PartContext,
  group: MaterialGroup,
  finish: MaterialFinish,
): MeshStandardMaterial {
  return context.materials.get(group, finish);
}
