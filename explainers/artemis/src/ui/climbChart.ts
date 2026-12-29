import { withAlpha } from '@core/color';
import { formatNumber } from '@core/format';
import { currentLanguage, t } from '@core/i18n';
import { FULL_TURN, clamp } from '@core/math';
import { CanvasSurface, canvasFont, widestText } from '@core/ui/canvasSurface';
import type { CanvasFrame } from '@core/ui/canvasSurface';
import type { Disposer } from '@core/ui/disposers';
import { requireElement } from '@core/ui/dom';
import { watchShallowLocalized } from '@core/ui/subscribe';
import type { Run, StagingId } from '../ids';
import { FLIGHT, KEPT, MINUTE, MOMENTS, NEEDED_KMH, placeAt } from '../model';
import { liveSeconds } from '../state';
import type { ArtemisStore } from '../state';
import { THEME } from '../theme';
import { formatSpeed } from './format';

const CHART_CANVAS = '[data-climb-chart]';
const CANVAS = { width: 360, height: 240 } as const;

export const CHART_END = 614;
const TOP_KMH = 30_000;
const SPEED_TICKS = [0, 10_000, 20_000, 30_000] as const;
const MINUTE_TICKS = [2, 4, 6, 8, 10] as const;
const SAMPLE_SECONDS = 2;

const PAD = { right: 6, top: 30, bottom: 24 } as const;
const FONT_PX = 12;
const TEXT_GAP = 6;
const TICK_LENGTH = 5;
const LINE_WIDTH = 1;
const CURVE_WIDTH = 2.5;
const NEED_DASH = [5, 4] as const;
const DOT_RADIUS = 4.5;
const DOT_RING = 2;

const GRID_ALPHA = 0.18;
const STRONG_ALPHA = 0.6;
export const OTHER_ALPHA = 0.35;

export const CHART_COLORS = {
  ground: THEME.background,
  grid: withAlpha(THEME.muted, GRID_ALPHA),
  strong: withAlpha(THEME.muted, STRONG_ALPHA),
  text: THEME.muted,
  need: THEME.text,
} as const;

type Spot = readonly [seconds: number, kmh: number];
type Side = 'above' | 'below';

export interface ChartCurve {
  readonly run: Run;
  readonly end: number;
  readonly color: string;
  readonly nameKey: string;
  readonly nameSide: Side;
  readonly points: readonly Spot[];
}

export interface ChartMoment {
  readonly staging: StagingId;
  readonly seconds: number;
}

export interface Plot {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

function sampled(run: Run, end: number): readonly Spot[] {
  const count = Math.ceil(end / SAMPLE_SECONDS);
  return Array.from({ length: count + 1 }, (_, index) => {
    const seconds = Math.min(index * SAMPLE_SECONDS, end);
    return [seconds, placeAt(seconds, run).speedKmh] as const;
  });
}

function chartCurve(run: Run, end: number, look: Omit<ChartCurve, 'run' | 'end' | 'points'>) {
  return { run, end, ...look, points: sampled(run, end) };
}

let curves: Readonly<Record<StagingId, ChartCurve>> | undefined;

export function chartCurves(): Readonly<Record<StagingId, ChartCurve>> {
  curves ??= {
    drop: chartCurve(FLIGHT, MOMENTS.core, {
      color: THEME.path,
      nameKey: 'chapters.keep.lineDrop',
      nameSide: 'above',
    }),
    keep: chartCurve(KEPT, CHART_END, {
      color: THEME.kept,
      nameKey: 'chapters.keep.lineKeep',
      nameSide: 'below',
    }),
  };
  return curves;
}

export function xOf({ left, right }: Plot, seconds: number): number {
  return left + (seconds / CHART_END) * (right - left);
}

export function yOf({ top, bottom }: Plot, kmh: number): number {
  return bottom - (kmh / TOP_KMH) * (bottom - top);
}

function plotOf(context: CanvasRenderingContext2D, { width, height }: CanvasFrame): Plot {
  const names = SPEED_TICKS.slice(0, -1).map((kmh) => formatNumber(kmh));
  return {
    left: widestText(context, names) + TEXT_GAP,
    right: width - PAD.right,
    top: PAD.top,
    bottom: height - PAD.bottom,
  };
}

function line(context: CanvasRenderingContext2D, from: Spot, to: Spot): void {
  context.beginPath();
  context.moveTo(...from);
  context.lineTo(...to);
  context.stroke();
}

function paintSpeeds(context: CanvasRenderingContext2D, plot: Plot): void {
  const { left, right } = plot;
  context.lineWidth = LINE_WIDTH;
  context.fillStyle = CHART_COLORS.text;
  SPEED_TICKS.forEach((kmh) => {
    const y = yOf(plot, kmh);
    context.strokeStyle = kmh === 0 ? CHART_COLORS.strong : CHART_COLORS.grid;
    line(context, [left, y], [right, y]);
    if (kmh === TOP_KMH) {
      context.textAlign = 'left';
      context.textBaseline = 'bottom';
      context.fillText(formatSpeed(kmh), 0, y - TEXT_GAP);
      return;
    }
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    context.fillText(formatNumber(kmh), left - TEXT_GAP, y);
  });
}

function paintMinutes(context: CanvasRenderingContext2D, plot: Plot): void {
  const names = MINUTE_TICKS.map((value) =>
    t('units.minutesShort', { value: formatNumber(value) }),
  );
  const room = xOf(plot, MINUTE_TICKS[0] * MINUTE) - plot.left;
  const widest = widestText(context, names);
  const every = widest + TEXT_GAP > room ? 2 : 1;
  const furthest = plot.right + PAD.right - widest / 2;
  context.strokeStyle = CHART_COLORS.strong;
  context.textAlign = 'center';
  context.textBaseline = 'top';
  MINUTE_TICKS.forEach((minutes, index) => {
    const x = xOf(plot, minutes * MINUTE);
    line(context, [x, plot.bottom], [x, plot.bottom + TICK_LENGTH]);
    if (index % every !== 0) return;
    context.fillText(names[index], Math.min(x, furthest), plot.bottom + TICK_LENGTH + 2);
  });
}

function paintNeed(context: CanvasRenderingContext2D, plot: Plot): void {
  const y = yOf(plot, NEEDED_KMH);
  context.strokeStyle = CHART_COLORS.need;
  context.lineWidth = LINE_WIDTH;
  context.setLineDash([...NEED_DASH]);
  line(context, [plot.left, y], [plot.right, y]);
  context.setLineDash([]);
  context.fillStyle = CHART_COLORS.need;
  context.textAlign = 'left';
  context.textBaseline = 'top';
  context.fillText(t('chapters.keep.need'), plot.left + TEXT_GAP, y + TEXT_GAP);
}

function speedAt(curve: ChartCurve, seconds: number): number {
  return placeAt(clamp(seconds, 0, curve.end), curve.run).speedKmh;
}

function paintName(context: CanvasRenderingContext2D, plot: Plot, curve: ChartCurve): void {
  const name = t(curve.nameKey);
  const above = curve.nameSide === 'above';
  const share = context.measureText(name).width / (plot.right - plot.left);
  const starts = above ? curve.end : CHART_END * (1 - share);
  const height = yOf(plot, speedAt(curve, starts));
  const y = above ? Math.min(height, plot.top) - TEXT_GAP : height + TEXT_GAP;
  context.fillStyle = curve.color;
  context.textAlign = 'right';
  context.textBaseline = above ? 'bottom' : 'top';
  context.fillText(name, plot.right, y);
}

function paintCurve(context: CanvasRenderingContext2D, plot: Plot, curve: ChartCurve): void {
  context.strokeStyle = curve.color;
  context.lineWidth = CURVE_WIDTH;
  context.lineJoin = 'round';
  context.beginPath();
  curve.points.forEach(([seconds, kmh], index) => {
    const [x, y] = [xOf(plot, seconds), yOf(plot, kmh)];
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();
}

export function dotOf(curve: ChartCurve, seconds: number): Spot {
  const now = clamp(seconds, 0, curve.end);
  return [now, speedAt(curve, now)];
}

function paintDot(
  context: CanvasRenderingContext2D,
  plot: Plot,
  curve: ChartCurve,
  seconds: number,
): void {
  const [now, kmh] = dotOf(curve, seconds);
  [
    { radius: DOT_RADIUS + DOT_RING, color: CHART_COLORS.ground },
    { radius: DOT_RADIUS, color: curve.color },
  ].forEach(({ radius, color }) => {
    context.beginPath();
    context.arc(xOf(plot, now), yOf(plot, kmh), radius, 0, FULL_TURN);
    context.fillStyle = color;
    context.fill();
  });
}

export function paintClimbChart(
  context: CanvasRenderingContext2D,
  frame: CanvasFrame,
  { staging, seconds }: ChartMoment,
): void {
  context.font = canvasFont(frame, FONT_PX);
  const plot = plotOf(context, frame);
  const { [staging]: chosen, [staging === 'keep' ? 'drop' : 'keep']: other } = chartCurves();
  paintSpeeds(context, plot);
  paintMinutes(context, plot);
  paintNeed(context, plot);
  context.globalAlpha = OTHER_ALPHA;
  paintCurve(context, plot, other);
  context.globalAlpha = 1;
  paintCurve(context, plot, chosen);
  [other, chosen].forEach((curve) => paintName(context, plot, curve));
  paintDot(context, plot, chosen, seconds);
}

export class ClimbChartView {
  private readonly surface: CanvasSurface;
  private painted: (ChartMoment & { language: string }) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    Object.assign(canvas, CANVAS);
    this.surface = new CanvasSurface(canvas);
  }

  draw({ staging, seconds }: ChartMoment): void {
    const language = currentLanguage();
    const { painted } = this;
    const same =
      painted?.staging === staging && painted.seconds === seconds && painted.language === language;
    if (same) return;
    this.painted = { staging, seconds, language };
    this.surface.paint((context, frame) => paintClimbChart(context, frame, { staging, seconds }));
  }

  dispose(): void {
    this.surface.dispose();
  }
}

export function mountClimbChart(root: ParentNode, store: ArtemisStore): Disposer {
  const view = new ClimbChartView(requireElement<HTMLCanvasElement>(root, CHART_CANVAS));
  const stopWatching = watchShallowLocalized(
    store,
    (state) => [state.staging, clamp(liveSeconds(state), 0, CHART_END)] as const,
    ([staging, seconds]) => view.draw({ staging, seconds }),
  );
  return () => {
    stopWatching();
    view.dispose();
  };
}
