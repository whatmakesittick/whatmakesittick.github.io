import { toDegrees } from '@core/math';
import type { BalanceReading, GripReading, PhaseId, RobotReading } from '../ids';
import type { FeetDown } from './format';

const HALF = 0.5;
const WAKE_PHASE: PhaseId = 'wake';

type KneeOwner = Pick<RobotReading, 'knee'>;

export function kneeDegrees({ knee }: KneeOwner): number {
  return toDegrees(knee.angle);
}

export function turnsFromFitted({ knee }: KneeOwner): number {
  return Math.abs(knee.screwTurns);
}

export function isWaking({ phase, fit }: RobotReading): boolean {
  return phase === WAKE_PHASE && fit.fitted;
}

export function feetDown({ leftDown, rightDown, leftShare }: BalanceReading): FeetDown {
  if (leftDown && rightDown) return 'both';
  if (leftDown) return 'left';
  if (rightDown) return 'right';
  return leftShare >= HALF ? 'left' : 'right';
}

export function isSlipping({ holding, slipping }: GripReading): boolean {
  return holding && slipping;
}
