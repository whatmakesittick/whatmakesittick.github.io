import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import { click, isFilled, pressed, readout, slide } from '@core/ui/page.testkit';
import volcano from '..';
import { dayText } from '../dates';
import {
  CHAPTER_ACTION_IDS,
  PRESET_IDS,
  RECORD_IDS,
  TOWER_IDS,
  VOLCANO_IDS,
  WATCH_IDS,
  WIND_IDS,
} from '../ids';
import type { ChapterActionId, ControlId, PresetId } from '../ids';
import {
  DEPTH_RANGE,
  FORECAST_RANGE,
  LAUNCH_RANGE,
  PIECE_RANGE,
  forecastOn,
  minutesAt,
  minutesOfDay,
  pauseDay,
  unitOf,
} from '../model';
import type { VolcanoStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { mountVolcanoUi } from './mountChapters';
import { VOLCANO_READOUTS } from './readouts';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const LIVE_ROWS = [
  'dayTilt',
  'dayRim',
  'depthPressure',
  'depthBubbles',
  'depthDensity',
  'depthState',
  'launchHeight',
  'launchTowers',
  'launchAir',
  'pieceSize',
  'pieceLands',
  'pieceFalls',
  'forecastTilt',
  'forecastWindow',
  'forecastReal',
  'columnHeight',
  'columnMagma',
  'columnWater',
  'columnAmount',
];
const UNITS = [0, 5, 20, 31.9, 33, 40, 47.9, 48, 50, 55, 59.5, 72, 86, 88, 90, 94, 99.9];

const about = (key: string, value: string) => t(`units.${key}`, { value });
const days = (from: string, to: string) => t('units.window', { from, to });

describe('volcano controls', () => {
  let store: VolcanoStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(preset: PresetId = 'reservoir'): void {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = volcano.createStore();
    store.getState().applyPreset(preset);
    const releases = [
      mountVolcanoUi(document, store),
      mountActions(document, store, CHAPTER_ACTIONS),
    ];
    unmount = () => releases.forEach((release) => release?.());
  }

  function shown(id: string): string {
    return document.querySelector(`[data-readout="${id}"] > :first-child`)?.textContent ?? '';
  }

  function slider(control: ControlId): HTMLInputElement {
    const input = document.querySelector<HTMLInputElement>(`[data-control="${control}"]`);
    if (!input) throw new Error(`No ${control} slider`);
    return input;
  }

  function said(control: ControlId): string | null {
    return slider(control).getAttribute('aria-valuetext');
  }

  function gauge(id: string): string {
    return VOLCANO_READOUTS.find((row) => row.id === id)?.value(store.getState()) ?? '';
  }

  function lit(action: ChapterActionId, values: readonly string[]): string[] {
    return values.filter((value) => pressed(action, value) === 'true');
  }

  function reserved(): number[] {
    return LIVE_ROWS.map(
      (id) => document.querySelectorAll(`[data-readout="${id}"] [data-reserve]`).length,
    );
  }

  it('fills every row in every chapter at every moment', () => {
    PRESET_IDS.forEach((preset) => {
      mount(preset);
      UNITS.forEach((unit) => {
        store.getState().setPhase(unit);
        LIVE_ROWS.forEach((id) => expect(isFilled(shown(id)), `${id} at ${unit}`).toBe(true));
        VOLCANO_READOUTS.forEach(({ id }) => expect(isFilled(gauge(id)), id).toBe(true));
      });
      unmount();
    });
  });

  it('shows the numbers that stand in the markup and in the text', () => {
    mount();
    expect([said('day'), shown('dayTilt'), shown('dayRim')]).toEqual([
      t('units.dayOver'),
      about('tilt', '+11'),
      about('centimetres', '1.5'),
    ]);
    expect([said('depth'), shown('depthPressure'), shown('depthBubbles')]).toEqual([
      about('depth', '320'),
      about('pressure', '8.8'),
      about('percent', '61'),
    ]);
    store.getState().applyPreset('height');
    expect([shown('launchHeight'), shown('launchTowers'), shown('launchAir')]).toEqual([
      about('metres', '395'),
      about('towers', '1.2'),
      about('seconds', '18'),
    ]);
    store.getState().applyPreset('fallout');
    expect([said('piece'), shown('pieceSize'), shown('pieceLands'), shown('pieceFalls')]).toEqual([
      t('units.piece.cinder'),
      about('size.centimetres', '2.5'),
      about('lands.kilometres', '1.2'),
      about('minutes', '3'),
    ]);
  });

  it('keeps the room for every text from the start, whatever the reader does', () => {
    mount();
    const before = reserved();
    const { min, max } = LAUNCH_RANGE;
    for (let speed = min; speed <= max; speed += 1) store.getState().setLaunch(speed);
    for (let step = DEPTH_RANGE.min; step <= DEPTH_RANGE.max; step += 1) {
      store.getState().setDepth(step);
    }
    WIND_IDS.forEach((wind) => {
      store.getState().setWind(wind);
      for (let step = PIECE_RANGE.min; step <= PIECE_RANGE.max; step += 1) {
        store.getState().setPiece(step);
      }
    });
    VOLCANO_IDS.forEach((id) => store.getState().setVolcano(id));
    UNITS.forEach((unit) => store.getState().setPhase(unit));
    expect(reserved()).toEqual(before);
  });

  it('goes to a day of the quiet time, with the ground of that day', () => {
    mount();
    slide('day', 0);
    expect([said('day'), shown('dayTilt'), shown('dayRim')]).toEqual([
      t('units.day', { day: '0', date: '24 January' }),
      about('tilt', '0'),
      about('centimetres', '0'),
    ]);
    slide('day', 22);
    expect([shown('dayTilt'), shown('dayRim')]).toEqual([
      about('tilt', '+31'),
      about('centimetres', '4.5'),
    ]);
    store.getState().setPhase(88);
    expect([said('day'), shown('dayTilt'), shown('dayRim')]).toEqual([
      t('units.dayOver'),
      about('tilt', '−2'),
      about('centimetres', '−0.3'),
    ]);
  });

  it('means the same day everywhere, while the reader drags and while the clock runs', () => {
    mount('forecast');
    const [first, start] = [FORECAST_RANGE.min, FORECAST_RANGE.max];
    const agrees = (): number => {
      const { phase } = store.getState();
      const day = pauseDay(minutesAt(phase));
      const date = dayText(minutesAt(phase));
      expect(said('forecast')).toBe(t('units.day', { day: String(day), date }));
      expect(said('day')).toBe(said('forecast'));
      expect(gauge('clock').startsWith(date)).toBe(true);
      const forecast = forecastOn(day);
      const window =
        forecast && [forecast.from, forecast.to].map((at) => dayText(minutesOfDay(at)));
      expect(shown('forecastWindow')).toBe(
        window ? days(window[0], window[1]) : t('units.tooEarly'),
      );
      expect(shown('forecastReal') === t('units.realLater')).toBe(day < start);
      return day;
    };
    for (let day = first; day <= start; day += 0.2) {
      slide('forecast', day);
      expect(agrees()).toBe(Math.round(day));
    }
    for (let unit = 0; unit <= unitOf('start'); unit += 0.05) {
      store.getState().setPhase(unit);
      agrees();
    }
  });

  it('includes the real start from day 17 on and names it on day 22', () => {
    mount('forecast');
    [16.6, 17, 17.4].forEach((day) => {
      slide('forecast', day);
      expect(said('forecast')).toBe(t('units.day', { day: '17', date: '10 February' }));
      expect(shown('forecastWindow')).toBe(days('10 February', '15 February'));
    });
    slide('forecast', 21.6);
    expect(said('forecast')).toBe(t('units.day', { day: '22', date: '15 February' }));
    expect(shown('forecastReal')).toBe(t('units.dateTime', { date: '15 February', time: '13:50' }));
  });

  it('moves both day sliders together, without steps', () => {
    mount();
    store.getState().setDay(11.4);
    expect(Number(slider('day').value)).toBeCloseTo(11.4);
    expect(Number(slider('forecast').value)).toBeCloseTo(11.4);
    store.getState().setDay(2);
    expect(slider('forecast').value).toBe(String(FORECAST_RANGE.min));
    expect(shown('forecastWindow')).toBe(t('units.tooEarly'));
  });

  it('forecasts the days that the text names', () => {
    mount('forecast');
    slide('forecast', 5);
    expect(shown('forecastWindow')).toBe(days('5 February', '7 February'));
    expect(shown('forecastReal')).toBe(t('units.realLater'));
    slide('forecast', FORECAST_RANGE.max);
    expect(shown('forecastReal')).toBe(t('units.dateTime', { date: '15 February', time: '13:50' }));
    expect(shown('forecastTilt')).toBe(t('units.tiltOf', { value: '31', level: '31' }));
  });

  it('shows the magma change on its way up', () => {
    mount('gas');
    const seen = Array.from({ length: DEPTH_RANGE.max + 1 }, (_, step) => {
      slide('depth', step);
      return shown('depthState');
    });
    expect([...new Set(seen)]).toEqual(
      ['melt', 'bubbles', 'torn'].map((id) => t(`units.froth.${id}`)),
    );
    expect(said('depth')).toBe(t('units.atVent'));
  });

  it('lights the chip of what is on the stage', () => {
    mount('gas');
    expect(lit('watch', WATCH_IDS)).toEqual(['froth']);
    click('watch', 'overflow');
    expect(lit('watch', WATCH_IDS)).toEqual(['overflow']);
    store.getState().setPhase(60);
    expect(lit('watch', WATCH_IDS)).toEqual([]);
    click('watch', 'froth');
    expect(lit('watch', WATCH_IDS)).toEqual(['froth']);
    click('watch', 'stop');
    expect(lit('watch', WATCH_IDS)).toEqual(['stop']);
  });

  it('lights a record at its height, from a chip, the slider or the clock', () => {
    mount('height');
    expect(lit('launch', RECORD_IDS)).toEqual(['episode42']);
    RECORD_IDS.forEach((id) => {
      click('launch', id);
      expect(lit('launch', RECORD_IDS)).toEqual([id]);
    });
    slide('launch', 44);
    expect(lit('launch', RECORD_IDS)).toEqual([]);
    expect(shown('launchHeight')).toBe(about('metres', '99'));
    expect(gauge('height')).toBe(shown('launchHeight'));
    expect(gauge('output')).toBe(t('units.unknown'));
    store.getState().setPhase(unitOf('southTop'));
    expect(lit('launch', RECORD_IDS)).toEqual(['episode42']);
  });

  it('says that there is no fountain on a quiet day', () => {
    mount('height');
    store.getState().setPhase(10);
    expect([said('launch'), shown('launchHeight')]).toEqual([
      t('units.noFountain'),
      t('units.noFountain'),
    ]);
    expect([gauge('height'), gauge('output')]).toEqual([t('units.noFountain'), t('units.none')]);
    store.getState().showWatch('overflow');
    store.getState().setPhase(34.9);
    expect(gauge('output')).toBe(t('units.little'));
  });

  it('switches the tower, the wind and the volcano', () => {
    mount('height');
    click('tower', 'hide');
    expect(lit('tower', TOWER_IDS)).toEqual(['hide']);
    store.getState().applyPreset('fallout');
    const lands = shown('pieceLands');
    click('wind', 'southwest');
    expect(lit('wind', WIND_IDS)).toEqual(['southwest']);
    expect(shown('pieceLands')).not.toBe(lands);
    store.getState().applyPreset('others');
    VOLCANO_IDS.forEach((id) => {
      click('volcano', id);
      expect(lit('volcano', VOLCANO_IDS)).toEqual([id]);
      expect(shown('columnHeight')).toBe(t(`units.column.height.${id}`));
    });
  });

  it('has an action for every chip row and rejects values it does not know', () => {
    mount();
    expect(Object.keys(CHAPTER_ACTIONS)).toEqual([...CHAPTER_ACTION_IDS]);
    CHAPTER_ACTION_IDS.forEach((id) =>
      expect(() => CHAPTER_ACTIONS[id].run(store.getState(), 'elsewhere')).toThrow(),
    );
  });

  it('leaves nothing running when the page is taken down', () => {
    mount();
    unmount();
    const before = readout('dayTilt');
    store.getState().setPhase(0);
    expect(readout('dayTilt')).toBe(before);
    expect(slider('day').step).toBe('1');
  });
});
