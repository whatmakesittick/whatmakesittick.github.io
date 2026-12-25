import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { t } from '@core/i18n';
import { CanvasSurface } from '@core/ui/canvasSurface';
import type { CanvasFrame } from '@core/ui/canvasSurface';
import { YEAR_IDS } from '../ids';
import type { YearId } from '../ids';
import { readOcean } from '../model/ocean';
import { createElNinoStore, liveOcean } from '../state';
import { SCHEME_COLORS } from '../theme';
import { SAMPLES_PER_MONTH, curvesOf, graphedYear, valueAt } from './ensoCurves';
import {
  EnsoGraphView,
  GRAPH_COLORS,
  SERIES,
  mountEnsoGraph,
  paintEnsoGraph,
  panelsOf,
  xOf,
  yOf,
} from './ensoGraph';
import { ENSO_GRAPH, initTestLocale } from './testing';

const FRAME: CanvasFrame = { width: 320, height: 240, ratio: 2, fontFamily: 'sans-serif' };
const EVENT = { year: 'el-nino', waves: 'series', wind: null } as const;
const STYLE = readFileSync(resolve(import.meta.dirname, '../style.css'), 'utf8');

interface Mark {
  color: string;
  points: [number, number][];
}

function recordingContext() {
  const texts: string[] = [];
  const strokes: Mark[] = [];
  const dots: Mark[] = [];
  let points: [number, number][] = [];
  const add = (x: number, y: number) => void points.push([x, y]);
  const context = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    fillText: (text: string) => texts.push(text),
    beginPath: () => {
      points = [];
    },
    closePath: () => {},
    moveTo: add,
    lineTo: add,
    arc: (x: number, y: number) => {
      add(x, y);
      dots.push({ color: '', points });
    },
    stroke: () => strokes.push({ color: context.strokeStyle, points }),
    fill: () => {
      const dot = dots.at(-1);
      if (dot && dot.points === points) dot.color = context.fillStyle;
    },
  };
  return { context: context as unknown as CanvasRenderingContext2D, texts, strokes, dots };
}

function paint(year: YearId, month: number) {
  const recorded = recordingContext();
  paintEnsoGraph(recorded.context, FRAME, { year, month });
  return recorded;
}

describe('the curves of two years', () => {
  it('follow the reading of the gauge to a fraction of a metre between the samples', () => {
    YEAR_IDS.forEach((year) => {
      const { surface, layer } = curvesOf(year);
      expect(layer).toHaveLength(24 * SAMPLES_PER_MONTH + 1);
      for (let month = 0; month <= 24; month += 0.13) {
        const { anomalyC, eastDepthM } = readOcean(month, { ...EVENT, year });
        expect(Math.abs(valueAt(surface, month) - anomalyC)).toBeLessThan(0.05);
        expect(Math.abs(valueAt(layer, month) - eastDepthM)).toBeLessThan(1);
      }
      expect(valueAt(layer, 24)).toBe(layer.at(-1));
    });
  });

  it('are read once for each year', () => {
    expect(curvesOf('normal')).toBe(curvesOf('normal'));
    expect(curvesOf('normal')).not.toBe(curvesOf('la-nina'));
  });

  it('show the chosen year, and the event for a run without a year', () => {
    expect(YEAR_IDS.map((year) => graphedYear({ ...EVENT, year }))).toEqual([...YEAR_IDS]);
    expect(graphedYear({ ...EVENT, waves: 'one' })).toBe('el-nino');
    expect(graphedYear({ ...EVENT, year: 'normal', wind: 2 })).toBe('el-nino');
  });
});

describe('the graph of the two curves', () => {
  beforeAll(() => initTestLocale());
  afterEach(() => vi.restoreAllMocks());

  it('stacks two panels on one time axis, inside the canvas', () => {
    const [surface, layer] = panelsOf(FRAME);
    expect(surface.bottom).toBeLessThan(layer.top);
    [surface, layer].forEach((panel) => {
      expect(xOf(panel, 0)).toBe(panel.left);
      expect(xOf(panel, 24)).toBe(panel.right);
      expect(panel.left).toBeGreaterThan(0);
      expect(panel.right).toBeLessThan(FRAME.width);
      expect(panel.bottom).toBeLessThan(FRAME.height);
    });
    expect(yOf(surface, 2)).toBeLessThan(yOf(surface, -2));
    expect(yOf(layer, 50)).toBeLessThan(yOf(layer, 100));
  });

  it('keeps every curve inside its panel', () => {
    YEAR_IDS.forEach((year) =>
      panelsOf(FRAME).forEach((panel) =>
        curvesOf(year)[panel.series.id].forEach((value) => {
          expect(yOf(panel, value)).toBeGreaterThanOrEqual(panel.top);
          expect(yOf(panel, value)).toBeLessThanOrEqual(panel.bottom);
        }),
      ),
    );
  });

  it('draws both curves, the month across both panels and a dot on each curve', () => {
    const { strokes, dots } = paint('el-nino', 10.5);
    const curves = strokes.filter(({ points }) => points.length > SAMPLES_PER_MONTH);
    expect(curves.map(({ color }) => color)).toEqual(SERIES.map(({ color }) => color));
    const [top, bottom] = panelsOf(FRAME);
    const x = xOf(top, 10.5);
    expect(strokes.at(-1)).toEqual({
      color: GRAPH_COLORS.marker,
      points: [
        [x, top.top],
        [x, bottom.bottom],
      ],
    });
    const { anomalyC, eastDepthM } = readOcean(10.5, EVENT);
    const [, surfaceDot, , layerDot] = dots;
    expect(surfaceDot.color).toBe(SERIES[0].color);
    expect(layerDot.color).toBe(SERIES[1].color);
    expect(surfaceDot.points[0][1]).toBeCloseTo(yOf(top, anomalyC), 0);
    expect(layerDot.points[0][1]).toBeCloseTo(yOf(bottom, eastDepthM), 0);
  });

  it('writes the years of the event and counts the years of the others', () => {
    expect(paint('el-nino', 0).texts.slice(-2)).toEqual(['1997', '1998']);
    expect(paint('la-nina', 0).texts.slice(-2)).toEqual(
      ['1', '2'].map((year) => t('chapters.graph.year', { year })),
    );
  });

  it('paints again only for another month, year or language', () => {
    const painted = vi.spyOn(CanvasSurface.prototype, 'paint').mockImplementation(() => {});
    const view = new EnsoGraphView(document.createElement('canvas'));
    view.draw({ year: 'el-nino', month: 3 });
    view.draw({ year: 'el-nino', month: 3 });
    expect(painted).toHaveBeenCalledTimes(1);
    view.draw({ year: 'normal', month: 3 });
    view.draw({ year: 'normal', month: 4 });
    expect(painted).toHaveBeenCalledTimes(3);
    view.dispose();
  });

  it('follows the timeline and the year of the page until it is taken down', () => {
    const drawn = vi.spyOn(EnsoGraphView.prototype, 'draw').mockImplementation(() => {});
    document.body.innerHTML = ENSO_GRAPH;
    const store = createElNinoStore();
    const unmount = mountEnsoGraph(document, store);
    store.getState().setPhase(12);
    expect(drawn).toHaveBeenLastCalledWith({ year: 'el-nino', month: 12 });
    expect(liveOcean(store.getState()).month).toBe(12);
    store.getState().setYear('la-nina');
    expect(drawn).toHaveBeenLastCalledWith({ year: 'la-nina', month: 12 });
    unmount();
    drawn.mockClear();
    store.getState().setPhase(3);
    expect(drawn).not.toHaveBeenCalled();
    document.body.replaceChildren();
  });

  it('has a legend in the colours of its curves, in both schemes', () => {
    const shades = (name: string) =>
      [...STYLE.matchAll(new RegExp(`--enso-${name}: (#[0-9a-f]{6})`, 'g'))].map(
        ([, shade]) => shade,
      );
    const { dark, light } = SCHEME_COLORS;
    expect(shades('surface')).toEqual([dark.surface, light.surface]);
    expect(shades('layer')).toEqual([dark.layer, light.layer]);
  });
});
