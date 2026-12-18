import type { Points } from 'three';
import type { PartContext } from '../context';
import { AIRPORT } from './geography';
import type { Point3 } from './kit';
import { glowPoints } from './props';

const EDGE_STEP_M = 60;
const MAST_STEP_M = 160;
const LIGHT_Y = 0.6;
const RUNWAY_HALF_M = 31;
const TAXI = { offset: 140, half: 13 } as const;
const MAST = { z: 1150, height: 28 } as const;

function rows(zs: readonly number[], step: number, y: number): Point3[] {
  const points: Point3[] = [];
  for (let x = AIRPORT.x[0]; x <= AIRPORT.x[1]; x += step)
    zs.forEach((z) => points.push([x, y, z]));
  return points;
}

export function airportLights(context: PartContext): Points[] {
  const runway = AIRPORT.runway;
  const taxi = runway + TAXI.offset;
  return [
    glowPoints(
      context,
      rows([runway - RUNWAY_HALF_M, runway + RUNWAY_HALF_M], EDGE_STEP_M, LIGHT_Y),
      '#fff3dc',
      7,
    ),
    glowPoints(
      context,
      rows([taxi - TAXI.half, taxi + TAXI.half], EDGE_STEP_M / 2, LIGHT_Y),
      '#4f8dff',
      5,
    ),
    glowPoints(context, rows([MAST.z], MAST_STEP_M, MAST.height), '#ffd49a', 16),
  ];
}
