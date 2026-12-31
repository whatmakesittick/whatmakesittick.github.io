import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGFormat } from 'three';
import { clamp, lerp } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { NOSE_RE, SHOCK_RE, edgeRe } from '../../model';

export const FLOW = { from: -4, to: 10, columns: 256, rows: 48, widest: 3.4 } as const;

const SHOCK_AT = SHOCK_RE / NOSE_RE;
const SUBSTEPS = 3;
const ROWS_A_TURN = 6;
const HUGS = 0.6;
const PROFILE = { steps: 400, most: 3.02 } as const;

type Pair = [along: number, wide: number];

function windSpeed(along: number, wide: number): Pair {
  const reach = Math.hypot(along, wide);
  const isBeforeTheShock = reach > edgeRe(SHOCK_AT, Math.atan2(wide, -along));
  if (isBeforeTheShock) return [1, 0];
  const push = 1 / Math.max(reach, 1e-3) ** 3;
  return [Math.max(1 + along * push, 0), wide * push];
}

function advance([along, wide]: Pair, step: number): Pair {
  const [first, second] = windSpeed(along, wide);
  const [faster, wider] = windSpeed(along + (first * step) / 2, wide + (second * step) / 2);
  return [along + faster * step, wide + wider * step];
}

function edgeProfile(): readonly Pair[] {
  return Array.from({ length: PROFILE.steps + 1 }, (_, index) => {
    const angle = (index / PROFILE.steps) * PROFILE.most;
    const reach = edgeRe(1, angle);
    return [-reach * Math.cos(angle), reach * Math.sin(angle)];
  });
}

const EDGE_PROFILE = edgeProfile();

function edgeWidth(along: number): number {
  const next = EDGE_PROFILE.findIndex(([at]) => at >= along);
  if (next === 0) return 0;
  if (next < 0) return EDGE_PROFILE[PROFILE.steps][1];
  const [[fromAt, fromWide], [toAt, toWide]] = [EDGE_PROFILE[next - 1], EDGE_PROFILE[next]];
  return lerp(fromWide, toWide, (along - fromAt) / (toAt - fromAt));
}

function streamWidth(along: number): number {
  let wide = 1;
  for (let round = 0; round < 12; round += 1) {
    wide = Math.sqrt(Math.max(2 * (1 + along / Math.hypot(along, wide)), 0));
  }
  return along < -1 ? 0 : wide;
}

export interface Flow {
  readonly texture: DataTexture;
  place(free: number, impact: number): Pair;
}

export function* buildFlow(): Steps<Flow> {
  const { from, to, columns, rows, widest } = FLOW;
  const values = new Float32Array(columns * rows * 2);
  const step = (to - from) / (columns - 1);
  const correction = Float32Array.from({ length: columns * 2 }, (_, column) => {
    const along = from + (column / 2) * step;
    return along < -1 ? 0 : edgeWidth(along) - streamWidth(along);
  });
  const correctionAt = (along: number): number =>
    correction[clamp(Math.round(((along - from) / step) * 2), 0, columns * 2 - 1)];
  yield;
  for (let row = 0; row < rows; row += 1) {
    const impact = widest * (row / (rows - 1)) ** 2;
    let at: Pair = [from, impact];
    for (let column = 0; column < columns; column += 1) {
      const [along, wide] = at;
      const index = (row * columns + column) * 2;
      const away = Math.max(wide - streamWidth(along), 0);
      values[index] = from + column * step - along;
      values[index + 1] = wide - impact + correctionAt(along) * Math.exp(-away / HUGS);
      for (let small = 0; small < SUBSTEPS; small += 1) at = advance(at, step / SUBSTEPS);
    }
    if (row % ROWS_A_TURN === 0) yield;
  }
  const texture = new DataTexture(
    Uint16Array.from(values, (value) => DataUtils.toHalfFloat(value)),
    columns,
    rows,
    RGFormat,
    HalfFloatType,
  );
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;

  const read = (column: number, row: number, channel: number): number =>
    values[(row * columns + column) * 2 + channel];
  return {
    texture,
    place(free, impact) {
      const across = clamp((free - from) / step, 0, columns - 1.001);
      const down = clamp(Math.sqrt(Math.abs(impact) / widest) * (rows - 1), 0, rows - 1.001);
      const [column, row] = [Math.floor(across), Math.floor(down)];
      const [lag, push] = [0, 1].map((channel) =>
        lerp(
          lerp(read(column, row, channel), read(column + 1, row, channel), across - column),
          lerp(read(column, row + 1, channel), read(column + 1, row + 1, channel), across - column),
          down - row,
        ),
      );
      return [free - lag, Math.abs(impact) + push];
    },
  };
}
