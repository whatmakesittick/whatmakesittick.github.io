import type { Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { createPhases } from '@core/ui/phases';
import { PHASE_IDS } from './ids';
import type { PhaseId } from './ids';
import { repairClock } from './model/clock';
import { ORBIT_UNITS } from './model/orbit';
import { CYCLE_UNITS, PHASES, phaseAt } from './model/phases';
import type { PhaseSpan } from './model/phases';
import { SPEED_RANGE, rate } from './model/playback';
import { THEME } from './theme';
import { formatClock } from './ui/format';

const SCRUBBER_STEP = 0.05;
const FINE_STEP = 0.25;
const COARSE_STEP = 1;

const PHASE_SPANS = Object.fromEntries(PHASES.map((span) => [span.id, span])) as Record<
  PhaseId,
  PhaseSpan
>;

function clockText(phase: number): string {
  const clock = repairClock(phase);
  return clock.kind === 'before' ? t('timeline.before') : formatClock(clock);
}

export function formatPhase(phase: number): string {
  return t('timeline.value', { clock: clockText(phase) });
}

export function describePhase(phase: number): string {
  return t('timeline.during', {
    clock: clockText(phase),
    phase: t(`timeline.detail.${phaseAt(phase)}`),
  });
}

function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

function describeSpeed(speed: number): string {
  if (speed === SPEED_RANGE.default) return t('timeline.speedNormal');
  return t('timeline.speedDescribe', { seconds: formatNumber(Math.round(ORBIT_UNITS / speed)) });
}

export const STATION_TIMELINE: Timeline = {
  cycle: CYCLE_UNITS,
  loop: false,
  step: SCRUBBER_STEP,
  nudge: { fine: FINE_STEP, coarse: COARSE_STEP },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase,
  describePhase,
  rate,
  phases: createPhases(PHASE_IDS, PHASE_SPANS, THEME.phase),
  speed: {
    min: SPEED_RANGE.min,
    max: SPEED_RANGE.max,
    step: SPEED_RANGE.step,
    labelKey: 'timeline.speed',
    format: formatSpeed,
    describe: describeSpeed,
  },
};
