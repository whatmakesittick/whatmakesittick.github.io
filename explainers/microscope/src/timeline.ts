import type { Timeline } from '@core/explainer';
import { createPhases } from '@core/ui/phases';
import { PATH_CYCLE, PHASE_IDS, PHASE_RANGES } from './model';
import { describePosition, describeSpeed, formatPosition, formatSpeed } from './ui/format';
import { PHASE_TONES } from './ui/palette';

export const SPEED_RANGE = { min: 20, max: 400, default: 80, step: 20 } as const;

const SCRUBBER_STEP_MM = 1;
const FINE_STEP_MM = 2;
const COARSE_STEP_MM = 20;

const PATH_PHASES = createPhases(PHASE_IDS, PHASE_RANGES, PHASE_TONES);

function pathMillimetresPerSecond(speed: number): number {
  return speed;
}

export const MICROSCOPE_TIMELINE: Timeline = {
  cycle: PATH_CYCLE,
  loop: true,
  step: SCRUBBER_STEP_MM,
  nudge: { fine: FINE_STEP_MM, coarse: COARSE_STEP_MM },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase: formatPosition,
  describePhase: describePosition,
  rate: pathMillimetresPerSecond,
  phases: PATH_PHASES,
  speed: {
    min: SPEED_RANGE.min,
    max: SPEED_RANGE.max,
    step: SPEED_RANGE.step,
    labelKey: 'timeline.speed',
    format: formatSpeed,
    describe: describeSpeed,
  },
};
