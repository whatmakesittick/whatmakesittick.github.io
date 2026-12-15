import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { toRadians } from '@core/math';
import { AXES } from '../stance/measure';

const ROWS = 24;
const COLUMNS = 48;
const DILATE_PASSES = 2;
const SMOOTH_PASSES = 4;
const FULL_TURN = Math.PI * 2;

export const HELMET = {
  clearM: 0.023,
  forwardM: 0.008,
  rimTuckM: 0.012,
  rimLiftRad: toRadians(4),
  cutFrontRad: toRadians(142),
  cutBackRad: toRadians(126),
  eyeRad: toRadians(93),
  lensAboveRad: toRadians(15),
  lensBelowRad: toRadians(13),
  noseNotchRad: toRadians(7),
  noseWidthRad: 0.28,
  lensHalfRad: toRadians(64),
  frameRad: toRadians(2.2),
  frameM: 0.006,
  lensM: 0.009,
  strapHalfRad: toRadians(5),
  strapM: 0.003,
  ventFromRad: toRadians(122),
  ventToRad: toRadians(134),
  ventHalfRad: toRadians(24),
  ventM: 0.002,
  surfaceRows: 22,
  patchRows: 6,
  patchColumns: 40,
} as const;

type Bound = (azimuth: number) => number;

export class HelmetShape {
  readonly centre: Vector3;
  private readonly radii: Float32Array;

  constructor(figure: Figure, head: Float32Array, centre: Vector3) {
    this.centre = centre.clone().setZ(centre.z + HELMET.forwardM);
    this.radii = new Float32Array(ROWS * COLUMNS);
    const point = new Vector3();
    for (let v = 0; v < figure.vertexCount; v++) {
      if (head[v] < 0.5) continue;
      point.fromArray(figure.positions, v * AXES).sub(this.centre);
      const bin = this.bin(Math.acos(point.y / point.length()), Math.atan2(point.x, point.z));
      this.radii[bin] = Math.max(this.radii[bin], point.length());
    }
    this.fill();
    for (let pass = 0; pass < DILATE_PASSES; pass++) this.filter(Math.max);
    for (let pass = 0; pass < SMOOTH_PASSES; pass++)
      this.filter((...values) => values.reduce((a, b) => a + b) / values.length);
  }

  radius(polar: number, azimuth: number): number {
    const row = Math.min(Math.max((polar / Math.PI) * ROWS - 0.5, 0), ROWS - 1.001);
    const column =
      (((((azimuth + Math.PI) / FULL_TURN) * COLUMNS - 0.5) % COLUMNS) + COLUMNS) % COLUMNS;
    const r0 = Math.floor(row);
    const c0 = Math.floor(column);
    const c1 = (c0 + 1) % COLUMNS;
    const fr = row - r0;
    const fc = column - c0;
    const at = (r: number, c: number): number => this.radii[r * COLUMNS + c];
    const top = at(r0, c0) * (1 - fc) + at(r0, c1) * fc;
    const bottom = at(r0 + 1, c0) * (1 - fc) + at(r0 + 1, c1) * fc;
    return top * (1 - fr) + bottom * fr + HELMET.clearM;
  }

  point(polar: number, azimuth: number, offset: number, out: number[]): void {
    const r = this.radius(polar, azimuth) + offset;
    const s = Math.sin(polar);
    out.push(
      this.centre.x + r * s * Math.sin(azimuth),
      this.centre.y + r * Math.cos(polar),
      this.centre.z + r * s * Math.cos(azimuth),
    );
  }

  private bin(polar: number, azimuth: number): number {
    const row = Math.min(Math.floor((polar / Math.PI) * ROWS), ROWS - 1);
    const column = Math.min(Math.floor(((azimuth + Math.PI) / FULL_TURN) * COLUMNS), COLUMNS - 1);
    return row * COLUMNS + column;
  }

  private fill(): void {
    for (let r = 1; r < ROWS; r++) {
      for (let c = 0; c < COLUMNS; c++) {
        if (this.radii[r * COLUMNS + c] === 0)
          this.radii[r * COLUMNS + c] = this.radii[(r - 1) * COLUMNS + c];
      }
    }
    for (let r = ROWS - 2; r >= 0; r--) {
      for (let c = 0; c < COLUMNS; c++) {
        if (this.radii[r * COLUMNS + c] === 0)
          this.radii[r * COLUMNS + c] = this.radii[(r + 1) * COLUMNS + c];
      }
    }
  }

  private filter(combine: (...values: number[]) => number): void {
    const source = this.radii.slice();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLUMNS; c++) {
        const values: number[] = [];
        for (let dr = -1; dr <= 1; dr++) {
          const row = Math.min(Math.max(r + dr, 0), ROWS - 1);
          for (let dc = -1; dc <= 1; dc++)
            values.push(source[row * COLUMNS + ((c + dc + COLUMNS) % COLUMNS)]);
        }
        this.radii[r * COLUMNS + c] = combine(...values);
      }
    }
  }
}

function grid(points: number[], rows: number, columns: number, wrap: boolean): BufferGeometry {
  const index: number[] = [];
  const span = wrap ? columns : columns - 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < span; c++) {
      const a = r * columns + c;
      const b = r * columns + ((c + 1) % columns);
      index.push(a, a + columns, b, b, a + columns, b + columns);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), AXES));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function cutAt(azimuth: number): number {
  const front = (1 + Math.cos(azimuth)) / 2;
  return HELMET.cutBackRad + (HELMET.cutFrontRad - HELMET.cutBackRad) * front * front;
}

export function shellGeometry(shape: HelmetShape): BufferGeometry {
  const rows = HELMET.surfaceRows;
  const points: number[] = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c < COLUMNS; c++) {
      const azimuth = (c / COLUMNS) * FULL_TURN - Math.PI;
      const cut = cutAt(azimuth);
      if (r < rows) shape.point(Math.max((cut * r) / (rows - 1), 1e-3), azimuth, 0, points);
      else shape.point(cut - HELMET.rimLiftRad, azimuth, -HELMET.rimTuckM, points);
    }
  }
  return grid(points, rows + 1, COLUMNS, true);
}

export function patchGeometry(
  shape: HelmetShape,
  from: Bound,
  to: Bound,
  halfWidth: number,
  offset: number,
  centreAzimuth = 0,
): BufferGeometry {
  const { patchRows: rows, patchColumns: columns } = HELMET;
  const points: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const azimuth = centreAzimuth - halfWidth + (2 * halfWidth * c) / (columns - 1);
      const polar = from(azimuth) + ((to(azimuth) - from(azimuth)) * r) / (rows - 1);
      shape.point(polar, azimuth, offset, points);
    }
  }
  return grid(points, rows, columns, false);
}

function lensBottom(azimuth: number, grow: number): number {
  const notch = HELMET.noseNotchRad * Math.exp(-((azimuth / HELMET.noseWidthRad) ** 2));
  return HELMET.eyeRad + HELMET.lensBelowRad + grow - notch;
}

export function goggleGeometries(
  shape: HelmetShape,
): Record<'frame' | 'lens' | 'strap' | 'vent', BufferGeometry> {
  const top =
    (grow: number): Bound =>
    () =>
      HELMET.eyeRad - HELMET.lensAboveRad - grow;
  const bottom =
    (grow: number): Bound =>
    (azimuth) =>
      lensBottom(azimuth, grow);
  const strapHalf = Math.PI - HELMET.lensHalfRad + HELMET.frameRad;
  return {
    frame: patchGeometry(
      shape,
      top(HELMET.frameRad),
      bottom(HELMET.frameRad),
      HELMET.lensHalfRad + HELMET.frameRad,
      HELMET.frameM,
    ),
    lens: patchGeometry(shape, top(0), bottom(0), HELMET.lensHalfRad, HELMET.lensM),
    strap: patchGeometry(
      shape,
      () => HELMET.eyeRad - HELMET.strapHalfRad,
      () => HELMET.eyeRad + HELMET.strapHalfRad,
      strapHalf,
      HELMET.strapM,
      Math.PI,
    ),
    vent: patchGeometry(
      shape,
      () => HELMET.ventFromRad,
      () => HELMET.ventToRad,
      HELMET.ventHalfRad,
      HELMET.ventM,
    ),
  };
}
