import { Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import type { Random } from '@core/random';

export function onSphere(random: Random, y = random() * 2 - 1): Vector3 {
  const turn = random() * FULL_TURN;
  const flat = Math.sqrt(1 - y * y);
  return new Vector3(Math.cos(turn) * flat, y, Math.sin(turn) * flat);
}
