import type { StationPoint } from './frame';

export type Side = 'port' | 'starboard';

export const SIDES: readonly Side[] = ['port', 'starboard'];

export function sideSign(side: Side): 1 | -1 {
  return side === 'port' ? -1 : 1;
}

export interface Span {
  readonly from: number;
  readonly to: number;
}

export const TRUSS = {
  halfHeight: 2.3,
  halfWidth: 0.9,
  centre: { from: -6.7, to: 6.7 },
  main: { from: 6.7, to: 20.4 },
  alphaFrame: { from: 20.4, to: 25.2 },
  innerPower: { from: 26.2, to: 34.1 },
  spacer: { from: 34.1, to: 37.5 },
  outerPower: { from: 37.5, to: 49.8 },
} as const;

export const ALPHA_JOINT = { y: 25.7, diameter: 3.05, thickness: 1 } as const;

export const WING = {
  length: 34.1,
  width: 11.9,
  blanketWidth: 4.6,
  rows: 84,
  rootOffset: 2.4,
  innerY: 33.5,
  outerY: 48.6,
} as const;

export const ROLL_OUT = {
  length: 19,
  width: 6,
  tilt: (10 * Math.PI) / 180,
  rootOffset: 0.9,
  standOff: 0.75,
} as const;

export const BIG_RADIATOR = {
  length: 23.3,
  width: 3.4,
  gap: 0.35,
  panels: 8,
  perSide: 3,
  packY: 14.9,
  axis: [-1.7, 0, -0.35],
  root: 0.9,
  limit: (105 * Math.PI) / 180,
} as const satisfies Record<string, number | StationPoint>;

export const TORN_PANEL = { side: 'starboard', radiator: 0, panel: 6 } as const;

export const SMALL_RADIATOR = {
  length: 13.6,
  width: 3.12,
  panels: 7,
  innerY: 28.9,
  outerY: 43.8,
  root: 2.5,
} as const;

export const FOLDED_PACK = { size: [3.1, 0.6, 1.9] } as const;

export const PUMP_MODULE = {
  size: [0.91, 1.75, 1.27],
  centre: [0.62, -9.6, 0.55],
} as const satisfies Record<string, StationPoint>;

export const PUMP_BAY = { from: 8.4, to: 10.8 } as const;

export const MODULE_ROW_Z = 4.7;

export interface ModulePlace {
  readonly from: StationPoint;
  readonly to: StationPoint;
  readonly diameter: number;
}

const HARMONY_X = 10.6;
const UNITY_PORT_X = -5.4;
const TRANQUILITY_PORT_Y = -6.8;
const TRANSFER_X = -26;
const RASSVET_X = -13.2;

export const MODULES = {
  harmony: { from: [5.9, 0, 4.7], to: [12.7, 0, 4.7], diameter: 4.48 },
  forwardAdapter: { from: [12.7, 0, 4.7], to: [15.6, 0, 4.7], diameter: 1.9 },
  zenithAdapter: { from: [HARMONY_X, 0, 2.5], to: [HARMONY_X, 0, -0.4], diameter: 1.9 },
  columbus: { from: [HARMONY_X, 2.2, 4.7], to: [HARMONY_X, 9.1, 4.7], diameter: 4.5 },
  kibo: { from: [HARMONY_X, -2.2, 4.7], to: [HARMONY_X, -13.4, 4.7], diameter: 4.4 },
  kiboStorage: { from: [HARMONY_X, -10.4, 2.5], to: [HARMONY_X, -10.4, -1.4], diameter: 4.4 },
  destiny: { from: [-3.3, 0, 4.7], to: [5.9, 0, 4.7], diameter: 4.4 },
  unity: { from: [-8.8, 0, 4.7], to: [-3.3, 0, 4.7], diameter: 4.3 },
  quest: { from: [UNITY_PORT_X, 2.2, 4.7], to: [UNITY_PORT_X, 7.7, 4.7], diameter: 4 },
  tranquility: { from: [UNITY_PORT_X, -2.2, 4.7], to: [UNITY_PORT_X, -8.9, 4.7], diameter: 4.48 },
  cupola: {
    from: [UNITY_PORT_X, TRANQUILITY_PORT_Y, 6.9],
    to: [UNITY_PORT_X, TRANQUILITY_PORT_Y, 8.4],
    diameter: 2.96,
  },
  leonardo: {
    from: [-3.15, TRANQUILITY_PORT_Y, 4.7],
    to: [3.52, TRANQUILITY_PORT_Y, 4.7],
    diameter: 4.5,
  },
  beam: {
    from: [-7.65, TRANQUILITY_PORT_Y, 4.7],
    to: [-11.66, TRANQUILITY_PORT_Y, 4.7],
    diameter: 3.23,
  },
  bishop: { from: [UNITY_PORT_X, -8.9, 4.7], to: [UNITY_PORT_X, -10.7, 4.7], diameter: 2.1 },
  aftAdapter: { from: [-8.8, 0, 4.7], to: [-11.2, 0, 4.7], diameter: 1.9 },
  zarya: { from: [-11.2, 0, 4.7], to: [-24.1, 0, 4.7], diameter: 4.1 },
  zvezda: { from: [-24.1, 0, 4.7], to: [-37.2, 0, 4.7], diameter: 4.2 },
  rassvet: { from: [RASSVET_X, 0, 6.1], to: [RASSVET_X, 0, 12.1], diameter: 2.35 },
  poisk: { from: [TRANSFER_X, 0, 3.4], to: [TRANSFER_X, 0, -1.5], diameter: 2.55 },
  nauka: { from: [TRANSFER_X, 0, 6], to: [TRANSFER_X, 0, 19.1], diameter: 4.25 },
  prichal: { from: [TRANSFER_X, 0, 19.1], to: [TRANSFER_X, 0, 24], diameter: 3.3 },
  gyroTruss: { from: [UNITY_PORT_X, 0, 2.5], to: [UNITY_PORT_X, 0, -2.1], diameter: 4.2 },
} as const satisfies Record<string, ModulePlace>;

export type ModuleId = keyof typeof MODULES;

export const KIBO_PLATFORM = {
  centre: [HARMONY_X, -16.2, 5.3],
  size: [5, 5.6, 1.6],
} as const satisfies Record<string, StationPoint>;

export const RUSSIAN_WINGS = {
  zvezda: { x: -33.8, z: 4.7, span: 29.7, width: 3.3 },
  nauka: { x: TRANSFER_X, z: 9.4, span: 29.7, width: 3.4 },
} as const;

export const SHIPS = {
  dragon: { from: [HARMONY_X, 0, -0.4], to: [HARMONY_X, 0, -8.5], diameter: 4 },
  cygnus: { from: [UNITY_PORT_X, 0, 6.9], to: [UNITY_PORT_X, 0, 14.9], diameter: 3.07 },
  progress95: { from: [-37.2, 0, 4.7], to: [-44.6, 0, 4.7], diameter: 2.7 },
  progress96: { from: [TRANSFER_X, 0, -1.5], to: [TRANSFER_X, 0, -8.9], diameter: 2.7 },
  progress97: { from: [RASSVET_X, 0, 12.1], to: [RASSVET_X, 0, 19.5], diameter: 2.7 },
  soyuz: { from: [TRANSFER_X, 0, 24], to: [TRANSFER_X, 0, 31], diameter: 2.7 },
} as const satisfies Record<string, ModulePlace>;

export type ShipId = keyof typeof SHIPS;

export const SHIP_WING_SPAN = 10.7;

export const ARM = {
  boom: 7.1,
  thickness: 0.36,
  base: [2.5, 4.2, 0.4],
  carriage: [2.9, 5.7, 4.5],
} as const satisfies Record<string, number | StationPoint>;

export const EARTH = { radius: 6_371_000, height: 418_000 } as const;

export function horizonDip(): number {
  return Math.acos(EARTH.radius / (EARTH.radius + EARTH.height));
}
