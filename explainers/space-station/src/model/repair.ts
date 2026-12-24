import type { RepairReading } from '../ids';
import { interpolateKnots } from './knots';
import type { Knot } from './knots';

export const CABLES = 5;
export const LINES = 4;
export const BOLTS = 4;
const JUMPER_LINES = 2;

export const REPAIR_KNOTS: Readonly<Record<keyof RepairReading, readonly Knot[]>> = {
  walkers: [
    [75, 0],
    [75.4, 1],
    [92, 1],
    [92.6, 0],
    [95, 0],
    [95.4, 1],
    [111.6, 1],
    [112.2, 0],
  ],
  cablesOn: [
    [75.4, CABLES],
    [76.6, 0],
    [102.2, 0],
    [103.6, CABLES],
  ],
  linesOn: [
    [76.6, LINES],
    [78.4, 0],
    [103.6, 0],
    [106, LINES],
  ],
  jumperLines: [
    [77, 0],
    [78.4, JUMPER_LINES],
    [103.6, JUMPER_LINES],
    [105.4, 0],
  ],
  jumperBox: [
    [76, 0],
    [76.8, 1],
    [106, 1],
    [107, 0],
  ],
  boltsOn: [
    [78.4, BOLTS],
    [78.9, 0],
    [101.5, 0],
    [102.2, BOLTS],
  ],
  oldSlide: [
    [78.9, 0],
    [82.4, 1],
  ],
  oldCarry: [
    [82.4, 0],
    [86, 1],
  ],
  spareCarry: [
    [95.2, 0],
    [98, 1],
  ],
  spareSlide: [
    [98, 0],
    [101.5, 1],
  ],
  flakes: [
    [77.7, 0],
    [78.1, 1],
    [79, 1],
    [79.8, 0],
  ],
  pressure: [
    [115, 0],
    [116, 0.3],
    [117, 0.3],
    [118, 0.65],
    [119, 0.65],
    [120, 1],
  ],
};

export function repairAt(phase: number): RepairReading {
  const read = (key: keyof RepairReading) => interpolateKnots(REPAIR_KNOTS[key], phase);
  return {
    walkers: read('walkers'),
    cablesOn: read('cablesOn'),
    linesOn: read('linesOn'),
    jumperLines: read('jumperLines'),
    jumperBox: read('jumperBox'),
    boltsOn: read('boltsOn'),
    oldSlide: read('oldSlide'),
    oldCarry: read('oldCarry'),
    spareCarry: read('spareCarry'),
    spareSlide: read('spareSlide'),
    flakes: read('flakes'),
    pressure: read('pressure'),
  };
}
