import type { FloorReading, PlumeReading, VentId } from '../ids';
import { CYCLE, unitAt } from './clock';
import { areaUnder, valueAt } from './tables';
import type { Knots } from './tables';

const SECONDS_PER_MINUTE = 60;

const FOUNTAIN_KNOTS: Readonly<Record<VentId, Knots>> = {
  south: [
    [-42, 0],
    [-41, 3],
    [0, 3],
    [10, 19],
    [20, 43],
    [30, 100],
    [40, 231],
    [64, 354],
    [70, 354],
    [121, 395],
    [150, 282],
    [190, 277],
    [250, 259],
    [310, 265],
    [370, 197],
    [430, 208],
    [490, 201],
    [550, 171],
    [583, 180],
    [584.3, 60],
    [584.7, 130],
    [585, 104],
    [585.7, 30],
    [587, 0],
  ],
  north: [
    [-30, 0],
    [-29, 8],
    [-10, 18],
    [0, 24],
    [10, 33],
    [20, 89],
    [30, 191],
    [40, 254],
    [64, 335],
    [121, 272],
    [150, 231],
    [190, 212],
    [250, 178],
    [310, 166],
    [370, 160],
    [430, 142],
    [490, 126],
    [550, 129],
    [583, 128],
    [585, 118],
    [587, 70],
    [588, 18],
    [588.5, 0],
  ],
};

export const OUTPUT_KNOTS: Knots = [
  [0, 20],
  [10, 140],
  [20, 290],
  [30, 430],
  [40, 550],
  [55, 690],
  [70, 780],
  [85, 680],
  [100, 560],
  [121, 460],
  [150, 390],
  [190, 345],
  [250, 310],
  [310, 295],
  [370, 275],
  [430, 252],
  [490, 226],
  [550, 188],
  [583, 160],
  [585, 90],
  [587, 35],
  [588.5, 0],
];

const PLUME_TOP_KNOTS: Knots = [
  [0, 400],
  [48, 400],
  [50, 1500],
  [55, 10_600],
  [60, 9000],
  [70, 6500],
  [88, 5000],
  [93, 3000],
  [96, 600],
  [CYCLE, 400],
];

const PLUME_STRENGTH_KNOTS: Knots = [
  [0, 0.12],
  [48, 0.12],
  [50, 0.5],
  [55, 1],
  [60, 1],
  [70, 0.9],
  [88, 0.8],
  [93, 0.35],
  [96, 0.14],
  [CYCLE, 0.12],
];

export const LARGEST_COVER = 0.5;

const OLD_CRUST_SPAN = { from: 32, to: 40 } as const;
const OLD_COVER_KNOTS: Knots = [
  [OLD_CRUST_SPAN.from, LARGEST_COVER],
  [OLD_CRUST_SPAN.to, 0],
];

const HEAT_KNOTS: Knots = [
  [0, 0.4],
  [4, 0.15],
  [9, 0.03],
  [14, 0],
  [48, 0],
  [52, 1],
  [93, 1],
  [96, 0.75],
  [CYCLE, 0.4],
];

const AGE_KNOTS: Knots = [
  [0, 0],
  [30, 1],
  [40, 1],
  [44, 0],
  [CYCLE, 0],
];

const CHANNEL_KNOTS: Knots = [
  [0, 1],
  [40, 1],
  [44, 0],
  [unitAt(148), 0],
  [unitAt(154), 1],
  [CYCLE, 1],
];

const RISING_KNOTS: Knots = [
  [32, 0],
  [32.5, 0.15],
  [47.5, 0.15],
  [49, 1],
  [88, 1],
  [93, 0],
];

const FIRST_OUTPUT = OUTPUT_KNOTS[0][0];
const LAST_OUTPUT = OUTPUT_KNOTS[OUTPUT_KNOTS.length - 1][0];

export function fountainM(vent: VentId, minutes: number): number {
  return valueAt(FOUNTAIN_KNOTS[vent], minutes);
}

export function tallestM(minutes: number): number {
  return Math.max(fountainM('south', minutes), fountainM('north', minutes));
}

export function outputM3s(minutes: number): number {
  return minutes < FIRST_OUTPUT ? 0 : valueAt(OUTPUT_KNOTS, minutes);
}

export function lavaVolumeM3(minutes: number): number {
  return areaUnder(OUTPUT_KNOTS, minutes) * SECONDS_PER_MINUTE;
}

export const EPISODE_VOLUME_M3 = lavaVolumeM3(LAST_OUTPUT);

export function plumeAt(unit: number): PlumeReading {
  return {
    topM: valueAt(PLUME_TOP_KNOTS, unit),
    strength: valueAt(PLUME_STRENGTH_KNOTS, unit),
  };
}

export function risingAt(unit: number): number {
  return valueAt(RISING_KNOTS, unit);
}

function coverAt(unit: number, minutes: number): number {
  if (unit <= OLD_CRUST_SPAN.to) return valueAt(OLD_COVER_KNOTS, unit);
  return (LARGEST_COVER * lavaVolumeM3(minutes)) / EPISODE_VOLUME_M3;
}

export function floorAt(unit: number, minutes: number): FloorReading {
  return {
    covered: coverAt(unit, minutes),
    heat: valueAt(HEAT_KNOTS, unit),
    age: valueAt(AGE_KNOTS, unit),
    channel: valueAt(CHANNEL_KNOTS, unit),
  };
}
