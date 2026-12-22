import type { EndingId, ShotChoices, ShotReading } from '../ids';
import { DESIGN_POINT, fusionPowerAt } from './fusionPower';
import { interpolateKnots } from './knots';
import type { Knot } from './knots';
import {
  CLOCK,
  CYCLE_UNITS,
  HEAT_GOES,
  MIDDLE_CLEAR,
  MOMENTS,
  PHASES,
  phaseAt,
  shotClock,
} from './phases';
import { TWIST_AT_FULL_POWER, fieldTwist, trapOutcome } from './twist';

type ByEnding = Readonly<Record<EndingId, readonly Knot[]>>;

export const FULL_POWER = {
  current: 8.7,
  ...DESIGN_POINT,
  heating: 11,
} as const;

export const MAX_LIFT_M = 0.45;
export const LEAST_HAZE = 0.04;

const CLEAR_TEMPERATURE = 10;
const RAMP_TEMPERATURE = 40;
const TEMPERATURE_KEPT = 0.05;
const SAWTOOTH_DIP = 0.1;
const HAZE_BEFORE_CLEARING = 0.5;
const LOST_FILL = 0.35;
const LOST_WALL_GLOW = 0.3;
const LOST_TEMPERATURE = 1;
const LOST_HUE = 0.1;

const PLASMA_GONE = 37;
const [, BREAKDOWN, , , BURN] = PHASES;

function withEndings(
  shared: readonly Knot[],
  clean: readonly Knot[],
  disruption: readonly Knot[],
): ByEnding {
  return { clean: [...shared, ...clean], disruption: [...shared, ...disruption] };
}

const CURRENT = withEndings(
  [
    [CLOCK.currentStarts, 0],
    [CLOCK.fullCurrent, FULL_POWER.current],
    [CLOCK.end, FULL_POWER.current],
  ],
  [[CLOCK.over, 0]],
  [
    [CLOCK.heatGone, FULL_POWER.current],
    [CLOCK.currentGone, 0],
  ],
);

const TEMPERATURE = withEndings(
  [
    [0, 0],
    [CLOCK.middleClear, CLEAR_TEMPERATURE],
    [CLOCK.rampHeats, RAMP_TEMPERATURE],
    [CLOCK.fullPower, FULL_POWER.temperature],
    [CLOCK.end, FULL_POWER.temperature],
  ],
  [[CLOCK.over, 0]],
  [
    [CLOCK.heatGoes, FULL_POWER.temperature],
    [CLOCK.heatGone, FULL_POWER.temperature * TEMPERATURE_KEPT],
    [CLOCK.currentGone, 0],
  ],
);

const HEATING = withEndings(
  [
    [CLOCK.rampHeats, 0],
    [CLOCK.fullCurrent, FULL_POWER.heating],
    [CLOCK.end, FULL_POWER.heating],
  ],
  [[CLOCK.heatingOver, 0]],
  [
    [CLOCK.heatGoes, FULL_POWER.heating],
    [CLOCK.heatGone, 0],
  ],
);

const FILL: readonly Knot[] = [
  [4, 0],
  [5, 1],
  [MIDDLE_CLEAR, 0],
];

const CLARITY: readonly Knot[] = [
  [12, 0],
  [MIDDLE_CLEAR, 1],
];

const BANDS: readonly Knot[] = [
  [7, 0],
  [11, 1],
  [MIDDLE_CLEAR, 0],
];

const EDGE = withEndings(
  [
    [4, 0],
    [7, 0.3],
    [13, 0.8],
    [MIDDLE_CLEAR, 1],
    [MOMENTS.slipStarts, 1],
  ],
  [
    [36, 0.35],
    [PLASMA_GONE, 0],
  ],
  [
    [MOMENTS.wallTouch, 1],
    [MOMENTS.heatLost, 0.6],
    [MOMENTS.currentLost, 0],
  ],
);

const LEGS = withEndings(
  [
    [11, 0],
    [MIDDLE_CLEAR, 1],
    [MOMENTS.slipStarts, 1],
  ],
  [[HEAT_GOES, 0]],
  [[HEAT_GOES, 0]],
);

const HUE = withEndings(
  [
    [4, 0],
    [7, 0.2],
    [11, 0.5],
    [MIDDLE_CLEAR, 1],
    [MOMENTS.slipStarts, 1],
  ],
  [[35, 0.1]],
  [
    [MOMENTS.heatLost, 1],
    [MOMENTS.currentLost, 0.4],
  ],
);

const SIZE = withEndings(
  [
    [4, 0.35],
    [11, 1],
    [MOMENTS.slipStarts, 1],
  ],
  [[PLASMA_GONE, 0.3]],
  [
    [MOMENTS.wallTouch, 1],
    [MOMENTS.heatLost, 0.7],
    [MOMENTS.currentLost, 0.25],
  ],
);

const LAST_GLOW = 0.15;

const WALL_GLOW = withEndings(
  [
    [BURN.start, 0],
    [BURN.end, LAST_GLOW],
  ],
  [],
  [
    [MOMENTS.wallTouch, LAST_GLOW],
    [MOMENTS.heatLost, 1],
    [MOMENTS.currentLost, 0.9],
    [CYCLE_UNITS, LAST_GLOW],
  ],
);

const LOST_LIGHT: readonly Knot[] = [
  [BREAKDOWN.start, 0],
  [BREAKDOWN.start + 1, 1],
  [35, 1],
  [CYCLE_UNITS, 0.3],
];

const LOST_LEAN: readonly Knot[] = [
  [BREAKDOWN.start, 0],
  [BREAKDOWN.end + 1, 1],
];

export function currentAt(phase: number, ending: EndingId): number {
  return interpolateKnots(CURRENT[ending], shotClock(phase, ending));
}

export function effectiveTwist(phase: number, { twist, ending }: ShotChoices): number {
  if (twist !== null) return fieldTwist(twist);
  return (TWIST_AT_FULL_POWER * currentAt(phase, ending)) / FULL_POWER.current;
}

function sawtoothShare(phase: number, clock: number): number {
  if (phaseAt(phase) !== BURN.id || clock < CLOCK.fullPower + 1) return 1;
  return 1 - SAWTOOTH_DIP * (1 - (clock % 1));
}

function liftAt(phase: number, ending: EndingId): number {
  if (ending === 'clean' || phase <= MOMENTS.slipStarts) return 0;
  const share = (phase - MOMENTS.slipStarts) / (MOMENTS.wallTouch - MOMENTS.slipStarts);
  return MAX_LIFT_M * Math.min(1, share) ** 2;
}

function hazeAt(phase: number, edge: number, clarity: number): number {
  if (phase <= MOMENTS.firstLight || edge === 0) return 0;
  return Math.max(LEAST_HAZE, HAZE_BEFORE_CLEARING * (1 - clarity) * Math.min(1, edge));
}

function plasmaReading(
  phase: number,
  { ending, temperature: chosen }: ShotChoices,
): Omit<ShotReading, 'phase' | 'phaseId' | 'clock' | 'twist' | 'outcome'> {
  const clock = shotClock(phase, ending);
  const edge = interpolateKnots(EDGE[ending], phase);
  const clarity = interpolateKnots(CLARITY, phase);
  const temperature = chosen ?? interpolateKnots(TEMPERATURE[ending], clock);
  return {
    current: interpolateKnots(CURRENT[ending], clock),
    temperature,
    fusionPower: fusionPowerAt(temperature) * sawtoothShare(phase, clock),
    heatingPower: interpolateKnots(HEATING[ending], clock),
    fill: interpolateKnots(FILL, phase),
    clarity,
    haze: hazeAt(phase, edge, clarity),
    edge,
    legs: interpolateKnots(LEGS[ending], phase),
    hue: interpolateKnots(HUE[ending], phase),
    bands: interpolateKnots(BANDS, phase),
    size: interpolateKnots(SIZE[ending], phase),
    lift: liftAt(phase, ending),
    lean: 0,
    wallGlow: interpolateKnots(WALL_GLOW[ending], phase),
  };
}

function lostReading(phase: number): ReturnType<typeof plasmaReading> {
  const light = interpolateKnots(LOST_LIGHT, phase);
  return {
    current: 0,
    temperature: LOST_TEMPERATURE * light,
    fusionPower: 0,
    heatingPower: 0,
    fill: LOST_FILL * light,
    clarity: 0,
    haze: LEAST_HAZE * light,
    edge: 0,
    legs: 0,
    hue: LOST_HUE,
    bands: 0,
    size: 1,
    lift: 0,
    lean: interpolateKnots(LOST_LEAN, phase),
    wallGlow: LOST_WALL_GLOW * light,
  };
}

export function shotAt(phase: number, choices: ShotChoices): ShotReading {
  const twist = effectiveTwist(phase, choices);
  const outcome = trapOutcome(twist);
  const neverForms = choices.twist !== null && outcome !== 'held';
  return {
    phase,
    phaseId: phaseAt(phase),
    clock: shotClock(phase, choices.ending),
    twist,
    outcome,
    ...(neverForms ? lostReading(phase) : plasmaReading(phase, choices)),
  };
}
