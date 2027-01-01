import { withAlpha } from '@core/color';
import type { CanvasFrame } from '@core/ui/canvasSurface';
import type { Disposer } from '@core/ui/disposers';
import { watch } from '@core/ui/subscribe';
import { PHASE_IDS } from '../ids';
import { CYCLE, LEVEL_URAD, PHASE_SPANS, minutesAt, tiltAt } from '../model';
import { followsClock } from '../state';
import type { VolcanoStore, VolcanoStoreState } from '../state';
import { THEME } from '../theme';
import { fillDot, strokeLine } from '@core/ui/canvasPen';
import type { Spot } from '@core/ui/canvasPen';
import { fitToShownHeight } from '@core/ui/fittedSurface';

export const CHART_SIZE = { width: 180, height: 64 } as const;
export const CHART_RANGE = { lowest: -6, highest: 34 } as const;

const SAMPLES = 200;
const PAD = 5;
const LINE_WIDTH = 2;
const LEVEL = { width: 1, dash: [3, 3], alpha: 0.7 } as const;
const DOT = { radius: 3.5, ring: 1.5 } as const;

type TiltSpot = readonly [unit: number, tilt: number];

let curves: readonly (readonly TiltSpot[])[] | undefined;

function spotAt(unit: number): TiltSpot {
  return [unit, tiltAt(minutesAt(unit))];
}

export function phaseCurves(): readonly (readonly TiltSpot[])[] {
  curves ??= PHASE_IDS.map((id) => {
    const [from, to] = PHASE_SPANS[id];
    const count = Math.round(((to - from) / CYCLE) * SAMPLES);
    return Array.from({ length: count + 1 }, (_, index) =>
      spotAt(from + ((to - from) * index) / count),
    );
  });
  return curves;
}

export function chartSpot(
  { width, height }: Pick<CanvasFrame, 'width' | 'height'>,
  [unit, tilt]: TiltSpot,
): Spot {
  const { lowest, highest } = CHART_RANGE;
  const up = (tilt - lowest) / (highest - lowest);
  return [PAD + (unit / CYCLE) * (width - 2 * PAD), height - PAD - up * (height - 2 * PAD)];
}

export function paintTiltChart(
  context: CanvasRenderingContext2D,
  frame: Pick<CanvasFrame, 'width' | 'height'>,
  unit: number | null,
): void {
  const onChart = (spot: TiltSpot) => chartSpot(frame, spot);
  context.lineWidth = LEVEL.width;
  context.strokeStyle = withAlpha(THEME.level, LEVEL.alpha);
  strokeLine(context, [onChart([0, LEVEL_URAD]), onChart([CYCLE, LEVEL_URAD])], LEVEL.dash);
  context.lineWidth = LINE_WIDTH;
  context.lineJoin = 'round';
  phaseCurves().forEach((curve, index) => {
    context.strokeStyle = THEME.phase[PHASE_IDS[index]];
    strokeLine(context, curve.map(onChart));
  });
  if (unit === null) return;
  const now = onChart(spotAt(unit));
  fillDot(context, now, DOT.radius + DOT.ring, THEME.surface);
  fillDot(context, now, DOT.radius, THEME.text);
}

function markedUnit(state: VolcanoStoreState): number | null {
  return followsClock(state) ? state.phase : null;
}

export function mountTiltChart(canvas: HTMLCanvasElement, store: VolcanoStore): Disposer {
  Object.assign(canvas, CHART_SIZE);
  const surface = fitToShownHeight(canvas);
  const stopWatching = watch(store, markedUnit, (unit) =>
    surface.paint((context, frame) => paintTiltChart(context, frame, unit)),
  );
  return () => {
    stopWatching();
    surface.dispose();
  };
}
