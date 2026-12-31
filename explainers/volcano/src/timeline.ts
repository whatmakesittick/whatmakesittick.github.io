import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { createPhases } from '@core/ui/phases';
import { dayText, timeText } from './dates';
import { PHASE_IDS } from './ids';
import type { PhaseId, VolcanoInputs } from './ids';
import { CYCLE, PHASE_SPANS, SCRUBBER, SPEED_RANGE, minutesAt, phaseAt, rate } from './model';
import { THEME } from './theme';

export type Trial = Pick<VolcanoInputs, 'launchMs' | 'volcano'>;

const NO_TRIAL: Trial = { launchMs: null, volcano: 'kilauea' };

const RANGES = Object.fromEntries(
  PHASE_IDS.map((id) => [id, { start: PHASE_SPANS[id][0], end: PHASE_SPANS[id][1] }]),
) as Readonly<Record<PhaseId, Pick<Phase, 'start' | 'end'>>>;

const PHASES = createPhases(PHASE_IDS, RANGES, THEME.phase);

function trialText({ launchMs, volcano }: Trial): string | null {
  if (volcano !== 'kilauea') return t('timeline.imagined');
  return launchMs === null ? null : t('timeline.trial');
}

export function dateTimeText(minutes: number): string {
  return t('units.dateTime', { date: dayText(minutes), time: timeText(minutes) });
}

function clockText(unit: number): string {
  const minutes = minutesAt(unit);
  return phaseAt(unit) === 'refill' ? dayText(minutes) : dateTimeText(minutes);
}

export function formatPhase(unit: number, trial: Trial = NO_TRIAL): string {
  return trialText(trial) ?? clockText(unit);
}

export function describePhase(unit: number, trial: Trial = NO_TRIAL): string {
  const imagined = trialText(trial);
  if (imagined !== null) return imagined;
  return t('timeline.describe', {
    time: clockText(unit),
    detail: t(`timeline.detail.${phaseAt(unit)}`),
  });
}

export function formatPlaybackSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

export function describePlaybackSpeed(speed: number): string {
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

export function createVolcanoTimeline(getTrial: () => Trial): Timeline {
  return {
    cycle: CYCLE,
    step: SCRUBBER.step,
    nudge: { fine: SCRUBBER.fine, coarse: SCRUBBER.coarse },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: (unit) => formatPhase(unit, getTrial()),
    describePhase: (unit) => describePhase(unit, getTrial()),
    formatInputs: () => {
      const { launchMs, volcano } = getTrial();
      return [launchMs !== null, volcano !== 'kilauea'];
    },
    rate,
    phases: PHASES,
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

export const BASE_TIMELINE: Timeline = createVolcanoTimeline(() => NO_TRIAL);
