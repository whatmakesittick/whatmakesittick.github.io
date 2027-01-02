import { mergeParts } from '@core/scene/geometry/merge';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { Mesh } from 'three';
import type { ConcreteMaps } from '../../geometry/site/concrete';
import { footingsGeometry } from '../../geometry/site/rampTruss';
import type { TrussPlan } from '../../geometry/site/rampTruss';
import type { PartContext } from '../context';
import { CONCRETE_LOOKS, concreteFinish } from './finishes';

export function createGroundworks(
  context: PartContext,
  concrete: ConcreteMaps,
  plan: TrussPlan,
): Mesh {
  const mesh = finishMesh(
    context,
    mergeParts(footingsGeometry(plan)),
    STRUCTURE_GROUP,
    concreteFinish(concrete.map, concrete.normal, CONCRETE_LOOKS.footing),
  );
  mesh.name = 'groundworks';
  return mesh;
}
