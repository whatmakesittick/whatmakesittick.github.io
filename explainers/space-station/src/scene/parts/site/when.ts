import type { RepairReading } from '../../../ids';
import { REPAIR_KNOTS } from '../../../model/repair';

export type Span = readonly [from: number, to: number];

const span = (key: keyof RepairReading, knot: number): Span => [
  REPAIR_KNOTS[key][knot][0],
  REPAIR_KNOTS[key][knot + 1][0],
];

export const WHEN = {
  firstWalk: { come: span('walkers', 0), leave: span('walkers', 2) },
  secondWalk: { come: span('walkers', 4), leave: span('walkers', 6) },
  cables: { off: span('cablesOn', 0), on: span('cablesOn', 2) },
  lines: { off: span('linesOn', 0), on: span('linesOn', 2) },
  jumpers: { on: span('jumperLines', 0), off: span('jumperLines', 2) },
  box: { on: span('jumperBox', 0), off: span('jumperBox', 2) },
  bolts: { off: span('boltsOn', 0), on: span('boltsOn', 2) },
  old: { slide: span('oldSlide', 0), carry: span('oldCarry', 0) },
  spare: { carry: span('spareCarry', 0), slide: span('spareSlide', 0) },
  flakesFrom: REPAIR_KNOTS.flakes[0][0],
} as const;

export const during = ([from, to]: Span, share: number): number => from + (to - from) * share;

export const turnOf = (whole: Span, index: number, count: number): Span => [
  during(whole, index / count),
  during(whole, (index + 1) / count),
];

export const BETWEEN_WALKS = (WHEN.firstWalk.leave[1] + WHEN.secondWalk.come[0]) / 2;
