import { Color, DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import { POINTS } from './constants';

const RGBA = 4;
const BANDS = 2;

export type Tone = readonly [red: number, green: number, blue: number];

export function toneOf(color: string): Tone {
  const { r, g, b } = new Color(color);
  return [r, g, b];
}

export class LineSheet {
  readonly texture: DataTexture;
  readonly rows: number;
  private readonly values: Float32Array;

  constructor(rows: number) {
    this.rows = rows;
    this.values = new Float32Array(POINTS * rows * BANDS * RGBA);
    this.texture = new DataTexture(this.values, POINTS, rows * BANDS, RGBAFormat, FloatType);
    this.texture.minFilter = NearestFilter;
    this.texture.magFilter = NearestFilter;
  }

  place(row: number, point: number, x: number, y: number, z: number, beat: number): void {
    const at = (row * BANDS * POINTS + point) * RGBA;
    this.values[at] = x;
    this.values[at + 1] = y;
    this.values[at + 2] = z;
    this.values[at + 3] = beat;
  }

  reachOf(row: number, point: number): number {
    const at = (row * BANDS * POINTS + point) * RGBA;
    return Math.hypot(this.values[at], this.values[at + 1]);
  }

  paint(row: number, point: number, [red, green, blue]: Tone, power: number, wide = 1): void {
    const at = ((row * BANDS + 1) * POINTS + point) * RGBA;
    this.values[at] = red * power;
    this.values[at + 1] = green * power;
    this.values[at + 2] = blue * power;
    this.values[at + 3] = power > 0 ? wide : 0;
  }

  hide(row: number): void {
    const size = BANDS * POINTS * RGBA;
    this.values.fill(0, row * size, (row + 1) * size);
  }

  commit(): void {
    this.texture.needsUpdate = true;
  }
}
