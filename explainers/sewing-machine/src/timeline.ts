import type { Timeline } from '@core/explainer';
import { t } from '@core/i18n';
import { createPhases } from '@core/ui/phases';
import { PHASE_IDS, PHASE_RANGES, STITCH_CYCLE, degreesPerSecond, phaseAt } from './model';
import { describeSpm, formatDegrees, formatSpm, phaseLabel } from './ui/format';
import { PHASE_TONES } from './ui/palette';

export const SPM_RANGE = { min: 5, max: 120, default: 20, step: 5 } as const;

const SCRUBBER_STEP_DEGREES = 1;
const FINE_STEP_DEGREES = 2;
const COARSE_STEP_DEGREES = 15;

const STITCH_PHASES = createPhases(PHASE_IDS, PHASE_RANGES, PHASE_TONES);

function describeAngle(angle: number): string {
  return t('timeline.value', { angle: formatDegrees(angle), phase: phaseLabel(phaseAt(angle)) });
}

export const SEWING_TIMELINE: Timeline = {
  cycle: STITCH_CYCLE,
  step: SCRUBBER_STEP_DEGREES,
  nudge: { fine: FINE_STEP_DEGREES, coarse: COARSE_STEP_DEGREES },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase: formatDegrees,
  describePhase: describeAngle,
  rate: degreesPerSecond,
  phases: STITCH_PHASES,
  speed: {
    min: SPM_RANGE.min,
    max: SPM_RANGE.max,
    step: SPM_RANGE.step,
    labelKey: 'timeline.speed',
    format: formatSpm,
    describe: describeSpm,
  },
};
