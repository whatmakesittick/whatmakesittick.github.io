import { onLanguageChanged } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { html } from '@core/ui/dom';
import { steadyText } from '@core/ui/steadyText';
import { watchLocalized } from '@core/ui/subscribe';
import { VOLCANO_IDS } from '../ids';
import { liveTilt } from '../state';
import type { VolcanoStore, VolcanoStoreState } from '../state';
import { tiltText } from './format';
import { VOLCANO_READOUTS } from './readouts';
import { mountTiltChart } from './tiltChart';

const DIGITS = /\d/g;
const WIDE_DIGIT = '0';

function shownTilt(state: VolcanoStoreState): string {
  return tiltText(liveTilt(state));
}

function everyShape(store: VolcanoStore): readonly string[] {
  const state = store.getState();
  const states = [
    ...store
      .rehearse()
      .map((moment) => ({ ...moment, launchMs: null, volcano: 'kilauea' as const })),
    { ...state, launchMs: 0 },
    ...VOLCANO_IDS.map((volcano) => ({ ...state, volcano })),
  ];
  const texts = VOLCANO_READOUTS.flatMap(({ value }) => states.map(value));
  return [...new Set(texts.map((text) => text.replace(DIGITS, WIDE_DIGIT)))];
}

export function mountGauge(gauge: HTMLElement, store: VolcanoStore): Disposer {
  const room = html('div', { class: 'gauge-tilt__room', 'aria-hidden': 'true' });
  const value = html('span', { class: 'gauge-tilt__value number' });
  const canvas = html('canvas', {
    class: 'gauge-tilt__chart',
    role: 'img',
    'data-i18n-attr': 'aria-label:gauge.chart',
  });
  const caption = html('div', { class: 'gauge-tilt__caption' }, [
    html('span', { class: 'gauge-tilt__name', 'data-i18n': 'gauge.tilt' }),
    value,
  ]);
  const figure = html('div', { class: 'gauge-tilt' }, [room, caption, canvas]);
  const reserve = () =>
    room.replaceChildren(
      ...everyShape(store).map((text) => html('span', { class: 'number' }, [text])),
    );
  reserve();
  gauge.append(figure);
  const unmount = disposeAll([
    onLanguageChanged(reserve),
    watchLocalized(
      store,
      shownTilt,
      steadyText(value, () => store.rehearse().map(shownTilt)),
    ),
    mountTiltChart(canvas, store),
  ]);
  return () => {
    unmount();
    figure.remove();
  };
}
