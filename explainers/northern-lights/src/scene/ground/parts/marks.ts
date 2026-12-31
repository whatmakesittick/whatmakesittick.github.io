import { Vector3 } from 'three';
import type { Matrix4, Object3D } from 'three';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, PartId } from '../../../ids';
import { WORLD_PARTS } from '../../../ids';
import { CROWN, PATCH_ARC, POLARIS, VEGA } from '../../../model';
import { azel, starOn } from '../../stage';
import { EYE, STARS_M } from '../constants';
import type { FarPlace } from './lines';

const CURTAIN_MARKS = [
  { part: 'arc', alongKm: 24, heightKm: 102 },
  { part: 'fieldLine', alongKm: -56, heightKm: 82 },
] as const satisfies readonly { part: PartId; alongKm: number; heightKm: number }[];

const RAYS_AT = { eastKm: 18, northKm: 48, heightKm: 112 } as const;
const PATCH_AT = { eastKm: 56, asideKm: 56, heightKm: 108 } as const;

const STAR_MARKS = [
  { part: 'polaris', star: POLARIS },
  { part: 'vega', star: VEGA },
] as const;

export interface FarPlaces {
  readonly onCurtain: FarPlace;
  readonly inTheSky: (eastKm: number, northKm: number, heightKm: number) => Vector3;
}

export interface Marks {
  readonly anchors: ReadonlyMap<PartId, Object3D>;
  place(arcs: AssemblyState['arcs'], places: FarPlaces, skyTurn: Matrix4): void;
}

export function buildMarks(root: Object3D): Marks {
  const anchors = new Map<PartId, Object3D>(
    WORLD_PARTS.ground.map((part) => [part, anchorAt(root, 0, 0, 0)]),
  );
  const put = (part: PartId, at: Vector3) => anchors.get(part)?.position.copy(at);
  const at = new Vector3();
  put('corona', azel(CROWN.azimuthDeg, CROWN.heightDeg).multiplyScalar(STARS_M).add(EYE));
  return {
    anchors,
    place(arcs, { onCurtain, inTheSky }, skyTurn) {
      CURTAIN_MARKS.forEach(({ part, alongKm, heightKm }) =>
        put(part, onCurtain(alongKm, heightKm, at)),
      );
      put('rays', inTheSky(RAYS_AT.eastKm, RAYS_AT.northKm, RAYS_AT.heightKm));
      const northKm = arcs[PATCH_ARC].northKm + PATCH_AT.asideKm;
      put('patch', inTheSky(PATCH_AT.eastKm, northKm, PATCH_AT.heightKm));
      STAR_MARKS.forEach(({ part, star }) =>
        put(part, starOn(star).applyMatrix4(skyTurn).multiplyScalar(STARS_M)),
      );
    },
  };
}
