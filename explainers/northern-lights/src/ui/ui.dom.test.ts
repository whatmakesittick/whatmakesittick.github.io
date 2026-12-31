import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import { click, isFilled, pressed, slide } from '@core/ui/page.testkit';
import aurora from '..';
import {
  CAPTURE_IDS,
  CHAPTER_ACTION_IDS,
  CITY_IDS,
  FILTER_IDS,
  IMF_IDS,
  LINES_IDS,
  MOMENT_IDS,
  PRESET_IDS,
  SIGHT_IDS,
  STORM_IDS,
} from '../ids';
import type { ChapterActionId, PresetId } from '../ids';
import {
  ENERGY_RANGE,
  EXPOSURE_RANGE,
  KP_RANGE,
  MOMENT_UNITS,
  STAND_RANGE,
  WIND_RANGE,
} from '../model';
import type { AuroraStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { AURORA_CHOICES } from './dock';
import { mountAuroraUi } from './mountChapters';
import { AURORA_READOUTS } from './readouts';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const ROWS = [
  'standAngle',
  'standLook',
  'electronSpeed',
  'electronHeight',
  'electronAir',
  'windTravel',
  'windShield',
  'windWarning',
  'tailSince',
  'tailEvent',
  'ringEdge',
  'cityVerdict',
  'cityDistance',
  'cityAngle',
  'eyeSees',
  'pictureShows',
  'motionShows',
];
const UNITS = [0, 18, 22, 29, 38, 47, 50, 56, 70, 86, 100];

describe('the widgets of the chapters', () => {
  let store: AuroraStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(preset: PresetId = 'curtains'): void {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = aurora.createStore();
    store.getState().applyPreset(preset);
    const releases = [
      mountAuroraUi(document, store),
      mountActions(document, store, CHAPTER_ACTIONS),
    ];
    unmount = () => releases.forEach((release) => release?.());
  }

  function shown(id: string): string {
    const row = document.querySelector(`[data-readout="${id}"]`);
    return row?.querySelector(':scope > :first-child')?.textContent ?? row?.textContent ?? '';
  }

  function gauge(id: string): string {
    return AURORA_READOUTS.find((row) => row.id === id)?.value(store.getState()) ?? '';
  }

  function slider(control: string): HTMLInputElement {
    const input = document.querySelector<HTMLInputElement>(`[data-control="${control}"]`);
    if (!input) throw new Error(`No ${control} slider`);
    return input;
  }

  function lit(action: ChapterActionId, values: readonly string[]): string[] {
    return values.filter((value) => pressed(action, value) === 'true');
  }

  function reserved(): string[] {
    return [...document.querySelectorAll<HTMLElement>('[data-reserve]')].map(
      ({ dataset, parentElement }) => `${parentElement?.dataset.readout}: ${dataset.reserve}`,
    );
  }

  it('fill every row in every chapter, at every time', () => {
    PRESET_IDS.forEach((preset) => {
      mount(preset);
      IMF_IDS.forEach((imf) => {
        store.setState({ imf });
        UNITS.forEach((unit) => {
          store.getState().setPhase(unit);
          ROWS.forEach((id) => expect(isFilled(shown(id)), `${preset} ${id}`).toBe(true));
          AURORA_READOUTS.forEach(({ id }) => expect(isFilled(gauge(id)), id).toBe(true));
        });
      });
      unmount();
    });
  });

  it('move the picture with the sliders, and the sliders with the picture', () => {
    mount();
    expect(slider('stand').value).toBe('80');
    slide('stand', 0);
    expect(store.getState()).toMatchObject({ sight: 'ground', standKm: 0 });
    expect(shown('standAngle')).toBe(t('units.degrees', { value: '90' }));
    expect(shown('standLook')).toBe(t('units.look.crown'));

    slide('energy', 0);
    expect(store.getState()).toMatchObject({ sight: 'orbit', energyStep: 0, playing: false });
    const slow = shown('electronHeight');
    slide('energy', ENERGY_RANGE.max);
    expect(shown('electronHeight')).not.toBe(slow);

    slide('wind', WIND_RANGE.max);
    expect(store.getState()).toMatchObject({ sight: 'field', windKms: WIND_RANGE.max });
    const near = shown('windShield');
    slide('wind', WIND_RANGE.min);
    expect(shown('windShield')).not.toBe(near);

    slide('kp', 9);
    expect(store.getState()).toMatchObject({ sight: 'orbit', kp: 9 });
    expect(slider('kp').getAttribute('aria-valuetext')).toBe(t('units.kp', { value: '9' }));
    store.getState().play();
    expect(slider('kp').value).toBe('2');

    slide('exposure', 0);
    expect(store.getState()).toMatchObject({ sight: 'ground', exposureStep: 0 });
    expect(slider('exposure').getAttribute('aria-valuetext')).toBe(
      t('units.seconds', { value: '0.5' }),
    );
  });

  it('say the same as the gauge about the snap', () => {
    mount('tail');
    UNITS.forEach((unit) => {
      store.getState().setPhase(unit);
      expect(shown('tailSince')).toBe(gauge('since'));
    });
    store.getState().setImf('north');
    expect(shown('tailSince')).toBe(t('units.noSnap'));
    expect(shown('tailEvent')).toBe(t('units.event.calm'));
  });

  it('find the lights from every city on a storm night', () => {
    mount('ring');
    expect(lit('city', CITY_IDS)).toEqual(['churchill']);
    expect(shown('cityVerdict')).toBe(t('units.verdict.overhead'));
    expect(shown('cityDistance')).toBe(t('units.underRing'));
    expect(shown('cityAngle')).toBe(t('units.overhead'));
    click('city', 'tokyo');
    expect(lit('city', CITY_IDS)).toEqual(['tokyo']);
    expect(shown('cityVerdict')).toBe(t('units.verdict.none'));
    expect(shown('cityAngle')).toBe(t('units.belowHorizon'));
    const quiet = shown('cityDistance');
    click('storm', 'may2024');
    expect(lit('storm', STORM_IDS)).toEqual(['may2024']);
    expect(shown('cityDistance')).not.toBe(quiet);
  });

  it('light the chip of what is on, and none beside its own place', () => {
    mount();
    expect(lit('lines', LINES_IDS)).toEqual(['off']);
    expect(lit('capture', CAPTURE_IDS)).toEqual(['camera']);
    click('lines', 'on');
    expect(lit('lines', LINES_IDS)).toEqual(['on']);
    click('capture', 'eye');
    expect(lit('capture', CAPTURE_IDS)).toEqual(['eye']);
    click('filter', 'red');
    expect(lit('filter', FILTER_IDS)).toEqual(['red']);
    expect(lit('lines', LINES_IDS)).toEqual([]);
    expect(lit('capture', CAPTURE_IDS)).toEqual([]);
    expect(lit('storm', STORM_IDS)).toEqual(['night']);
    slide('kp', KP_RANGE.max - 1);
    expect(lit('storm', STORM_IDS)).toEqual([]);
    MOMENT_IDS.forEach((id) => {
      click('moment', id);
      expect(store.getState().phase).toBe(MOMENT_UNITS[id]);
      expect(lit('moment', MOMENT_IDS)).toEqual([id]);
    });
    click('imf', 'north');
    expect(lit('imf', IMF_IDS)).toEqual(['north']);
    expect(lit('moment', MOMENT_IDS)).toEqual([]);
  });

  it('change the place with the chips of the text and the dock alike', () => {
    mount('tail');
    click('moment', 'breakup');
    SIGHT_IDS.forEach((id) => {
      click('sight', id);
      expect(lit('sight', SIGHT_IDS)).toEqual([id]);
      expect(AURORA_CHOICES[0].select(store.getState())).toBe(id);
      expect(store.getState().phase).toBe(MOMENT_UNITS.breakup);
    });
    AURORA_CHOICES[0].apply(store.getState(), 'field');
    expect(lit('sight', SIGHT_IDS)).toEqual(['field']);
  });

  it('do not take a chip that does not exist', () => {
    mount();
    CHAPTER_ACTION_IDS.forEach((id) =>
      expect(() => CHAPTER_ACTIONS[id].run(store.getState(), 'nothing')).toThrow(),
    );
  });

  it('keep the room for every text from the start', () => {
    mount();
    const before = reserved();
    expect(before).not.toHaveLength(0);
    const every = (range: { min: number; max: number; step: number }, set: (v: number) => void) => {
      for (let value = range.min; value <= range.max; value += range.step) set(value);
    };
    const { getState } = store;
    every(STAND_RANGE, (km) => getState().setStand(km));
    every(ENERGY_RANGE, (step) => getState().setEnergy(step));
    every(WIND_RANGE, (kms) => getState().setWind(kms));
    every(KP_RANGE, (kp) => CITY_IDS.forEach((city) => store.setState({ kp, city })));
    every(EXPOSURE_RANGE, (step) => getState().setExposure(step));
    IMF_IDS.forEach((imf) => {
      store.setState({ imf });
      UNITS.forEach((unit) => getState().setPhase(unit));
    });
    expect(reserved().filter((room) => !before.includes(room))).toEqual([]);
  });
});
