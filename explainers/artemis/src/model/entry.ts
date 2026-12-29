import type { BrakeId } from '../ids';
import { cumulative, pchip } from './curve';
import type { Row } from './curve';
import { HOUR, MOMENTS } from './moments';

export const ENTRY: readonly Row[] = [
  [0, 122, 38_405],
  [30, 91.5, 38_400],
  [60, 69.2, 38_170],
  [90, 60.4, 35_243],
  [120, 60, 31_675],
  [180, 59.8, 26_628],
  [240, 57.4, 22_263],
  [300, 54.3, 17_898],
  [360, 50.2, 13_533],
  [420, 45.8, 9298],
  [480, 42.6, 6262],
  [540, 37.5, 4223],
  [570, 32.5, 3323],
  [600, 20.5, 1925],
  [627, 7.1, 526],
  [640, 5.4, 390],
  [660, 3.55, 290],
  [687, 1.65, 219],
  [694, 1.45, 50],
  [710, 1.29, 32],
  [867, 0, 30],
];

export const DESCENT_SECONDS = MOMENTS.splash - MOMENTS.air;
const GLIDE_SECONDS = MOMENTS.drogues - MOMENTS.air;
const AIR_FELT = 30;

const height = pchip(ENTRY, 1);
const speed = pchip(ENTRY, 2);
const distance = cumulative((since) => speed(since) / HOUR, 0, GLIDE_SECONDS, GLIDE_SECONDS);

export interface EntryReading {
  readonly heightKm: number;
  readonly speedKmh: number;
  readonly distanceKm: number;
}

export function entryAt(since: number): EntryReading {
  return { heightKm: height(since), speedKmh: speed(since), distanceKm: distance(since) };
}

export function brakeAt(since: number): BrakeId {
  if (since < AIR_FELT) return 'none';
  if (since < MOMENTS.drogues - MOMENTS.air) return 'air';
  if (since < MOMENTS.mains - MOMENTS.air) return 'drogues';
  return since < DESCENT_SECONDS ? 'mains' : 'water';
}
