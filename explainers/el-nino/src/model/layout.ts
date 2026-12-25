import { lerp } from '@core/math';
import type { RegionSpec } from '@core/scene/regions';
import type { AreaShape, RegionId } from '../ids';
import { BOX_EAST_E, BOX_WEST_E, GAUGE_E } from './profiles';
import { OCEAN_HEIGHT, latToZ, lonToX } from './scale';

export const SLAB = {
  west: -14,
  east: 14.5,
  north: -8,
  south: 0,
  floor: -OCEAN_HEIGHT,
} as const;

export const BAY = { west: 8.5, east: SLAB.east, north: SLAB.south, south: 4.5 } as const;

export type MapPoint = readonly [lonE: number, latN: number];

export const EAST_COAST: readonly MapPoint[] = [
  [283, -12],
  [281, -8],
  [279, -6],
  [278.7, -4.7],
  [279.7, -3.4],
  [280, 0],
  [282.5, 4],
  [281, 8],
  [275, 10],
  [271, 13],
  [265.5, 16],
  [260, 17],
  [255.7, 19],
  [254.5, 20.5],
];

export const WEST_COAST: readonly MapPoint[] = [
  [118, 0],
  [118, 4],
  [117, 7],
  [112, 10],
  [109, 13],
  [106.7, 20],
];

export interface Island {
  readonly lonE: number;
  readonly latN: number;
  readonly halfLon: number;
  readonly halfLat: number;
  readonly heightKm: number;
}

export const ISLANDS: readonly Island[] = [
  { lonE: 122.5, latN: 1.1, halfLon: 2.6, halfLat: 0.6, heightKm: 1.6 },
  { lonE: 128.2, latN: 1, halfLon: 0.8, halfLat: 1.1, heightKm: 1.2 },
  { lonE: 124.8, latN: 7.8, halfLon: 1.9, halfLat: 1.9, heightKm: 2 },
  { lonE: 123.3, latN: 11, halfLon: 1.2, halfLat: 1, heightKm: 1.3 },
  { lonE: 121.2, latN: 15.8, halfLon: 1.2, halfLat: 2.8, heightKm: 2 },
];

export const ANDES = { peakKm: 5, crestBehindCoastDeg: 4 } as const;
export const PIURA: MapPoint = [279.4, -5.2];

export const THERMOMETER_BOX = {
  west: lonToX(BOX_WEST_E),
  east: lonToX(BOX_EAST_E),
  north: latToZ(5),
  south: SLAB.south,
} as const;

export const BUOY_LONS_E: readonly number[] = [165, 180, 190, 205, 220, 235, GAUGE_E, 265];
export const ARGO_AT: MapPoint = [212, 0.6];
export const SATELLITE_Y = 7;
export const BEHIND_GLASS_Z = -0.25;
export const BEFORE_GLASS = 0.05;
export const SCHOOL = {
  x: 10.8,
  z: BAY.south + BEFORE_GLASS,
  halfWidth: 1.1,
  southward: 0.5,
} as const;
export const UPWELLING_X = 12;

function lonAlong(coast: readonly MapPoint[], latN: number): number {
  const upper = coast.findIndex(([, lat]) => lat >= latN);
  if (upper === -1) return coast[coast.length - 1][0];
  if (upper === 0) return coast[0][0];
  const [fromLon, fromLat] = coast[upper - 1];
  const [toLon, toLat] = coast[upper];
  return lerp(fromLon, toLon, (latN - fromLat) / (toLat - fromLat));
}

export function eastCoastX(latN: number): number {
  return lonToX(lonAlong(EAST_COAST, latN));
}

export function westCoastX(latN: number): number {
  return lonToX(lonAlong(WEST_COAST, latN));
}

const WHOLE_TANK: RegionSpec = {
  x: [SLAB.west, SLAB.east],
  y: [SLAB.floor, 5.6],
  z: [SLAB.north, BAY.south],
};
const SHEET: RegionSpec = { ...WHOLE_TANK, y: [-0.3, 0.3] };

export const REGION_BOXES: Readonly<Record<AreaShape, Readonly<Record<RegionId, RegionSpec>>>> = {
  wide: {
    tank: WHOLE_TANK,
    coast: { x: [7.6, 14.2], y: [-2.5, 1.5], z: [2, 4.5] },
    crossing: { x: [-6.5, 12.5], y: [-2.8, 1.4], z: [-1, 0.5] },
    sky: { x: [-13.5, 13.5], y: [-2.6, 5.6], z: [-3, 0.5] },
    storms: { x: [-11, 12.5], y: [-2.6, 5.6], z: [-3, 1] },
    watch: { x: [-13, 13.5], y: [-5, 7.6], z: [-3, 1] },
    west: { x: [-14, -5], y: [-2.8, 3], z: [-5, 0] },
    sheet: SHEET,
  },
  tall: {
    tank: WHOLE_TANK,
    coast: { x: [8.2, 13.6], y: [-2.8, 1.8], z: [2, 4.5] },
    crossing: { x: [-6.5, 11.5], y: [-3.6, 2.4], z: [-1, 0.5] },
    sky: { x: [-9, 12.5], y: [-4, 5.8], z: [-3, 0.5] },
    storms: { x: [-9, 12], y: [-4, 5.8], z: [-3, 1] },
    watch: { x: [-8, 12.5], y: [-5, 7.6], z: [-3, 1] },
    west: { x: [-14, -7], y: [-3, 3.4], z: [-5, 0] },
    sheet: SHEET,
  },
};
