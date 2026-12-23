import type { Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { phaseKey, createPhases } from '@core/ui/phases';
import { PHASE_IDS } from './ids';
import type { PaceId } from './ids';
import { DEFAULT_PACE } from './model/paces';
import { phaseAt } from './model/phases';
import { CYCLE_UNITS, REAL_TIME_SPEED, SPEED_RANGE, paceRate, speedFactor } from './model/playback';
import { PHASE_RANGES } from './model/timeMap';
import { PHASE_TONES } from './theme';

export const SCRUBBER_STEP_UNITS = 2;
const FINE_STEP_UNITS = 5;
const COARSE_STEP_UNITS = 50;
const UNITS_PER_PERCENT = CYCLE_UNITS / 100;

function factorText(factor: number): string {
  return formatNumber(factor);
}

function percentText(units: number): string {
  return formatNumber(Math.round(units / UNITS_PER_PERCENT));
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: factorText(speedFactor(speed)) });
}

export function describeSpeed(speed: number): string {
  if (speed === REAL_TIME_SPEED) return t('timeline.realTime');
  return t('timeline.slower', { factor: factorText(1 / speedFactor(speed)) });
}

export function formatPhase(units: number): string {
  return t('timeline.value', { percent: percentText(units) });
}

export function describeSwimPhase(units: number, pace: PaceId): string {
  const phase = t(phaseKey(phaseAt(units, pace).phase));
  return t('timeline.during', { percent: percentText(units), phase });
}

const SWIM_PHASES = createPhases(PHASE_IDS, PHASE_RANGES, PHASE_TONES);

export function createSwimTimeline(getPace: () => PaceId): Timeline {
  return {
    cycle: CYCLE_UNITS,
    loop: true,
    step: SCRUBBER_STEP_UNITS,
    nudge: { fine: FINE_STEP_UNITS, coarse: COARSE_STEP_UNITS },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase,
    describePhase: (units) => describeSwimPhase(units, getPace()),
    formatInputs: () => [getPace()],
    rate: (speed) => paceRate(getPace(), speed),
    phases: SWIM_PHASES,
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

export const SWIM_TIMELINE_BASE: Timeline = createSwimTimeline(() => DEFAULT_PACE);
