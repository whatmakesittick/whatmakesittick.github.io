import type { FrothReading } from '../ids';
import { PIPE } from './pipe';
import { GRAVITY } from './scale';
import { valueAt } from './tables';
import type { Knot, Knots } from './tables';

const WATER_PERCENT = 0.4;
const MELT_KG_M3 = 2700;
const MELT_KELVIN = 1423;
const GAS_CONSTANT = 8.314;
const WATER_KG_PER_MOL = 0.018015;
const PASCAL_PER_MPA = 1e6;
const PERCENT = 100;

export const AIR_MPA = 0.1;
export const TORN_SHARE = 0.75;

const SOLUBLE_WATER: Knots = [
  [0.1, 0.11],
  [0.2, 0.16],
  [0.5, 0.25],
  [1, 0.34],
  [2, 0.48],
  [3, 0.58],
  [5, 0.74],
  [10, 1.02],
];

const LOG_SOLUBLE: Knots = SOLUBLE_WATER.map(([mpa, percent]): Knot => [
  Math.log(mpa),
  Math.log(percent),
]);
const [DEEPEST_MPA, DEEPEST_PERCENT] = SOLUBLE_WATER[SOLUBLE_WATER.length - 1];

export function solubleWater(mpa: number): number {
  if (mpa > DEEPEST_MPA) return DEEPEST_PERCENT * Math.sqrt(mpa / DEEPEST_MPA);
  return Math.exp(valueAt(LOG_SOLUBLE, Math.log(mpa)));
}

export function frothAt(mpa: number): FrothReading {
  const free = Math.max(0, WATER_PERCENT - solubleWater(mpa)) / PERCENT;
  const gas = (free * GAS_CONSTANT * MELT_KELVIN) / (mpa * PASCAL_PER_MPA * WATER_KG_PER_MOL);
  const melt = (1 - free) / MELT_KG_M3;
  const share = gas / (gas + melt);
  return { pressureMpa: mpa, share, densityKgM3: 1 / (gas + melt), torn: share >= TORN_SHARE };
}

function columnPressures(): Float64Array {
  const pressures = new Float64Array(PIPE.endM + 1);
  pressures[0] = AIR_MPA;
  for (let metre = 1; metre <= PIPE.endM; metre += 1) {
    const above = pressures[metre - 1];
    pressures[metre] = above + (frothAt(above).densityKgM3 * GRAVITY) / PASCAL_PER_MPA;
  }
  return pressures;
}

const PRESSURES = columnPressures();

export function pressureAt(depthM: number): number {
  const depth = Math.min(PIPE.endM, Math.max(0, depthM));
  const above = Math.min(PIPE.endM - 1, Math.floor(depth));
  return PRESSURES[above] + (PRESSURES[above + 1] - PRESSURES[above]) * (depth - above);
}

export function frothAtDepth(depthM: number): FrothReading {
  return frothAt(pressureAt(depthM));
}

function deepestWhere(holds: (froth: FrothReading) => boolean): number {
  let depth: number = PIPE.endM;
  while (depth > 0 && !holds(frothAtDepth(depth))) depth -= 1;
  return depth;
}

export const FIRST_BUBBLES_M = deepestWhere(({ share }) => share > 0);
export const FRAGMENTATION_M = deepestWhere(({ torn }) => torn);
