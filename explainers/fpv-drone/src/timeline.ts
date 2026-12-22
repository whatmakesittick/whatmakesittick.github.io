import type { Timeline } from '@core/explainer';
import { createPhases } from '@core/ui/phases';
import { PHASE_IDS } from './ids';
import { PHASE_RANGES, SORTIE_SECONDS, SPEED_RANGE, rate } from './model';
import { describePhase, describeSpeed, formatPhase, formatSpeed } from './ui/format';
import { PHASE_TONES } from './ui/palette';

const SCRUBBER_STEP_S = 0.1;
const FINE_STEP_S = 0.5;
const COARSE_STEP_S = 5;

const SORTIE_PHASES = createPhases(PHASE_IDS, PHASE_RANGES, PHASE_TONES);

export const FPV_TIMELINE: Timeline = {
  cycle: SORTIE_SECONDS,
  loop: false,
  step: SCRUBBER_STEP_S,
  nudge: { fine: FINE_STEP_S, coarse: COARSE_STEP_S },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase,
  describePhase,
  rate,
  phases: SORTIE_PHASES,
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
