import type { RegionSpec } from '@core/scene/regions';
import type { RegionId } from '../ids';

export const REGION_BOXES: Readonly<Record<RegionId, RegionSpec>> = {
  station: { x: [-28, 14], y: [-8, 8], z: [-36, 36] },
  wall: { x: [5.6, 9.6], y: [-6.6, -2.2], z: [-2.6, 1.4] },
  box: { x: [0.1, 1.3], y: [-1.35, 0.35], z: [-10.7, -8.4] },
  site: { x: [-0.9, 5.2], y: [-2.3, 2.6], z: [-13.4, -7] },
};
