import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { translateDom } from '@core/i18n/dom';
import { html, setAttributes, svg } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { watch, watchLocalized } from '@core/ui/subscribe';
import { PHASE_IDS } from '../ids';
import type { PhaseId } from '../ids';
import { CYCLE_S, PHASE_SECONDS, depthAt, diveAt, realSeconds } from '../model';
import type { WhaleStore } from '../state';
import { PHASE_TONES, THEME } from '../theme';

export interface Point {
  x: number;
  y: number;
}

const VIEW_WIDTH = 240;
const VIEW_HEIGHT = 130;
const PLOT_LEFT = 4;
const PLOT_RIGHT = 236;
const PLOT_TOP = 4;
const PLOT_BOTTOM = 126;
const MAX_DEPTH_M = 1100;
const SAMPLE_STEP_S = 10;
const SECONDS_PER_MINUTE = 60;
const DOT_RADIUS = 3;
const LABEL_INSET_X = 6;
const LABEL_INSET_Y = 9;
const ZONE_OPACITY = 0.55;
const COORDINATE_PRECISION = 100;
const LANGUAGE_ONLY = () => null;

const ZONES = [
  { id: 'sunlight', fromM: 0, toM: 200, fill: THEME.seaShallow },
  { id: 'twilight', fromM: 200, toM: 1000, fill: THEME.seaTwilight },
  { id: 'midnight', fromM: 1000, toM: MAX_DEPTH_M, fill: THEME.seaMidnight },
] as const;

function xAt(seconds: number): number {
  return PLOT_LEFT + (seconds / CYCLE_S) * (PLOT_RIGHT - PLOT_LEFT);
}

function yAt(depthM: number): number {
  return PLOT_TOP + (depthM / MAX_DEPTH_M) * (PLOT_BOTTOM - PLOT_TOP);
}

function pointAt(seconds: number): Point {
  return { x: xAt(seconds), y: yAt(depthAt(seconds)) };
}

function round(value: number): string {
  return String(Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION);
}

function sampleTimes(phase: PhaseId): number[] {
  const { start, end } = PHASE_SECONDS[phase];
  const times: number[] = [];
  for (let seconds = start; seconds < end; seconds += SAMPLE_STEP_S) times.push(seconds);
  times.push(end);
  return times;
}

export function profilePath(phase: PhaseId): string {
  return sampleTimes(phase)
    .map((seconds, index) => {
      const { x, y } = pointAt(seconds);
      return `${index === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`;
    })
    .join(' ');
}

export function dotPosition(units: number): Point {
  return pointAt(realSeconds(units));
}

export function cycleMinutes(units: number): number {
  return Math.floor(realSeconds(units) / SECONDS_PER_MINUTE);
}

function zoneBand({ id, fromM, toM, fill }: (typeof ZONES)[number]): SVGElement[] {
  const top = yAt(fromM);
  const label = svg('text', {
    class: 'whale-profile__label',
    x: PLOT_LEFT + LABEL_INSET_X,
    y: top + LABEL_INSET_Y,
    'data-i18n': `profile.zones.${id}`,
  });
  const band = svg('rect', {
    class: 'whale-profile__zone',
    x: 0,
    y: top,
    width: VIEW_WIDTH,
    height: yAt(toM) - top + (toM === MAX_DEPTH_M ? VIEW_HEIGHT - PLOT_BOTTOM : 0),
    fill,
    'fill-opacity': ZONE_OPACITY,
  });
  return [band, label];
}

function createGraphic() {
  const curves = PHASE_IDS.map((phase) =>
    svg('path', {
      class: 'whale-profile__curve',
      d: profilePath(phase),
      stroke: PHASE_TONES[phase],
      fill: 'none',
      'data-phase': phase,
    }),
  );
  const dot = svg('circle', { class: 'whale-profile__dot', r: DOT_RADIUS });
  const graphic = svg(
    'svg',
    {
      class: 'whale-profile',
      viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
    },
    [...ZONES.flatMap(zoneBand), ...curves, dot],
  );
  return { graphic, dot };
}

function caption(key: string): HTMLElement {
  return html('p', { class: 'whale-profile__caption', 'data-i18n': key });
}

function describe(units: number): string {
  return t('profile.label', {
    depth: formatNumber(Math.round(diveAt(units).depthM)),
    minutes: formatNumber(cycleMinutes(units)),
  });
}

export function mountProfile(gauge: HTMLElement, store: WhaleStore): Disposer {
  const { graphic, dot } = createGraphic();
  const figure = html('div', { class: 'whale-profile__figure', 'data-whale-profile': '' }, [
    graphic,
    caption('profile.axisDepth'),
    caption('profile.axisTime'),
  ]);
  gauge.append(figure);
  return disposeAll([
    watch(
      store,
      (state) => state.phase,
      (units) => {
        const { x, y } = dotPosition(units);
        setAttributes(dot, { cx: round(x), cy: round(y) });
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
