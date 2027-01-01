import {
  DataTexture,
  NearestFilter,
  RGBAFormat,
  RedFormat,
  UnsignedByteType,
  FloatType,
} from 'three';
import type { IUniform } from 'three';
import type { RadarReading, SignalId } from '../../../ids';
import { RAIN_CODE, WIND_CODE, radarKey } from '../../../model';
import { RAIN_SCALE, WIND_SCALE } from '../../../theme';
import type { ScaleStop } from '../../../theme';
import { lightFor } from '../developed';
import { MOST_COLUMNS, paintRows } from './painter';
import type { Painting } from './painter';

const CODES = 256;
const REST_MS = 120;
const SLICE_MS = 5;

function toneAt(stops: readonly ScaleStop[], value: number): readonly number[] {
  const next = stops.findIndex(([from]) => from >= value);
  if (next <= 0) return lightFor(stops[next === 0 ? 0 : stops.length - 1][1]);
  const [low, high] = [stops[next - 1], stops[next]];
  const share = (value - low[0]) / (high[0] - low[0]);
  const [from, to] = [lightFor(low[1]), lightFor(high[1])];
  return from.map((tone, index) => tone + (to[index] - tone) * share);
}

function paletteOf(signal: SignalId): Float32Array<ArrayBuffer> {
  const tones = new Float32Array(CODES * 4);
  for (let code = 0; code < CODES; code += 1) {
    const tone =
      signal === 'rain'
        ? toneAt(RAIN_SCALE, code * RAIN_CODE.step)
        : toneAt(WIND_SCALE, (code - WIND_CODE.middle) * WIND_CODE.step);
    tones.set([...tone, 1], code * 4);
  }
  return tones;
}

function table(
  data: Uint8Array<ArrayBuffer> | Float32Array<ArrayBuffer>,
  wide: number,
  high: number,
): DataTexture {
  const isBytes = data instanceof Uint8Array;
  const texture = new DataTexture(
    data,
    wide,
    high,
    isBytes ? RedFormat : RGBAFormat,
    isBytes ? UnsignedByteType : FloatType,
  );
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

export class RadarScreen {
  readonly uniforms: Readonly<Record<'uCodes' | 'uPalette' | 'uCell' | 'uColumns', IUniform>>;
  private readonly codes = new Uint8Array(MOST_COLUMNS ** 2);
  private readonly picture = table(this.codes, MOST_COLUMNS, MOST_COLUMNS);
  private readonly palettes = {
    rain: table(paletteOf('rain'), CODES, 1),
    wind: table(paletteOf('wind'), CODES, 1),
  };
  private wanted: RadarReading | null = null;
  private shownKey = '';
  private work: { key: string; signal: SignalId; rows: Generator<void, Painting, void> } | null =
    null;
  private startedMs = -Infinity;

  constructor() {
    this.uniforms = {
      uCodes: { value: this.picture },
      uPalette: { value: this.palettes.rain },
      uCell: { value: 1 },
      uColumns: { value: 0 },
    };
  }

  take(reading: RadarReading | null): void {
    this.wanted = reading;
  }

  update(nowMs = performance.now()): boolean {
    const { wanted } = this;
    if (!wanted) return false;
    const key = radarKey(wanted);
    if (key === this.shownKey && !this.work) return false;
    const isFirst = this.shownKey === '';
    if (!this.work && (isFirst || nowMs - this.startedMs >= REST_MS)) {
      this.startedMs = nowMs;
      this.work = { key, signal: wanted.signal, rows: paintRows(wanted) };
    }
    this.paint(isFirst ? Infinity : SLICE_MS);
    return true;
  }

  dispose(): void {
    [this.picture, this.palettes.rain, this.palettes.wind].forEach((texture) => texture.dispose());
  }

  private paint(budgetMs: number): void {
    const { work } = this;
    if (!work) return;
    const until = performance.now() + budgetMs;
    let step = work.rows.next();
    while (!step.done && performance.now() < until) step = work.rows.next();
    if (!step.done) return;
    this.work = null;
    this.shownKey = work.key;
    const { codes, columns, cellM } = step.value;
    this.codes.fill(0);
    for (let row = 0; row < columns; row += 1)
      this.codes.set(codes.subarray(row * columns, (row + 1) * columns), row * MOST_COLUMNS);
    this.picture.needsUpdate = true;
    this.uniforms.uPalette.value = this.palettes[work.signal];
    this.uniforms.uCell.value = cellM;
    this.uniforms.uColumns.value = columns;
  }
}
