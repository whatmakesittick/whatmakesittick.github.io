import type { Scene } from 'three';
import { FEET, NOSE_RE } from '../../../model';
import { LAYERS, POINTS, SIDE_PLANES_RE, SIDE_POINTS } from '../constants';
import { GLOWING, drawn, instancedOf, level, quad, ribbon, shaded } from '../context';
import type { FieldContext } from '../context';
import { LineSheet } from '../lineSheet';
import { ARROW_FRAGMENT, ARROW_VERTEX, LINE_FRAGMENT, LINE_VERTEX } from '../shaders/lines';
import { FIELD_ROWS, ROWS_A_FOOT } from '../tracing';
import { RING_ROWS } from './ringRows';
import { WIND_ROWS } from './windRows';

export const FIRST_ROW = {
  field: 0,
  wind: FIELD_ROWS,
  ring: FIELD_ROWS + WIND_ROWS,
} as const;
const ROWS = FIELD_ROWS + WIND_ROWS + RING_ROWS;

const WIDE_RE = { main: 0.044, side: 0.042, ring: 0.03 } as const;
const SIDE_POWER = { near: 0.26, far: 0.13 } as const;
const ARROW_RE = 0.3;
const FAR_PLANE_RE = 10;
const CLOSED_FROM_DEG = 13;
const FIELD_ARROWS = [
  [1, 0.5],
  [3, 0.3],
  [5, 0.5],
  [9, 0.42],
  [11, 0.4],
  [14, 0.3],
] as const;

function arrowsOnTheWind(): number[] {
  return Array.from({ length: WIND_ROWS }, (_, row) => {
    const way = row % 2 === 0 ? -1 : 1;
    return [0.62, 0.82].flatMap((share) => [FIRST_ROW.wind + row, share * (POINTS - 1), way, 0]);
  }).flat();
}

function arrowsOnTheField(): number[] {
  return FIELD_ARROWS.flatMap(([foot, share]) =>
    [0, 1].flatMap((half) => [
      foot * ROWS_A_FOOT + half,
      share * (POINTS - 1),
      half === 0 ? -1 : 1,
      1,
    ]),
  );
}

function sideRows(): number[] {
  return SIDE_PLANES_RE.flatMap((plane, at) => {
    const isFar = Math.abs(plane) > FAR_PLANE_RE;
    const [power, rows] = isFar
      ? [SIDE_POWER.far, ROWS_A_FOOT - 1]
      : [SIDE_POWER.near, ROWS_A_FOOT];
    const feet = FEET.map((_, foot) => foot).filter((foot) => {
      const isClosed = FEET[foot].fromPoleDeg > CLOSED_FROM_DEG;
      return isClosed ? (foot + at) % 2 === 0 : !isFar && foot % 3 === at % 2;
    });
    return feet.flatMap((foot) =>
      Array.from({ length: rows }, (_, row) => [foot * ROWS_A_FOOT + row, plane, power, 1]).flat(),
    );
  });
}

export interface Lines {
  readonly sheet: LineSheet;
  readonly uLines: { value: number };
  readonly uSouth: { value: number };
  readonly uFront: { value: number };
  readonly uKnotRe: { value: number };
  readonly uFlash: { value: number };
}

export function buildLines(context: FieldContext, scene: Scene): Lines {
  const sheet = new LineSheet(ROWS);
  context.tracker.track(sheet.texture);
  const uSheet = { value: sheet.texture };
  const [uLines, uSouth, uFlash] = [level(1), level(1), level()];
  const [uFront, uKnotRe] = [level(NOSE_RE), level(NOSE_RE)];
  const material = (wide: number, points: number, shown = uLines) =>
    shaded(
      context,
      {
        uSheet,
        uLines: shown,
        uFront,
        uKnotRe,
        uFlash,
        uWide: level(wide),
        uStride: level((POINTS - 1) / (points - 1)),
      },
      { vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT, ...GLOWING },
    );
  const rows = (from: number, count: number) =>
    Array.from({ length: count }, (_, row) => [from + row, 0, 1, 0]).flat();
  const main = instancedOf(ribbon(POINTS), { aLine: [4, rows(0, FIELD_ROWS + WIND_ROWS)] });
  scene.add(drawn(context, main, material(WIDE_RE.main, POINTS), 'lines', LAYERS.lines));

  const ring = instancedOf(ribbon(POINTS), { aLine: [4, rows(FIRST_ROW.ring, RING_ROWS)] });
  scene.add(drawn(context, ring, material(WIDE_RE.ring, POINTS, level(1)), 'ring', LAYERS.arrows));

  const side = instancedOf(ribbon(SIDE_POINTS), { aLine: [4, sideRows()] });
  scene.add(drawn(context, side, material(WIDE_RE.side, SIDE_POINTS), 'sides', LAYERS.sides));

  const arrows = instancedOf(quad(), {
    aArrow: [4, [...arrowsOnTheWind(), ...arrowsOnTheField()]],
  });
  const pointed = shaded(
    context,
    { uSheet, uLines, uSouth, uSize: level(ARROW_RE) },
    { vertexShader: ARROW_VERTEX, fragmentShader: ARROW_FRAGMENT, ...GLOWING },
  );
  scene.add(drawn(context, arrows, pointed, 'arrows', LAYERS.arrows));
  return { sheet, uLines, uSouth, uFront, uKnotRe, uFlash };
}
