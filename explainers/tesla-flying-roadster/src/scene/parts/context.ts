import { InstancedMesh } from 'three';
import type { BufferGeometry, Material } from 'three';
import type { PartGroup } from '@core/scene/materials';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { SiteTextures } from '../geometry/site/siteTextures';
import type { PartId } from '../../ids';

export type EmphasisGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<EmphasisGroup> {
  textures: SceneTextures;
}

export interface WorldContext extends PartContext {
  site: SiteTextures;
}

export function instancedPart(
  context: PartContext,
  geometry: BufferGeometry,
  material: Material,
  count: number,
): InstancedMesh {
  const { tracker } = context;
  return tracker.track(new InstancedMesh(tracker.track(geometry), material, count));
}
