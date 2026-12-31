import { clamp, lerp, smoothstep } from '@core/math';
import type { Vec2 } from '../../../ids';
import { NOSE_RE } from '../../../model';
import type { FieldShape } from '../../../model';
import { FIELD } from '../../../theme';
import { POINTS } from '../constants';
import { curved } from '../curve';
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
const BEATS = 100;
const NEAR_EARTH = { from: 1, to: 3.2, power: 0.3 } as const;
const LOOSE = { least: 0.4, perRadius: 0.09, turn: 9 } as const;
const FAR_FADE = { start: 16, end: 60 } as const;

const xs = new Float32Array(POINTS);
const ys = new Float32Array(POINTS);
const along = new Float32Array(POINTS);

let measure = new Float32Array(1024);

function measured(points: readonly Vec2[]): number {
  if (measure.length < points.length) measure = new Float32Array(points.length * 2);
  let [wasX, wasY] = [0, 0];
  measure[0] = 0;
  for (let index = 1; index < points.length; index += 1) {
    const [x, y] = [
      points[index][0] - points[index - 1][0],
      points[index][1] - points[index - 1][1],
    ];
    const size = Math.max(Math.hypot(x, y), 1e-6);
    const turn = index === 1 ? 0 : Math.abs(wasX * (y / size) - wasY * (x / size));
    const reach = Math.hypot(points[index][0], points[index][1]);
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
    const [x, y] = onTheStage(
      [
        curved(before[0], from[0], to[0], after[0], share),
        curved(before[1], from[1], to[1], after[1], share),
      ],
      noseRe,
    );
    xs[point] = x;
    ys[point] = y;
    along[point] =
      point === 0 ? 0 : along[point - 1] + Math.hypot(x - xs[point - 1], y - ys[point - 1]);
  }
}

function nearestTo([x, y]: Vec2): number {
  let [nearest, least] = [0, Infinity];
  for (let point = 0; point < POINTS; point += 1) {
    const away = (xs[point] - x) ** 2 + (ys[point] - y) ** 2;
    if (away < least) [nearest, least] = [point, away];
  }
  return nearest;
}

function mixed(tone: Tone, share: number): Tone {
  return [0, 1, 2].map((index) => tone[index] + (HOT[index] - tone[index]) * share) as [
    number,
    number,
    number,
  ];
}

function drawRow(
  sheet: LineSheet,
  row: number,
  line: TracedLine,
  knot: Vec2,
  noseRe: number,
): void {
  resample(line.points, noseRe);
  const apex = nearestTo(knot);
  const whole = along[POINTS - 1];
  const isClosed = line.kind === 'closed';
  const isPulsed = line.night && (isClosed || line.kind === 'open') && line.beat > 0.01;
  const beat = Math.round(line.beat * BEATS);
  const isLobe = line.kind === 'open';
  const tone = TONES[line.kind];
  for (let point = 0; point < POINTS; point += 1) {
    const [x, y] = [xs[point], ys[point]];
    const isFootSide = point <= apex || isClosed;
    const side = point <= apex ? along[apex] : whole - along[apex];
    const share = Math.abs(along[point] - along[apex]) / Math.max(side, 1e-3);
    const reach = Math.hypot(x, y);
    const close = Math.exp(-Math.hypot(x - knot[0], y - knot[1]) / HOT_REACH_RE);
    const hot = line.hot * (HOT_ALL + (1 - HOT_ALL) * close);
    const near = lerp(NEAR_EARTH.power, 1, smoothstep(reach, NEAR_EARTH.from, NEAR_EARTH.to));
    const far = 1 - smoothstep(x, FAR_FADE.start, FAR_FADE.end);
    const aside = isLobe ? Math.abs(y - onTheStage([-Math.max(x, 0), 0], noseRe)[1]) : 0;
    const lobe = lerp(1, LOBE_FADES.power, smoothstep(aside, LOBE_FADES.from, LOBE_FADES.to));
    sheet.place(row, point, x, y, 0, isPulsed && isFootSide ? beat + Math.min(share, 0.999) : -1);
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
