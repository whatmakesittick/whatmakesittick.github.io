import type { MomentId } from '../ids';

export const MINUTE = 60;
export const HOUR = 3600;
export const DAY = 86_400;

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  filling: -36_000,
  full: -20_640,
  engines: -6,
  liftoff: 0,
  boosters: 129,
  tower: 193,
  cutoff: 482,
  core: 494,
  wings: 1080,
  wingsOpen: 1440,
  raise: 2990,
  swing: 6477,
  swingEnd: 7500,
  upper: 12_240,
  push: 90_840,
  pushEnd: 91_190,
  closest: 433_548,
  module: 781_080,
  air: 782_268,
  cover: 782_890,
  drogues: 782_895,
  mains: 782_955,
  splash: 783_135,
  end: 783_195,
};

export const PUSH_MIDDLE = (MOMENTS.push + MOMENTS.pushEnd) / 2;
