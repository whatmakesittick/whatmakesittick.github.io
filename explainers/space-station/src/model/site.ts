import type { ScenePoint } from './frame';

export interface Box {
  readonly centre: ScenePoint;
  readonly size: ScenePoint;
}

export const PUMP_PLACE: Box = { centre: [0.62, -0.55, -9.6], size: [0.91, 1.27, 1.75] };
export const PUMP_SLIDE_LENGTH = 2.4;

const EXCHANGER_SIZE: ScenePoint = [0.2, 0.64, 0.53];

export const EXCHANGERS = {
  port: { centre: [6.15, -3.85, -1.85], size: EXCHANGER_SIZE },
  starboard: { centre: [6.15, -2.9, -0.9], size: EXCHANGER_SIZE },
} as const;

export const PARKING_PLACE: ScenePoint = [3.4, -2.6, -5.2];
