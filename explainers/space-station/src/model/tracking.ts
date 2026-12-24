import type { ScenePoint } from './frame';

export interface WingAngles {
  readonly alpha: number;
  readonly beta: number;
}

export function wingAngles([x, y, z]: ScenePoint): WingAngles {
  const across = Math.hypot(x, y);
  return { alpha: Math.atan2(-x, y), beta: Math.atan2(z, across) };
}
