import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import {
  CYCLE_SECONDS,
  PHASE_RANGES,
  SPEED_RANGE,
  clockAt,
  clockParts,
  phaseAt,
  rate,
} from './model';
import { PHASE_TONES } from './theme';

const SCRUBBER_STEP_S = 0.1;
const FINE_STEP_S = 0.5;
const COARSE_STEP_S = 5;

export function formatClock(seconds: number): string {
  const { hours, minutes, seconds: rest } = clockParts(seconds);
  if (hours === 0) {
    return t('timeline.clockMinutes', {
      minutes: formatNumber(minutes),
      seconds: formatNumber(rest),
    });
  }
  return t('timeline.clockHours', {
    hours: formatNumber(hours),
    minutes: formatNumber(minutes),
    seconds: formatNumber(rest),
  });
}

export function formatPhase(phase: number): string {
  return t('timeline.value', { clock: formatClock(clockAt(phase)) });
}

export function describePhase(phase: number): string {
  return t('timeline.during', {
    clock: formatClock(clockAt(phase)),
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

export const STARSHIP_CATCH_TIMELINE: Timeline = {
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
