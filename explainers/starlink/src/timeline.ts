import type { Phase, Timeline } from '@core/explainer';
import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { createPhases, phaseKey } from '@core/ui/phases';
import { PHASE_IDS, STAGE_IDS } from './ids';
import type { RunId } from './ids';
import {
  CYCLE,
  PHASES,
  SLOWDOWN,
  SPEED_RANGE,
  STAGES,
  phaseAt,
  phaseToMs,
  rateOf,
  runOf,
  stageAt,
} from './model/clock';
import { raceTimes, readRace } from './model/race';
import { contextOf, livePath } from './state/derived';
import type { ClockSource } from './state/derived';
import { THEME } from './theme';

const SCRUBBER_STEP = 0.1;
const FINE_STEP = 1;
const COARSE_STEP = 5;
const TENTHS = 1;
const SLOWER_STEP = 10;

const RACE_PHASE: Phase = {
  id: 'race',
  start: 0,
  end: CYCLE,
  labelKey: phaseKey('race'),
  jumpLabelKey: '',
  tone: THEME.phase.space,
};

const PHASES_OF_RUN: Readonly<Record<RunId, readonly Phase[]>> = {
  message: createPhases(PHASE_IDS, PHASES, THEME.phase),
  race: [RACE_PHASE],
  life: createPhases(STAGE_IDS, STAGES, THEME.stage),
};

export const DEFAULT_CLOCK: ClockSource = {
  route: 'ocean',
  sky: 0,
  race: null,
  preset: 'dish',
  trip: false,
};

function clockMs(source: ClockSource, phase: number): number {
  const { race } = source;
  if (race === null) return phaseToMs(livePath(source), phase);
  return Math.min(readRace(race, phase).ms, raceTimes(race).finishMs);
}

export function msText(source: ClockSource, phase: number): string {
  return formatFixed(clockMs(source, phase), TENTHS);
}

export function formatPhase(phase: number, source: ClockSource): string {
  if (runOf(source) === 'life') return t(`units.age.${stageAt(phase)}`);
  return t('units.ms', { value: msText(source, phase) });
}

export function describePhase(phase: number, source: ClockSource): string {
  const run = runOf(source);
  if (run === 'life') return t(`timeline.detail.${stageAt(phase)}`);
  return t('timeline.during', {
    ms: msText(source, phase),
    phase: t(`timeline.detail.${run === 'race' ? 'race' : phaseAt(phase)}`),
  });
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

export function describeSpeed(speed: number, source: ClockSource): string {
  if (runOf(source) === 'life') return formatSpeed(speed);
  const slower = Math.round(SLOWDOWN / speed / SLOWER_STEP) * SLOWER_STEP;
  return t('timeline.speedDescribe', { slower: formatNumber(slower) });
}

export function createStarlinkTimeline(getClock: () => ClockSource): Timeline {
  return {
    cycle: CYCLE,
    loop: true,
    step: SCRUBBER_STEP,
    nudge: { fine: FINE_STEP, coarse: COARSE_STEP },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: (phase) => formatPhase(phase, getClock()),
    describePhase: (phase) => describePhase(phase, getClock()),
    formatInputs: () => {
      const clock = getClock();
      return [runOf(clock), clock.route, clock.sky, clock.race];
    },
    rate: (speed, phase = 0) => rateOf(contextOf(getClock()), speed, phase),
    get phases() {
      return PHASES_OF_RUN[runOf(getClock())];
    },
    speed: {
      min: SPEED_RANGE.min,
      max: SPEED_RANGE.max,
      step: SPEED_RANGE.step,
      labelKey: 'timeline.speed',
      format: formatSpeed,
      describe: (speed) => describeSpeed(speed, getClock()),
    },
  };
}

export const BASE_TIMELINE: Timeline = createStarlinkTimeline(() => DEFAULT_CLOCK);
