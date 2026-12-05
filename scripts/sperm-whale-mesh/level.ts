import { at } from './centerline.ts';
import type { Point2 } from './centerline.ts';

const AXES = 3;

export function chordTilt(line: readonly Point2[], from: number, to: number): number {
  const a = at(line, from);
  const b = at(line, to);
  return Math.atan2(a.y - b.y, a.x - b.x);
}

export function rotateSagittal(positions: Float32Array, angle: number): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let i = 0; i < positions.length; i += AXES) {
    const x = positions[i];
    const y = positions[i + 1];
    positions[i] = x * cos - y * sin;
    positions[i + 1] = x * sin + y * cos;
  }
}

export function translateSagittal(positions: Float32Array, dx: number, dy: number): void {
  for (let i = 0; i < positions.length; i += AXES) {
    positions[i] += dx;
    positions[i + 1] += dy;
  }
}
