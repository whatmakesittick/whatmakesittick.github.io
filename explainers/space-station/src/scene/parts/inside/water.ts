import type { ScenePoint } from '../../../model/frame';
import type { Side } from '../../../model/layout';
import { chained } from './flowMaterial';
import type { FlowLine } from './flowMaterial';
import { hoseLine } from './hoses';
import { NEIGHBOUR_RACK_LINES, PIPE, THROUGH_WALL, WATER, exchangerPorts } from './places';
import { roundedRoute } from './route';

const RADIUS = PIPE.water + PIPE.drawn;

function line(points: readonly ScenePoint[], from: number, to = from): FlowLine {
  return { route: roundedRoute(points, PIPE.bend), radius: RADIUS, warmth: [from, to] };
}

function throughExchanger(side: Side): FlowLine[] {
  const { waterIn, waterOut } = exchangerPorts(side);
  const { cold, warm } = THROUGH_WALL[side];
  return [line([...warm].reverse(), 1), line([waterIn, waterOut], 1, 0), line(cold, 0)];
}

export const waterLines: Readonly<Record<Side, () => FlowLine[]>> = {
  port: () =>
    chained([
      line(WATER.toPlate, 0),
      line(WATER.plate, 0, 1),
      line(WATER.toPump, 1),
      line(WATER.fromPump, 1),
      hoseLine('warm'),
      ...throughExchanger('port'),
      hoseLine('cold'),
    ]),
  starboard: () =>
    chained([
      line(NEIGHBOUR_RACK_LINES.warm, 1),
      ...throughExchanger('starboard'),
      line(NEIGHBOUR_RACK_LINES.cold, 0),
    ]),
};
