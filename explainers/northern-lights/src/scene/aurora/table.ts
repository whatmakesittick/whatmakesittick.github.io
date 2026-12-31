import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';
import type { Color } from 'three';
import { clamp, lerp } from '@core/math';
import { CHANNELS, COLOURS, TABLE, emissionTable, kmOfRow } from '../../model';
import type { ChannelValues } from '../../model';

const SPECTRUM = [
  { share: 0.62, energy: 1 },
  { share: 0.26, energy: 0.45 },
  { share: 0.12, energy: 0.14 },
] as const;

const COLUMNS_PER_E = (TABLE.columns - 1) / Math.log(TABLE.mostKeV / TABLE.leastKeV);

function mixed(single: Float32Array): Float32Array {
  const { rows, columns } = TABLE;
  const channels = CHANNELS.length;
  const values = new Float32Array(single.length);
  for (const { share, energy } of SPECTRUM) {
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
  setPurity(share: number): void;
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
  const single = emissionTable();
  const many = mixed(single);
  const now = new Uint16Array(single.length);
  const texture = new DataTexture(now, TABLE.columns, TABLE.rows, RGBAFormat, HalfFloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  const spans = spansOf(many);
  const sums = sumsOf(many);
  const place = (column: number) => Math.round(clamp(column, 0, TABLE.columns - 1));
  let purity = -1;
  return {
    texture,
    setPurity(share) {
      if (share === purity) return;
      purity = share;
      for (let index = 0; index < now.length; index += 1) {
        now[index] = DataUtils.toHalfFloat(lerp(many[index], single[index], share));
      }
      texture.needsUpdate = true;
    },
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
