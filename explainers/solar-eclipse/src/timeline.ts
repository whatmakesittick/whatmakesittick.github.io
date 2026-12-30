import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { createPhases } from '@core/ui/phases';
import type { PhaseId, Run } from './ids';
import { CYCLE, SPEED_RANGE, WORLD_RUN, phaseAt, phasesOf } from './model';
import type { PhaseSpan } from './model';
import { THEME } from './theme';
import { clockText } from './ui/clockText';

const SCRUBBER_STEP = 0.1;
const FINE_STEP = 1;
const COARSE_STEP = 5;

type Spans = Record<PhaseId, PhaseSpan>;

const phasesOfSpans = new Map<readonly PhaseSpan[], readonly Phase[]>();

function phasesFor(run: Run): readonly Phase[] {
  const spans = phasesOf(run);
  const known = phasesOfSpans.get(spans);
  if (known) return known;
  const byId = Object.fromEntries(spans.map((span) => [span.id, span])) as Spans;
  const fresh = createPhases(
    spans.map(({ id }) => id),
    byId,
    THEME.phase,
  );
  phasesOfSpans.set(spans, fresh);
  return fresh;
}

export function describePhase(unit: number, run: Run): string {
  return t('timeline.describe', {
    time: clockText(run, unit),
    detail: t(`timeline.detail.${phaseAt(unit, run)}`),
  });
}

export function formatPlaybackSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

export function describePlaybackSpeed(speed: number): string {
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

export function createEclipseTimeline(getRun: () => Run): Timeline {
  return {
    cycle: CYCLE,
    loop: false,
    step: SCRUBBER_STEP,
    nudge: { fine: FINE_STEP, coarse: COARSE_STEP },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: (unit) => clockText(getRun(), unit),
    describePhase: (unit) => describePhase(unit, getRun()),
    formatInputs: () => {
      const { kind, event, place, moonKm } = getRun();
      return [kind, event, place, moonKm];
    },
    rate: (speed) => speed,
    get phases() {
      return phasesFor(getRun());
    },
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

export const BASE_TIMELINE: Timeline = createEclipseTimeline(() => WORLD_RUN);
