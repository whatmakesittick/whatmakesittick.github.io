import { formatFixed } from '@core/format';
import { t } from '@core/i18n';
import { translateDom } from '@core/i18n/dom';
import { html, setAttributes, svg } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { watch, watchLocalized } from '@core/ui/subscribe';
import { MACHINE_IDS, PHASE_IDS } from '../ids';
import type { MachineId } from '../ids';
import { brewAt, pressureSamples } from '../model/brew';
import { CYCLE_UNITS } from '../model/playback';
import { PHASE_RANGES } from '../model/timeMap';
import type { CoffeeStore } from '../state';
import { MACHINE_TONES, PHASE_TONES } from '../theme';

export interface Point {
  x: number;
  y: number;
}

const VIEW_WIDTH = 240;
const VIEW_HEIGHT = 120;
const PLOT_LEFT = 14;
const PLOT_RIGHT = 236;
const PLOT_TOP = 6;
const PLOT_BOTTOM = 114;
const MAX_BAR = 10;
const TICK_BARS = [1.5, 9] as const;
const SAMPLE_STEP_UNITS = 5;
const DOT_RADIUS = 3;
const BAND_OPACITY = 0.14;
const TICK_INSET_X = 2;
const TICK_INSET_Y = 1.5;
const COORDINATE_PRECISION = 100;
const LANGUAGE_ONLY = () => null;

function xAt(units: number): number {
  return PLOT_LEFT + (units / CYCLE_UNITS) * (PLOT_RIGHT - PLOT_LEFT);
}

function yAt(bar: number): number {
  return PLOT_BOTTOM - (bar / MAX_BAR) * (PLOT_BOTTOM - PLOT_TOP);
}

function round(value: number): string {
  return String(Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION);
}

export function pressurePath(machine: MachineId): string {
  return pressureSamples(machine, SAMPLE_STEP_UNITS)
    .map(
      ([units, bar], index) => `${index === 0 ? 'M' : 'L'}${round(xAt(units))} ${round(yAt(bar))}`,
    )
    .join(' ');
}

export function dotPosition(machine: MachineId, units: number): Point {
  return { x: xAt(units), y: yAt(brewAt(machine, units).pressureBar) };
}

function phaseBands(): SVGElement[] {
  return PHASE_IDS.map((phase) => {
    const { start, end } = PHASE_RANGES[phase];
    return svg('rect', {
      class: 'coffee-chart__band',
      x: round(xAt(start)),
      y: PLOT_TOP,
      width: round(xAt(end) - xAt(start)),
      height: PLOT_BOTTOM - PLOT_TOP,
      fill: PHASE_TONES[phase],
      'fill-opacity': BAND_OPACITY,
    });
  });
}

function gridLines(): SVGElement[] {
  return TICK_BARS.map((bar) =>
    svg('line', {
      class: 'coffee-chart__grid',
      x1: PLOT_LEFT,
      x2: PLOT_RIGHT,
      y1: round(yAt(bar)),
      y2: round(yAt(bar)),
    }),
  );
}

function tickLabels(): SVGElement[] {
  return TICK_BARS.map((bar) => {
    const label = svg('text', {
      class: 'coffee-chart__tick',
      x: TICK_INSET_X,
      y: round(yAt(bar) + TICK_INSET_Y),
    });
    label.textContent = formatFixed(bar, Number.isInteger(bar) ? 0 : 1);
    return label;
  });
}

function createGraphic() {
  const curves = MACHINE_IDS.map((machine) =>
    svg('path', {
      class: 'coffee-chart__curve',
      d: pressurePath(machine),
      stroke: MACHINE_TONES[machine],
      fill: 'none',
      'data-machine': machine,
    }),
  );
  const dots = MACHINE_IDS.map((machine) =>
    svg('circle', {
      class: 'coffee-chart__dot',
      r: DOT_RADIUS,
      fill: MACHINE_TONES[machine],
      'data-machine': machine,
    }),
  );
  const graphic = svg(
    'svg',
    {
      class: 'coffee-chart',
      viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
    },
    [...phaseBands(), ...gridLines(), ...tickLabels(), ...curves, ...dots],
  );
  return { graphic, curves, dots };
}

function legend(): HTMLElement {
  return html(
    'ul',
    { class: 'coffee-chart__legend' },
    MACHINE_IDS.map((machine) =>
      html('li', { 'data-machine': machine }, [
        html('span', {
          class: 'coffee-chart__swatch',
          style: `background: ${MACHINE_TONES[machine]}`,
        }),
        html('span', { 'data-i18n': `controls.machineOptions.${machine}` }),
      ]),
    ),
  );
}

function caption(key: string): HTMLElement {
  return html('p', { class: 'coffee-chart__caption', 'data-i18n': key });
}

function describe(units: number): string {
  const bar = (machine: MachineId) => formatFixed(brewAt(machine, units).pressureBar, 1);
  return t('pressureChart.label', {
    moka: bar('moka'),
    drip: bar('drip'),
    espresso: bar('espresso'),
  });
}

export function mountPressureChart(gauge: HTMLElement, store: CoffeeStore): Disposer {
  const { graphic, curves, dots } = createGraphic();
  const figure = html('div', { class: 'coffee-chart__figure', 'data-coffee-chart': '' }, [
    graphic,
    legend(),
    caption('pressureChart.axisPressure'),
    caption('pressureChart.axisTime'),
  ]);
  gauge.append(figure);
  const chosen = (machine: MachineId) => (element: Element) =>
    element.getAttribute('data-machine') === machine;
  return disposeAll([
    watch(
      store,
      (state) => state.phase,
      (units) =>
        dots.forEach((dot, index) => {
          const { x, y } = dotPosition(MACHINE_IDS[index], units);
          setAttributes(dot, { cx: round(x), cy: round(y) });
        }),
    ),
    watch(
      store,
      (state) => state.machine,
      (machine) => {
        curves.forEach((curve) =>
          curve.classList.toggle('coffee-chart__curve--chosen', chosen(machine)(curve)),
        );
        dots.forEach((dot) =>
          dot.classList.toggle('coffee-chart__dot--chosen', chosen(machine)(dot)),
        );
      },
    ),
    watchLocalized(store, LANGUAGE_ONLY, () => translateDom(figure)),
    watchLocalized(
      store,
      (state) => describe(state.phase),
      (label) => {
        if (graphic.getAttribute('aria-label') !== label) graphic.setAttribute('aria-label', label);
      },
    ),
    () => figure.remove(),
  ]);
}
