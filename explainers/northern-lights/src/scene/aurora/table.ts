import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';
import type { Color } from 'three';
import { clamp, lerp } from '@core/math';
import { CHANNELS, COLOURS, ENERGY_MIX, TABLE, emissionTable, kmOfRow } from '../../model';
import type { ChannelValues } from '../../model';

const COLUMNS_PER_E = (TABLE.columns - 1) / Math.log(TABLE.mostKeV / TABLE.leastKeV);

function mixed(single: Float32Array): Float32Array {
  const { rows, columns } = TABLE;
  const channels = CHANNELS.length;
  const values = new Float32Array(single.length);
  for (const { share, energy } of ENERGY_MIX) {
    const shift = Math.log(energy) * COLUMNS_PER_E;
    for (let column = 0; column < columns; column += 1) {
      const from = clamp(column + shift, 0, columns - 1);
      const [low, high] = [Math.floor(from), Math.min(Math.ceil(from), columns - 1)];
      for (let row = 0; row < rows; row += 1) {
        for (let channel = 0; channel < channels; channel += 1) {
          const at = (place: number) => single[(row * columns + place) * channels + channel];
          values[(row * columns + column) * channels + channel] +=
            share * lerp(at(low), at(high), from - low);
        }
      }
    }
  }
  return values;
}

export interface HeightSpan {
  readonly low: number;
  readonly high: number;
}

export interface LightTable {
  readonly texture: DataTexture;
  spanOf(softest: number, hardest: number): HeightSpan;
  toneOf(column: number, weights: ChannelValues, into: Color): Color;
}

const EDGE = { hem: 0.012, top: 0.008 } as const;

function rowLights(values: Float32Array, column: number): number[] {
  return Array.from({ length: TABLE.rows }, (_, row) => {
    const start = (row * TABLE.columns + column) * CHANNELS.length;
    return Math.max(...values.subarray(start, start + CHANNELS.length));
  });
}

function spansOf(values: Float32Array): HeightSpan[] {
  return Array.from({ length: TABLE.columns }, (_, column) => {
    const lights = rowLights(values, column);
    const most = Math.max(...lights);
    const first = lights.findIndex((light) => light > EDGE.hem * most);
    const last = lights.findLastIndex((light) => light > EDGE.top * most);
    return {
      low: kmOfRow(Math.max(first - 1, 0)),
      high: kmOfRow(Math.min(last + 1, TABLE.rows - 1)),
    };
  });
}

function sumsOf(values: Float32Array): Float32Array {
  const channels = CHANNELS.length;
  const sums = new Float32Array(TABLE.columns * channels);
  for (let row = 1; row < TABLE.rows; row += 1) {
    const thick = kmOfRow(row) - kmOfRow(row - 1);
    for (let index = 0; index < sums.length; index += 1) {
      sums[index] += values[row * sums.length + index] * thick;
    }
  }
  return sums;
}

export function buildTable(): LightTable {
  const values = mixed(emissionTable());
  const halves = Uint16Array.from(values, (value) => DataUtils.toHalfFloat(value));
  const texture = new DataTexture(halves, TABLE.columns, TABLE.rows, RGBAFormat, HalfFloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  const spans = spansOf(values);
  const sums = sumsOf(values);
  const place = (column: number) => Math.round(clamp(column, 0, TABLE.columns - 1));
  return {
    texture,
    spanOf: (softest, hardest) => ({
      low: spans[place(hardest)].low,
      high: spans[place(softest)].high,
    }),
    toneOf(column, weights, into) {
      const start = place(column) * CHANNELS.length;
      into.setRGB(0, 0, 0);
      CHANNELS.forEach((channel, index) => {
        const much = sums[start + index] * weights[index];
        const [red, green, blue] = COLOURS[channel];
        into.r += red * much;
        into.g += green * much;
        into.b += blue * much;
      });
      return into;
    },
  };
}
