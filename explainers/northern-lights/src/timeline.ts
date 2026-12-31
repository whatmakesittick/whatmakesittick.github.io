import type { Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { createPhases } from '@core/ui/phases';
import { PHASE_IDS } from './ids';
import type { ImfId, PhaseId } from './ids';
import { CYCLE, OPENING, PHASES, SPEED_RANGE, phaseAt } from './model';
import type { PhaseSpan } from './model';
import { THEME } from './theme';
import { clockText, steadyClockText } from './ui/clockText';

const SCRUBBER_STEP = 0.1;
const FINE_STEP = 1;
const COARSE_STEP = 5;

const SPANS = Object.fromEntries(PHASES.map((span) => [span.id, span])) as Record<
  PhaseId,
  PhaseSpan
>;

export function describePhase(unit: number, imf: ImfId): string {
  const detail = imf === 'north' ? 'calm' : phaseAt(unit);
  return t('timeline.describe', {
    time: clockText(unit),
    detail: t(`timeline.detail.${detail}`),
  });
}

export function formatPlaybackSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

export function describePlaybackSpeed(speed: number): string {
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

export function createAuroraTimeline(getImf: () => ImfId): Timeline {
  return {
    cycle: CYCLE,
    loop: false,
    step: SCRUBBER_STEP,
    nudge: { fine: FINE_STEP, coarse: COARSE_STEP },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: steadyClockText,
    describePhase: (unit) => describePhase(unit, getImf()),
    formatInputs: () => [getImf()],
    rate: (speed) => speed,
    phases: createPhases(PHASE_IDS, SPANS, THEME.phase),
    speed: {
      min: SPEED_RANGE.min,
      max: SPEED_RANGE.max,
      step: SPEED_RANGE.step,
      labelKey: 'timeline.speed',
      format: formatPlaybackSpeed,
      describe: describePlaybackSpeed,
    },
  };
}

export const BASE_TIMELINE: Timeline = createAuroraTimeline(() => OPENING.imf);
