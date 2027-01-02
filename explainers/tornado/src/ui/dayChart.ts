import { withAlpha } from '@core/color';
import { fillDot, strokeLine, trace } from '@core/ui/canvasPen';
import type { Spot } from '@core/ui/canvasPen';
import type { CanvasFrame } from '@core/ui/canvasSurface';
import type { Disposer } from '@core/ui/disposers';
import { fitToShownHeight } from '@core/ui/fittedSurface';
import { watch } from '@core/ui/subscribe';
import { LAST_MINUTE, minutesAt } from '../model/clock';
import { dayTornado, groundWidthM } from '../model/tornado';
import type { TornadoStore, TornadoStoreState } from '../state';
import { THEME } from '../theme';
import { showsTheDay } from './readouts';

export const CHART_SIZE = { width: 180, height: 56 } as const;

const SAMPLES = 330;
const PAD = { side: 5, top: 6, bottom: 4 } as const;
const LINE_WIDTH = 2;
const GROUND = { width: 1, alpha: 0.5 } as const;
const BODY_ALPHA = 0.28;
const DOT = { radius: 3.5, ring: 1.5 } as const;

type Size = Pick<CanvasFrame, 'width' | 'height'>;
type Reading = readonly [minutes: number, windMs: number, widthM: number];

export interface DayCurves {
  readonly readings: readonly Reading[];
  readonly most: Readonly<Record<'windMs' | 'widthM', number>>;
}

let curves: DayCurves | undefined;

function readingAt(minutes: number): Reading {
  const tornado = dayTornado(minutes);
  return [minutes, tornado.windMs, groundWidthM(tornado)];
}

export function dayCurves(): DayCurves {
  if (curves) return curves;
  const readings = Array.from({ length: SAMPLES + 1 }, (_, index) =>
    readingAt((index / SAMPLES) * LAST_MINUTE),
  );
  const most = {
    windMs: Math.max(...readings.map(([, windMs]) => windMs)),
    widthM: Math.max(...readings.map(([, , widthM]) => widthM)),
  };
  curves = { readings, most };
  return curves;
}

function spotOn({ width, height }: Size, minutes: number, share: number): Spot {
  const across = (minutes / LAST_MINUTE) * (width - 2 * PAD.side);
  return [PAD.side + across, height - PAD.bottom - share * (height - PAD.top - PAD.bottom)];
}

export function windSpot(size: Size, [minutes, windMs]: Reading): Spot {
  return spotOn(size, minutes, windMs / dayCurves().most.windMs);
}

export function widthSpot(size: Size, [minutes, , widthM]: Reading): Spot {
  return spotOn(size, minutes, widthM / dayCurves().most.widthM);
}

function paintPoint(context: CanvasRenderingContext2D, spot: Spot, color: string): void {
  fillDot(context, spot, DOT.radius + DOT.ring, THEME.surface);
  fillDot(context, spot, DOT.radius, color);
}

export function paintDayChart(
  context: CanvasRenderingContext2D,
  size: Size,
  minutes: number | null,
): void {
  const { readings } = dayCurves();
  const ground = [spotOn(size, 0, 0), spotOn(size, LAST_MINUTE, 0)];
  const widths = readings.map((reading) => widthSpot(size, reading));
  context.lineJoin = 'round';
  context.lineWidth = GROUND.width;
  context.strokeStyle = withAlpha(THEME.muted, GROUND.alpha);
  strokeLine(context, ground);
  trace(context, [ground[0], ...widths, ground[1]]);
  context.fillStyle = withAlpha(THEME.widthCurve, BODY_ALPHA);
  context.fill();
  context.lineWidth = LINE_WIDTH;
  context.strokeStyle = THEME.widthCurve;
  strokeLine(context, widths);
  context.strokeStyle = THEME.windCurve;
  strokeLine(
    context,
    readings.map((reading) => windSpot(size, reading)),
  );
  if (minutes === null) return;
  const now = readingAt(minutes);
  paintPoint(context, widthSpot(size, now), THEME.widthCurve);
  paintPoint(context, windSpot(size, now), THEME.windCurve);
}

function markedMinutes(state: TornadoStoreState): number | null {
  return showsTheDay(state) ? minutesAt(state.phase) : null;
}

export function mountDayChart(canvas: HTMLCanvasElement, store: TornadoStore): Disposer {
  Object.assign(canvas, CHART_SIZE);
  const surface = fitToShownHeight(canvas);
  const stopWatching = watch(store, markedMinutes, (minutes) =>
    surface.paint((context, frame) => paintDayChart(context, frame, minutes)),
  );
  return () => {
    stopWatching();
    surface.dispose();
  };
}
