import { Vector3 } from 'three';
import type { Box3, Object3D } from 'three';
import { regionFromSpec } from '@core/scene/regions';
import type { RegionId } from '../ids';
import { REGION_SPECS } from '../model/layout';

export interface RegionFrames {
  readonly whale: Object3D;
  readonly group: Object3D;
}

const CENTRED_ON_WHALE: readonly RegionId[] = ['water'];
const CENTRED_ON_GROUP: readonly RegionId[] = ['group'];

export function regionBox(id: RegionId, frames: RegionFrames): Box3 {
  frames.whale.updateWorldMatrix(true, false);
  frames.group.updateWorldMatrix(true, false);
  const box = regionFromSpec(REGION_SPECS[id]);
  if (CENTRED_ON_GROUP.includes(id)) {
    return box.translate(frames.group.getWorldPosition(new Vector3()));
  }
  if (CENTRED_ON_WHALE.includes(id)) {
    return box.translate(frames.whale.getWorldPosition(new Vector3()));
  }
  return box.applyMatrix4(frames.whale.matrixWorld);
}
