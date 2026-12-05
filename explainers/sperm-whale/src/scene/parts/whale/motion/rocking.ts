import { rockingAt } from '../../../../model/motion';

export function rockedHeight(
  x: number,
  y: number,
  phase: number,
  amplitude: number,
  pivotX: number,
): number {
  const rocking = rockingAt(phase, amplitude);
  const dx = x - pivotX;
  return dx * Math.sin(rocking.pitchRad) + y * Math.cos(rocking.pitchRad) + rocking.heaveM;
}
