import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { createPhases } from '@core/ui/phases';
import { longDate, monthName, shortDate } from './dates';
import { PHASE_IDS } from './ids';
import type { OceanChoices, PhaseId } from './ids';
import { CYCLE_MONTHS, PHASES, SPEED_RANGE, calendarAt, phaseAt, rate } from './model/calendar';
import type { PhaseSpan } from './model/calendar';
import { runOf } from './model/ocean';
import { THEME, phaseTone } from './theme';

export const DEFAULT_CHOICES: OceanChoices = { year: 'el-nino', waves: 'series', wind: null };

const SCRUBBER_STEP = 0.05;
const FINE_STEP = 0.25;
const COARSE_STEP = 1;

function otherYear(phase: number): string {
  const { year } = calendarAt(phase);
  return t('timeline.otherYear', { month: monthName(phase), year: formatNumber(year + 1) });
}

function formatMonth(
  phase: number,
  choices: OceanChoices,
  eventDate: (phase: number) => string,
): string {
  switch (runOf(choices)) {
    case 'event':
      return eventDate(phase);
    case 'wind':
      return t('timeline.settled');
    default:
      return otherYear(phase);
  }
}

export function formatPhase(phase: number, choices: OceanChoices): string {
  return formatMonth(phase, choices, shortDate);
}

export function formatLongPhase(phase: number, choices: OceanChoices): string {
  return formatMonth(phase, choices, longDate);
}

export function describePhase(phase: number, choices: OceanChoices): string {
  if (runOf(choices) !== 'event') return formatPhase(phase, choices);
  return t('timeline.during', {
    date: longDate(phase),
    phase: t(`timeline.detail.${phaseAt(phase)}`),
  });
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

function describeSpeed(speed: number): string {
  if (speed === SPEED_RANGE.default) return t('timeline.speedNormal');
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

const SPANS = Object.fromEntries(PHASES.map((span) => [span.id, span])) as Record<
  PhaseId,
  PhaseSpan
>;

const EVENT_PHASES: readonly Phase[] = createPhases(PHASE_IDS, SPANS, THEME.phase);

const OUTSIDE_THE_EVENT: readonly Phase[] = [
  {
    id: '',
    start: 0,
    end: CYCLE_MONTHS,
    labelKey: '',
    jumpLabelKey: '',
    tone: phaseTone('tilted'),
  },
];

function followsTheEvent({ year, waves }: OceanChoices): boolean {
  return year === 'el-nino' && waves === 'series';
}

export function createElNinoTimeline(getChoices: () => OceanChoices): Timeline {
  return {
    cycle: CYCLE_MONTHS,
    loop: false,
    step: SCRUBBER_STEP,
    nudge: { fine: FINE_STEP, coarse: COARSE_STEP },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: (phase) => formatPhase(phase, getChoices()),
    describePhase: (phase) => describePhase(phase, getChoices()),
    formatInputs: () => [runOf(getChoices())],
    rate,
    get phases() {
      return followsTheEvent(getChoices()) ? EVENT_PHASES : OUTSIDE_THE_EVENT;
    },
    speed: {
      min: SPEED_RANGE.min,
      max: SPEED_RANGE.max,
      step: SPEED_RANGE.step,
      labelKey: 'timeline.speed',
      format: formatSpeed,
      describe: describeSpeed,
    },
  };
}

export const BASE_TIMELINE: Timeline = createElNinoTimeline(() => DEFAULT_CHOICES);
