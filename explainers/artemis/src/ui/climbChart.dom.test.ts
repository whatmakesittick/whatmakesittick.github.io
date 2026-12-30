import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { CanvasSurface } from '@core/ui/canvasSurface';
import type { CanvasFrame } from '@core/ui/canvasSurface';
import { STAGING_IDS } from '../ids';
import type { StagingId } from '../ids';
import { FLIGHT, KEPT, MOMENTS, NEEDED_KMH, placeAt } from '../model';
import { createArtemisStore } from '../state';
import {
  CHART_COLORS,
  CHART_END,
  ClimbChartView,
  OTHER_ALPHA,
  chartCurves,
  dotOf,
  mountClimbChart,
  paintClimbChart,
  xOf,
  yOf,
} from './climbChart';
import type { Plot } from './climbChart';
import { formatSpeed } from './format';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const FRAME: CanvasFrame = { width: 336, height: 224, ratio: 2, fontFamily: 'sans-serif' };
const LETTER_PX = 6;
const CURVE_POINTS = 100;

interface Mark {
  readonly color: string;
  readonly alpha: number;
  readonly dash: readonly number[];
  readonly points: readonly (readonly [number, number])[];
}

interface Name {
  readonly text: string;
  readonly left: number;
  readonly right: number;
  readonly y: number;
}

function recordingContext() {
  const strokes: Mark[] = [];
  const dots: Mark[] = [];
  const names: Name[] = [];
  let points: [number, number][] = [];
  let dash: number[] = [];
  const add = (x: number, y: number) => void points.push([x, y]);
  const mark = (color: string): Mark => ({ color, alpha: context.globalAlpha, dash, points });
  const context = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    textAlign: 'left',
    globalAlpha: 1,
    measureText: (text: string) => ({ width: text.length * LETTER_PX }),
    fillText: (text: string, x: number, y: number) => {
      const width = text.length * LETTER_PX;
      const before = { left: 0, center: width / 2, right: width }[context.textAlign] ?? 0;
      names.push({ text, left: x - before, right: x - before + width, y });
    },
    setLineDash: (next: number[]) => {
      dash = next;
    },
    beginPath: () => {
      points = [];
    },
    moveTo: add,
    lineTo: add,
    arc: add,
    stroke: () => strokes.push(mark(context.strokeStyle)),
    fill: () => dots.push(mark(context.fillStyle)),
  };
  return { context: context as unknown as CanvasRenderingContext2D, strokes, dots, names };
}

function paint(staging: StagingId, seconds: number) {
  const recorded = recordingContext();
  paintClimbChart(recorded.context, FRAME, { staging, seconds });
  const curves = recorded.strokes.filter(({ points }) => points.length > CURVE_POINTS);
  return { ...recorded, curves };
}

describe('the two climbs', () => {
  it('follow the speed of the two rockets to the end of each', () => {
    const { drop, keep } = chartCurves();
    expect([drop.run, drop.end]).toEqual([FLIGHT, MOMENTS.core]);
    expect([keep.run, keep.end]).toEqual([KEPT, CHART_END]);
    [drop, keep].forEach(({ run, end, points }) => {
      expect(points.at(-1)?.[0]).toBe(end);
      points.forEach(([seconds, kmh]) => expect(kmh).toBe(placeAt(seconds, run).speedKmh));
    });
    expect(chartCurves()).toBe(chartCurves());
  });

  it('lead over the line of the needed speed only with the empty parts gone', () => {
    const { drop, keep } = chartCurves();
    expect(Math.max(...drop.points.map(([, kmh]) => kmh))).toBeGreaterThan(NEEDED_KMH);
    expect(Math.max(...keep.points.map(([, kmh]) => kmh))).toBeLessThan(NEEDED_KMH);
  });

  it('hold the dot at the start before the liftoff and at the end afterwards', () => {
    STAGING_IDS.forEach((staging) => {
      const curve = chartCurves()[staging];
      expect(dotOf(curve, -60)).toEqual([0, curve.points[0][1]]);
      expect(dotOf(curve, 100_000)).toEqual(curve.points.at(-1));
    });
  });
});

describe('the chart of the two climbs', () => {
  beforeAll(() => initTestLocale());
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('maps time and speed onto the whole plot', () => {
    const plot: Plot = { left: 40, right: 330, top: 30, bottom: 200 };
    expect([xOf(plot, 0), xOf(plot, CHART_END)]).toEqual([40, 330]);
    expect([yOf(plot, 0), yOf(plot, 30_000)]).toEqual([200, 30]);
  });

  it.each(STAGING_IDS)('draws the chosen climb strong and the other one pale (%s)', (staging) => {
    const { curves } = paint(staging, 200);
    const other = staging === 'keep' ? 'drop' : 'keep';
    expect(curves.map(({ color, alpha }) => [color, alpha])).toEqual([
      [chartCurves()[other].color, OTHER_ALPHA],
      [chartCurves()[staging].color, 1],
    ]);
  });

  it('puts the dot on the chosen climb', () => {
    STAGING_IDS.forEach((staging) => {
      const { curves, dots } = paint(staging, 200);
      const [x, y] = dots.at(-1)?.points[0] ?? [];
      expect(dots.at(-1)?.color).toBe(chartCurves()[staging].color);
      expect(curves[1].points[100]).toEqual([x, y]);
    });
  });

  it('marks the needed speed with the only dashed line', () => {
    const dashed = paint('drop', 0).strokes.filter(({ dash }) => dash.length > 0);
    expect(dashed.map(({ color }) => color)).toEqual([CHART_COLORS.need]);
  });

  it('writes every name inside the canvas', () => {
    const { names } = paint('keep', 300);
    const texts = names.map(({ text }) => text);
    [
      t('chapters.keep.need'),
      t('chapters.keep.lineDrop'),
      t('chapters.keep.lineKeep'),
      formatSpeed(30_000),
      formatNumber(20_000),
      t('units.minutesShort', { value: '10' }),
    ].forEach((text) => expect(texts).toContain(text));
    names.forEach(({ left, right, y }) => {
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(FRAME.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(FRAME.height);
    });
  });

  it('paints again only for another moment, choice or language', () => {
    const painted = vi.spyOn(CanvasSurface.prototype, 'paint').mockImplementation(() => {});
    const view = new ClimbChartView(document.createElement('canvas'));
    view.draw({ staging: 'drop', seconds: 3 });
    view.draw({ staging: 'drop', seconds: 3 });
    expect(painted).toHaveBeenCalledTimes(1);
    view.draw({ staging: 'keep', seconds: 3 });
    view.draw({ staging: 'keep', seconds: 4 });
    expect(painted).toHaveBeenCalledTimes(3);
    view.dispose();
  });

  it('follows the flight of the page until it is taken down', () => {
    const drawn = vi.spyOn(ClimbChartView.prototype, 'draw').mockImplementation(() => {});
    document.body.innerHTML = CHAPTER_MARKUP;
    const store = createArtemisStore();
    const unmount = mountClimbChart(document, store);
    store.getState().setPhase(30);
    expect(drawn).toHaveBeenLastCalledWith({ staging: 'drop', seconds: MOMENTS.boosters });
    store.getState().setStaging('keep');
    store.getState().setPhase(100);
    expect(drawn).toHaveBeenLastCalledWith({ staging: 'keep', seconds: CHART_END });
    unmount();
    drawn.mockClear();
    store.getState().setPhase(40);
    expect(drawn).not.toHaveBeenCalled();
  });
});
