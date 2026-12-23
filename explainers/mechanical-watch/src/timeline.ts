import type { Timeline } from '@core/explainer';
import { createPhases } from '@core/ui/phases';
import { PHASE_IDS } from './ids';
import {
  CYCLE_DEG,
  DEFAULT_AMPLITUDE_DEG,
  REAL_TIME_SPEED,
  phaseDegreesPerSecond,
  phaseRanges,
} from './model';
import { describePhase, describeSpeed, formatPhase, formatSpeed } from './ui/format';
import { PHASE_TONES } from './ui/palette';

export const SPEED_RANGE = { min: 0, max: REAL_TIME_SPEED, step: 1, default: 3 } as const;

const SCRUBBER_STEP_DEG = 0.5;
const FINE_STEP_DEG = 1;
const COARSE_STEP_DEG = 30;
const PHASE_RANGES = phaseRanges(DEFAULT_AMPLITUDE_DEG);

const SWING_PHASES = createPhases(PHASE_IDS, PHASE_RANGES, PHASE_TONES);

export const WATCH_TIMELINE: Timeline = {
  cycle: CYCLE_DEG,
  loop: true,
  step: SCRUBBER_STEP_DEG,
  nudge: { fine: FINE_STEP_DEG, coarse: COARSE_STEP_DEG },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase,
  describePhase,
  rate: phaseDegreesPerSecond,
  phases: SWING_PHASES,
  speed: {
    min: SPEED_RANGE.min,
    max: SPEED_RANGE.max,
    step: SPEED_RANGE.step,
    labelKey: 'timeline.speed',
    format: formatSpeed,
    describe: describeSpeed,
  },
};
