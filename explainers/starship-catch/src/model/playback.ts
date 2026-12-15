export const SPEED_RANGE = { min: 0.1, max: 2, step: 0.05, default: 1 } as const;

export function rate(speed: number): number {
  return speed;
}
