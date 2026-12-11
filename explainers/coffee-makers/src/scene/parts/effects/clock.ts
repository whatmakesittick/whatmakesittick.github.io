import { effectSeconds } from '../../../model/playback';

const HASH_SCALE = 43758.5453;
const HASH_SEED = 12.9898;

export function effectClock(phase: number): number {
  return effectSeconds(phase);
}

export function cycleShare(seconds: number, period: number, offset = 0): number {
  const share = (seconds / period + offset) % 1;
  return share < 0 ? share + 1 : share;
}

export function hash(index: number): number {
  const value = Math.sin(index * HASH_SEED + 1) * HASH_SCALE;
  return value - Math.floor(value);
}
