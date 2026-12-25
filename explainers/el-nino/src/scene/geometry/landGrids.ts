import type { BufferGeometry } from 'three';
import { lerp } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { Point } from '../../ids';
import { BAY, SLAB, eastCoastX, westCoastX } from '../../model/layout';
import { zToLat } from '../../model/scale';
import { gridFaces, shaped } from './attributes';
import { CARIBBEAN_BED_Y, CARIBBEAN_Y, desertAt, eastLandY } from './eastLand';
import { mainlandY, westLandY } from './westLand';
import { BAY_COAST_X } from './faceLines';

type HeightAt = (x: number, z: number) => number;

const EAST = { rows: 176, columns: 62, shoreColumns: 14, shoreFrom: -0.2, shoreTo: 0.2 } as const;
const EAST_ROWS_DENSER = 1.25;
const EAST_COLUMNS_DENSER = 1.35;
const WEST = { rows: 132, columns: 64, east: -10.35 } as const;
const HIDDEN_BELOW_Y = -0.36;
const BEHIND_WATER = 0.01;
const OTHER_SEA = { rows: 40, columns: 4, south: -3.35, inland: 0.2 } as const;
const ROWS_PER_SLICE = 24;
const UNDER_THE_CARIBBEAN = -1;
const WALL_STEP = 0.055;
const BEFORE_WATER = 0.014;
const SLOPE_WIDTH = 0.75;

function coarser(count: number, coarseness: number): number {
  return Math.round(count / coarseness);
}

function eastInland(column: number, columns: number, width: number): number {
  const { shoreFrom, shoreTo } = EAST;
  const shore = Math.round((EAST.shoreColumns / EAST.columns) * columns);
  if (column <= shore) return lerp(shoreFrom, shoreTo, column / shore);
  const share = (column - shore) / (columns - shore);
  return lerp(shoreTo, width, share ** EAST_COLUMNS_DENSER);
}

export function* eastGrid(coarseness: number): Steps<BufferGeometry> {
  const rows = coarser(EAST.rows, coarseness);
  const columns = coarser(EAST.columns, coarseness);
  const positions: number[] = [];
  const deserts: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const z = lerp(BAY.south, SLAB.north, (row / rows) ** EAST_ROWS_DENSER);
    const coast = eastCoastX(zToLat(z));
    for (let column = 0; column <= columns; column += 1) {
      const x = coast + eastInland(column, columns, SLAB.east - coast);
      const y = eastLandY(x, z);
      positions.push(x, y, z);
      deserts.push(y === CARIBBEAN_BED_Y ? UNDER_THE_CARIBBEAN : desertAt(x, z));
    }
    if (row % ROWS_PER_SLICE === 0) yield;
  }
  const geometry = shaped(
    { position: [positions, 3], aDesert: [deserts, 1] },
    gridFaces(columns, rows),
  );
  geometry.computeVertexNormals();
  return geometry;
}

export function* westGrid(coarseness: number): Steps<BufferGeometry> {
  const rows = coarser(WEST.rows, coarseness);
  const columns = coarser(WEST.columns, coarseness);
  const positions: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const z = lerp(SLAB.south - BEHIND_WATER, SLAB.north, row / rows);
    for (let column = 0; column <= columns; column += 1) {
      const x = lerp(SLAB.west, WEST.east, column / columns);
      positions.push(x, westLandY(x, z), z);
    }
    if (row % ROWS_PER_SLICE === 0) yield;
  }
  const isDry = (vertex: number) => positions[vertex * 3 + 1] > HIDDEN_BELOW_Y;
  const all = gridFaces(columns, rows);
  const faces: number[] = [];
  for (let at = 0; at < all.length; at += 3) {
    const face = all.slice(at, at + 3);
    if (face.some(isDry)) faces.push(...face);
  }
  const deserts = positions.slice(0, positions.length / 3).fill(0);
  const geometry = shaped({ position: [positions, 3], aDesert: [deserts, 1] }, faces);
  geometry.computeVertexNormals();
  return geometry;
}

export function otherSeaGrid(): BufferGeometry {
  const { rows, columns, south: from, inland } = OTHER_SEA;
  const positions: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const z = lerp(from, SLAB.north, row / rows);
    const shore = eastCoastX(zToLat(z)) + inland;
    for (let column = 0; column <= columns; column += 1) {
      positions.push(lerp(shore, SLAB.east, column / columns), CARIBBEAN_Y, z);
    }
  }
  const geometry = shaped({ position: [positions, 3] }, gridFaces(columns, rows));
  geometry.computeVertexNormals();
  return geometry;
}

interface Wall {
  readonly from: readonly [x: number, z: number];
  readonly to: readonly [x: number, z: number];
  readonly normal: Point;
  readonly heightAt: HeightAt;
}

const { west, east, north, south, floor } = SLAB;

const WALLS: readonly Wall[] = [
  {
    from: [west, south],
    to: [westCoastX(0) + SLOPE_WIDTH, south],
    normal: [0, 0, 1],
    heightAt: mainlandY,
  },
  { from: [west, north], to: [west, south], normal: [-1, 0, 0], heightAt: mainlandY },
  {
    from: [westCoastX(zToLat(north)) + SLOPE_WIDTH, north],
    to: [west, north],
    normal: [0, 0, -1],
    heightAt: mainlandY,
  },
  {
    from: [BAY_COAST_X - SLOPE_WIDTH, BAY.south],
    to: [east, BAY.south],
    normal: [0, 0, 1],
    heightAt: eastLandY,
  },
  { from: [east, BAY.south], to: [east, north], normal: [1, 0, 0], heightAt: eastLandY },
  {
    from: [east, north],
    to: [eastCoastX(zToLat(north)) - SLOPE_WIDTH, north],
    normal: [0, 0, -1],
    heightAt: eastLandY,
  },
];

export function wallStrips(): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const unders: number[] = [];
  const faces: number[] = [];
  WALLS.forEach(({ from, to, normal, heightAt }) => {
    const steps = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / WALL_STEP);
    const first = positions.length / 3;
    const tops = Array.from({ length: steps + 1 }, (_, step) => {
      const x = lerp(from[0], to[0], step / steps);
      const z = lerp(from[1], to[1], step / steps);
      return [x, heightAt(x, z), z] as const;
    });
    [false, true].forEach((isTop) =>
      tops.forEach(([x, y, z]) => {
        positions.push(
          x + normal[0] * BEFORE_WATER,
          isTop ? y : floor,
          z + normal[2] * BEFORE_WATER,
        );
        normals.push(...normal);
        unders.push(isTop ? 0 : y - floor);
      }),
    );
    faces.push(...gridFaces(steps, 1, first));
  });
  return shaped({ position: [positions, 3], normal: [normals, 3], aUnder: [unders, 1] }, faces);
}
