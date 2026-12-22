import type { Timeline } from '@core/explainer';
import { createPhases } from '@core/ui/phases';
import { FLIGHT_CYCLE, PHASE_IDS, PHASE_RANGES, formatClock } from './model';
import { describeFlightTime, describeTimeLapse, formatTimeLapse } from './ui/format';
import { PHASE_TONES } from './ui/palette';

export const SPEED_RANGE = { min: 15, max: 240, default: 60, step: 15 } as const;

const SCRUBBER_STEP_SECONDS = 5;
const FINE_STEP_SECONDS = 15;
const COARSE_STEP_SECONDS = 60;

const FLIGHT_PHASES = createPhases(PHASE_IDS, PHASE_RANGES, PHASE_TONES);

function flightSecondsPerSecond(timeLapse: number): number {
  return timeLapse;
}

export const GLIDER_TIMELINE: Timeline = {
  cycle: FLIGHT_CYCLE,
  step: SCRUBBER_STEP_SECONDS,
  nudge: { fine: FINE_STEP_SECONDS, coarse: COARSE_STEP_SECONDS },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase: formatClock,
  describePhase: describeFlightTime,
  rate: flightSecondsPerSecond,
  phases: FLIGHT_PHASES,
  speed: {
    min: SPEED_RANGE.min,
    max: SPEED_RANGE.max,
    step: SPEED_RANGE.step,
    labelKey: 'timeline.speed',
    format: formatTimeLapse,
    describe: describeTimeLapse,
  },
};
