import type { Box3 } from 'three';
import { regionFromSpec } from '@core/scene/regions';
import type { RegionId } from '../ids';
import { regionBox } from '../model/layout';

export function organRegion(id: RegionId, note: number): Box3 {
  return regionFromSpec(regionBox(id, note));
}
