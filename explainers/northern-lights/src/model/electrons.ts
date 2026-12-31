import { airAt } from './air';

const REST_KEV = 511;
const LIGHT_KMS = 299_792;

export const ENERGY_STEPS = [
  0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.3, 1.6, 2, 2.5, 3, 4, 5, 6, 8, 10, 13, 16, 20, 25, 30,
] as const;
export const NIGHT_ENERGY_STEP = 12;
export const ENERGY_RANGE = {
  min: 0,
  max: ENERGY_STEPS.length - 1,
  step: 1,
  default: NIGHT_ENERGY_STEP,
} as const;

export function speedKms(keV: number): number {
  const gamma = 1 + keV / REST_KEV;
  return LIGHT_KMS * Math.sqrt(1 - 1 / gamma ** 2);
}

const FANG_2010: readonly (readonly number[])[] = [
  [1.24616, 1.45903, -0.242269, 0.0595459],
  [2.23976, -4.22918e-7, 0.0136458, 0.00253332],
  [1.41754, 0.144597, 0.0170433, 0.000639717],
  [0.248775, -0.15089, 6.30894e-9, 0.00123707],
  [-0.465119, -0.105081, -0.0895701, 0.012245],
  [0.386019, 0.0017543, -0.00074296, 0.000460881],
  [-0.645454, 0.000849555, -0.0428581, -0.00299302],
  [0.94893, 0.197385, -0.0025066, -0.00206938],
];
const COLUMN_G_PER_CM2 = 6e-6;
const COLUMN_POWER = 0.7;
const KEV_PER_PAIR = 0.035;

export type Ionisation = (km: number) => number;

export function ionisationOf(keV: number): Ionisation {
  const log = Math.log(keV);
  const c = FANG_2010.map((row) =>
    Math.exp(row.reduce((sum, value, power) => sum + value * log ** power, 0)),
  );
  return (km) => {
    const { gramsPerCm3, scaleHeightCm } = airAt(km);
    const depth = (2 / keV) * ((gramsPerCm3 * scaleHeightCm) / COLUMN_G_PER_CM2) ** COLUMN_POWER;
    const share =
      c[0] * depth ** c[1] * Math.exp(-c[2] * depth ** c[3]) +
      c[4] * depth ** c[5] * Math.exp(-c[6] * depth ** c[7]);
    return share / (KEV_PER_PAIR * scaleHeightCm);
  };
}

const SEARCH_KM = { from: 76, to: 450, step: 0.5 } as const;
const stops = new Map<number, number>();

export function stopKm(keV: number): number {
  const known = stops.get(keV);
  if (known !== undefined) return known;
  const ionisation = ionisationOf(keV);
  let [best, most] = [SEARCH_KM.from as number, 0];
  for (let km = SEARCH_KM.from; km <= SEARCH_KM.to; km += SEARCH_KM.step) {
    const here = ionisation(km);
    if (here > most) [best, most] = [km, here];
  }
  stops.set(keV, best);
  return best;
}
