import { smoothstep } from '@core/math';
import type { ArcReading, BurstReading } from '../ids';
import { smoothCurve } from './curve';
import type { Curve, Key } from './curve';

const UNITS = [0, 22, 38, 44, 50, 52, 56, 66, 74, 82, 90, 100] as const;

function over(values: readonly number[]): Curve {
  return smoothCurve(UNITS.map((unit, index): Key => [unit, values[index]]));
}

const KILORAYLEIGH: readonly Key[] = [
  [0, 2],
  [22, 5],
  [36, 5.2],
  [37, 5.6],
  [38, 15],
  [44, 28],
  [50, 40],
  [52, 300],
  [56, 220],
  [66, 120],
  [74, 80],
  [82, 45],
  [90, 15],
  [100, 6],
];
const logBrightness = smoothCurve(
  KILORAYLEIGH.map(([unit, value]): Key => [unit, Math.log(value)]),
);
const fold = over([0.15, 0.25, 0.3, 0.45, 0.6, 1, 1.1, 1.2, 1.3, 1.2, 1, 0.8]);
const curl = over([0, 0, 0.05, 0.2, 0.4, 1, 1.2, 1.3, 1.5, 1.2, 0.7, 0.4]);
const ray = over([0.15, 0.25, 0.3, 0.5, 0.7, 1, 1, 0.9, 0.8, 0.6, 0.35, 0.2]);
const energy = over([2.5, 3, 4, 5, 5, 9, 7, 5, 5, 5, 8, 10]);
const patch = over([0, 0, 0, 0, 0, 0, 0, 0.05, 0.2, 0.5, 0.9, 1]);
const beads = smoothCurve([
  [38, 0],
  [41, 1],
  [50, 0.6],
  [54, 0],
]);
const poleward = smoothCurve([
  [0, 40],
  [38, 40],
  [45, 45],
  [50, 61],
  [69.45, 284],
  [82, 545],
  [83.1, 562],
  [100, 480],
]);
const west = smoothCurve([
  [0, 100],
  [44, 120],
  [50, 200],
  [66, 420],
  [82, 700],
]);
const east = smoothCurve([
  [0, 100],
  [44, 150],
  [46, 250],
  [50, 380],
  [66, 600],
  [82, 850],
]);

function read(unit: number): BurstReading {
  return {
    kilorayleigh: Math.exp(logBrightness(unit)),
    fold: fold(unit),
    curl: curl(unit),
    ray: ray(unit),
    energyKeV: energy(unit),
    patch: patch(unit),
    beads: beads(unit),
    polewardKm: poleward(unit),
    westKm: west(unit),
    eastKm: east(unit),
  };
}

const CALM = read(0);

export function burstAt(unit: number, south: boolean): BurstReading {
  return south ? read(unit) : CALM;
}

export const ARC_COUNT = 6;
export const ONSET_ARC = 0;
export const PATCH_ARC = 5;

interface ArcShape {
  readonly fold: number;
  readonly energy: number;
  readonly length: number;
  readonly seed: number;
}

const SHAPES: readonly ArcShape[] = [
  { fold: 1, energy: 1, length: 1, seed: 11 },
  { fold: 0.5, energy: 0.7, length: 0.8, seed: 23 },
  { fold: 0.9, energy: 0.9, length: 0.9, seed: 37 },
  { fold: 1.1, energy: 0.8, length: 0.8, seed: 53 },
  { fold: 1.2, energy: 0.6, length: 0.7, seed: 71 },
  { fold: 0.6, energy: 1.6, length: 1, seed: 89 },
];

const COMPANION_KM = 45;
const DIFFUSE_KM = -60;
const POLEWARD_SHARES = [0.35, 0.7, 1] as const;
const PARTING_KM = { start: 60, end: 240 } as const;
const HANDING_OVER_KM = { start: 100, end: 400 } as const;

function placesOf({ polewardKm, patch: patches }: BurstReading): (readonly [number, number])[] {
  const parted = smoothstep(polewardKm, PARTING_KM.start, PARTING_KM.end);
  const handedOver = smoothstep(polewardKm, HANDING_OVER_KM.start, HANDING_OVER_KM.end);
  return [
    [0, 1 - 0.4 * handedOver],
    [COMPANION_KM, 0.35 * (1 - parted)],
    ...POLEWARD_SHARES.map((share, index) => {
      const weight = [0.6, 0.75, 0.9][index];
      return [share * polewardKm, weight * parted] as const;
    }),
    [DIFFUSE_KM, 0.08 + 0.12 * parted + 0.7 * patches],
  ];
}

export function arcsAt(burst: BurstReading): ArcReading[] {
  return placesOf(burst).map(([northKm, weight], index) => {
    const shape = SHAPES[index];
    return {
      northKm,
      weight,
      fold: burst.fold * shape.fold,
      energyKeV: burst.energyKeV * shape.energy,
      eastKm: burst.eastKm * shape.length,
      westKm: burst.westKm * shape.length,
      seed: shape.seed,
    };
  });
}
