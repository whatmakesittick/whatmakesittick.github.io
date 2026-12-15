import { FULL_TURN, clamp, smoothstep } from '@core/math';
import { riverCentreZ, terrainHeightAt } from '../../../model/layout';
import { fieldNoise } from './noise';

export const ROW_PLAN = {
  upstream: [-2000, -1500, -1150, -900],
  bands: [
    [-720, -60, 12],
    [-60, 340, 5],
    [340, 800, 12],
  ],
  downstream: [1000, 1300, 1700, 2300],
} as const;

const CLIFF = { from: -66, to: -36, step: 0.5 } as const;

export const COLUMNS: readonly number[] = [
  -12500,
  -5000,
  -2000,
  -900,
  -450,
  -260,
  -170,
  -120,
  -95,
  -82,
  -75,
  -71.5,
  -70,
  -68,
  -66,
  ...Array.from(
    { length: (CLIFF.to - CLIFF.from) / CLIFF.step },
    (_, index) => CLIFF.from + index * CLIFF.step,
  ),
  -38,
  -36,
  -34.5,
  -33,
  -32,
  -31,
  -30.4,
  -30,
  -29,
  -28,
  -14,
  0,
  14,
  28,
  29,
  30,
  30.4,
  31,
  32,
  33,
  34,
  35,
  36,
  37,
  38,
  38.5,
  39,
  39.5,
  40,
  41,
  44,
  48,
  52,
  56,
  60,
  62,
  65,
  68,
  70,
  75,
  81,
  87,
  93,
  99,
  105,
  111,
  117,
  123,
  129,
  135,
  141,
  147,
  153,
  160,
  175,
  200,
  250,
  340,
  500,
  900,
  2000,
  5000,
  12500,
];

function range(from: number, to: number, step: number): number[] {
  const count = Math.round((to - from) / step);
  return Array.from({ length: count }, (_, index) => from + index * step);
}

export const ROWS: readonly number[] = [
  ...ROW_PLAN.upstream,
  ...ROW_PLAN.bands.flatMap(([from, to, step]) => range(from, to, step)),
  ROW_PLAN.bands[ROW_PLAN.bands.length - 1][1],
  ...ROW_PLAN.downstream,
];

export function profileHeight(offset: number): number {
  return terrainHeightAt(0, riverCentreZ(0) + offset);
}

const BUTTRESSES = {
  broad: { amplitude: 2.4, wavelength: 53, phase: 1.3 },
  ribs: { amplitude: 1.5, wavelength: 23, phase: 0.4 },
  swell: { wavelength: 97, floor: 0.35 },
} as const;
const RELIEF = {
  lip: [-69, -63],
  foot: [-40, -35],
  knobs: { size: 10, depth: 0.5 },
  limit: 1,
  seed: 29,
} as const;

function wave(x: number, wavelength: number, phase = 0): number {
  return Math.sin((x / wavelength) * FULL_TURN + phase);
}

export function heelShift(x: number): number {
  const { broad, ribs, swell } = BUTTRESSES;
  const swelling = swell.floor + (1 - swell.floor) * Math.abs(wave(x, swell.wavelength));
  return (
    broad.amplitude * wave(x, broad.wavelength, broad.phase) +
    ribs.amplitude * swelling * wave(x, ribs.wavelength, ribs.phase)
  );
}

export function cliffRelief(x: number, y: number, offset: number): number {
  const { lip, foot, knobs, limit, seed } = RELIEF;
  const gate = smoothstep(offset, ...lip) * (1 - smoothstep(offset, ...foot));
  if (gate <= 0) return 0;
  const knob = fieldNoise(x / knobs.size, y / knobs.size, 2, seed + 2) - 0.5;
  const detail = clamp(2 * knobs.depth * knob, -limit, limit);
  return gate * (heelShift(x) + detail);
}

export function arcLengths(offsets: readonly number[]): number[] {
  let total = 0;
  return offsets.map((offset, index) => {
    if (index > 0) {
      const previous = offsets[index - 1];
      total += Math.hypot(offset - previous, profileHeight(offset) - profileHeight(previous));
    }
    return total;
  });
}

export function gridIndex(rows: number, columns: number): number[] {
  const index: number[] = [];
  for (let row = 0; row < rows - 1; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      const a = row * columns + column;
      const b = a + columns;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  return index;
}
