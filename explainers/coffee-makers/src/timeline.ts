import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import type { MachineId, PhaseId } from './ids';
import {
  CYCLE_UNITS,
  SPEED_RANGE,
  displayCycleSeconds,
  speedFactor,
  unitsPerSecond,
} from './model/playback';
import { PHASE_RANGES, machineSeconds, phaseAt } from './model/timeMap';
import { PHASE_TONES } from './theme';
import { formatClock } from './ui/format';

export const SCRUBBER_STEP_UNITS = 2;
const FINE_STEP_UNITS = 5;
const COARSE_STEP_UNITS = 50;
export const DEFAULT_MACHINE: MachineId = 'moka';

export function phaseKey(id: PhaseId): string {
  return `timeline.phase.${id}`;
}

function jumpKey(id: PhaseId): string {
  return `timeline.jump.${id}`;
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speedFactor(speed)) });
}

export function describeSpeed(speed: number): string {
  return t('timeline.speedDescribe', { seconds: formatNumber(displayCycleSeconds(speed)) });
}

function clockAt(machine: MachineId, units: number): string {
  return formatClock(machineSeconds(machine, units));
}

export function formatPhase(units: number, machine: MachineId): string {
  return t('timeline.value', { clock: clockAt(machine, units) });
}

export function describePhase(units: number, machine: MachineId): string {
  return t('timeline.during', {
    machine: t(`machines.${machine}`),
    clock: clockAt(machine, units),
    note: t(`phaseNotes.${machine}.${phaseAt(units)}`),
  });
}

const COFFEE_PHASES: readonly Phase[] = PHASE_IDS.map((id) => ({
  id,
  start: PHASE_RANGES[id].start,
  end: PHASE_RANGES[id].end,
  labelKey: phaseKey(id),
  jumpLabelKey: jumpKey(id),
  tone: PHASE_TONES[id],
}));

export function createCoffeeTimeline(getMachine: () => MachineId): Timeline {
  return {
    cycle: CYCLE_UNITS,
    loop: true,
    step: SCRUBBER_STEP_UNITS,
    nudge: { fine: FINE_STEP_UNITS, coarse: COARSE_STEP_UNITS },
    labelKey: 'timeline.label',
    phasesLabelKey: 'timeline.phases',
    formatPhase: (units) => formatPhase(units, getMachine()),
    describePhase: (units) => describePhase(units, getMachine()),
    formatInputs: () => [getMachine()],
    rate: unitsPerSecond,
    phases: COFFEE_PHASES,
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

export const COFFEE_TIMELINE_BASE: Timeline = createCoffeeTimeline(() => DEFAULT_MACHINE);
