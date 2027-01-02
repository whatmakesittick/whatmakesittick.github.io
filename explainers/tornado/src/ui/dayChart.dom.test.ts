import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasSurface } from '@core/ui/canvasSurface';
import { recordDrawing } from '@core/ui/drawing.testkit';
import { LAST_MINUTE, minutesAt } from '../model/clock';
import { createTornadoStore } from '../state';
import { THEME } from '../theme';
import {
  CHART_SIZE,
  dayCurves,
  mountDayChart,
  paintDayChart,
  widthSpot,
  windSpot,
} from './dayChart';

describe('the two curves of the day', () => {
  afterEach(() => vi.restoreAllMocks());

  it('stay inside the canvas and run over the whole afternoon', () => {
    const { readings } = dayCurves();
    expect([readings[0][0], readings.at(-1)?.[0]]).toEqual([0, LAST_MINUTE]);
    readings
      .flatMap((reading) => [windSpot(CHART_SIZE, reading), widthSpot(CHART_SIZE, reading)])
      .forEach(([x, y]) => {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(CHART_SIZE.width);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(CHART_SIZE.height);
      });
  });

  it('show wind before the funnel stands on the ground', () => {
    const { readings } = dayCurves();
    const firstWind = readings.findIndex(([, windMs]) => windMs > 0);
    const firstWidth = readings.findIndex(([, , widthM]) => widthM > 0);
    expect(firstWind).toBeLessThan(firstWidth);
  });

  it('draws the ground, both lines in their tones and both points', () => {
    const drawing = recordDrawing();
    paintDayChart(drawing.context, CHART_SIZE, minutesAt(50));
    const colors = drawing.strokes.map(({ color }) => color);
    expect(colors.slice(-2)).toEqual([THEME.widthCurve, THEME.windCurve]);
    const points = drawing.dots.filter(({ color }) => color !== THEME.surface);
    expect(points.slice(-2).map(({ color }) => color)).toEqual([THEME.widthCurve, THEME.windCurve]);
  });

  it('leaves the points out when the picture is not of that day', () => {
    const drawing = recordDrawing();
    paintDayChart(drawing.context, CHART_SIZE, null);
    expect(drawing.dots.filter(({ color }) => color === THEME.windCurve)).toEqual([]);
  });

  it('paints again when the time moves and stops when it is taken down', () => {
    const paint = vi.spyOn(CanvasSurface.prototype, 'paint').mockImplementation(() => {});
    const store = createTornadoStore();
    const unmount = mountDayChart(document.createElement('canvas'), store);
    const before = paint.mock.calls.length;
    store.getState().setPhase(20);
    expect(paint.mock.calls.length).toBe(before + 1);
    unmount();
    store.getState().setPhase(30);
    expect(paint.mock.calls.length).toBe(before + 1);
  });
});
