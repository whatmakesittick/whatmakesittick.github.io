import type { AreaShape, EngineId, PartId, PieceId, Point, RegionId } from '../ids';

export const EARTH_RADIUS_KM = 6378.14;
export const MOON_RADIUS_KM = 1737.4;
export const METRES_PER_KM = 1000;
export const MAP_KM = 1000;

export type Span = readonly [bottom: number, top: number];

export const PAD_FOCUS = 49;
export const GROUND_BELOW_ENGINES = 17;
export const GROUND_Y = -PAD_FOCUS - GROUND_BELOW_ENGINES;
export const SEA_Y = -1.2;

export const CORE = {
  radius: 4.2,
  engines: [0, 4.3],
  engineSection: [4.9, 11.8],
  hydrogen: [11.8, 45.3],
  hydrogenDome: 1.5,
  ring: [45.3, 51.9],
  oxygen: [51.9, 61.4],
  oxygenDome: 1.6,
  forwardSkirt: [61.4, 64.6],
} as const;

export const ENGINE = { radius: 1.2, spacing: 1.95 } as const;

export const ENGINE_PLACES: Readonly<Record<EngineId, readonly [x: number, z: number]>> = {
  e2047: [-ENGINE.spacing, ENGINE.spacing],
  e2059: [-ENGINE.spacing, -ENGINE.spacing],
  e2062: [ENGINE.spacing, -ENGINE.spacing],
  e2061: [ENGINE.spacing, ENGINE.spacing],
};

export const CONE = { span: [64.6, 73], bottomRadius: 4.19, topRadius: 2.52 } as const;
export const UPPER = {
  span: [64.2, 77.9],
  radius: 2.55,
  ring: [76.4, 77.9],
  ringRadius: 2.75,
} as const;
export const MODULE = {
  body: [78.4, 83.2],
  engine: [77.6, 78.4],
  bottomRadius: 2.2,
  topRadius: 2.45,
} as const;
export const CABIN = { span: [83.2, 86.6], bottomRadius: 2.5, topRadius: 1.1 } as const;
export const TOWER = { span: [83.1, 98.3], bottomRadius: 2.6, topRadius: 0.45 } as const;

export const BOOSTER = {
  span: [-0.5, 53.4],
  offset: 6.4,
  radius: 1.85,
  propellantRadius: 1.83,
  hollowRadius: 0.65,
  segments: [4, 12, 20, 28, 36, 44],
  star: [36, 44],
  starPoints: 12,
} as const;

export const OXYGEN_PIPE = { span: [8, 51], offset: 4.45, radius: 0.22 } as const;
export const WINGS = { root: 79.6, length: 7, tipToTip: 19, count: 4, panels: 3 } as const;
export const CHUTES = {
  drogueWidth: 7,
  mainWidth: 35,
  aboveCabin: 75,
  droguesAboveCabin: 30,
} as const;

export const LAUNCHER = {
  tower: { x: 0, z: -21, side: 12, top: 122, floor: 6 },
  arms: [43, 55, 61, 73, 83.5, 85],
  deck: { length: 50.3, width: 41.1, height: 7.7, top: 8 },
  mast: { height: 10, hydrogenZ: 9, oxygenZ: -9 },
  trench: { length: 137, width: 18 },
  lightning: { height: 183, distance: 95, count: 3 },
  shoreX: 400,
} as const;

export const PIPE = { at: [0, -43, 4.9] as Point, radius: 0.1 } as const;

export const PIECE_PIVOTS: Readonly<Record<PieceId, readonly [along: number, side: number]>> = {
  boosterEast: [25, BOOSTER.offset],
  boosterWest: [25, -BOOSTER.offset],
  tower: [91, 0],
  panels: [80.8, 0],
  core: [36, 0],
  upper: [71, 0],
  module: [80.4, 0],
  cover: [86, 0],
};

export type Box = Readonly<Record<'x' | 'y' | 'z', Span>>;

function cube(half: number): Box {
  return { x: [-half, half], y: [-half, half], z: [-half, half] };
}

export interface RegionPlan {
  readonly box: Box;
  readonly axis?: number;
}

const PATH_BOX: Box = { x: [-30, 440], y: [-6, 6], z: [-125, 190] };

export const REGIONS: Readonly<Record<RegionId, RegionPlan>> = {
  pad: { box: { x: [-34, 30], y: [-64, 58], z: [-12, 12] } },
  climb: { box: { x: [-50, 50], y: [-50, 50], z: [-6, 6] } },
  upper: { box: { x: [-17, 9], y: [-10, 10], z: [-3, 3] } },
  orbit: { box: { x: [-10.5, 10.5], y: [-10.5, 10.5], z: [-3, 3] } },
  moon: { box: { x: [-12, 26], y: [-13, 25], z: [-3, 3] } },
  capsule: { box: { x: [-9, 5], y: [-5, 5], z: [-3, 3] } },
  chutes: { box: { x: [-38, 38], y: [-8, 84], z: [-10, 10] } },
  sea: { box: { x: [-14, 20], y: [-3, 14], z: [-5, 5] } },
  whole: { box: cube(50), axis: 49 },
  standing: { box: { x: [-30, 30], y: [-4, 100], z: [-25, 3] } },
  booster: { box: cube(28), axis: 25 },
  core: { box: cube(35), axis: 33 },
  engines: { box: cube(4.8), axis: 2 },
  fitting: {
    box: {
      x: [PIPE.at[0] - 0.85, PIPE.at[0] + 0.85],
      y: [PIPE.at[1] - 0.65, PIPE.at[1] + 0.65],
      z: [PIPE.at[2] - 0.4, PIPE.at[2] + 0.4],
    },
  },
  path: { box: PATH_BOX },
};

export type ViewFrame = 'stage' | 'vehicle';

export interface ViewDirection {
  readonly frame: ViewFrame;
  readonly wide: Point;
  readonly tall: Point;
}

function both(frame: ViewFrame, direction: Point): ViewDirection {
  return { frame, wide: direction, tall: direction };
}

export const VIEW_DIRECTIONS: Readonly<Record<RegionId, ViewDirection>> = {
  pad: both('stage', [-0.5, 0.03, 0.87]),
  climb: both('stage', [-0.45, -0.05, 1]),
  upper: both('stage', [-0.45, 0.1, 1]),
  orbit: both('stage', [-0.25, 0.1, 1]),
  moon: both('stage', [0, 0, 1]),
  capsule: both('stage', [-0.35, -0.1, 1]),
  chutes: both('stage', [-0.3, -0.12, 1]),
  sea: both('stage', [-0.25, 0.1, 1]),
  whole: both('stage', [-0.45, 0.02, 1]),
  standing: both('stage', [-0.3, 0.06, 1]),
  booster: both('vehicle', [-0.35, 0, 1]),
  core: both('vehicle', [0.3, 0, 1]),
  engines: both('vehicle', [-0.3, -0.8, 0.52]),
  fitting: both('stage', [-0.55, 0.12, 0.83]),
  path: { frame: 'stage', wide: [0, 0.9, 0.44], tall: [-0.44, 0.9, 0] },
};

export const MOON_VIEW = { target: [7, 6, 0] as Point, distance: 62 } as const;

export function shapeOf(width: number, height: number): AreaShape {
  return width >= height ? 'wide' : 'tall';
}

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'launchTower',
  'escapeTower',
  'coreStage',
  'hydrogenTank',
  'hydrogenPipe',
  'rocketPlate',
  'hollow',
  'igniter',
  'oxygenPipe',
  'engine2047',
  'engine2059',
  'wings',
  'goneBoosters',
  'goneCore',
  'goneModule',
  'earth',
  'heatShield',
];
