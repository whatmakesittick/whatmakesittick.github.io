import type { Star } from '../../model';
import { POLARIS, VEGA } from '../../model';
import type { StarCatalogue } from '../geometry/starData';

type Row = readonly [star: Star, magnitude: number, colour: number];

const at = (rightAscensionDeg: number, declinationDeg: number): Star => ({
  rightAscensionDeg,
  declinationDeg,
});

const ROWS: readonly Row[] = [
  [POLARIS, 1.98, 0.6],
  [VEGA, 0.03, 0],
  [at(165.93, 61.75), 1.79, 1.07],
  [at(165.46, 56.38), 2.37, -0.02],
  [at(178.46, 53.69), 2.44, 0],
  [at(183.86, 57.03), 3.31, 0.08],
  [at(193.51, 55.96), 1.77, -0.02],
  [at(200.98, 54.93), 2.27, 0.02],
  [at(206.89, 49.31), 1.86, -0.19],
  [at(310.36, 45.28), 1.25, 0.09],
  [at(305.56, 40.26), 2.2, 0.68],
  [at(269.15, 51.49), 2.23, 1.52],
  [at(222.68, 74.16), 2.08, 1.47],
  [at(79.17, 46), 0.08, 0.8],
  [at(152.09, 11.97), 1.35, -0.11],
  [at(213.92, 19.18), -0.05, 1.23],
];

export function brightStars(): StarCatalogue {
  const column = (value: (row: Row) => number) => Float32Array.from(ROWS, value);
  return {
    count: ROWS.length,
    rightAscensionDeg: column(([star]) => star.rightAscensionDeg),
    declinationDeg: column(([star]) => star.declinationDeg),
    magnitude: column(([, magnitude]) => magnitude),
    colour: column(([, , colour]) => colour),
  };
}
