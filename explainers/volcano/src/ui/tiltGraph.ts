import { withAlpha } from '@core/color';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { canvasFont, widestText } from '@core/ui/canvasSurface';
import type { CanvasFrame } from '@core/ui/canvasSurface';
import type { Disposer } from '@core/ui/disposers';
import { requireElement } from '@core/ui/dom';
import { watchLocalized } from '@core/ui/subscribe';
import { shortDayText } from '../dates';
import {
  CYCLE,
  LEVEL_URAD,
  MINUTES_PER_DAY,
  PAUSE_DAYS,
  PAUSE_START,
  START_BAND,
  minutesAt,
  minutesOfDay,
  tiltAt,
} from '../model';
import type { Forecast, Knots } from '../model';
import { liveForecast, liveMinutes } from '../state';
import type { VolcanoStore } from '../state';
import { THEME } from '../theme';
import { fillDot, strokeLine } from '@core/ui/canvasPen';
import type { Spot } from '@core/ui/canvasPen';
import { fitToShownHeight } from '@core/ui/fittedSurface';

const GRAPH_CANVAS = '[data-graph="tilt"] canvas';

export const GRAPH_DAYS = { first: -0.6, last: 27.4 } as const;
export const GRAPH_TILT = { lowest: -4, highest: 38 } as const;

const TILT_TICKS = [0, 10, 20, 30] as const;
const DAY_TICKS = [1, 8, 15, 22] as const;

const EARLIER_FOUNTAIN: Knots = [
  [-1, LEVEL_URAD],
  [-0.11, LEVEL_URAD],
];
const LATER_READINGS: Knots = [
  [22.55, -0.5],
  [22.8, 1],
  [23.8, 5.1],
  [26.8, 8.8],
  [27.4, 9.6],
];
const PAUSE_STEP = 60;
const EPISODE_STEP = 5;

const PAD = { right: 8, top: 24, bottom: 24 } as const;
const FONT_PX = 12;
const TEXT_GAP = 6;
const TICK_LENGTH = 5;
const WIDTH = { thin: 1, line: 2, curve: 2.5 } as const;
const LINE_DASH = [6, 4] as const;
const LEVEL_DASH = [2, 4] as const;
const DOT = { reading: 2.2, now: 4.5, ring: 2 } as const;
const ALPHA = { grid: 0.18, strong: 0.6, band: 0.1, window: 0.24, later: 0.35 } as const;

export interface GraphMoment {
  readonly minutes: number;
  readonly forecast: Forecast | null;
}

export interface Plot {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

type Pen = (knot: readonly [day: number, tilt: number]) => Spot;

export function dayOf(minutes: number): number {
  return minutes / MINUTES_PER_DAY + PAUSE_DAYS;
}

export function xOf({ left, right }: Plot, day: number): number {
  const { first, last } = GRAPH_DAYS;
  return left + ((day - first) / (last - first)) * (right - left);
}

export function yOf({ top, bottom }: Plot, tilt: number): number {
  const { lowest, highest } = GRAPH_TILT;
  return bottom - ((tilt - lowest) / (highest - lowest)) * (bottom - top);
}

function sampled(from: number, to: number, step: number): number[] {
  return Array.from({ length: Math.ceil((to - from) / step) }, (_, index) => from + index * step);
}

const SAMPLES: Knots = [
  ...sampled(PAUSE_START, 0, PAUSE_STEP),
  ...sampled(0, minutesAt(CYCLE), EPISODE_STEP),
].map((minutes) => [minutes, tiltAt(minutes)]);

export function measuredUntil(minutes: number): Knots {
  const pause = SAMPLES.filter(([at]) => at < minutes).map(
    ([at, tilt]) => [dayOf(at), tilt] as const,
  );
  return [...EARLIER_FOUNTAIN, ...pause, [dayOf(minutes), tiltAt(minutes)]];
}

function stillToCome(minutes: number): Knots {
  const rest = SAMPLES.filter(([at]) => at > minutes).map(
    ([at, tilt]) => [dayOf(at), tilt] as const,
  );
  return [[dayOf(minutes), tiltAt(minutes)], ...rest, ...LATER_READINGS];
}

function readingsUntil(minutes: number): Knots {
  const lastDay = Math.min(PAUSE_DAYS - 1, Math.floor(dayOf(minutes) + 1e-6));
  return Array.from({ length: Math.max(0, lastDay) }, (_, index) => {
    const day = index + 1;
    return [day, tiltAt(minutesOfDay(day))];
  });
}

function plotOf(context: CanvasRenderingContext2D, { width, height }: CanvasFrame): Plot {
  const names = TILT_TICKS.map((tilt) => formatNumber(tilt));
  return {
    left: widestText(context, names) + TEXT_GAP,
    right: width - PAD.right,
    top: PAD.top,
    bottom: height - PAD.bottom,
  };
}

function unitName(): string {
  return t('units.tilt', { value: '' }).trim();
}

function paintTilts(context: CanvasRenderingContext2D, plot: Plot): void {
  context.lineWidth = WIDTH.thin;
  context.fillStyle = THEME.muted;
  context.textAlign = 'right';
  context.textBaseline = 'middle';
  TILT_TICKS.forEach((tilt) => {
    const y = yOf(plot, tilt);
    context.strokeStyle = withAlpha(THEME.muted, tilt === 0 ? ALPHA.strong : ALPHA.grid);
    strokeLine(context, [
      [plot.left, y],
      [plot.right, y],
    ]);
    context.fillText(formatNumber(tilt), plot.left - TEXT_GAP, y);
  });
  context.textAlign = 'left';
  context.textBaseline = 'bottom';
  context.fillText(unitName(), 0, plot.top - TEXT_GAP / 2);
}

function paintDays(context: CanvasRenderingContext2D, plot: Plot): void {
  context.strokeStyle = withAlpha(THEME.muted, ALPHA.strong);
  context.textAlign = 'center';
  context.textBaseline = 'top';
  DAY_TICKS.forEach((day) => {
    const x = xOf(plot, day);
    strokeLine(context, [
      [x, plot.bottom],
      [x, plot.bottom + TICK_LENGTH],
    ]);
    context.fillText(shortDayText(minutesOfDay(day)), x, plot.bottom + TICK_LENGTH + 2);
  });
}

function paintBand(context: CanvasRenderingContext2D, plot: Plot): void {
  const [low, high] = START_BAND.map((tilt) => yOf(plot, tilt));
  context.fillStyle = withAlpha(THEME.level, ALPHA.band);
  context.fillRect(plot.left, high, plot.right - plot.left, low - high);
  context.strokeStyle = THEME.level;
  context.lineWidth = WIDTH.thin;
  const y = yOf(plot, LEVEL_URAD);
  strokeLine(
    context,
    [
      [plot.left, y],
      [plot.right, y],
    ],
    LEVEL_DASH,
  );
}

function paintWindow(context: CanvasRenderingContext2D, plot: Plot, { from, to }: Forecast): void {
  const [left, right] = [xOf(plot, from), xOf(plot, to)];
  context.fillStyle = withAlpha(THEME.window, ALPHA.window);
  context.fillRect(left, plot.top, right - left, plot.bottom - plot.top);
}

function paintForecast(context: CanvasRenderingContext2D, pen: Pen, { line }: Forecast): void {
  context.strokeStyle = THEME.line;
  context.lineWidth = WIDTH.line;
  strokeLine(context, line.map(pen), LINE_DASH);
}

function paintStart(context: CanvasRenderingContext2D, plot: Plot): void {
  const x = xOf(plot, PAUSE_DAYS);
  context.strokeStyle = THEME.start;
  context.lineWidth = WIDTH.line;
  strokeLine(context, [
    [x, plot.top],
    [x, plot.bottom],
  ]);
  context.fillStyle = THEME.start;
  context.textBaseline = 'bottom';
  const name = t('chapters.forecast.real');
  const half = context.measureText(name).width / 2;
  context.textAlign = 'center';
  context.fillText(name, Math.min(x, plot.right + PAD.right - half), plot.top - TEXT_GAP / 2);
}

export function paintTiltGraph(
  context: CanvasRenderingContext2D,
  frame: CanvasFrame,
  { minutes, forecast }: GraphMoment,
): void {
  context.font = canvasFont(frame, FONT_PX);
  const plot = plotOf(context, frame);
  const pen: Pen = ([day, tilt]) => [xOf(plot, day), yOf(plot, tilt)];
  paintTilts(context, plot);
  paintDays(context, plot);
  paintBand(context, plot);
  if (forecast) paintWindow(context, plot, forecast);
  context.save();
  context.beginPath();
  context.rect(plot.left, 0, plot.right - plot.left, frame.height);
  context.clip();
  context.lineJoin = 'round';
  context.lineWidth = WIDTH.curve;
  if (forecast?.started) {
    context.strokeStyle = withAlpha(THEME.measured, ALPHA.later);
    strokeLine(context, stillToCome(minutes).map(pen));
  }
  context.strokeStyle = THEME.measured;
  strokeLine(context, measuredUntil(minutes).map(pen));
  if (forecast) paintForecast(context, pen, forecast);
  context.restore();
  readingsUntil(minutes).forEach((knot) =>
    fillDot(context, pen(knot), DOT.reading, THEME.measured),
  );
  if (forecast?.started) paintStart(context, plot);
  const now = pen([dayOf(minutes), tiltAt(minutes)]);
  fillDot(context, now, DOT.now + DOT.ring, THEME.background);
  fillDot(context, now, DOT.now, THEME.start);
}

export function mountTiltGraph(root: ParentNode, store: VolcanoStore): Disposer {
  const surface = fitToShownHeight(requireElement<HTMLCanvasElement>(root, GRAPH_CANVAS));
  const stopWatching = watchLocalized(
    store,
    ({ phase }) => phase,
    (phase) => {
      const moment = { minutes: liveMinutes({ phase }), forecast: liveForecast({ phase }) };
      surface.paint((context, frame) => paintTiltGraph(context, frame, moment));
    },
  );
  return () => {
    stopWatching();
    surface.dispose();
  };
}
