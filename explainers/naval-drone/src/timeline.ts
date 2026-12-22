import type { Timeline } from '@core/explainer';
import { createPhases } from '@core/ui/phases';
import { PHASE_IDS } from './ids';
import { PHASE_RANGES, RUN_SECONDS, SPEED_RANGE, rate } from './model';
import { describePhase, describeSpeed, formatPhase, formatSpeed } from './ui/format';
import { PHASE_TONES } from './ui/palette';

const SCRUBBER_STEP_SECONDS = 0.1;
const FINE_STEP_SECONDS = 0.5;
const COARSE_STEP_SECONDS = 5;

const RUN_PHASES = createPhases(PHASE_IDS, PHASE_RANGES, PHASE_TONES);

export const NAVAL_DRONE_TIMELINE: Timeline = {
  cycle: RUN_SECONDS,
  loop: false,
  step: SCRUBBER_STEP_SECONDS,
  nudge: { fine: FINE_STEP_SECONDS, coarse: COARSE_STEP_SECONDS },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase,
  describePhase,
  rate,
  phases: RUN_PHASES,
  speed: {
    min: SPEED_RANGE.min,
    max: SPEED_RANGE.max,
    step: SPEED_RANGE.step,
    labelKey: 'timeline.speed',
    format: formatSpeed,
    describe: describeSpeed,
  },
};

export { SPEED_RANGE };
