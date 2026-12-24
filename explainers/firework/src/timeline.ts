import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { PackingId } from './ids';
import { FUSE } from './model/flight';
import { CYCLE_UNITS, PHASES, clockAt, phaseAt, timingOf } from './model/phases';
import { SPEED_RANGE, rate } from './model/playback';
import { phaseTone } from './theme';
import { clockSeconds } from './ui/format';

export interface ClockChoices {
  fuse: number;
  packing: PackingId;
  finale: number | null;
}

export const DEFAULT_CLOCK: ClockChoices = { fuse: FUSE.default, packing: 'ball', finale: null };

const SCRUBBER_STEP = 0.05;
const FINE_STEP = 0.25;
const COARSE_STEP = 1;

function formatClock(phase: number, choices: ClockChoices): string {
  const clock = clockAt(phase, timingOf(choices));
  if (clock === null) return t('timeline.before');
  return t('timeline.clock', { seconds: clockSeconds(phase, clock) });
}

export function formatPhase(phase: number, choices: ClockChoices): string {
  if (choices.finale !== null) return t('timeline.finale');
  return t('timeline.value', { clock: formatClock(phase, choices) });
}

export function describePhase(phase: number, choices: ClockChoices): string {
  if (choices.finale !== null) return t('timeline.finale');
  return t('timeline.during', {
    clock: formatClock(phase, choices),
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

const TIMELINE_PHASES: readonly Phase[] = PHASES.map(({ id, start, end }) => ({
  id,
  start,
  end,
  labelKey: `timeline.phase.${id}`,
  jumpLabelKey: `timeline.jump.${id}`,
  tone: phaseTone(id),
}));

const WHILE_FINALE: readonly Phase[] = [
  { id: '', start: 0, end: CYCLE_UNITS, labelKey: '', jumpLabelKey: '', tone: phaseTone('burst') },
];

export function createFireworkTimeline(getChoices: () => ClockChoices): Timeline {
  return {
    cycle: CYCLE_UNITS,
    loop: false,
    step: SCRUBBER_STEP,
    nudge: { fine: FINE_STEP, coarse: COARSE_STEP },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: (phase) => formatPhase(phase, getChoices()),
    describePhase: (phase) => describePhase(phase, getChoices()),
    formatInputs: () => {
      const { fuse, packing, finale } = getChoices();
      return [fuse, packing, finale !== null];
    },
    rate,
    get phases() {
      return getChoices().finale === null ? TIMELINE_PHASES : WHILE_FINALE;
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

export const BASE_TIMELINE: Timeline = createFireworkTimeline(() => DEFAULT_CLOCK);
