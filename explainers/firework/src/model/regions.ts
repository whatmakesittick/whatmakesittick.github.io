import { lerp } from '@core/math';
import type { Extent, RegionSpec } from '@core/scene/regions';
import type { AreaShape, PackingId, Point, RegionId } from '../ids';
import { starList } from './packing';

export interface RegionFrame {
  shell: Point;
  burstHeight: number;
  shape: AreaShape;
}

export interface BurstReach {
  radius: number;
  y: number;
}

const BALL_REACH: BurstReach = { radius: 78, y: -9.2 };
const PATTERN_REACH: BurstReach = { radius: 64, y: -6.5 };

const BURST_HALF_WIDTH = 82;
const BURST_BELOW = -90;
const BURST_ABOVE = 76;
const THIN: Extent = [-20, 20];
const FLAT: Extent = [0, 0];
const RIDE_REACH_M = 0.1;

const STAND: RegionSpec = { x: [-85, 85], y: [14, 204], z: THIN };
const PATH: RegionSpec = { x: [-85, 85], y: [-20, 265], z: FLAT };
const WIDE_BURST: RegionSpec = { x: [-245, 245], y: [-10, 410], z: FLAT };

const FINALE = { half: 272, y: [5, 325] } as const;

const AROUND_THE_SHELL: Readonly<Record<AreaShape, RegionSpec>> = {
  tall: { x: [-180, 180], y: [-180, 380], z: THIN },
  wide: { x: [-260, 260], y: [-120, 260], z: THIN },
};

const RIDE: RegionSpec = {
  x: [-RIDE_REACH_M, RIDE_REACH_M],
  y: [-RIDE_REACH_M, RIDE_REACH_M],
  z: FLAT,
};

const BURST: RegionSpec = {
  x: [-BURST_HALF_WIDTH, BURST_HALF_WIDTH],
  y: [BURST_BELOW, BURST_ABOVE],
  z: FLAT,
};

const WITH_THE_STAR: Readonly<Record<AreaShape, RegionSpec>> = {
  tall: { ...BURST, y: [BURST_BELOW, 168] },
  wide: { x: [-172, BURST_HALF_WIDTH], y: [BURST_BELOW, 82], z: FLAT },
};

function moved({ x, y, z }: RegionSpec, [byX, byY, byZ]: Point): RegionSpec {
  return {
    x: [x[0] + byX, x[1] + byX],
    y: [y[0] + byY, y[1] + byY],
    z: [z[0] + byZ, z[1] + byZ],
  };
}

export function burstReach(packing: PackingId): BurstReach {
  return starList(packing).some(({ layer }) => layer === 'outer') ? BALL_REACH : PATTERN_REACH;
}

export function finaleRegion(shareLeftOfGauge: number): RegionSpec {
  const { half, y } = FINALE;
  return { x: [-half, lerp(-half, half, shareLeftOfGauge)], y, z: FLAT };
}

export function regionSpec(id: RegionId, { shell, burstHeight, shape }: RegionFrame): RegionSpec {
  const burst: Point = [0, burstHeight, 0];
  switch (id) {
    case 'stand':
      return STAND;
    case 'tubeFrame':
      return moved(AROUND_THE_SHELL[shape], shell);
    case 'rideFrame':
      return moved(RIDE, shell);
    case 'path':
      return PATH;
    case 'burst':
      return moved(BURST, burst);
    case 'wideBurst':
      return WIDE_BURST;
    case 'starFrame':
      return moved(WITH_THE_STAR[shape], burst);
    case 'finaleFrame':
      return finaleRegion(1);
  }
}
