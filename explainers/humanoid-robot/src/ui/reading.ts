import { toDegrees } from '@core/math';
import type { BalanceReading, GripReading, RobotReading } from '../ids';
import type { FeetDown } from './format';

const HALF = 0.5;

export function kneeDegrees({ knee }: RobotReading): number {
  return toDegrees(knee.angle);
}

export function turnsFromFitted({ knee }: RobotReading): number {
  return Math.abs(knee.screwTurns);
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
