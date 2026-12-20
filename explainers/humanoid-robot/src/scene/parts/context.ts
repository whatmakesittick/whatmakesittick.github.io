import { Mesh } from 'three';
import type { BufferGeometry, Material, MeshStandardMaterial, Texture } from 'three';
import type { STRUCTURE_GROUP, UNDIMMED_GROUP } from '@core/scene/materials';
import type { MaterialFinish, MaterialLibrary } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { Scheme } from '@core/theme';
import type { PartId } from '../../ids';

export interface PartContext {
  readonly materials: MaterialLibrary;
  readonly textures: SceneTextures;
  readonly tracker: ResourceTracker;
  readonly environment: Texture | null;
  readonly invalidate: () => void;
  readonly scheme: Scheme;
  readonly software: boolean;
}

export const WORLD_GROUP = 'backdrop' satisfies typeof UNDIMMED_GROUP;

export type MaterialGroup = PartId | typeof STRUCTURE_GROUP | typeof UNDIMMED_GROUP;

export function materialOf(
  context: PartContext,
  group: MaterialGroup,
  finish: MaterialFinish,
): MeshStandardMaterial {
  return context.materials.get(group, finish);
}

export function owned<M extends Material>(
  context: PartContext,
  group: MaterialGroup,
  material: M,
): M {
  context.materials.register(group, material);
  return context.tracker.track(material);
}

export function meshOf(context: PartContext, geometry: BufferGeometry, material: Material): Mesh {
  return new Mesh(context.tracker.track(geometry), material);
}
