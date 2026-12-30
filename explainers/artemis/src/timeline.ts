import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { createPhases } from '@core/ui/phases';
import { RUN_KINDS } from './ids';
import type { PhaseId, Run, RunKind } from './ids';
import {
  CYCLE,
  FLIGHT,
  REAL_PASS,
  SPEED_RANGE,
  phaseAt,
  phasesOf,
  rateAt,
  secondsAt,
} from './model';
import type { PhaseSpan } from './model';
import { THEME } from './theme';
import { clockText } from './ui/format';

const SCRUBBER_STEP = 0.1;
const FINE_STEP = 1;
const COARSE_STEP = 5;
const EARTH_SINKS = { from: 70, to: 71.5, pace: 0.5 } as const;

type Spans = Record<PhaseId, PhaseSpan>;

function phasesOfKind(kind: RunKind): readonly Phase[] {
  const spans = phasesOf({ kind, pass: REAL_PASS });
  const byId = Object.fromEntries(spans.map((span) => [span.id, span])) as Spans;
  return createPhases(
    spans.map(({ id }) => id),
    byId,
    THEME.phase,
  );
}

const PHASES_OF_RUN = Object.fromEntries(
  RUN_KINDS.map((kind) => [kind, phasesOfKind(kind)]),
) as Readonly<Record<RunKind, readonly Phase[]>>;

export function formatPhase(unit: number, run: Run): string {
  return clockText(secondsAt(unit, run));
}

export function describePhase(unit: number, run: Run): string {
  return t('timeline.describe', {
    time: formatPhase(unit, run),
    detail: t(`timeline.detail.${phaseAt(unit, run)}`),
  });
}

function paceAt(unit: number, { kind }: Run): number {
  const { from, to, pace } = EARTH_SINKS;
  return kind === 'flight' && unit >= from && unit < to ? pace : 1;
}

export function formatPlaybackSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

export function describePlaybackSpeed(speed: number): string {
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

export function createArtemisTimeline(getRun: () => Run): Timeline {
  return {
    cycle: CYCLE,
    loop: false,
    step: SCRUBBER_STEP,
    nudge: { fine: FINE_STEP, coarse: COARSE_STEP },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: (unit) => formatPhase(unit, getRun()),
    describePhase: (unit) => describePhase(unit, getRun()),
    formatInputs: () => {
      const { kind, pass } = getRun();
      return [kind, pass];
    },
    rate: (speed, unit = 0) => rateAt(speed, unit, getRun()) * paceAt(unit, getRun()),
    get phases() {
      return PHASES_OF_RUN[getRun().kind];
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

export const BASE_TIMELINE: Timeline = createArtemisTimeline(() => FLIGHT);
