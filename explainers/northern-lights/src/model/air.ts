export interface Air {
  readonly nitrogen: number;
  readonly oxygenPairs: number;
  readonly oxygen: number;
  readonly all: number;
  readonly kelvin: number;
  readonly gramsPerCm3: number;
  readonly scaleHeightCm: number;
}

type Row = readonly [km: number, nitrogen: number, pairs: number, atoms: number, kelvin: number];

const ROWS: readonly Row[] = [
  [75, 4.262e14, 1.143e14, 4.403e8, 224.4],
  [80, 2.095e14, 5.618e13, 6.025e9, 213.1],
  [85, 9.695e13, 2.6e13, 1.512e11, 208.1],
  [90, 4.43e13, 1.184e13, 4.324e11, 203.1],
  [95, 2.015e13, 5.337e12, 5.81e11, 193.7],
  [100, 8.795e12, 2.267e12, 4.811e11, 185.7],
  [105, 3.578e12, 8.763e11, 3.007e11, 190.7],
  [110, 1.404e12, 3.244e11, 1.737e11, 217.8],
  [115, 5.856e11, 1.279e11, 1.003e11, 266.3],
  [120, 2.756e11, 5.719e10, 6.146e10, 328.2],
  [130, 8.817e10, 1.679e10, 2.921e10, 451.2],
  [140, 3.913e10, 6.933e9, 1.741e10, 534.6],
  [150, 2.024e10, 3.358e9, 1.159e10, 589.3],
  [175, 5.191e9, 7.372e8, 5.12e9, 657.7],
  [200, 1.567e9, 1.904e8, 2.545e9, 681.9],
  [250, 1.644e8, 1.46e7, 6.972e8, 693.7],
  [300, 1.84e7, 1.197e6, 1.994e8, 695.2],
  [350, 2.136e6, 1.023e5, 5.828e7, 695.4],
  [400, 2.561e5, 9_071, 1.735e7, 695.4],
  [500, 4_040, 79.3, 1.622e6, 695.5],
];

const MASS = { nitrogen: 28, oxygenPairs: 32, oxygen: 16 } as const;
const ATOMIC_MASS_G = 1.6605e-24;
const BOLTZMANN = 1.380649e-16;
const GRAVITY_CM = 980.665;
const EARTH_KM = 6371;
const GROUND_G_PER_CM3 = 1.225e-3;

export const AIR_KM = { lowest: ROWS[0][0], highest: ROWS[ROWS.length - 1][0] } as const;

export function airAt(km: number): Air {
  const found = ROWS.findIndex(([height]) => height >= km);
  const next = Math.max(1, found < 0 ? ROWS.length - 1 : found);
  const [below, above] = [ROWS[next - 1], ROWS[next]];
  const share = (km - below[0]) / (above[0] - below[0]);
  const between = (column: 1 | 2 | 3) => below[column] * (above[column] / below[column]) ** share;
  const [nitrogen, oxygenPairs, oxygen] = [between(1), between(2), between(3)];
  const kelvin = below[4] + (above[4] - below[4]) * share;
  const all = nitrogen + oxygenPairs + oxygen;
  const weight = MASS.nitrogen * nitrogen + MASS.oxygenPairs * oxygenPairs + MASS.oxygen * oxygen;
  const gramsPerCm3 = weight * ATOMIC_MASS_G;
  const gravity = GRAVITY_CM * (EARTH_KM / (EARTH_KM + km)) ** 2;
  const scaleHeightCm = (BOLTZMANN * kelvin * all) / (gramsPerCm3 * gravity);
  return { nitrogen, oxygenPairs, oxygen, all, kelvin, gramsPerCm3, scaleHeightCm };
}

export function thinnerAt(km: number): number {
  return GROUND_G_PER_CM3 / airAt(km).gramsPerCm3;
}
