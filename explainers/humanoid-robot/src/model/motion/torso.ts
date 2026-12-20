import { toRadians } from '@core/math';
import type { Key } from '@core/rig/curve';
import { FIT_KEYS } from '../phases';
import { easedKeys } from './keys';
import type { JointAngles } from './legs';

export const REACH_TWIST_RAD = toRadians(16);

const TWIST_KEYS: readonly Key<number>[] = [
  [FIT_KEYS.reachStart, 0],
  [FIT_KEYS.prePin, REACH_TWIST_RAD],
  [FIT_KEYS.fingersOpen, REACH_TWIST_RAD],
  [FIT_KEYS.withdrawn, 0],
];

export function reachTwist(seconds: number): number {
  return easedKeys(TWIST_KEYS, seconds);
}

export function torsoJoints(seconds: number, base: JointAngles): JointAngles {
  return { torsoYaw: (base.torsoYaw ?? 0) + reachTwist(seconds) };
}
