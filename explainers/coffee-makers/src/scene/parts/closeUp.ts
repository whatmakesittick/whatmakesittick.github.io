import { lerp, smoothstep } from '@core/math';
import { CLOSE_UP } from '../constants';

export function closeUpFactor(cameraDistance: number): number {
  return lerp(CLOSE_UP.floor, 1, smoothstep(cameraDistance, CLOSE_UP.nearM, CLOSE_UP.farM));
}
