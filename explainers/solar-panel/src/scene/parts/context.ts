import type { BufferGeometry, Mesh } from 'three';
import type { PartGroup } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { PartId } from '../../ids';
import { FINISHES } from '../finishes';
import type { Finish } from '../finishes';

export type EmphasisGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<EmphasisGroup> {
  textures: SceneTextures;
}

export function partMesh(
  context: PartContext,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  finish: Finish,
): Mesh {
  return finishMesh(context, geometry, group, FINISHES[finish]);
}
