import { onLanguageChanged } from '@core/i18n';
import type { Disposer } from '@core/ui/disposers';
import { html, setText } from '@core/ui/dom';
import type { ArtemisStore } from '../state';
import { liveSeconds } from '../state';
import { clockText } from './format';
import { mountStack } from './stackDrawing';

function longestClock(store: ArtemisStore): string {
  const texts = store.rehearse().map((state) => clockText(liveSeconds(state)));
  return texts.reduce((longest, text) => (text.length > longest.length ? text : longest));
}

export function mountGauge(gauge: HTMLElement, store: ArtemisStore): Disposer {
  const room = html('div', { class: 'gauge-stack__room number', 'aria-hidden': 'true' });
  const figure = html('div', { class: 'gauge-stack' }, [room]);
  const reserve = () => setText(room, longestClock(store));
  reserve();
  gauge.append(figure);
  const stopListening = onLanguageChanged(reserve);
  const unmount = mountStack(figure, store);
  return () => {
    stopListening();
    unmount();
    figure.remove();
  };
}
