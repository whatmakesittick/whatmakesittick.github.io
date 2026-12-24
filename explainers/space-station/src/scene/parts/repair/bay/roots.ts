import type { Vector3 } from 'three';
import type { Point3 } from '../../../geometry/repair/solids';
import type { FlowLine } from '../../inside/flowMaterial';
import { roundedRoute } from '../../inside/route';
import { FLUID_PORTS } from '../dimensions';
import { HOSE_ROOTS } from './places';

const WALL = 0.004;
const DRAWN = 0.006;
const BEND = 0.1;
const PORT_WARMTH = [0, 1, 0.12, 0] as const;
const LEAVES_PUMP = 2;
const X = 1.34;
const LEVEL = -0.1;
const END = 2.2;

export const rootRadius = (port: number): number => FLUID_PORTS[port].bore / 2 + WALL;

const rootCorners = (port: number): readonly Point3[] => {
  const z = HOSE_ROOTS[port].elements[14];
  return [
    [END, LEVEL, z],
    [X, LEVEL, z],
    [X, 0.34, z],
  ];
};

export const rootRoute = (port: number): Vector3[] => roundedRoute(rootCorners(port), BEND);

export function rootFlow(): FlowLine[] {
  return FLUID_PORTS.map((_, port) => ({
    route: port === LEAVES_PUMP ? rootRoute(port).reverse() : rootRoute(port),
    radius: rootRadius(port) + DRAWN,
    warmth: [PORT_WARMTH[port], PORT_WARMTH[port]],
  }));
}

export const rootPoints = (port: number): Point3[] =>
  rootRoute(port).map(({ x, y, z }): Point3 => [x, y, z]);
