import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { createPhases } from '@core/ui/phases';
import { dayText, timeText } from './dates';
import { PHASE_IDS } from './ids';
import type { PhaseId, VolcanoInputs } from './ids';
import {
  CYCLE,
  OPENING,
  PHASE_SPANS,
  SCRUBBER,
  SPEED_RANGE,
  minutesAt,
  phaseAt,
  rate,
} from './model';
import { followsClock, recordOf } from './state/derived';
import { THEME } from './theme';

export type Picture = Pick<VolcanoInputs, 'preset' | 'launchMs' | 'volcano' | 'wind'>;

const RANGES = Object.fromEntries(
  PHASE_IDS.map((id) => [id, { start: PHASE_SPANS[id][0], end: PHASE_SPANS[id][1] }]),
) as Readonly<Record<PhaseId, Pick<Phase, 'start' | 'end'>>>;

const PHASES = createPhases(PHASE_IDS, RANGES, THEME.phase);

function launchKey(launchMs: number): string {
  const record = recordOf(launchMs);
  return record === null ? 'timeline.trial' : `timeline.record.${record}`;
}

export function otherPictureKey({ preset, launchMs, volcano, wind }: Picture): string | null {
  if (volcano !== 'kilauea') return `controls.volcanoOptions.${volcano}`;
  if (launchMs !== null) return launchKey(launchMs);
  return preset === 'fallout' && wind !== 'trade' ? 'timeline.otherWind' : null;
}

export function dateTimeText(minutes: number): string {
  return t('units.dateTime', { date: dayText(minutes), time: timeText(minutes) });
}

function clockText(unit: number): string {
  const minutes = minutesAt(unit);
  return phaseAt(unit) === 'refill' ? dayText(minutes) : dateTimeText(minutes);
}

export function formatPhase(unit: number, picture: Picture = OPENING): string {
  const other = otherPictureKey(picture);
  return other === null ? clockText(unit) : t(other);
}

export function describePhase(unit: number, picture: Picture = OPENING): string {
  const time = formatPhase(unit, picture);
  if (!followsClock(picture)) return time;
  return t('timeline.describe', { time, detail: t(`timeline.detail.${phaseAt(unit)}`) });
}

export function formatPlaybackSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

export function describePlaybackSpeed(speed: number): string {
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

export function createVolcanoTimeline(getPicture: () => Picture): Timeline {
  return {
    cycle: CYCLE,
    step: SCRUBBER.step,
    nudge: { fine: SCRUBBER.fine, coarse: SCRUBBER.coarse },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: (unit) => formatPhase(unit, getPicture()),
    describePhase: (unit) => describePhase(unit, getPicture()),
    formatInputs: () => [otherPictureKey(getPicture())],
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

export const BASE_TIMELINE: Timeline = createVolcanoTimeline(() => OPENING);
