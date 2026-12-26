import type { Box3 } from 'three';
import { regionFromSpec } from '@core/scene/regions';
import type { AreaShape, RegionId } from '../ids';
import { REGION_BOXES, ladderBox } from '../model/layout';

export function regionOf(id: RegionId, shape: AreaShape, drawnHeightKm: number): Box3 {
  return regionFromSpec(id === 'ladder' ? ladderBox(drawnHeightKm) : REGION_BOXES[shape][id]);
}
