import { clamp } from '@core/math';

export const MAX_POLAR_ANGLE = 1.75;
export const MIN_CAMERA_CLEARANCE_M = 2;
export const DECK_FOOTPRINT_M = 24;

const NEAR_PER_DISTANCE = 1 / 40;
const NEAR_RANGE = { min: 0.2, max: 2 } as const;
const NEAR_CHANGE_SHARE = 0.05;
const MIN_DISTANCE_M = 1;

export interface Deck {
  x: number;
  y: number;
  z: number;
}

export function floorUnder(x: number, z: number, decks: readonly Deck[]): number {
  return decks.reduce((floor, deck) => {
    const onDeck =
      Math.abs(x - deck.x) <= DECK_FOOTPRINT_M && Math.abs(z - deck.z) <= DECK_FOOTPRINT_M;
    return onDeck ? Math.max(floor, deck.y) : floor;
  }, 0);
}

export function cameraPolarLimit(targetHeight: number, distance: number, floor: number): number {
  const lowest =
    (floor + MIN_CAMERA_CLEARANCE_M - targetHeight) / Math.max(distance, MIN_DISTANCE_M);
  return Math.min(MAX_POLAR_ANGLE, Math.acos(clamp(lowest, -1, 1)));
}

export function nearPlaneFor(distance: number): number {
  return clamp(distance * NEAR_PER_DISTANCE, NEAR_RANGE.min, NEAR_RANGE.max);
}

export function nearPlaneChanged(current: number, next: number): boolean {
  return Math.abs(next - current) > current * NEAR_CHANGE_SHARE;
}
