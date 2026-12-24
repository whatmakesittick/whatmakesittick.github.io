import type { FlowReading, LoopsReading } from '../ids';
import { integrateKnots, interpolateKnots } from './knots';
import type { Knot } from './knots';
import type { Side } from './layout';
import { LOOP_RETURNS, PUMP_STOPS } from './phases';

export const LOOP_LOAD_KW = 30;
export const LOOP_LIMIT_KW = 35;
const HEAT_IN_KW = 60;
const REDUCED_HEAT_KW = 35;
const METRES_PER_UNIT = 4;

const FLOW: Readonly<Record<Side, readonly Knot[]>> = {
  port: [
    [PUMP_STOPS, 1],
    [51, 0],
    [LOOP_RETURNS, 0],
    [123, 1],
  ],
  starboard: [[0, 1]],
};

const LOAD: Readonly<Record<Side, readonly Knot[]>> = {
  port: [
    [PUMP_STOPS, LOOP_LOAD_KW],
    [51, 0],
    [LOOP_RETURNS, 0],
    [124, LOOP_LOAD_KW],
  ],
  starboard: [
    [60, LOOP_LOAD_KW],
    [66, LOOP_LIMIT_KW],
    [121, LOOP_LIMIT_KW],
    [124, LOOP_LOAD_KW],
  ],
};

export const RADIATED: Readonly<Record<Side, readonly Knot[]>> = {
  port: [
    [PUMP_STOPS, LOOP_LOAD_KW],
    [57, 0],
    [LOOP_RETURNS, 0],
    [124, LOOP_LOAD_KW],
  ],
  starboard: LOAD.starboard,
};

const RACK_WATER: readonly Knot[] = [
  [55, 1],
  [58, 0],
  [121, 0],
  [123, 1],
];

const HEAT_IN: readonly Knot[] = [
  [51.5, HEAT_IN_KW],
  [58, REDUCED_HEAT_KW],
  [122, REDUCED_HEAT_KW],
  [125, HEAT_IN_KW],
];

const EQUIPMENT: readonly Knot[] = [
  [51.5, 1],
  [58, 0],
  [122, 0],
  [125, 1],
];

function flowAt(knots: readonly Knot[], phase: number): FlowReading {
  return {
    flow: interpolateKnots(knots, phase),
    travel: METRES_PER_UNIT * integrateKnots(knots, phase),
  };
}

export function loopsAt(phase: number): LoopsReading {
  const loop = (side: Side) => ({
    ...flowAt(FLOW[side], phase),
    load: interpolateKnots(LOAD[side], phase),
  });
  const port = loop('port');
  const starboard = loop('starboard');
  return {
    port,
    starboard,
    rackWater: flowAt(RACK_WATER, phase),
    heatIn: interpolateKnots(HEAT_IN, phase),
    heatOut: port.load + starboard.load,
    equipment: interpolateKnots(EQUIPMENT, phase),
  };
}
