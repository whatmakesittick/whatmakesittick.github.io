import type { PartGroup } from '@core/scene/materials';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { PartId } from '../../ids';
import type { AirframeLooks } from '../finishes';

export type EmphasisGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<EmphasisGroup> {
  textures: SceneTextures;
  looks: AirframeLooks;
}
