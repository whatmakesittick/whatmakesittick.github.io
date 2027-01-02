import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { createPhases } from '@core/ui/phases';
import { timeText } from './clockText';
import { PHASE_IDS } from './ids';
import type { PhaseId, TornadoInputs } from './ids';
import { OPENING, shownOf } from './model/assemblyState';
import { CYCLE, PHASE_SPANS, SCRUBBER, SPEED_RANGE, minutesAt, phaseAt, rate } from './model/clock';
import { THEME } from './theme';

const RANGES = Object.fromEntries(
  PHASE_IDS.map((id) => [id, { start: PHASE_SPANS[id][0], end: PHASE_SPANS[id][1] }]),
) as Readonly<Record<PhaseId, Pick<Phase, 'start' | 'end'>>>;

const BETWEEN = ' · ';
const PHASES = createPhases(PHASE_IDS, RANGES, THEME.phase);

export function formatPhase(unit: number, picture: TornadoInputs = OPENING): string {
  const shown = shownOf(picture);
  const time = timeText(minutesAt(unit));
  if (shown === 'clock') return time;
  const name = t(`shown.${shown}`);
  return shown === 'ring' ? `${time}${BETWEEN}${name}` : name;
}

export function describePhase(unit: number, picture: TornadoInputs = OPENING): string {
  const time = formatPhase(unit, picture);
  if (shownOf(picture) !== 'clock') return time;
  return t('timeline.describe', { time, detail: t(`timeline.detail.${phaseAt(unit)}`) });
}

export function formatPlaybackSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

export function describePlaybackSpeed(speed: number): string {
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

export function createTornadoTimeline(getPicture: () => TornadoInputs): Timeline {
  return {
    cycle: CYCLE,
    loop: false,
    step: SCRUBBER.step,
    nudge: { fine: SCRUBBER.fine, coarse: SCRUBBER.coarse },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: (unit) => formatPhase(unit, getPicture()),
    describePhase: (unit) => describePhase(unit, getPicture()),
    formatInputs: () => [shownOf(getPicture())],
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

export const BASE_TIMELINE: Timeline = createTornadoTimeline(() => OPENING);
