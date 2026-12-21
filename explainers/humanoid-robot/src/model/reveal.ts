import { smoothstep } from '@core/math';

export const REVEAL = { holdUntil: 0.4, doneBy: 3.0 } as const;

export function shellRevealAt(seconds: number): number {
  return 1 - smoothstep(seconds, REVEAL.holdUntil, REVEAL.doneBy);
}
