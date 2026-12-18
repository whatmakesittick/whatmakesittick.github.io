import { onLanguageChanged, t } from '@core/i18n';
import { clamp, lerp } from '@core/math';
import { html, setAttributes, setText, svg } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { watch, watchLocalized } from '@core/ui/subscribe';
import type { FaceState, PressureReading } from '../ids';
import { liveReading } from '../state';
import type { TunnelStore } from '../state';
import { THEME } from '../theme';
import { formatBar } from './format';

export interface WindowScale {
  low: number;
  high: number;
}

interface WindowParts {
  band: SVGRectElement;
  water: SVGLineElement;
  face: SVGGElement;
}

const VIEW_WIDTH = 120;
const VIEW_HEIGHT = 24;
const TRACK = { left: 4, right: 116, top: 8, height: 8 } as const;
const WATER_TICK = { top: 4, bottom: 20 } as const;
const FACE_MARKER = { top: 1, bottom: 23, half: 3, head: 4 } as const;
const TRACK_OPACITY = 0.6;
const BAND_OPACITY = 0.45;
const MARKER_STROKE = 1.5;
const TICK_STROKE = 1.5;
const COORDINATE_PRECISION = 100;
const BELOW_WATER_SHARE = 0.9;
const ABOVE_WINDOW_SHARE = 0.6;
const CAPTION_KEY = 'gauge.window';
const HIDDEN_STATES: readonly FaceState[] = ['released', 'open'];
const ALERT_STATES: readonly FaceState[] = ['low', 'high'];

function round(value: number): number {
  return Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION;
}

export function windowScale({ waterKpa, minKpa, maxKpa }: PressureReading): WindowScale {
  return {
    low: BELOW_WATER_SHARE * waterKpa,
    high: maxKpa + ABOVE_WINDOW_SHARE * (maxKpa - minKpa),
  };
}

export function windowX(kpa: number, { low, high }: WindowScale): number {
  return round(lerp(TRACK.left, TRACK.right, clamp((kpa - low) / (high - low), 0, 1)));
}

function faceMarker(): SVGGElement {
  const { top, bottom, half, head } = FACE_MARKER;
  return svg('g', { class: 'support-window__face', 'stroke-width': MARKER_STROKE }, [
    svg('path', { d: `M${-half} ${top}h${2 * half}l${-half} ${head}Z` }),
    svg('line', { x1: 0, x2: 0, y1: top, y2: bottom }),
  ]);
}

function createGraphic() {
  const track = svg('rect', {
    class: 'support-window__track',
    x: TRACK.left,
    y: TRACK.top,
    width: TRACK.right - TRACK.left,
    height: TRACK.height,
    fill: THEME.fill,
    'fill-opacity': TRACK_OPACITY,
  });
  const band = svg('rect', {
    class: 'support-window__band',
    y: TRACK.top,
    height: TRACK.height,
    fill: THEME.support,
    'fill-opacity': BAND_OPACITY,
  });
  const water = svg('line', {
    class: 'support-window__water',
    y1: WATER_TICK.top,
    y2: WATER_TICK.bottom,
    stroke: THEME.waterForce,
    'stroke-width': TICK_STROKE,
  });
  const face = faceMarker();
  const graphic = svg(
    'svg',
    { class: 'support-window', viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`, role: 'img' },
    [track, band, water, face],
  );
  return { graphic, parts: { band, water, face } };
}

function faceTone(state: FaceState): string {
  return ALERT_STATES.includes(state) ? THEME.alert : THEME.text;
}

function showWindow({ band, water, face }: WindowParts, pressure: PressureReading): void {
  const scale = windowScale(pressure);
  const minX = windowX(pressure.minKpa, scale);
  const waterX = windowX(pressure.waterKpa, scale);
  const tone = faceTone(pressure.state);
  setAttributes(band, { x: minX, width: round(windowX(pressure.maxKpa, scale) - minX) });
  setAttributes(water, { x1: waterX, x2: waterX });
  setAttributes(face, {
    transform: `translate(${windowX(pressure.faceKpa, scale)} 0)`,
    fill: tone,
    stroke: tone,
  });
}

function describeWindow({ faceKpa, minKpa, maxKpa }: PressureReading): string {
  return t('gauge.windowLabel', {
    face: formatBar(faceKpa),
    min: formatBar(minKpa),
    max: formatBar(maxKpa),
  });
}

function showCaption(caption: HTMLElement): Disposer {
  const show = () => setText(caption, t(CAPTION_KEY));
  show();
  return onLanguageChanged(show);
}

export function mountSupportWindow(gauge: HTMLElement, store: TunnelStore): Disposer {
  const { graphic, parts } = createGraphic();
  const caption = html('p', { class: 'support-window__caption', 'data-i18n': CAPTION_KEY });
  const figure = html('div', { class: 'support-window__figure', 'data-support-window': '' }, [
    graphic,
    caption,
  ]);
  gauge.append(figure);
  return disposeAll([
    watch(
      store,
      (state) => liveReading(state).pressure,
      (pressure) => showWindow(parts, pressure),
    ),
    watch(
      store,
      (state) => HIDDEN_STATES.includes(liveReading(state).pressure.state),
      (hidden) => setAttributes(figure, { hidden }),
    ),
    watchLocalized(
      store,
      (state) => describeWindow(liveReading(state).pressure),
      (label) => setAttributes(graphic, { 'aria-label': label }),
    ),
    showCaption(caption),
    () => figure.remove(),
  ]);
}
