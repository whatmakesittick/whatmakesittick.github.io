import type { Vec2 } from '../ids';
import { CYCLE, secondsAt } from './clock';
import { smoothCurve } from './curve';

const drop = smoothCurve([
  [0, 0],
  [267, 0],
  [694, -177],
  [1197, -145],
  [1797, -95],
  [2997, -40],
]);

export const DEEPEST_NT = -177;
export const TRACE_POINTS = 97;

export function dropAt(seconds: number, south: boolean): number {
  return south ? drop(seconds) : 0;
}

export function traceOf(south: boolean): readonly Vec2[] {
  const [start, end] = [secondsAt(0), secondsAt(CYCLE)];
  return Array.from({ length: TRACE_POINTS }, (_, index): Vec2 => {
    const seconds = start + ((end - start) * index) / (TRACE_POINTS - 1);
    return [seconds, dropAt(seconds, south)];
  });
}
