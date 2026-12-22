import type { Phase, Timeline } from '@core/explainer';
import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { EndingId } from './ids';
import { CYCLE_UNITS, PHASES, phaseAt, shotClock } from './model/phases';
import { SPEED_RANGE, rate } from './model/playback';
import { phaseTone } from './theme';
import { clockDigits } from './ui/format';

const SCRUBBER_STEP = 0.05;
const FINE_STEP = 0.25;
const COARSE_STEP = 1;

export const DEFAULT_ENDING: EndingId = 'clean';

function formatClock(phase: number, ending: EndingId): string {
  const clock = shotClock(phase, ending);
  const key = clock < 0 ? 'timeline.before' : 'timeline.clock';
  return t(key, { seconds: formatFixed(Math.abs(clock), clockDigits(phase, ending)) });
}

function detailKey(phase: number, ending: EndingId): string {
  const id = phaseAt(phase);
  return `timeline.detail.${id === 'end' && ending === 'disruption' ? ending : id}`;
}

export function formatPhase(phase: number, ending: EndingId): string {
  return t('timeline.value', { clock: formatClock(phase, ending) });
}

export function describePhase(phase: number, ending: EndingId): string {
  return t('timeline.during', {
    clock: formatClock(phase, ending),
    phase: t(detailKey(phase, ending)),
  });
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

function describeSpeed(speed: number): string {
  if (speed === SPEED_RANGE.default) return t('timeline.speedNormal');
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

const TIMELINE_PHASES: readonly Phase[] = PHASES.map(({ id, start, end }) => ({
  id,
  start,
  end,
  labelKey: `timeline.phase.${id}`,
  jumpLabelKey: `timeline.jump.${id}`,
  tone: phaseTone(id),
}));

export function createFusionTimeline(getEnding: () => EndingId): Timeline {
  return {
    cycle: CYCLE_UNITS,
    loop: false,
    step: SCRUBBER_STEP,
    nudge: { fine: FINE_STEP, coarse: COARSE_STEP },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: (phase) => formatPhase(phase, getEnding()),
    describePhase: (phase) => describePhase(phase, getEnding()),
    formatInputs: () => [getEnding()],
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
}

export const BASE_TIMELINE: Timeline = createFusionTimeline(() => DEFAULT_ENDING);
