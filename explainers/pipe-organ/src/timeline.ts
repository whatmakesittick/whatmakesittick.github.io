import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import { CYCLE_UNITS, PHASE_RANGES, phaseAt } from './model/note';
import { PHASE_TONES } from './theme';

const SCRUBBER_STEP_UNITS = 1;
const FINE_STEP_UNITS = 5;
const COARSE_STEP_UNITS = 50;
export const SPEED_RANGE = { min: 1, max: 5, step: 1 } as const;
export const LOOP_SECONDS: readonly number[] = [32, 20, 12, 8, 5];

export function loopSeconds(speed: number): number {
  return LOOP_SECONDS[speed - SPEED_RANGE.min];
}

function stepValues(units: number) {
  return {
    step: formatNumber(PHASE_IDS.indexOf(phaseAt(units)) + 1),
    total: formatNumber(PHASE_IDS.length),
  };
}

export function formatPhase(units: number): string {
  return t('timeline.value', stepValues(units));
}

export function describePhase(units: number): string {
  return t('timeline.during', {
    ...stepValues(units),
    detail: t(`timeline.detail.${phaseAt(units)}`),
  });
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { seconds: formatNumber(loopSeconds(speed)) });
}

export function describeSpeed(speed: number): string {
  return t('timeline.speedDescribe', { seconds: formatNumber(loopSeconds(speed)) });
}

const PHASES: readonly Phase[] = PHASE_IDS.map((id) => ({
  id,
  start: PHASE_RANGES[id].start,
  end: PHASE_RANGES[id].end,
  labelKey: `timeline.phase.${id}`,
  jumpLabelKey: `timeline.jump.${id}`,
  tone: PHASE_TONES[id],
}));

export const PIPE_ORGAN_TIMELINE: Timeline = {
  cycle: CYCLE_UNITS,
  loop: true,
  step: SCRUBBER_STEP_UNITS,
  nudge: { fine: FINE_STEP_UNITS, coarse: COARSE_STEP_UNITS },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase,
  describePhase,
  rate: (speed) => CYCLE_UNITS / loopSeconds(speed),
  phases: PHASES,
  speed: {
    min: SPEED_RANGE.min,
    max: SPEED_RANGE.max,
    step: SPEED_RANGE.step,
    labelKey: 'timeline.speed',
    format: formatSpeed,
    describe: describeSpeed,
  },
};
