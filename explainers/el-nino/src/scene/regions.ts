import type { Box3 } from 'three';
import { regionFromSpec } from '@core/scene/regions';
import type { AreaShape, RegionId } from '../ids';
import { REGION_BOXES } from '../model/layout';

export function regionOf(id: RegionId, shape: AreaShape): Box3 {
  return regionFromSpec(REGION_BOXES[shape][id]);
}
