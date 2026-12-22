import { Group } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import type { MaterialFinish, PartGroup } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { PartId } from '../../state';
import { FINISHES } from '../finishes';
import type { Finish } from '../finishes';
import type { CutGeometry } from '../geometry/lathe';

export type EmphasisGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<EmphasisGroup> {
  textures: SceneTextures;
}

export interface CutShell {
  object: Group;
  setCut(cut: boolean): void;
}

export function partMesh(
  context: PartContext,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  finish: Finish,
): Mesh {
  return finishMesh(context, geometry, group, FINISHES[finish]);
}

export function cutShell(
  context: PartContext,
  geometry: CutGeometry,
  group: EmphasisGroup,
  finish: MaterialFinish,
): CutShell {
  const whole = finishMesh(context, geometry.whole, group, finish);
  const cut = [finishMesh(context, geometry.back, group, finish)];
  if (geometry.caps) cut.push(partMesh(context, geometry.caps, group, 'cut'));
  if (geometry.lining) cut.push(partMesh(context, geometry.lining, group, 'interior'));
  const object = new Group();
  object.add(whole, ...cut);
  const setCut = (isCut: boolean) => {
    whole.visible = !isCut;
    cut.forEach((mesh) => (mesh.visible = isCut));
  };
  setCut(false);
  return { object, setCut };
}
