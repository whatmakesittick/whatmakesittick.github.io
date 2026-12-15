import type { Phase, Timeline } from '@core/explainer';
import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import { CYCLE_SECONDS, PHASE_RANGES, SPEED_RANGE, phaseAt, rate } from './model';
import { PHASE_TONES } from './theme';

const SCRUBBER_STEP_S = 0.1;
const FINE_STEP_S = 0.5;
const COARSE_STEP_S = 5;
const SECONDS_DIGITS = 1;

function seconds(phase: number): string {
  return formatFixed(phase, SECONDS_DIGITS);
}

export function formatPhase(phase: number): string {
  return t('timeline.value', { seconds: seconds(phase) });
}

export function describePhase(phase: number): string {
  return t('timeline.during', {
    seconds: seconds(phase),
    phase: t(`timeline.detail.${phaseAt(phase)}`),
  });
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

export function describeSpeed(speed: number): string {
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

const PHASES: readonly Phase[] = PHASE_IDS.map((id) => ({
  id,
  start: PHASE_RANGES[id].start,
  end: PHASE_RANGES[id].end,
  labelKey: `timeline.phase.${id}`,
  jumpLabelKey: `timeline.jump.${id}`,
  tone: PHASE_TONES[id],
}));

export const HOVERBOARD_TIMELINE: Timeline = {
  cycle: CYCLE_SECONDS,
  loop: false,
  step: SCRUBBER_STEP_S,
  nudge: { fine: FINE_STEP_S, coarse: COARSE_STEP_S },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase,
  describePhase,
  rate,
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
