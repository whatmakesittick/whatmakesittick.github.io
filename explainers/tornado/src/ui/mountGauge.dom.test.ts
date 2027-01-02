import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { isFilled } from '@core/ui/page.testkit';
import { mountReadouts } from '@core/ui/readouts';
import { PRESET_IDS } from '../ids';
import { CYCLE } from '../model/clock';
import { GUST_RANGE } from '../model/damage';
import { SPREAD_RANGE } from '../model/funnel';
import { RING_RANGE } from '../model/vortex';
import { createTornadoStore } from '../state';
import type { TornadoStore, TornadoStoreState } from '../state';
import { mountGauge } from './mountGauge';
import { TORNADO_READOUTS, clockLabelKey } from './readouts';
import { initTestLocale } from './testing';

type Act = (state: TornadoStoreState) => void;

const DIGIT = /\d/g;
const PICTURES: readonly Act[] = [
  (state) => state.setShear(8),
  (state) => state.setSwirl(90),
  (state) => state.setRecord('elReno'),
  ...[SPREAD_RANGE.min, SPREAD_RANGE.max].map(
    (at): Act =>
      (state) =>
        state.setSpread(at),
  ),
  ...[GUST_RANGE.min, 200, GUST_RANGE.max].map(
    (at): Act =>
      (state) =>
        state.setGust(at),
  ),
  ...[RING_RANGE.min, 400, RING_RANGE.max].map(
    (at): Act =>
      (state) =>
        state.setRing(at),
  ),
];

describe('the gauge', () => {
  let store: TornadoStore;
  let unmount = () => {};

  beforeAll(() => initTestLocale());
  beforeEach(() => {
    document.body.innerHTML = '<aside class="gauge"><dl data-readouts></dl></aside>';
    store = createTornadoStore();
    const unmountReadouts = mountReadouts(document, store, TORNADO_READOUTS);
    const unmountGauge = mountGauge(gauge(), store);
    unmount = () => {
      unmountGauge();
      unmountReadouts();
    };
  });
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function gauge(): HTMLElement {
    const element = document.querySelector<HTMLElement>('.gauge');
    if (!element) throw new Error('No gauge');
    return element;
  }

  const label = () => gauge().querySelector('[data-readout="clock"] dt')?.textContent;
  const value = (id: string) =>
    TORNADO_READOUTS.find((readout) => readout.id === id)?.value(store.getState());
  const chart = () => gauge().querySelector('canvas');
  const isOther = () => gauge().hasAttribute('data-other-picture');

  it('has room from the start for every text that can come', () => {
    const room = new Set(
      [...document.querySelectorAll('.gauge-curve__room > *')].map(
        ({ textContent }) => textContent,
      ),
    );
    const fits = () => {
      TORNADO_READOUTS.forEach((readout) => {
        const shown = readout.value(store.getState());
        expect(isFilled(shown)).toBe(true);
        expect(room, shown).toContain(shown.replace(DIGIT, '0'));
      });
      expect(room).toContain(t(clockLabelKey(store.getState())));
    };
    for (let phase = 0; phase <= CYCLE; phase += 0.5) {
      store.getState().setPhase(phase);
      fits();
    }
    PRESET_IDS.forEach((id) =>
      PICTURES.forEach((show) => {
        store.getState().applyPreset(id);
        show(store.getState());
        fits();
      }),
    );
  });

  it('gives the time of that day only while the picture shows that day', () => {
    store.getState().applyPreset('funnel');
    expect([label(), value('clock'), isOther()]).toEqual([t('readouts.clock'), '16:11', false]);
    store.getState().setSpread(14);
    expect([label(), value('clock'), isOther()]).toEqual([
      t('readouts.shown'),
      t('shown.drierAir'),
      true,
    ]);
    expect(chart()?.getAttribute('aria-hidden')).toBe('true');
    store.getState().play();
    expect([label(), isOther()]).toEqual([t('readouts.clock'), false]);
    expect(chart()?.hasAttribute('aria-hidden')).toBe(false);
  });

  it('claims no measured number for a picture that has none', () => {
    store.getState().setShear(8);
    expect([value('wind'), value('width')]).toEqual([t('units.unknown'), t('units.unknown')]);
    store.getState().applyPreset('inside');
    store.getState().setRecord('elReno');
    expect(value('wind')).toBe(t('units.record.elReno.wind'));
  });

  it('keeps the wind of that day when only the air gets drier', () => {
    store.getState().applyPreset('funnel');
    const wind = value('wind');
    store.getState().setSpread(14);
    expect(value('wind')).toBe(wind);
  });

  it('shows the gust that the house stands in', () => {
    store.getState().applyPreset('house');
    store.getState().setGust(250);
    expect(value('wind')).toBe(t('units.kmh', { value: '250' }));
  });

  it('takes itself down', () => {
    store.getState().setShear(8);
    unmount();
    expect(document.querySelector('.gauge-curve')).toBeNull();
    expect(isOther()).toBe(false);
  });
});
