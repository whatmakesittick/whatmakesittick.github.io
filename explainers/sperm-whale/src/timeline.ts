import type { Phase, Timeline } from '@core/explainer';
import { formatFixed } from '@core/format';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import type { PhaseId } from './ids';
import {
  CYCLE_UNITS,
  SPEED_RANGE,
  displayCycleSeconds,
  speedFactor,
  unitsPerSecond,
} from './model/playback';
import { PHASE_RANGES, phaseAt, realSeconds } from './model/timeMap';
import { PHASE_TONES } from './theme';
import { formatClock, formatFactor } from './ui/format';

export const SCRUBBER_STEP_UNITS = 2;
const FINE_STEP_UNITS = 5;
const COARSE_STEP_UNITS = 50;
const SECONDS_PER_MINUTE = 60;
const MINUTE_DIGITS = 1;

export function phaseKey(id: PhaseId): string {
  return `timeline.phase.${id}`;
}

function jumpKey(id: PhaseId): string {
  return `timeline.jump.${id}`;
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatFactor(speedFactor(speed)) });
}

export function describeSpeed(speed: number): string {
  const minutes = displayCycleSeconds(speed) / SECONDS_PER_MINUTE;
  return t('timeline.speedDescribe', { minutes: formatFixed(minutes, MINUTE_DIGITS) });
}

export function formatPhase(units: number): string {
  return t('timeline.value', { clock: formatClock(realSeconds(units)) });
}

export function describePhase(units: number): string {
  const phase = t(phaseKey(phaseAt(units)));
  return t('timeline.during', { clock: formatClock(realSeconds(units)), phase });
}

const WHALE_PHASES: readonly Phase[] = PHASE_IDS.map((id) => ({
  id,
  start: PHASE_RANGES[id].start,
  end: PHASE_RANGES[id].end,
  labelKey: phaseKey(id),
  jumpLabelKey: jumpKey(id),
  tone: PHASE_TONES[id],
}));

export const WHALE_TIMELINE: Timeline = {
  cycle: CYCLE_UNITS,
  loop: true,
  step: SCRUBBER_STEP_UNITS,
  nudge: { fine: FINE_STEP_UNITS, coarse: COARSE_STEP_UNITS },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase,
  describePhase,
  rate: unitsPerSecond,
  phases: WHALE_PHASES,
  speed: {
    min: SPEED_RANGE.min,
    max: SPEED_RANGE.max,
    step: SPEED_RANGE.step,
    labelKey: 'timeline.speed',
    format: formatSpeed,
    describe: describeSpeed,
  },
};
