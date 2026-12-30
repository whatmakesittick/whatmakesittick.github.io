import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import { click, isFilled, pressed, slide } from '@core/ui/page.testkit';
import eclipse from '..';
import {
  CHAPTER_ACTION_IDS,
  CITY_IDS,
  DATE_IDS,
  DISTANCE_IDS,
  EVENT_IDS,
  GAZE_IDS,
  GLASSES_IDS,
  MOMENT_IDS,
  MONTH_IDS,
  PRESET_IDS,
  SIGHT_IDS,
  TRACK_IDS,
} from '../ids';
import type { ChapterActionId, PresetId } from '../ids';
import { EXPOSURE_RANGE, MONTH_RANGE, MOON_RANGE, PROBE_RANGE } from '../model';
import { liveUt } from '../state';
import type { EclipseStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { ECLIPSE_CHOICES } from './dock';
import { mountEclipseUi } from './mountChapters';
import { ECLIPSE_READOUTS } from './readouts';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const ROWS = [
  'probeCovered',
  'probeWhere',
  'moonSize',
  'moonOutcome',
  'monthMiss',
  'monthResult',
  'placeDark',
  'placeCovered',
  'placeTime',
  'placeHeight',
  'trackLongest',
  'trackWidth',
  'trackSpeed',
  'trackMoon',
  'countdownCovered',
  'countdownLight',
  'countdownFeel',
  'countdownGlasses',
  'exposureShows',
  'exposureLost',
  'exposureGlasses',
];
const UNITS = [0, 10, 26, 33, 41, 50, 59.5, 75, 100];
const ABOUT_KM = 'units.aboutKilometres';

describe('the widgets of the chapters', () => {
  let store: EclipseStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(preset: PresetId = 'shadow'): void {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = eclipse.createStore();
    store.getState().applyPreset(preset);
    const releases = [
      mountEclipseUi(document, store),
      mountActions(document, store, CHAPTER_ACTIONS),
    ];
    unmount = () => releases.forEach((release) => release?.());
  }

  function shown(id: string): string {
    const row = document.querySelector(`[data-readout="${id}"]`);
    return row?.querySelector(':scope > :first-child')?.textContent ?? row?.textContent ?? '';
  }

  function gauge(id: string): string {
    return ECLIPSE_READOUTS.find((row) => row.id === id)?.value(store.getState()) ?? '';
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
      UNITS.forEach((unit) => {
        store.getState().setPhase(unit);
        ROWS.forEach((id) => expect(isFilled(shown(id)), `${preset} ${id}`).toBe(true));
        ECLIPSE_READOUTS.forEach(({ id }) => expect(isFilled(gauge(id)), id).toBe(true));
      });
      unmount();
    });
  });

  it('open with the numbers that stand in the markup', () => {
    mount();
    const percent = (value: string) => t('units.percent', { value });
    const ofTheMoment = (id: string) => id.startsWith('countdown') || id === 'exposureGlasses';
    const elsewhere = ROWS.filter((id) => !ofTheMoment(id));
    expect(elsewhere.map(shown)).toEqual([
      percent('100'),
      t('units.where.dark'),
      t('units.size.wider', { percent: '8' }),
      t('units.outcome.total'),
      t('units.miss.above', { value: '900' }),
      t('units.result.total'),
      t('units.lasts', { minutes: '4', seconds: '39' }),
      percent('100'),
      t('units.clock.local', { time: '10:47' }),
      t('units.degrees', { value: '38' }),
      t('units.lasts', { minutes: '6', seconds: '23' }),
      t(ABOUT_KM, { value: '255' }),
      t('units.aboutKmh', { value: '2,400' }),
      t(ABOUT_KM, { value: '357,000' }),
      t('units.shows.streamers'),
      t('units.lost.streamers'),
    ]);
    store.getState().applyPreset('ground');
    expect(ROWS.filter((id) => id.startsWith('countdown')).map(shown)).toEqual([
      percent('91'),
      percent('5.9'),
      t('units.feel.thin'),
      t('units.glasses.on'),
    ]);
    store.getState().applyPreset('corona');
    expect(shown('exposureGlasses')).toBe(t('units.glasses.on'));
  });

  it('say the same as the gauge about the Sun', () => {
    mount('ground');
    UNITS.forEach((unit) => {
      store.getState().setPhase(unit);
      expect(shown('countdownCovered')).toBe(gauge('covered'));
      expect(shown('countdownGlasses')).toBe(gauge('glasses'));
    });
    store.getState().applyPreset('corona');
    const advice = [33, 39.5, 41, 50, 57.7, 59.5].map((unit) => {
      store.getState().setPhase(unit);
      expect(shown('exposureGlasses')).toBe(gauge('glasses'));
      return gauge('glasses');
    });
    const [on, off] = ['on', 'off'].map((eyes) => t(`units.glasses.${eyes}`));
    expect(advice).toEqual([on, on, off, off, on, on]);
    store.getState().applyPreset('shadow');
    [0, 500, 1500, 3500].forEach((kilometres) => {
      slide('probe', kilometres);
      expect(shown('probeCovered')).toBe(gauge('covered'));
    });
    [...CITY_IDS].forEach((place) => {
      click('place', place);
      expect(shown('placeCovered')).toBe(gauge('covered'));
    });
  });

  it('move the picture with the sliders, and the sliders with the picture', () => {
    mount();
    slide('probe', 1500);
    expect(store.getState()).toMatchObject({ probeKm: 1500, playing: false });
    expect(shown('probeWhere')).toBe(t('units.where.pale'));
    store.getState().play();
    expect(slider('probe').value).toBe('0');

    slide('moon', 385_000);
    expect(shown('moonSize')).toBe(t('units.size.same'));
    expect(shown('moonOutcome')).toBe(t('units.outcome.sliver'));
    slide('moon', 400_000);
    expect(store.getState()).toMatchObject({ sight: 'sun', moonKm: 400_000 });
    expect(shown('moonOutcome')).toBe(t('units.outcome.ring'));
    click('date', 'feb6');
    expect(slider('moon').value).toBe('403000');
    expect(shown('moonSize')).toBe(t('units.size.narrower', { percent: '7' }));

    slide('month', 0);
    expect(slider('month').getAttribute('aria-valuetext')).toBe('7 January');
    expect(shown('monthResult')).toBe(t('units.result.miss'));

    slide('countdown', 100);
    expect(store.getState()).toMatchObject({ sight: 'ground', phase: 44 });
    expect(slider('countdown').getAttribute('aria-valuetext')).toBe(t('units.darkNow'));
    store.getState().setPhase(20);
    expect(Number(slider('countdown').value)).toBeLessThan(60);

    slide('exposure', 0);
    expect(store.getState()).toMatchObject({ sight: 'sun', exposure: 0 });
    expect(shown('exposureShows')).toBe(t('units.shows.pink'));
  });

  it('compare the places and the tracks', () => {
    mount('track');
    expect(lit('place', CITY_IDS)).toEqual(['tarifa']);
    click('place', 'paris');
    expect(lit('place', CITY_IDS)).toEqual(['paris']);
    expect(shown('placeDark')).toBe(t('units.neverDark'));
    click('track', 'last');
    expect(lit('track', TRACK_IDS)).toEqual(['last']);
    expect(lit('place', CITY_IDS)).toEqual(['leon']);
    expect(shown('trackLongest')).toBe(t('units.lasts', { minutes: '2', seconds: '18' }));
    click('place', 'mecca');
    expect(shown('placeHeight')).toBe(t('units.sunDown'));
    expect(shown('placeTime')).toBe(t('units.sunDown'));
    expect(gauge('glasses')).toBe(t('units.glasses.set'));
    expect(gauge('covered')).toBe(t('units.percent', { value: '0' }));
    click('place', 'kyiv');
    expect(gauge('covered')).toBe(shown('placeCovered'));
    expect(gauge('glasses')).toBe(t('units.glasses.on'));
    click('place', 'madrid');
    expect(gauge('covered')).toBe(shown('placeCovered'));
    expect(gauge('speed')).toBe(t('units.atEdge'));
  });

  it('say the same as the gauge about every month', () => {
    mount('months');
    const seen = MONTH_IDS.map((month, index) => {
      slide('month', index);
      return [month, shown('monthResult'), gauge('covered'), gauge('glasses')];
    });
    const percent = (value: string) => t('units.percent', { value });
    const expected = {
      feb6: [t('units.result.ring'), percent('86'), t('units.glasses.on')],
      aug2: [t('units.result.total'), percent('100'), t('units.glasses.off')],
    };
    const missed = [t('units.result.miss'), percent('0'), '–'];
    expect(seen).toEqual(
      MONTH_IDS.map((month) => [
        month,
        ...(month === 'feb6' || month === 'aug2' ? expected[month] : missed),
      ]),
    );
  });

  it('light the chip of what is on, and none beside its own sight', () => {
    mount('discs');
    expect(lit('date', DATE_IDS)).toEqual(['aug2']);
    slide('moon', MOON_RANGE.max);
    expect(lit('date', DATE_IDS)).toEqual([]);
    expect(lit('distance', DISTANCE_IDS)).toEqual([]);
    click('distance', 'true');
    expect(store.getState().sight).toBe('space');
    expect(lit('distance', DISTANCE_IDS)).toEqual(['true']);
    expect(lit('date', DATE_IDS)).toEqual([]);
    click('gaze', 'floor');
    expect(lit('gaze', GAZE_IDS)).toEqual(['floor']);
    expect(lit('distance', DISTANCE_IDS)).toEqual([]);
    MOMENT_IDS.forEach((id) => {
      click('moment', id);
      expect(lit('moment', MOMENT_IDS)).toEqual([id]);
    });
    store.getState().setPhase(42);
    expect(lit('moment', MOMENT_IDS)).toEqual([]);
  });

  it('change the sight with the chips of the text and the dock alike', () => {
    mount('corona');
    expect(lit('sight', SIGHT_IDS)).toEqual(['sun']);
    click('moment', 'crown');
    const moment = liveUt(store.getState());
    SIGHT_IDS.forEach((id) => {
      click('sight', id);
      expect(lit('sight', SIGHT_IDS)).toEqual([id]);
      expect(ECLIPSE_CHOICES[0].select(store.getState())).toBe(id);
      expect(liveUt(store.getState())).toBeCloseTo(moment, 3);
    });
    ECLIPSE_CHOICES[0].apply(store.getState(), 'space');
    expect(lit('sight', SIGHT_IDS)).toEqual(['space']);
  });

  it('put the glasses on and off beside the lighthouse', () => {
    mount('ground');
    expect(lit('glasses', GLASSES_IDS)).toEqual(['off']);
    click('glasses', 'on');
    expect(store.getState()).toMatchObject({ sight: 'ground', view: { glasses: true } });
    expect(lit('glasses', GLASSES_IDS)).toEqual(['on']);
    store.getState().toggleView('glasses');
    expect(lit('glasses', GLASSES_IDS)).toEqual(['off']);
    store.getState().setSight('space');
    expect(lit('glasses', GLASSES_IDS)).toEqual([]);
    GLASSES_IDS.forEach((id) =>
      (['space', 'sun'] as const).forEach((sight) => {
        store.getState().setSight(sight);
        click('glasses', id);
        expect(store.getState()).toMatchObject({ sight: 'ground', view: { glasses: id === 'on' } });
      }),
    );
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
    for (let km = PROBE_RANGE.min; km <= PROBE_RANGE.max; km += PROBE_RANGE.step) {
      store.getState().setProbe(km);
    }
    for (let km = MOON_RANGE.min; km <= MOON_RANGE.max; km += MOON_RANGE.step) {
      store.getState().setMoon(km);
    }
    for (let month = 0; month <= MONTH_RANGE.max; month += 1) store.getState().setMonth(month);
    for (let step = 0; step <= EXPOSURE_RANGE.max; step += 1) store.getState().setExposure(step);
    TRACK_IDS.forEach((track) => {
      store.getState().setTrack(track);
      CITY_IDS.forEach((place) => store.getState().setPlace(place));
    });
    EVENT_IDS.forEach((event) => store.setState({ event }));
    UNITS.forEach((unit) => {
      store.getState().setSight('ground');
      store.getState().setPhase(unit);
    });
    expect(reserved().filter((room) => !before.includes(room))).toEqual([]);
  });
});
