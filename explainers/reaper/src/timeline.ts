import type { Timeline } from '@core/explainer';
import { createPhases } from '@core/ui/phases';
import { PHASE_IDS } from './ids';
import { MISSION_UNITS, PHASE_RANGES, SPEED_RANGE, rate } from './model';
import { describePhase, describeSpeed, formatPhase, formatSpeed } from './ui/format';
import { PHASE_TONES } from './ui/palette';

const SCRUBBER_STEP_UNITS = 0.1;
const FINE_STEP_UNITS = 0.5;
const COARSE_STEP_UNITS = 2;

const MISSION_PHASES = createPhases(PHASE_IDS, PHASE_RANGES, PHASE_TONES);

export const REAPER_TIMELINE: Timeline = {
  cycle: MISSION_UNITS,
  loop: false,
  step: SCRUBBER_STEP_UNITS,
  nudge: { fine: FINE_STEP_UNITS, coarse: COARSE_STEP_UNITS },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase,
  describePhase,
  rate,
  phases: MISSION_PHASES,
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
