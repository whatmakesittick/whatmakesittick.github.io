import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasSurface } from '@core/ui/canvasSurface';
import { PHASE_IDS } from '../ids';
import { CYCLE, SCRUBBER, minutesAt, tiltAt } from '../model';
import { createVolcanoStore } from '../state';
import { THEME } from '../theme';
import { recordDrawing } from '@core/ui/drawing.testkit';
import {
  CHART_RANGE,
  CHART_SIZE,
  chartSpot,
  mountTiltChart,
  paintTiltChart,
  phaseCurves,
} from './tiltChart';

const SMOOTH_PX = 0.8;

function dotAt(unit: number) {
  const drawing = recordDrawing();
  paintTiltChart(drawing.context, CHART_SIZE, unit);
  return drawing.dots.at(-1)?.spot ?? [NaN, NaN];
}

describe('the curve of the tilt', () => {
  afterEach(() => vi.restoreAllMocks());

  it('has one piece for each part of the eruption, without a gap', () => {
    const curves = phaseCurves();
    expect(curves).toHaveLength(PHASE_IDS.length);
    curves.slice(1).forEach((curve, index) => expect(curve[0]).toEqual(curves[index].at(-1)));
    expect(curves[0][0][0]).toBe(0);
    expect(curves.at(-1)?.at(-1)?.[0]).toBe(CYCLE);
  });

  it('stays inside the canvas', () => {
    phaseCurves()
      .flat()
      .forEach((spot) => {
        expect(spot[1]).toBeGreaterThan(CHART_RANGE.lowest);
        expect(spot[1]).toBeLessThan(CHART_RANGE.highest);
        const [x, y] = chartSpot(CHART_SIZE, spot);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(CHART_SIZE.width);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(CHART_SIZE.height);
      });
  });

  it('draws the level, the four parts in their tones and the point', () => {
    const drawing = recordDrawing();
    paintTiltChart(drawing.context, CHART_SIZE, 60);
    const [level, ...parts] = drawing.strokes;
    expect(level.dashed).toBe(true);
    expect(parts.map(({ color }) => color)).toEqual(PHASE_IDS.map((id) => THEME.phase[id]));
    const [x, y] = chartSpot(CHART_SIZE, [60, tiltAt(minutesAt(60))]);
    expect(drawing.dots.at(-1)).toEqual({ color: THEME.text, spot: [x, y] });
  });

  it('leaves the point out when the clock does not count', () => {
    const drawing = recordDrawing();
    paintTiltChart(drawing.context, CHART_SIZE, null);
    expect(drawing.strokes).toHaveLength(PHASE_IDS.length + 1);
    expect(drawing.dots).toEqual([]);
  });

  it('lets the point glide: no step of the scrubber moves it by as much as a pixel', () => {
    let before = dotAt(0);
    for (let step = 1; step <= CYCLE / SCRUBBER.step; step += 1) {
      const now = dotAt(step * SCRUBBER.step);
      expect(now[0]).toBeGreaterThan(before[0]);
      expect(Math.hypot(now[0] - before[0], now[1] - before[1])).toBeLessThan(SMOOTH_PX);
      before = now;
    }
  });

  it('follows the clock until it is taken down', () => {
    const painted = vi.spyOn(CanvasSurface.prototype, 'paint').mockImplementation(() => {});
    const store = createVolcanoStore();
    const unmount = mountTiltChart(document.createElement('canvas'), store);
    painted.mockClear();
    store.getState().setPhase(10);
    store.getState().setPhase(10.01);
    expect(painted).toHaveBeenCalledTimes(2);
    unmount();
    store.getState().setPhase(20);
    expect(painted).toHaveBeenCalledTimes(2);
  });
});
