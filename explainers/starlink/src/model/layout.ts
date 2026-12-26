import { lerp, toRadians } from '@core/math';
import type { RegionSpec } from '@core/scene/regions';
import type {
  AreaShape,
  CameraView,
  PartId,
  Place,
  PlaceId,
  Point,
  RegionId,
  RouteId,
  SetId,
} from '../ids';
import { HEIGHT_SLIDER, groundAngleRad, positionOf } from './coverage';
import { EARTH_RADIUS, toUnits } from './scale';

export const PLACES: Readonly<Record<PlaceId, Place>> = {
  station: { latN: 51.65, lonE: -8.58 },
  london: { latN: 51.51, lonE: -0.13 },
  newYork: { latN: 40.71, lonE: -74.01 },
};

export const BOAT_AT: Readonly<Record<RouteId, Place>> = {
  ocean: { latN: 40, lonE: -35 },
  near: { latN: 50, lonE: -15 },
};

export const READER_LON_E = BOAT_AT.ocean.lonE;

export type Turn = readonly [x: number, y: number, z: number, w: number];

export function earthTurn(route: RouteId): Turn {
  const { latN, lonE } = BOAT_AT[route];
  const tilt = toRadians(latN) / 2;
  const spin = toRadians(lonE) / 2 + Math.PI / 4;
  return [
    Math.cos(tilt) * Math.cos(spin),
    Math.cos(tilt) * Math.sin(spin),
    Math.sin(tilt) * Math.sin(spin),
    -Math.sin(tilt) * Math.cos(spin),
  ];
}

function normalised([x, y, z]: Point): Point {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

export const SUN: Point = normalised([-1, 0.026, 0.12]);
export const NORTH_EAST: Point = normalised([1, 0, -1]);

const MM_PER_METRE = 1000;

export const DECK_UNITS_PER_METRE = 5;

function onDeck(metres: number): number {
  return metres * DECK_UNITS_PER_METRE;
}

export const DISH = {
  lengthMm: 594,
  widthMm: 383,
  thicknessMm: 40,
  columns: 46,
  rows: 30,
  length: onDeck(594 / MM_PER_METRE),
  width: onDeck(383 / MM_PER_METRE),
  thickness: onDeck(40 / MM_PER_METRE),
  along: NORTH_EAST,
} as const;

export const DECK = { dishFaceY: onDeck(2.4), waterY: 0 } as const;

export const VESSEL = {
  lengthM: 12,
  length: onDeck(12),
  sternToDish: onDeck(2),
  bow: NORTH_EAST,
} as const;

export const SATELLITE = {
  bodyLengthM: 4.1,
  bodyWidthM: 2.7,
  wingLengthM: 12.8,
  wingWidthM: 4.1,
  spanM: 30,
} as const;

export const VESSEL_SCALE: Readonly<Record<RouteId, number>> = { ocean: 0.04, near: 0.0217 };
export const DISH_ENLARGEMENT = 5;
export const SATELLITE_SPAN: Readonly<Record<RouteId, number>> = { ocean: 2.4, near: 1.3 };
export const LIFE_SATELLITE_SPAN = 1.3;
export const STATION_HEIGHT: Readonly<Record<RouteId, number>> = { ocean: 1.1, near: 0.6 };
export const BEACON = { corePx: 6, haloPx: 18 } as const;

export const SETS_OF_VIEW: Readonly<Record<CameraView, readonly SetId[]>> = {
  deck: ['deck'],
  ladder: ['earth', 'vessel', 'ladder'],
  sky: ['earth', 'vessel', 'trip', 'net'],
  route: ['earth', 'vessel', 'trip', 'race', 'net'],
  near: ['earth', 'vessel', 'trip', 'net'],
  atlantic: ['earth', 'vessel', 'race', 'net'],
  globe: ['earth', 'reader', 'net'],
  stack: ['earth', 'net', 'life'],
  column: ['earth', 'net', 'life'],
  craft: ['earth', 'net', 'life'],
};

export function setsShown(view: CameraView, isRacing: boolean): readonly SetId[] {
  const resting: SetId = isRacing ? 'trip' : 'race';
  return SETS_OF_VIEW[view].filter((id) => id !== resting);
}

export const LIFE_NET_BRIGHTNESS = 0.25;

export type FixedRegionId = Exclude<RegionId, 'ladder'>;

type FixedRegions = Readonly<Record<FixedRegionId, RegionSpec>>;

const WIDE_REGIONS: FixedRegions = {
  deck: { x: [-3, 3.4], y: [10.9, 16.6], z: [-1.7, 1.7] },
  sky: { x: [-8.6, 8.6], y: [-0.8, 5.6], z: [-7, 6] },
  route: { x: [-1.8, 23.5], y: [-6.8, 5.6], z: [-17.6, 1.2] },
  near: { x: [-1.6, 11], y: [-1.2, 5.4], z: [-4.2, 1.2] },
  atlantic: { x: [-32, 24], y: [-9, 5], z: [-22, 2] },
  globe: { x: [-68.5, 68.5], y: [-132, 4.8], z: [-68.5, 68.5] },
  stack: { x: [-0.5, 0.5], y: [2.45, 3.55], z: [-0.5, 0.5] },
  column: { x: [-2.6, 2.6], y: [-0.2, 5.8], z: [-1, 1] },
  craft: { x: [-0.95, 0.95], y: [4.2, 5.4], z: [-0.6, 0.6] },
};

export const REGION_BOXES: Readonly<Record<AreaShape, FixedRegions>> = {
  wide: WIDE_REGIONS,
  tall: { ...WIDE_REGIONS, deck: { x: [-1.7, 2.6], y: [10.9, 16.8], z: [-1.7, 1.7] } },
};

const LADDER = {
  topShare: 1.06,
  lowShare: 0.356,
  lowest: 0.4,
  headroom: 0.4,
  footprintMargin: 1.12,
  leastWidthShare: 0.2,
  mostDepth: 20,
  satelliteShare: 0.045,
  satelliteLeast: 1.2,
} as const;

interface LadderFrame {
  readonly top: number;
  readonly below: number;
  readonly height: number;
}

function ladderFrame(heightKm: number): LadderFrame {
  const units = toUnits(heightKm);
  const top = LADDER.topShare * units;
  const below = Math.min(2 * EARTH_RADIUS, LADDER.lowShare * units + LADDER.lowest);
  return { top, below, height: top + below };
}

export function ladderFrameHeight(heightKm: number): number {
  return ladderFrame(heightKm).height;
}

export function ladderSatelliteSpan(heightKm: number): number {
  return LADDER.satelliteShare * ladderFrameHeight(heightKm) + LADDER.satelliteLeast;
}

export function footprintRadius(heightKm: number): number {
  return EARTH_RADIUS * Math.sin(groundAngleRad(heightKm));
}

export function ladderBox(heightKm: number): RegionSpec {
  const { top, below, height } = ladderFrame(heightKm);
  const halfWidth = Math.max(
    LADDER.footprintMargin * footprintRadius(heightKm),
    LADDER.leastWidthShare * height,
  );
  const halfDepth = Math.min(halfWidth, LADDER.mostDepth);
  return {
    x: [-halfWidth, halfWidth],
    y: [-below, top + LADDER.headroom],
    z: [-halfDepth, halfDepth],
  };
}

const LOW_ORBIT_LABEL_DEG = { low: 6, far: 40 } as const;

export function lowOrbitLabelDeg(heightKm: number): number {
  const share = positionOf(heightKm) / HEIGHT_SLIDER.max;
  return lerp(LOW_ORBIT_LABEL_DEG.low, LOW_ORBIT_LABEL_DEG.far, share);
}

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'boat',
  'firstSatellite',
  'radio',
  'newYork',
  'antennas',
  'area',
  'net',
  'engine',
  'debris',
];

export const LABEL_PRIORITY: readonly PartId[] = [
  'message',
  'boat',
  'london',
  'station',
  'newYork',
  'firstSatellite',
  'laser',
  'lastSatellite',
  'cable',
  'radio',
  'ladderSatellite',
  'area',
  'lowOrbit',
  'reader',
  'net',
  'antennas',
  'waves',
  'dish',
  'stack',
  'engine',
  'wings',
  'debris',
  'glow',
];
