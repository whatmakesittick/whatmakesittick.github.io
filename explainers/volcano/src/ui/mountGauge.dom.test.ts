import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { isFilled } from '@core/ui/page.testkit';
import { mountReadouts } from '@core/ui/readouts';
import { CYCLE, LAUNCH_RANGE } from '../model';
import { RECORD_IDS, VOLCANO_IDS } from '../ids';
import { createVolcanoStore } from '../state';
import type { VolcanoStore, VolcanoStoreState } from '../state';
import { mountGauge } from './mountGauge';
import { LIVE_LABELS, VOLCANO_READOUTS, shownTilt } from './readouts';
import { initTestLocale } from './testing';

type Act = (state: VolcanoStoreState) => void;

const DIGIT = /\d/g;
const PICTURES: readonly Act[] = [
  (state) => state.setLaunch(LAUNCH_RANGE.min),
  (state) => state.setLaunch(LAUNCH_RANGE.max),
  ...RECORD_IDS.map(
    (id): Act =>
      (state) =>
        state.showRecord(id),
  ),
  ...VOLCANO_IDS.map(
    (id): Act =>
      (state) =>
        state.setVolcano(id),
  ),
  (state) => state.setWind('southwest'),
];

describe('the gauge', () => {
  let store: VolcanoStore;
  let unmount = () => {};

  beforeAll(() => initTestLocale());
  beforeEach(() => {
    document.body.innerHTML = '<aside class="gauge"><dl data-readouts></dl></aside>';
    store = createVolcanoStore();
    const unmountReadouts = mountReadouts(document, store, VOLCANO_READOUTS);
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

  const text = (selector: string) => gauge().querySelector(selector)?.textContent;
  const label = (id: string) => text(`[data-readout="${id}"] dt`);
  const tilt = () => text('.gauge-tilt__value > :first-child');
  const value = (id: string) =>
    VOLCANO_READOUTS.find((readout) => readout.id === id)?.value(store.getState());
  const chart = () => gauge().querySelector('canvas');

  it('has room from the start for every text that can come', () => {
    const room = new Set(
      [...document.querySelectorAll('.gauge-tilt__room > *')].map(({ textContent }) => textContent),
    );
    const fits = () =>
      [...VOLCANO_READOUTS.map((readout) => readout.value), shownTilt].forEach((read) => {
        const shown = read(store.getState());
        expect(isFilled(shown)).toBe(true);
        expect(room, shown).toContain(shown.replace(DIGIT, '0'));
      });
    for (let phase = 0; phase < CYCLE; phase += 0.25) {
      store.getState().setPhase(phase);
      fits();
    }
    store.getState().applyPreset('fallout');
    PICTURES.forEach((show) => {
      show(store.getState());
      fits();
      Object.values(LIVE_LABELS).forEach((key) => {
        expect(room).toContain(t(key(store.getState())));
      });
    });
  });

  it('shows the tilt of the moment', () => {
    store.getState().setPhase(48);
    expect(tilt()).toBe('+31 µrad');
    store.getState().setPhase(88);
    expect(tilt()).toBe('−2 µrad');
  });

  it('gives the time of 15 February only while the picture shows that day', () => {
    store.getState().applyPreset('height');
    ['episode43', 'iki1959'].forEach((id) => {
      store.getState().showRecord(id as 'episode43' | 'iki1959');
      expect([label('clock'), value('clock')]).toEqual([
        t('readouts.shown'),
        t(`timeline.record.${id}`),
      ]);
    });
    store.getState().showRecord('episode42');
    expect([label('clock'), value('clock')]).toEqual([
      t('readouts.clock'),
      t('units.dateTime', { date: '15 February', time: '15:51' }),
    ]);
    store.getState().setLaunch(44);
    expect([label('clock'), value('clock')]).toEqual([t('readouts.shown'), t('timeline.trial')]);
    store.getState().play();
    expect(label('clock')).toBe(t('readouts.clock'));
  });

  it('keeps the numbers of that day under the other wind', () => {
    store.getState().applyPreset('fallout');
    const before = [value('height'), value('output'), tilt()];
    store.getState().setWind('southwest');
    expect([label('clock'), value('clock')]).toEqual([
      t('readouts.shown'),
      t('timeline.otherWind'),
    ]);
    expect([value('height'), value('output'), tilt()]).toEqual(before);
    expect(gauge().hasAttribute('data-other-picture')).toBe(false);
  });

  it('claims nothing about the ground of another volcano', () => {
    (['helens', 'pinatubo'] as const).forEach((id) => {
      store.getState().setVolcano(id);
      expect([label('clock'), value('clock')]).toEqual([
        t('readouts.shown'),
        t(`controls.volcanoOptions.${id}`),
      ]);
      expect([label('height'), value('height')]).toEqual([
        t('readouts.column'),
        t(`units.column.height.${id}`),
      ]);
      expect([tilt(), value('output')]).toEqual([t('units.unknown'), t('units.unknown')]);
      expect(gauge().hasAttribute('data-other-picture')).toBe(true);
      expect(chart()?.getAttribute('aria-hidden')).toBe('true');
    });
    store.getState().setVolcano('kilauea');
    expect(label('height')).toBe(t('readouts.height'));
    expect(gauge().hasAttribute('data-other-picture')).toBe(false);
    expect(chart()?.hasAttribute('aria-hidden')).toBe(false);
  });

  it('takes itself down', () => {
    store.getState().setVolcano('helens');
    unmount();
    expect(document.querySelector('.gauge-tilt')).toBeNull();
    expect(gauge().hasAttribute('data-other-picture')).toBe(false);
  });
});
