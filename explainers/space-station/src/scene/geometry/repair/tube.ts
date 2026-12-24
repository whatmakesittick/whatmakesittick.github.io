import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import { createFrame } from './path';
import type { Path } from './path';
import { surfaceGeometry } from './surface';

export interface TubeSpec {
  readonly path: Path;
  readonly rows: number;
  readonly cols: number;
  readonly tile: number;
  readonly from?: number;
  readonly to?: number;
  radius(distance: number, angle: number): number;
  flat?(distance: number): number;
  height?(distance: number, angle: number): number;
  shade?(distance: number, angle: number): readonly [number, number, number];
}

const frame = createFrame();

export function tubeGeometry(spec: TubeSpec): BufferGeometry {
  const { path, rows, cols, tile, from = 0, to = path.length } = spec;
  const place = (u: number) => from + (to - from) * u;
  const middle = spec.radius((from + to) / 2, 0);
  const turns = Math.max(1, Math.round((FULL_TURN * middle) / tile));
  return surfaceGeometry({
    rows,
    cols,
    closed: true,
    point: (u, v, out) => {
      const distance = place(u);
      const angle = v * FULL_TURN;
      const radius = spec.radius(distance, angle);
      path.at(distance, frame);
      out
        .copy(frame.center)
        .addScaledVector(frame.inner, Math.cos(angle) * radius * (spec.flat?.(distance) ?? 1))
        .addScaledVector(frame.side, Math.sin(angle) * radius);
    },
    uv: (u, v) => [v * turns, place(u) / tile],
    height: spec.height && ((u, v) => spec.height?.(place(u), v * FULL_TURN) ?? 0),
    shade: spec.shade && ((u, v) => spec.shade?.(place(u), v * FULL_TURN) ?? [1, 1, 1]),
  });
}
