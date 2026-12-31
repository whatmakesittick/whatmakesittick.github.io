import type { Matrix4, Object3D, Vector3 } from 'three';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, PartId } from '../../../ids';
import { WORLD_PARTS } from '../../../ids';
import { CROWN, PATCH_ARC, POLARIS, VEGA } from '../../../model';
import { azel, starOn } from '../../stage';
import { EYE, STARS_M } from '../constants';
import type { FarPlace } from './lines';

const FAR_MARKS = [
  { part: 'arc', arc: 0, eastKm: 42, heightKm: 102 },
  { part: 'rays', arc: 0, eastKm: 76, heightKm: 112 },
  { part: 'patch', arc: PATCH_ARC, eastKm: -40, heightKm: 112 },
  { part: 'fieldLine', arc: 0, eastKm: 55, heightKm: 260 },
] as const satisfies readonly { part: PartId; arc: number; eastKm: number; heightKm: number }[];

const STAR_MARKS = [
  { part: 'polaris', star: POLARIS },
  { part: 'vega', star: VEGA },
] as const;

export interface Marks {
  readonly anchors: ReadonlyMap<PartId, Object3D>;
  place(arcs: AssemblyState['arcs'], far: FarPlace, skyTurn: Matrix4): void;
}

export function buildMarks(root: Object3D): Marks {
  const anchors = new Map<PartId, Object3D>(
    WORLD_PARTS.ground.map((part) => [part, anchorAt(root, 0, 0, 0)]),
  );
  const put = (part: PartId, at: Vector3) => anchors.get(part)?.position.copy(at);
  put('corona', azel(CROWN.azimuthDeg, CROWN.heightDeg).multiplyScalar(STARS_M).add(EYE));
  return {
    anchors,
    place(arcs, far, skyTurn) {
      FAR_MARKS.forEach(({ part, arc, eastKm, heightKm }) =>
        put(part, far(eastKm, arcs[arc].northKm, heightKm)),
      );
      STAR_MARKS.forEach(({ part, star }) =>
        put(part, starOn(star).applyMatrix4(skyTurn).multiplyScalar(STARS_M)),
      );
    },
  };
}
