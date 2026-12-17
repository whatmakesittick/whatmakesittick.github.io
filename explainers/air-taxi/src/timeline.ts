import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import {
  CYCLE_SECONDS,
  PHASES,
  SPEED_RANGE,
  clockAt,
  clockParts,
  phaseAt,
  rate,
  timeLapseAt,
} from './model';
import { phaseTone } from './theme';

const SCRUBBER_STEP_S = 0.1;
const FINE_STEP_S = 0.5;
const COARSE_STEP_S = 5;
const TIME_LAPSE_SHOWN_ABOVE = 1.5;
const SECONDS_DIGITS = 2;

function formatClock(phase: number): string {
  const clock = clockAt(phase);
  if (clock < 0) return t('timeline.onPad');
  const { minutes, seconds } = clockParts(clock);
  return t('timeline.clock', {
    minutes: String(minutes),
    seconds: String(seconds).padStart(SECONDS_DIGITS, '0'),
  });
}

export function formatPhase(phase: number): string {
  return t('timeline.value', { clock: formatClock(phase) });
}

export function describePhase(phase: number): string {
  const during = t('timeline.during', {
    clock: formatClock(phase),
    phase: t(`timeline.detail.${phaseAt(phase)}`),
  });
  const factor = timeLapseAt(phase);
  if (factor <= TIME_LAPSE_SHOWN_ABOVE) return during;
  return t('timeline.during', {
    clock: during,
    phase: t('timeline.timeLapse', { factor: formatNumber(Math.round(factor)) }),
  });
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

function describeSpeed(speed: number): string {
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

const TIMELINE_PHASES: readonly Phase[] = PHASE_IDS.map((id) => {
  const span = PHASES.find((phase) => phase.id === id) ?? PHASES[0];
  return {
    id,
    start: span.start,
    end: span.end,
    labelKey: `timeline.phase.${id}`,
    jumpLabelKey: `timeline.jump.${id}`,
    tone: phaseTone(id),
  };
});

export const AIR_TAXI_TIMELINE: Timeline = {
  cycle: CYCLE_SECONDS,
  loop: false,
  step: SCRUBBER_STEP_S,
  nudge: { fine: FINE_STEP_S, coarse: COARSE_STEP_S },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase,
  describePhase,
  rate,
  phases: TIMELINE_PHASES,
  speed: {
    min: SPEED_RANGE.min,
    max: SPEED_RANGE.max,
    step: SPEED_RANGE.step,
    labelKey: 'timeline.speed',
    format: formatSpeed,
    describe: describeSpeed,
  },
};
