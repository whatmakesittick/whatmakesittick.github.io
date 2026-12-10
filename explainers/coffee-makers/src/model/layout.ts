import type { RegionSpec } from '@core/scene/regions';
import type { MachineId, PartId, RegionId } from '../ids';

export type Point3 = readonly [x: number, y: number, z: number];

export const WORLD_SCALE = 1;
export const CUT_PLANE_Z = 0;

export const COUNTER = {
  x: [-0.8, 0.8],
  z: [-0.32, 0.3],
  topY: 0,
  thickness: 0.04,
  cabinetZ: 0.29,
  cabinetBottomY: -0.6,
  wallZ: -0.32,
  wallTopY: 0.9,
  backsplashHeight: 0.12,
} as const;

export const MACHINE_ORIGINS: Readonly<Record<MachineId, number>> = {
  drip: -0.4,
  moka: 0,
  espresso: 0.42,
};

export const FRONT_DIRECTION_X: Readonly<Record<MachineId, 1 | -1>> = {
  moka: 1,
  drip: 1,
  espresso: -1,
};

export const FOOTPRINTS: Readonly<Record<MachineId, RegionSpec>> = {
  moka: { x: [-0.105, 0.09], y: [0, 0.21], z: [-0.09, 0.09] },
  drip: { x: [-0.13, 0.16], y: [0, 0.34], z: [-0.12, 0.12] },
  espresso: { x: [-0.27, 0.135], y: [0, 0.355], z: [-0.1, 0.1] },
};

export const MOKA_GEOMETRY = {
  standY: 0.05,
  burner: { diameter: 0.18, height: 0.05, ringDiameter: 0.12 },
  boiler: { footAcrossFlats: 0.088, waistAcrossFlats: 0.075, topY: 0.118 },
  fillY: 0.088,
  tubeEndY: 0.057,
  valve: { diameter: 0.012, y: 0.093 },
  funnel: { rimDiameter: 0.055, rimY: 0.118, depth: 0.021, tubeDiameter: 0.008 },
  filterPlateDiameter: 0.057,
  gasket: { outer: 0.065, hole: 0.05, thickness: 0.004 },
  topChamber: { bottomY: 0.122, topY: 0.192, topAcross: 0.09 },
  column: { bore: 0.01, topY: 0.17 },
  spoutY: 0.187,
  lidTopY: 0.2,
  knobTopY: 0.21,
  handle: { bottomY: 0.13, topY: 0.185, endX: -0.105 },
} as const;

export const DRIP_GEOMETRY = {
  footprint: { depth: 0.26, width: 0.24, height: 0.34 },
  baseTopY: 0.06,
  hotPlate: { diameter: 0.13, x: 0.05 },
  heater: { arcRadius: 0.05, centreX: 0.05, y: 0.045, section: 0.016, bore: 0.008 },
  checkValve: { diameter: 0.01, x: -0.08, y: 0.03 },
  thermostat: { x: -0.01, y: 0.04 },
  reservoir: { x: [-0.125, -0.065], z: [-0.08, 0.08], y: [0.07, 0.29], brewLevelY: 0.2 },
  riser: { bore: 0.008, x: -0.05, footY: 0.045, topY: 0.31, endX: 0.05 },
  tower: { x: [-0.13, -0.03], y: [0.06, 0.34] },
  lid: { y: [0.3, 0.34] },
  showerhead: { diameter: 0.06, x: 0.05, y: 0.298 },
  basket: { topDiameter: 0.15, topY: 0.29, bottomDiameter: 0.085, bottomY: 0.21, x: 0.05 },
  grounds: { y: [0.21, 0.24] },
  poolDepth: 0.01,
  carafe: { diameter: 0.15, height: 0.145, x: 0.05, baseY: 0.06 },
} as const;

export const ESPRESSO_GEOMETRY = {
  footprint: { depth: 0.27, width: 0.2, height: 0.355 },
  dripTray: { x: [-0.155, 0], topY: 0.035 },
  cup: { rimDiameter: 0.065, footDiameter: 0.04, height: 0.055, x: -0.07 },
  basket: { innerDiameter: 0.058, depth: 0.0265, bottomY: 0.142, x: -0.07 },
  spoutBottomY: 0.115,
  handle: { endX: -0.27, tiltDeg: 8 },
  puck: { diameter: 0.058, thickness: 0.014 },
  showerScreenY: 0.168,
  group: { diameter: 0.07, topY: 0.2 },
  boiler: { diameter: 0.09, height: 0.06, bottomY: 0.2, x: -0.06 },
  valve: { x: 0, y: 0.215, coilTopY: 0.27, drainX: -0.01 },
  pump: { x: 0.045, bottomY: 0.02, height: 0.122, body: 0.055 },
  opv: { x: 0.06, y: 0.175, diameter: 0.02, length: 0.04 },
  tank: { x: [0.075, 0.13], z: [-0.075, 0.075], y: [0.05, 0.31], fillShare: 0.8 },
} as const;

export const PART_POSITIONS: Readonly<Record<PartId, Point3>> = {
  mokaPot: [0, 0.205, 0],
  mokaBurner: [-0.07, 0.03, 0],
  mokaBoiler: [-0.035, 0.07, 0],
  mokaAirSpace: [0.033, 0.1, 0],
  mokaValve: [0.03, 0.093, -0.03],
  mokaFunnel: [-0.026, 0.104, 0],
  mokaGrounds: [-0.012, 0.107, 0],
  mokaGasket: [-0.03, 0.12, 0],
  mokaFilterPlate: [0.02, 0.118, 0],
  mokaColumn: [0.005, 0.135, 0],
  mokaTopChamber: [-0.03, 0.15, 0],
  dripMachine: [-0.08, 0.34, 0],
  dripReservoir: [-0.095, 0.15, 0],
  dripCheckValve: [-0.08, 0.03, 0],
  dripHeater: [0.1, 0.045, 0],
  dripThermostat: [-0.01, 0.04, 0],
  dripRiser: [-0.05, 0.2, 0],
  dripShowerhead: [0.05, 0.298, 0],
  dripBasket: [0.115, 0.27, 0],
  dripGrounds: [0.05, 0.225, 0],
  dripCarafe: [0.11, 0.12, 0],
  dripHotPlate: [0.05, 0.06, 0],
  espressoMachine: [0.05, 0.355, 0],
  espressoTank: [0.1025, 0.2, 0],
  espressoPump: [0.045, 0.08, 0],
  espressoOpv: [0.06, 0.175, 0],
  espressoBoiler: [-0.06, 0.23, 0],
  espressoValve: [0, 0.24, 0],
  espressoGroup: [-0.07, 0.185, 0],
  espressoShowerScreen: [-0.07, 0.168, 0],
  espressoBasket: [-0.096, 0.155, 0],
  espressoPuck: [-0.07, 0.149, 0],
  espressoPortafilter: [-0.105, 0.13, 0],
  espressoCup: [-0.07, 0.08, 0],
};

export const BED_PARTS: Readonly<Record<MachineId, readonly PartId[]>> = {
  moka: ['mokaFunnel', 'mokaGrounds', 'mokaFilterPlate', 'mokaGasket', 'mokaColumn'],
  drip: ['dripShowerhead', 'dripGrounds', 'dripBasket'],
  espresso: [
    'espressoShowerScreen',
    'espressoPuck',
    'espressoBasket',
    'espressoPortafilter',
    'espressoCup',
  ],
};

export const CUP_PARTS: Readonly<Record<MachineId, readonly PartId[]>> = {
  moka: ['mokaTopChamber', 'mokaColumn'],
  drip: ['dripCarafe', 'dripHotPlate'],
  espresso: ['espressoCup', 'espressoPortafilter'],
};

export const REGION_SPECS: Readonly<Record<RegionId, RegionSpec>> = {
  counter: { x: [-0.55, 0.57], y: [0, 0.36], z: [-0.13, 0.13] },
  moka: { x: [-0.11, 0.09], y: [0, 0.21], z: [-0.09, 0.09] },
  drip: { x: [-0.53, -0.24], y: [0, 0.34], z: [-0.12, 0.12] },
  espresso: { x: [0.15, 0.555], y: [0, 0.355], z: [-0.1, 0.1] },
  mokaBed: { x: [-0.04, 0.04], y: [0.085, 0.14], z: [-0.04, 0.04] },
  dripBed: { x: [-0.43, -0.27], y: [0.2, 0.3], z: [-0.08, 0.08] },
  espressoBed: { x: [0.3, 0.4], y: [0.07, 0.2], z: [-0.04, 0.04] },
  mokaCup: { x: [-0.06, 0.06], y: [0.11, 0.21], z: [-0.05, 0.05] },
  dripCup: { x: [-0.44, -0.26], y: [0.05, 0.215], z: [-0.08, 0.08] },
  espressoCup: { x: [0.3, 0.4], y: [0.03, 0.14], z: [-0.045, 0.045] },
};

export function worldPoint(machine: MachineId, [x, y, z]: Point3): Point3 {
  return [x + MACHINE_ORIGINS[machine], y, z];
}

export function worldFootprint(machine: MachineId): RegionSpec {
  const { x, y, z } = FOOTPRINTS[machine];
  const origin = MACHINE_ORIGINS[machine];
  return { x: [x[0] + origin, x[1] + origin], y, z };
}
