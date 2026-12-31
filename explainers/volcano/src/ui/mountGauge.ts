import { onLanguageChanged, t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { html, requireElement, setAttributes, setText } from '@core/ui/dom';
import { steadyText } from '@core/ui/steadyText';
import { watch, watchLocalized } from '@core/ui/subscribe';
import { RECORD_IDS, VOLCANO_IDS } from '../ids';
import { RECORDS, speedOf } from '../model';
import { AT_KILAUEA, followsClock } from '../state';
import type { Change, VolcanoStore, VolcanoStoreState } from '../state';
import { LIVE_LABELS, VOLCANO_READOUTS, shownTilt } from './readouts';
import { mountTiltChart } from './tiltChart';

type LiveLabel = keyof typeof LIVE_LABELS;

const DIGITS = /\d/g;
const WIDE_DIGIT = '0';
const LABEL_IDS = Object.keys(LIVE_LABELS) as LiveLabel[];
const VALUES = [...VOLCANO_READOUTS.map(({ value }) => value), shownTilt];
const OTHER_PICTURE = 'data-other-picture';

const ON_THE_DAY: Change = { ...AT_KILAUEA, wind: 'trade' };
const OTHER_PICTURES: readonly Change[] = [
  { launchMs: 0 },
  ...RECORD_IDS.map((id) => ({ launchMs: speedOf(RECORDS[id]) })),
  ...VOLCANO_IDS.map((volcano) => ({ volcano })),
  { preset: 'fallout', wind: 'southwest' },
];

function everyPicture(store: VolcanoStore): readonly VolcanoStoreState[] {
  const live = { ...store.getState(), ...ON_THE_DAY };
  return [
    ...store.rehearse().map((moment) => ({ ...moment, ...ON_THE_DAY })),
    ...OTHER_PICTURES.map((change) => ({ ...live, ...change })),
  ];
}

function different(texts: readonly string[]): readonly string[] {
  return [...new Set(texts.map((text) => text.replace(DIGITS, WIDE_DIGIT)))];
}

function bindLabel(gauge: HTMLElement, store: VolcanoStore, id: LiveLabel): Disposer {
  const label = requireElement(gauge, `[data-readout="${id}"] dt`);
  return watchLocalized(store, LIVE_LABELS[id], (key) => {
    label.dataset.i18n = key;
    setText(label, t(key));
  });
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
    html('span', { class: 'gauge-tilt__short-name', 'data-i18n': 'gauge.short' }),
    value,
  ]);
  const figure = html('div', { class: 'gauge-tilt' }, [room, caption, canvas]);
  const reserve = () => {
    const pictures = everyPicture(store);
    const values = VALUES.flatMap((read) => pictures.map(read));
    const labels = LABEL_IDS.flatMap((id) => pictures.map(LIVE_LABELS[id])).map((key) => t(key));
    room.replaceChildren(
      ...different(values).map((text) => html('span', { class: 'number' }, [text])),
      ...different(labels).map((text) => html('span', { class: 'gauge-tilt__name' }, [text])),
    );
  };
  reserve();
  gauge.append(figure);
  const unmount = disposeAll([
    onLanguageChanged(reserve),
    ...LABEL_IDS.map((id) => bindLabel(gauge, store, id)),
    watch(store, followsClock, (onTheDay) => {
      gauge.toggleAttribute(OTHER_PICTURE, !onTheDay);
      setAttributes(canvas, { 'aria-hidden': onTheDay ? undefined : 'true' });
    }),
    watchLocalized(
      store,
      shownTilt,
      steadyText(value, () => everyPicture(store).map(shownTilt)),
    ),
    mountTiltChart(canvas, store),
  ]);
  return () => {
    unmount();
    gauge.removeAttribute(OTHER_PICTURE);
    figure.remove();
  };
}
