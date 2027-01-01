import { onLanguageChanged, t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { html, requireElement, setAttributes, setText } from '@core/ui/dom';
import { watch, watchLocalized } from '@core/ui/subscribe';
import type { TornadoStore } from '../state';
import { mountDayChart } from './dayChart';
import { everyPicture } from './pictures';
import { TORNADO_READOUTS, clockLabelKey, showsTheDay } from './readouts';

const DIGITS = /\d/g;
const WIDE_DIGIT = '0';
const LABEL_KEYS = ['readouts.clock', 'readouts.shown'] as const;
const OTHER_PICTURE = 'data-other-picture';

function different(texts: readonly string[]): readonly string[] {
  return [...new Set(texts.map((text) => text.replace(DIGITS, WIDE_DIGIT)))];
}

function roomFor(store: TornadoStore): readonly HTMLElement[] {
  const pictures = everyPicture(store);
  const values = TORNADO_READOUTS.flatMap(({ value }) => pictures.map(value));
  return [
    ...different(values).map((text) => html('span', { class: 'number' }, [text])),
    ...LABEL_KEYS.map((key) => html('span', { class: 'gauge-curve__name' }, [t(key)])),
  ];
}

export function mountGauge(gauge: HTMLElement, store: TornadoStore): Disposer {
  const label = requireElement(gauge, '[data-readout="clock"] dt');
  const room = html('div', { class: 'gauge-curve__room', 'aria-hidden': 'true' });
  const canvas = html('canvas', {
    class: 'gauge-curve__chart',
    role: 'img',
    'data-i18n-attr': 'aria-label:gauge.chart',
  });
  const legend = html('div', { class: 'gauge-curve__legend', 'aria-hidden': 'true' }, [
    html('span', { 'data-curve': 'wind', 'data-i18n': 'gauge.wind' }),
    html('span', { 'data-curve': 'width', 'data-i18n': 'gauge.width' }),
  ]);
  const figure = html('div', { class: 'gauge-curve' }, [room, legend, canvas]);
  const reserve = () => room.replaceChildren(...roomFor(store));
  reserve();
  gauge.append(figure);
  const unmount = disposeAll([
    onLanguageChanged(reserve),
    watchLocalized(store, clockLabelKey, (key) => {
      label.dataset.i18n = key;
      setText(label, t(key));
    }),
    watch(store, showsTheDay, (onTheDay) => {
      gauge.toggleAttribute(OTHER_PICTURE, !onTheDay);
      setAttributes(canvas, { 'aria-hidden': onTheDay ? undefined : 'true' });
    }),
    mountDayChart(canvas, store),
  ]);
  return () => {
    unmount();
    gauge.removeAttribute(OTHER_PICTURE);
    figure.remove();
  };
}
