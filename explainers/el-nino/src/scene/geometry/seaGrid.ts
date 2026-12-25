import type { BufferGeometry } from 'three';
import { lerp } from '@core/math';
import { BAY, SLAB, eastCoastX, westCoastX } from '../../model/layout';
import { zToLat } from '../../model/scale';
import { gridFaces, shaped } from './attributes';
import { WATER_WEST_X, pointsOf, FRONT_LINES } from './faceLines';

const UNDER_THE_LAND = 0.12;
const [SOUTH, BAY_WEST, BAY_SOUTH] = FRONT_LINES;
const COLUMNS_IN_BAY = BAY_SOUTH.steps;
const ROWS = { ocean: 44, bay: BAY_WEST.steps } as const;
const LEAST_BAY_WIDTH = 0.6;
const NEARER = 1.35;

function rowOf(z: number, west: readonly number[], east: number): number[] {
  const fold = Math.min(BAY.west, east - LEAST_BAY_WIDTH);
  const first = Math.max(westCoastX(zToLat(z)) - UNDER_THE_LAND, SLAB.west);
  const span = (x: number) => lerp(first, fold, (x - WATER_WEST_X) / (BAY.west - WATER_WEST_X));
  const columns = Array.from({ length: COLUMNS_IN_BAY }, (_, column) =>
    lerp(fold, east, (column + 1) / COLUMNS_IN_BAY),
  );
  return [...west.map(span), ...columns];
}

export function seaGrid(coarseness: number): BufferGeometry {
  const west = pointsOf(SOUTH).map(({ x }) => x);
  const kept = west.filter((_, index) => index % coarseness === 0 || index === west.length - 1);
  const positions: number[] = [];
  const oceanRows = Math.round(ROWS.ocean / coarseness);
  for (let row = 0; row <= oceanRows; row += 1) {
    const z = SLAB.north * (1 - row / oceanRows) ** NEARER;
    const east = eastCoastX(zToLat(z)) + UNDER_THE_LAND;
    rowOf(z, kept, east).forEach((x) => positions.push(x, 0, z));
  }
  const columns = kept.length + COLUMNS_IN_BAY - 1;
  const faces = gridFaces(columns, oceanRows);
  const bayFrom = positions.length / 3;
  for (let row = 0; row <= ROWS.bay; row += 1) {
    const z = lerp(BAY.north, BAY.south, row / ROWS.bay);
    const east = eastCoastX(zToLat(z)) + UNDER_THE_LAND;
    for (let column = 0; column <= COLUMNS_IN_BAY; column += 1) {
      positions.push(lerp(BAY.west, east, column / COLUMNS_IN_BAY), 0, z);
    }
  }
  faces.push(...gridFaces(COLUMNS_IN_BAY, ROWS.bay, bayFrom));
  return shaped({ position: [positions, 3] }, faces.reverse());
}
