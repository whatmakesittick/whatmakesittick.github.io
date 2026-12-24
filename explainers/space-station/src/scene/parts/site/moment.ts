import type { Matrix4 } from 'three';
import type { RepairReading } from '../../../ids';
import type { FigurePose } from '../repair/suit/figure';

export interface Moment {
  readonly phase: number;
  readonly repair: RepairReading;
}

export interface Performer {
  readonly frame: Matrix4;
  readonly pose: FigurePose;
}

export function sway(phase: number, seed: number): number {
  return (Math.sin(phase * 1.9 + seed) + Math.sin(phase * 1.17 + seed * 2.3)) / 2;
}
