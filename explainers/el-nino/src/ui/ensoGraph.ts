import { withAlpha } from '@core/color';
import { formatNumber } from '@core/format';
import { currentLanguage, t } from '@core/i18n';
import { FULL_TURN } from '@core/math';
import { CanvasSurface, canvasFont } from '@core/ui/canvasSurface';
import type { CanvasFrame } from '@core/ui/canvasSurface';
import type { Disposer } from '@core/ui/disposers';
import { requireElement } from '@core/ui/dom';
import { watchShallowLocalized } from '@core/ui/subscribe';
import type { YearId } from '../ids';
import { CYCLE_MONTHS, FIRST_YEAR, MONTHS_PER_YEAR } from '../model/calendar';
import type { ElNinoStore } from '../state';
import { THEME } from '../theme';
import { SAMPLES_PER_MONTH, curvesOf, graphedYear, valueAt } from './ensoCurves';
import type { EnsoCurves } from './ensoCurves';

const GRAPH_CANVAS = '[data-graph="enso"] canvas';

const PAD = { left: 34, right: 10, top: 8, bottom: 22 } as const;
const PANEL_GAP = 18;
const FONT_PX = 12;
const TEXT_GAP = 6;
const TICK_LENGTH = 5;
const MONTHS_PER_TICK = 3;

const CURVE_WIDTH = 2;
const MARKER_WIDTH = 1.5;
const LINE_WIDTH = 1;
const DOT_RADIUS = 4.5;
const DOT_RING = 2;

const GRID_ALPHA = 0.18;
const STRONG_ALPHA = 0.6;
const AREA_ALPHA = 0.16;

export const GRAPH_COLORS = {
  ground: THEME.background,
  grid: withAlpha(THEME.muted, GRID_ALPHA),
  strong: withAlpha(THEME.muted, STRONG_ALPHA),
  tick: THEME.muted,
  marker: THEME.text,
} as const;

type SeriesId = keyof EnsoCurves;

interface Series {
  readonly id: SeriesId;
  readonly color: string;
  readonly top: number;
  readonly bottom: number;
  readonly ticks: readonly number[];
}

export const SERIES: readonly Series[] = [
  { id: 'surface', color: THEME.surface, top: 3, bottom: -2, ticks: [-2, 0, 2] },
  { id: 'layer', color: THEME.layer, top: 0, bottom: 150, ticks: [0, 50, 100, 150] },
];

const BASE_VALUE = 0;

export interface GraphMoment {
  readonly year: YearId;
  readonly month: number;
}

export interface Panel {
  readonly series: Series;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export function panelsOf({ width, height }: Pick<CanvasFrame, 'width' | 'height'>): Panel[] {
  const gaps = PANEL_GAP * (SERIES.length - 1);
  const panelHeight = (height - PAD.top - PAD.bottom - gaps) / SERIES.length;
  return SERIES.map((series, index) => {
    const top = PAD.top + index * (panelHeight + PANEL_GAP);
    return { series, left: PAD.left, right: width - PAD.right, top, bottom: top + panelHeight };
  });
}

export function xOf({ left, right }: Panel, month: number): number {
  return left + (month / CYCLE_MONTHS) * (right - left);
}

export function yOf({ series, top, bottom }: Panel, value: number): number {
  return top + ((value - series.top) / (series.bottom - series.top)) * (bottom - top);
}

function steps(step: number): number[] {
  return Array.from({ length: CYCLE_MONTHS / step + 1 }, (_, index) => index * step);
}

function line(
  context: CanvasRenderingContext2D,
  [fromX, fromY]: readonly [number, number],
  [toX, toY]: readonly [number, number],
): void {
  context.beginPath();
  context.moveTo(fromX, fromY);
  context.lineTo(toX, toY);
  context.stroke();
}

function paintScale(context: CanvasRenderingContext2D, panel: Panel): void {
  const { series, left, right, top, bottom } = panel;
  context.lineWidth = LINE_WIDTH;
  context.textBaseline = 'middle';
  context.textAlign = 'right';
  series.ticks.forEach((value) => {
    const y = yOf(panel, value);
    context.strokeStyle = value === BASE_VALUE ? GRAPH_COLORS.strong : GRAPH_COLORS.grid;
    line(context, [left, y], [right, y]);
    context.fillText(formatNumber(value), left - TEXT_GAP, y);
  });
  context.strokeStyle = GRAPH_COLORS.grid;
  const newYear = xOf(panel, MONTHS_PER_YEAR);
  line(context, [newYear, top], [newYear, bottom]);
}

function yearName(year: YearId, index: number): string {
  if (year === 'el-nino') return String(FIRST_YEAR + index);
  return t('chapters.graph.year', { year: formatNumber(index + 1) });
}

function paintTimeAxis(context: CanvasRenderingContext2D, panel: Panel, year: YearId): void {
  const { bottom } = panel;
  context.strokeStyle = GRAPH_COLORS.strong;
  context.lineWidth = LINE_WIDTH;
  steps(MONTHS_PER_TICK).forEach((month) => {
    const x = xOf(panel, month);
    line(context, [x, bottom], [x, bottom + TICK_LENGTH]);
  });
  context.textBaseline = 'top';
  context.textAlign = 'left';
  steps(MONTHS_PER_YEAR)
    .slice(0, -1)
    .forEach((month, index) =>
      context.fillText(yearName(year, index), xOf(panel, month), bottom + TICK_LENGTH + 2),
    );
}

function traceCurve(
  context: CanvasRenderingContext2D,
  panel: Panel,
  curve: readonly number[],
): void {
  context.beginPath();
  curve.forEach((value, index) => {
    const x = xOf(panel, index / SAMPLES_PER_MONTH);
    if (index === 0) context.moveTo(x, yOf(panel, value));
    else context.lineTo(x, yOf(panel, value));
  });
}

function paintCurve(
  context: CanvasRenderingContext2D,
  panel: Panel,
  curve: readonly number[],
): void {
  const { series, left, right } = panel;
  const base = yOf(panel, BASE_VALUE);
  traceCurve(context, panel, curve);
  context.lineTo(right, base);
  context.lineTo(left, base);
  context.closePath();
  context.fillStyle = withAlpha(series.color, AREA_ALPHA);
  context.fill();
  traceCurve(context, panel, curve);
  context.strokeStyle = series.color;
  context.lineWidth = CURVE_WIDTH;
  context.lineJoin = 'round';
  context.stroke();
}

function paintDot(
  context: CanvasRenderingContext2D,
  panel: Panel,
  curve: readonly number[],
  month: number,
): void {
  const [x, y] = [xOf(panel, month), yOf(panel, valueAt(curve, month))];
  [
    { radius: DOT_RADIUS + DOT_RING, color: GRAPH_COLORS.ground },
    { radius: DOT_RADIUS, color: panel.series.color },
  ].forEach(({ radius, color }) => {
    context.beginPath();
    context.arc(x, y, radius, 0, FULL_TURN);
    context.fillStyle = color;
    context.fill();
  });
}

export function paintEnsoGraph(
  context: CanvasRenderingContext2D,
  frame: CanvasFrame,
  { year, month }: GraphMoment,
): void {
  const curves = curvesOf(year);
  const panels = panelsOf(frame);
  const [first, last] = [panels[0], panels[panels.length - 1]];
  context.font = canvasFont(frame, FONT_PX);
  context.fillStyle = GRAPH_COLORS.tick;
  panels.forEach((panel) => paintScale(context, panel));
  paintTimeAxis(context, last, year);
  panels.forEach((panel) => paintCurve(context, panel, curves[panel.series.id]));
  context.strokeStyle = GRAPH_COLORS.marker;
  context.lineWidth = MARKER_WIDTH;
  const x = xOf(first, month);
  line(context, [x, first.top], [x, last.bottom]);
  panels.forEach((panel) => paintDot(context, panel, curves[panel.series.id], month));
}

export class EnsoGraphView {
  private readonly surface: CanvasSurface;
  private painted: (GraphMoment & { language: string }) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.surface = new CanvasSurface(canvas);
  }

  draw({ year, month }: GraphMoment): void {
    const language = currentLanguage();
    const { painted } = this;
    const same = painted?.year === year && painted.month === month && painted.language === language;
    if (same) return;
    this.painted = { year, month, language };
    this.surface.paint((context, frame) => paintEnsoGraph(context, frame, { year, month }));
  }

  dispose(): void {
    this.surface.dispose();
  }
}

export function mountEnsoGraph(root: ParentNode, store: ElNinoStore): Disposer {
  const view = new EnsoGraphView(requireElement<HTMLCanvasElement>(root, GRAPH_CANVAS));
  const stopWatching = watchShallowLocalized(
    store,
    (state) => [graphedYear(state), state.phase] as const,
    ([year, month]) => view.draw({ year, month }),
  );
  return () => {
    stopWatching();
    view.dispose();
  };
}
