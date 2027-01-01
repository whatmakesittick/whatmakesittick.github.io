import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { t } from '@core/i18n';
import { CanvasSurface } from '@core/ui/canvasSurface';
import type { CanvasFrame } from '@core/ui/canvasSurface';
import { CYCLE, PAUSE_DAYS, forecastOn, minutesAt, minutesOfDay, tiltAt, unitAt } from '../model';
import { createVolcanoStore, liveForecast } from '../state';
import { THEME } from '../theme';
import { recordDrawing } from '@core/ui/drawing.testkit';
import type { Drawing } from '@core/ui/drawing.testkit';
import { TILT_GRAPH, initTestLocale } from './testing';
import {
  GRAPH_DAYS,
  GRAPH_TILT,
  dayOf,
  measuredUntil,
  mountTiltGraph,
  paintTiltGraph,
  xOf,
  yOf,
} from './tiltGraph';

const FRAME: CanvasFrame = { width: 320, height: 220, ratio: 2, fontFamily: 'sans-serif' };
const PLOT = { left: 20, right: 312, top: 24, bottom: 196 };

function paintAt(unit: number): Drawing {
  const drawing = recordDrawing();
  const moment = { minutes: minutesAt(unit), forecast: liveForecast({ phase: unit }) };
  paintTiltGraph(drawing.context, FRAME, moment);
  return drawing;
}

function lineOf({ strokes }: Drawing) {
  return strokes.find(({ color, dashed }) => dashed && color === THEME.line);
}

describe('the chart of the tilt', () => {
  beforeAll(() => initTestLocale());
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('counts in real days, and later and higher go right and up', () => {
    expect(dayOf(0)).toBe(PAUSE_DAYS);
    expect(dayOf(minutesOfDay(9))).toBeCloseTo(9);
    expect(xOf(PLOT, GRAPH_DAYS.first)).toBe(PLOT.left);
    expect(xOf(PLOT, GRAPH_DAYS.last)).toBe(PLOT.right);
    expect(yOf(PLOT, GRAPH_TILT.lowest)).toBe(PLOT.bottom);
    expect(yOf(PLOT, GRAPH_TILT.highest)).toBe(PLOT.top);
  });

  it('has room for the whole curve and for every forecast', () => {
    measuredUntil(minutesAt(CYCLE)).forEach(([day, tilt]) => {
      expect(tilt).toBeGreaterThan(GRAPH_TILT.lowest);
      expect(tilt).toBeLessThan(GRAPH_TILT.highest);
      expect(day).toBeLessThan(GRAPH_DAYS.last);
    });
    for (let day = 5; day <= PAUSE_DAYS; day += 1) {
      expect(forecastOn(day)?.to).toBeLessThan(GRAPH_DAYS.last);
    }
  });

  it('ends the measured curve at the moment of the clock', () => {
    [3, 20, 40, 60, 90].forEach((unit) => {
      const minutes = minutesAt(unit);
      expect(measuredUntil(minutes).at(-1)).toEqual([dayOf(minutes), tiltAt(minutes)]);
    });
  });

  it('draws no line in the first days and one from the fifth day on', () => {
    expect(lineOf(paintAt(1))).toBeUndefined();
    const { spots } = lineOf(paintAt(30)) ?? { spots: [] };
    expect(spots).toHaveLength(2);
    expect(spots[1][0]).toBeGreaterThan(spots[0][0]);
    expect(spots[1][1]).toBeLessThan(spots[0][1]);
  });

  it('names the unit of its scale', () => {
    expect(paintAt(20).texts).toContain('µrad');
  });

  it('marks the real start from the day of the fountain on', () => {
    const name = t('chapters.forecast.real');
    const at = (day: number) => paintAt(unitAt(minutesOfDay(day))).texts;
    expect(at(PAUSE_DAYS - 1)).not.toContain(name);
    expect(at(PAUSE_DAYS)).toContain(name);
    expect(paintAt(95).texts).toContain(name);
  });

  it('moves the point without a jump through the fountain and the stop', () => {
    let before = paintAt(48).dots.at(-1)?.spot ?? [0, 0];
    for (let unit = 48.1; unit <= CYCLE; unit += 0.1) {
      const now = paintAt(unit).dots.at(-1)?.spot ?? [0, 0];
      expect(Math.hypot(now[0] - before[0], now[1] - before[1])).toBeLessThan(2);
      before = now;
    }
  });

  it('follows the clock until it is taken down', () => {
    const painted = vi.spyOn(CanvasSurface.prototype, 'paint').mockImplementation(() => {});
    document.body.innerHTML = TILT_GRAPH;
    const store = createVolcanoStore();
    const unmount = mountTiltGraph(document, store);
    painted.mockClear();
    store.getState().setDay(7);
    expect(painted).toHaveBeenCalledOnce();
    unmount();
    store.getState().setDay(9);
    expect(painted).toHaveBeenCalledOnce();
  });
});
