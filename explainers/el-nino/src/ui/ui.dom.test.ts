import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import { click, isFilled, pressed, readout, slide } from '@core/ui/page.testkit';
import elNino from '..';
import { CHAPTER_ACTION_IDS, LINK_IDS, PLACE_IDS, WAVES_IDS, YEAR_IDS } from '../ids';
import type { PresetId } from '../ids';
import { MOMENTS } from '../model/calendar';
import { NORMAL_TRADE_MS } from '../model/wind';
import { liveOcean } from '../state';
import type { ElNinoStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { formatDepth, formatLevel, formatPush, formatWind } from './format';
import { mountElNinoUi } from './mountChapters';
import { EL_NINO_READOUTS } from './readouts';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const LIVE_ROWS = [
  'windTilt',
  'windLevel',
  'coldDepth',
  'coldBelow',
  'wavePush',
  'loopWind',
  'loopLayer',
  'loopSurface',
  'loopEdge',
  'placeEffect',
  'placeWhen',
  'endSurface',
  'endLayer',
];
const MONTHS = [0, 0.5, 1.9, 3.2, 4, 7, 10.5, 12.5, 16.5, 17.5, 20, 24];
const STEPS_INTO_1998 = Array.from({ length: 26 }, (_, step) => step);
const { timeline } = elNino;

describe('el nino controls', () => {
  let store: ElNinoStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(preset: PresetId = 'tilt'): void {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = elNino.createStore();
    store.getState().applyPreset(preset);
    unmount = mountElNinoUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  }

  function gauge(id: string): string {
    return EL_NINO_READOUTS.find((row) => row.id === id)?.value(store.getState()) ?? '';
  }

  function sliderInput(): HTMLInputElement {
    const input = document.querySelector<HTMLInputElement>('[data-control="wind"]');
    if (!input) throw new Error('No wind slider');
    return input;
  }

  it('fills every row and keeps the gauge and the chapters on one reading', () => {
    mount();
    YEAR_IDS.forEach((year) => {
      store.getState().setYear(year);
      MONTHS.forEach((month) => {
        store.getState().setPhase(month);
        LIVE_ROWS.forEach((id) => expect(isFilled(readout(id)), id).toBe(true));
        expect(readout('coldDepth')).toBe(gauge('layer'));
        expect(readout('loopLayer')).toBe(gauge('layer'));
        expect(readout('endLayer')).toBe(gauge('layer'));
        expect(readout('loopSurface')).toBe(gauge('surface'));
        expect(readout('endSurface')).toBe(gauge('surface'));
        expect(readout('loopWind')).toBe(sliderInput().getAttribute('aria-valuetext'));
        expect(isFilled(gauge('month'))).toBe(true);
      });
    });
  });

  it('counts the warm layer down without a jump while single waves pass', () => {
    mount('ending');
    const texts = STEPS_INTO_1998.map((step) => {
      store.getState().setPhase(12 + step * timeline.step);
      return gauge('layer');
    });
    expect(texts.filter((text, index) => text !== texts[index - 1])).toEqual(
      [70, 60, 50].map(formatDepth),
    );
  });

  it('fills the meter of the warm layer by its depth', () => {
    mount();
    const meter = EL_NINO_READOUTS.find(({ id }) => id === 'layer')?.meter;
    const shares = MONTHS.map((month) => {
      store.getState().setPhase(month);
      return meter?.share(store.getState()) ?? -1;
    });
    shares.forEach((share) => {
      expect(share).toBeGreaterThan(0);
      expect(share).toBeLessThanOrEqual(1);
    });
    expect(shares[MONTHS.indexOf(10.5)]).toBeGreaterThan(shares[MONTHS.indexOf(12.5)]);
  });

  it('opens with the slider on the wind of January and moves the ocean with it', () => {
    mount();
    expect(sliderInput().value).toBe('5.5');
    expect(readout('windTilt')).toBe(formatDepth(110));
    expect(readout('windLevel')).toBe(formatLevel(40));
    slide('wind', 0);
    expect(store.getState().wind).toBe(0);
    expect(readout('windTilt')).toBe(t('units.none'));
    expect(readout('windLevel')).toBe(t('units.none'));
    expect(readout('loopWind')).toBe(formatWind(0));
    expect(gauge('month')).toBe(t('timeline.settled'));
    store.getState().play();
    expect(sliderInput().value).toBe('5.5');
  });

  it('calls the ocean level while a wave holds the east deeper than the west', () => {
    mount();
    store.getState().setPhase(9.15);
    expect(liveOcean(store.getState()).tiltM).toBeLessThan(0);
    expect(readout('windTilt')).toBe(t('units.none'));
    expect(readout('windLevel')).toBe(t('units.none'));
  });

  it('lights the chip of the state it shows', () => {
    mount('cold');
    expect(pressed('year', 'normal')).toBe('true');
    click('year', 'la-nina');
    expect(YEAR_IDS.map((year) => pressed('year', year))).toEqual(['false', 'false', 'true']);
    store.getState().setWind(1);
    expect(YEAR_IDS.map((year) => pressed('year', year))).toEqual(['false', 'false', 'false']);
    click('year', 'normal');
    expect(pressed('year', 'normal')).toBe('true');
    expect(Number(sliderInput().value)).toBe(NORMAL_TRADE_MS);
  });

  it('tells one wave from the series, and neither in another year', () => {
    mount('wave');
    const lit = () => WAVES_IDS.filter((waves) => pressed('waves', waves) === 'true');
    expect(lit()).toEqual(['series']);
    click('waves', 'one');
    expect(lit()).toEqual(['one']);
    expect(store.getState()).toMatchObject({ phase: 1.9, playing: true });
    expect(readout('wavePush')).toBe(t('units.none'));
    store.getState().setPhase(3);
    expect(readout('wavePush')).toBe(formatPush(25));
    store.getState().setYear('normal');
    expect(lit()).toEqual([]);
    store.getState().setWind(3);
    expect(lit()).toEqual([]);
    click('waves', 'series');
    expect(lit()).toEqual(['series']);
  });

  it('toggles the links and the places', () => {
    mount('loop');
    LINK_IDS.forEach((link) => {
      click('link', link);
      expect(LINK_IDS.filter((id) => pressed('link', id) === 'true')).toEqual([link]);
    });
    click('link', 'storms');
    expect(pressed('link', 'storms')).toBe('false');
    PLACE_IDS.forEach((place) => {
      click('place', place);
      expect(readout('placeEffect')).toBe(t(`units.placeEffect.${place}`));
      expect(readout('placeWhen')).toBe(t(`units.placeWhen.${place}`));
      expect(PLACE_IDS.filter((id) => pressed('place', id) === 'true')).toEqual([place]);
    });
    click('place', 'world');
    expect(readout('placeEffect')).toBe(t('units.placeEffect.none'));
  });

  it('lights a moment only while the clock rests on it', () => {
    mount('ending');
    click('moment', 'peak');
    expect(store.getState().phase).toBe(MOMENTS.peak);
    expect(pressed('moment', 'peak')).toBe('true');
    store.getState().step(0.25);
    expect(pressed('moment', 'peak')).toBe('false');
    click('moment', 'tradesReturn');
    expect(store.getState().playing).toBe(true);
    [16.5, 17, 17.5].forEach((month) => {
      store.getState().setPhase(month);
      expect(pressed('moment', 'tradesReturn')).toBe('true');
    });
    store.getState().setPhase(17.6);
    expect(pressed('moment', 'tradesReturn')).toBe('false');
    click('moment', 'laNina');
    expect(pressed('moment', 'laNina')).toBe('true');
    store.getState().setYear('la-nina');
    expect(pressed('moment', 'laNina')).toBe('false');
  });

  it('lights no moment that playback only passes', () => {
    mount('ending');
    (['peak', 'layerThin', 'laNina'] as const).forEach((moment) => {
      click('moment', moment);
      store.getState().play();
      expect(pressed('moment', moment)).toBe('false');
      store.getState().pause();
      expect(pressed('moment', moment)).toBe('true');
    });
  });

  it('switches between the stretched height and the real proportions', () => {
    mount();
    expect(pressed('shape', 'stretched')).toBe('true');
    click('shape', 'real');
    expect(store.getState().view.trueShape).toBe(true);
    expect(pressed('shape', 'real')).toBe('true');
    click('shape', 'stretched');
    expect(store.getState().view.trueShape).toBe(false);
  });

  it('has an action for every chip row and rejects values it does not know', () => {
    mount();
    expect(Object.keys(CHAPTER_ACTIONS)).toEqual([...CHAPTER_ACTION_IDS]);
    CHAPTER_ACTION_IDS.forEach((id) =>
      expect(() => CHAPTER_ACTIONS[id].run(store.getState(), 'elsewhere')).toThrow(),
    );
  });
});
