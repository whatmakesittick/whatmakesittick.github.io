import { onLanguageChanged, t } from '@core/i18n';
import type { Disposer } from '@core/ui/disposers';
import { html } from '@core/ui/dom';
import { CITY_IDS } from '../ids';
import type { EclipseStore } from '../state';
import { atPlace } from './clockText';
import { glassesText, speedText } from './format';
import { mountSunPicture } from './sunPicture';

const WIDEST_TIME = '00:00:00';
const WIDEST_WORLD_TIME = '00:00';
const FASTEST_KMH = 100_000;

function widestNumbers(): readonly string[] {
  return [
    ...CITY_IDS.map((place) => atPlace(WIDEST_TIME, place)),
    t('units.clock.marker', { time: WIDEST_WORLD_TIME }),
    t('units.clock.ut', { time: WIDEST_WORLD_TIME }),
    speedText(FASTEST_KMH),
    speedText('edge'),
    speedText('gone'),
  ];
}

function widestWords(): readonly string[] {
  return (['on', 'off', 'set'] as const).map(glassesText);
}

export function mountGauge(gauge: HTMLElement, store: EclipseStore): Disposer {
  const room = html('div', { class: 'gauge-sun__room', 'aria-hidden': 'true' });
  const figure = html('div', { class: 'gauge-sun' }, [room]);
  const reserve = () =>
    room.replaceChildren(
      ...widestNumbers().map((text) => html('span', { class: 'number' }, [text])),
      ...widestWords().map((text) => html('span', { class: 'tone-text' }, [text])),
    );
  reserve();
  gauge.append(figure);
  const stopListening = onLanguageChanged(reserve);
  const unmount = mountSunPicture(figure, store);
  return () => {
    stopListening();
    unmount();
    figure.remove();
  };
}
