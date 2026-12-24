import { clamp } from '@core/math';
import type { AssemblyState, RunReading } from '../ids';
import { TEMPERATURE_RANGE } from '../model/heat';
import { runAt } from '../model/run';
import type { StationState } from './store';

export type RunSource = Pick<StationState, 'phase' | 'radiatorTemperature' | 'turning'>;
export type AssemblySource = RunSource & Pick<StationState, 'look' | 'view'>;
export type RunReader = (source: RunSource) => RunReading;

export function createRunReader(): RunReader {
  let last: (RunSource & { run: RunReading }) | null = null;
  return ({ phase, radiatorTemperature, turning }) => {
    if (
      last?.phase !== phase ||
      last.radiatorTemperature !== radiatorTemperature ||
      last.turning !== turning
    ) {
      const run = runAt(phase, { radiatorTemperature, turning });
      last = { phase, radiatorTemperature, turning, run };
    }
    return last.run;
  };
}

export const liveRun: RunReader = createRunReader();

export function shownWing(source: RunSource) {
  return liveRun(source).wings.starboard;
}

export function sliderTemperature(source: RunSource): number {
  const { min, max, step } = TEMPERATURE_RANGE;
  return clamp(Math.round(shownWing(source).temperature / step) * step, min, max);
}

export function createAssemblyState(source: AssemblySource): AssemblyState {
  return { run: liveRun(source), look: source.look, view: { ...source.view } };
}

export function writeAssemblyState(target: AssemblyState, source: AssemblySource): AssemblyState {
  target.run = liveRun(source);
  target.look = source.look;
  Object.assign(target.view, source.view);
  return target;
}
