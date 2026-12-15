import { Box3, Vector3 } from 'three';
import type { Matrix4 } from 'three';
import { regionFromSpec } from '@core/scene/regions';
import type { RegionId } from '../ids';
import { REGION_SPECS } from '../model';

const BOARD_BOX = new Box3(new Vector3(-1.45, 0, -1.12), new Vector3(1.45, 2.45, 1.12));

export function boardRegion(boardMatrix: Matrix4): Box3 {
  return BOARD_BOX.clone().applyMatrix4(boardMatrix);
}

export function fixedRegion(id: Exclude<RegionId, 'board'>): Box3 {
  return regionFromSpec(REGION_SPECS[id]);
}
