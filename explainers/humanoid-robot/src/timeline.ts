import type { Phase, Timeline } from '@core/explainer';
import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { MOMENT_IDS, PHASE_IDS } from './ids';
import type { MomentId } from './ids';
import { CYCLE_SECONDS, MOMENTS, PHASES, phaseAt } from './model/phases';
import { SPEED_RANGE, rate } from './model/playback';
import { phaseTone } from './theme';
import { CLOCK_DIGITS } from './ui/format';

const SCRUBBER_STEP_S = 0.1;
const FINE_STEP_S = 0.5;
const COARSE_STEP_S = 2;
const MOMENT_TOLERANCE_S = 0.05;

function formatClock(phase: number): string {
  return t('timeline.clock', { seconds: formatFixed(phase, CLOCK_DIGITS) });
}

export function formatPhase(phase: number): string {
  return t('timeline.value', { clock: formatClock(phase) });
}

export function describePhase(phase: number): string {
  return t('timeline.during', {
    clock: formatClock(phase),
    phase: t(`timeline.detail.${phaseAt(phase)}`),
  });
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

function describeSpeed(speed: number): string {
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

export function momentAt(phase: number): MomentId | undefined {
  return MOMENT_IDS.find((moment) => Math.abs(MOMENTS[moment] - phase) <= MOMENT_TOLERANCE_S);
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

export const HUMANOID_ROBOT_TIMELINE: Timeline = {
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
