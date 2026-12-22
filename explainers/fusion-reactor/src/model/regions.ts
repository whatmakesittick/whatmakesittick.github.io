import type { RegionSpec } from '@core/scene/regions';
import type { RegionId } from '../ids';
import { MEETING_POINT } from './reaction';

const MEETING_REACH_M = 0.6;
const [MEETING_X, MEETING_Y, MEETING_Z] = MEETING_POINT;

function around(centre: number, reach: number): readonly [number, number] {
  return [centre - reach, centre + reach];
}

export const REGION_BOXES: Readonly<Record<RegionId, RegionSpec>> = {
  hall: { x: [-4.7, 4.7], y: [-3.1, 3], z: [-4.7, 4.7] },
  openRing: { x: [-3.6, 3.6], y: [-2.2, 2.2], z: [-2.5, 2.5] },
  ring: { x: [-2.5, 2.5], y: [-1.25, 1.25], z: [-2.5, 2.5] },
  column: { x: [-2.5, 2.5], y: [-2, 2], z: [-2.5, 2.5] },
  meeting: {
    x: around(MEETING_X, MEETING_REACH_M),
    y: around(MEETING_Y, MEETING_REACH_M),
    z: around(MEETING_Z, MEETING_REACH_M),
  },
  section: { x: [-0.4, 0], y: [-2.3, 2.3], z: [-2.9, 2.9] },
};
