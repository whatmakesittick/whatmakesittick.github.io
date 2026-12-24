import type { Texture } from 'three';
import type { PartGroup } from '@core/scene/materials';
import type { MeshContext } from '@core/scene/meshes';
import type { PartId } from '../../ids';
import type { SpaceUniforms } from './space';

export type SceneGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<SceneGroup> {
  readonly space: SpaceUniforms;
  readonly textures: Map<string, Texture>;
  readonly software: boolean;
  refreshShadows(): void;
}
