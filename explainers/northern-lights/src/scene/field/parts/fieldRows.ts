import { clamp, lerp, smoothstep } from '@core/math';
import type { Vec2 } from '../../../ids';
import { NOSE_RE } from '../../../model';
import type { FieldShape } from '../../../model';
import { FIELD } from '../../../theme';
import { POINTS } from '../constants';
import { curvedUnevenly } from '../curve';
import { toneOf } from '../lineSheet';
import type { LineSheet, Tone } from '../lineSheet';
import { onTheStage, traceField } from '../tracing';
import type { LineKind, TracedLine } from '../tracing';

const TONES: Readonly<Record<LineKind, Tone>> = {
  closed: toneOf(FIELD.closed),
  open: toneOf(FIELD.open),
  loop: toneOf(FIELD.jet),
  wind: toneOf(FIELD.windLine),
};
const HOT = toneOf(FIELD.snap);
const POWER: Readonly<Record<LineKind, number>> = {
  closed: 0.3,
  open: 0.17,
  loop: 0.42,
  wind: 0.3,
};
const HOT_GAIN = 4;
const WIDE: Readonly<Record<LineKind, number>> = { closed: 1, open: 0.62, loop: 1, wind: 0.8 };
const LOBE_FADES = { from: 2, to: 11, power: 0.3 } as const;
const HOT_ALL = 0.25;
const HOT_REACH_RE = 4.5;
const NEAR_EARTH = { from: 1, to: 3.2, power: 0.3 } as const;
const LOOSE = { least: 0.4, perRadius: 0.09, turn: 9 } as const;
const FAR_FADE = { start: 16, end: 60 } as const;

const xs = new Float32Array(POINTS);
const ys = new Float32Array(POINTS);

let measure = new Float32Array(1024);

function sizeOf(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

function between(from: Vec2, to: Vec2): number {
  return sizeOf(to[0] - from[0], to[1] - from[1]);
}

function measured(points: readonly Vec2[]): number {
  if (measure.length < points.length) measure = new Float32Array(points.length * 2);
  let [wasX, wasY] = [0, 0];
  measure[0] = 0;
  for (let index = 1; index < points.length; index += 1) {
    const [x, y] = [
      points[index][0] - points[index - 1][0],
      points[index][1] - points[index - 1][1],
    ];
    const size = Math.max(sizeOf(x, y), 1e-6);
    const turn = index === 1 ? 0 : Math.abs(wasX * (y / size) - wasY * (x / size));
    const reach = sizeOf(points[index][0], points[index][1]);
    measure[index] =
      measure[index - 1] + size / (LOOSE.least + LOOSE.perRadius * reach) + turn * LOOSE.turn;
    [wasX, wasY] = [x / size, y / size];
  }
  return measure[points.length - 1];
}

function resample(points: readonly Vec2[], noseRe: number): void {
  const last = points.length - 1;
  const whole = measured(points);
  let index = 0;
  for (let point = 0; point < POINTS; point += 1) {
    const goal = (point / (POINTS - 1)) * whole;
    while (index < last - 1 && measure[index + 1] < goal) index += 1;
    const gap = Math.max(measure[index + 1] - measure[index], 1e-6);
    const share = clamp((goal - measure[index]) / gap, 0, 1);
    const [before, from, to, after] = [
      points[Math.max(index - 1, 0)],
      points[index],
      points[index + 1],
      points[Math.min(index + 2, last)],
    ];
    const gaps = [between(before, from), between(from, to), between(to, after)] as const;
    const [x, y] = onTheStage(
      [
        curvedUnevenly([before[0], from[0], to[0], after[0]], gaps, share),
        curvedUnevenly([before[1], from[1], to[1], after[1]], gaps, share),
      ],
      noseRe,
    );
    xs[point] = x;
    ys[point] = y;
  }
}

function mixed(tone: Tone, share: number): Tone {
  return [lerp(tone[0], HOT[0], share), lerp(tone[1], HOT[1], share), lerp(tone[2], HOT[2], share)];
}

function drawRow(
  sheet: LineSheet,
  row: number,
  line: TracedLine,
  knot: Vec2,
  noseRe: number,
): void {
  resample(line.points, noseRe);
  const beat = line.night && (line.kind === 'closed' || line.kind === 'open') ? line.beat : 0;
  const isLobe = line.kind === 'open';
  const tone = TONES[line.kind];
  for (let point = 0; point < POINTS; point += 1) {
    const [x, y] = [xs[point], ys[point]];
    const reach = sizeOf(x, y);
    const close = Math.exp(-sizeOf(x - knot[0], y - knot[1]) / HOT_REACH_RE);
    const hot = line.hot * (HOT_ALL + (1 - HOT_ALL) * close);
    const near = lerp(NEAR_EARTH.power, 1, smoothstep(reach, NEAR_EARTH.from, NEAR_EARTH.to));
    const far = 1 - smoothstep(x, FAR_FADE.start, FAR_FADE.end);
    const aside = isLobe ? Math.abs(y - onTheStage([-Math.max(x, 0), 0], noseRe)[1]) : 0;
    const lobe = lerp(1, LOBE_FADES.power, smoothstep(aside, LOBE_FADES.from, LOBE_FADES.to));
    sheet.place(row, point, x, y, 0, beat);
    sheet.paint(
      row,
      point,
      mixed(tone, hot * 0.8),
      POWER[line.kind] * (1 + HOT_GAIN * hot) * near * far * lobe,
      lerp(WIDE[line.kind], 1, hot),
    );
  }
}

export function drawField(sheet: LineSheet, shape: FieldShape): void {
  const { noseRe } = shape;
  const knot = onTheStage([(-shape.xLineRe * noseRe) / NOSE_RE, 0], noseRe);
  traceField(shape).forEach((line, row) => {
    if (line) drawRow(sheet, row, line, knot, noseRe);
    else sheet.hide(row);
  });
}
