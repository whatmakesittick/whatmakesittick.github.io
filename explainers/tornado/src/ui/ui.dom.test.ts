import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import { click, isFilled, pressed, readout, slide } from '@core/ui/page.testkit';
import tornado from '..';
import {
  CHAPTER_ACTION_IDS,
  CHOSEN_STAND_IDS,
  PRESET_IDS,
  RECORD_IDS,
  SHOWN_MOMENT_IDS,
  SIGNAL_IDS,
} from '../ids';
import type { ChapterActionId, ControlId, PresetId } from '../ids';
import { CYCLE, unitOf } from '../model/clock';
import { GUST_RANGE, QUIET_GUST_KMH } from '../model/damage';
import type { TornadoStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { mountTornadoUi } from './mountChapters';
import { TORNADO_READOUTS } from './readouts';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const about = (unit: string, value: string) => t(`units.${unit}`, { value });
const OPENING_VALUES: Readonly<Record<string, () => string>> = {
  shearKind: () => t('units.storm.supercell.name'),
  shearRain: () => t('units.storm.supercell.rain'),
  shearLife: () => t('units.storm.supercell.life'),
  ringSpeed: () => about('aboutKmh', '50'),
  ringTurn: () => about('aboutMinutes', '7'),
  spreadBase: () => about('aboutMetres', '1,000'),
  spreadFunnel: () => t('units.funnel.ground'),
  spreadWind: () => about('sameWind', '220'),
  swirlMiddle: () => t('units.swirl.hollow.middle'),
  swirlWidth: () => t('units.swirl.hollow.width'),
  recordWidth: () => t('units.record.goshen.width'),
  recordWind: () => t('units.record.goshen.wind'),
  recordRating: () => t('units.record.goshen.rating'),
  gustStep: () => t('units.step.none'),
  gustSeen: () => t('units.damage.d0'),
  gustPush: () => about('push', '50'),
  radarHeight: () => about('aboutMetres', '820'),
  radarWidth: () => about('aboutKilometres', '1.0'),
  radarSight: () => t('units.sight.middle'),
};
const ROWS = [...Object.keys(OPENING_VALUES), 'endWidth', 'endWind'];
const TRIALS: readonly (readonly [PresetId, ControlId, number, string])[] = [
  ['storm', 'shear', 8, 'shown.otherStorm'],
  ['spin', 'ring', 300, 'shown.ring'],
  ['funnel', 'spread', 14, 'shown.drierAir'],
  ['funnel', 'spread', 5, 'shown.damperAir'],
  ['inside', 'swirl', 90, 'shown.ownVortex'],
  ['house', 'gust', 250, 'shown.house'],
];

describe('tornado controls', () => {
  let store: TornadoStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(preset: PresetId = 'storm'): void {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = tornado.createStore();
    store.getState().applyPreset(preset);
    const releases = [
      mountTornadoUi(document, store),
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

  function gauge(id: string): string {
    return TORNADO_READOUTS.find((row) => row.id === id)?.value(store.getState()) ?? '';
  }

  function lit(action: ChapterActionId, values: readonly string[]): string[] {
    return values.filter((value) => pressed(action, value) === 'true');
  }

  function reserved(): number[] {
    return ROWS.map(
      (id) => document.querySelectorAll(`[data-readout="${id}"] [data-reserve]`).length,
    );
  }

  it('shows the values that stand in the markup', () => {
    mount();
    Object.entries(OPENING_VALUES).forEach(([id, value]) => expect(shown(id), id).toBe(value()));
    store.getState().applyPreset('end');
    expect([shown('endWidth'), shown('endWind')]).toEqual([
      about('aboutMetres', '145'),
      about('aboutKmh', '170'),
    ]);
  });

  it('fills every row in every chapter at every moment', () => {
    PRESET_IDS.forEach((preset) => {
      mount(preset);
      for (let unit = 0; unit <= CYCLE; unit += 2.5) {
        store.getState().setPhase(unit);
        ROWS.forEach((id) => expect(isFilled(shown(id)), `${id} at ${unit}`).toBe(true));
        TORNADO_READOUTS.forEach(({ id }) => expect(isFilled(gauge(id)), id).toBe(true));
      }
      unmount();
    });
  });

  it('keeps the room for every text from the start, whatever the reader does', () => {
    mount();
    const before = reserved();
    TRIALS.forEach(([, control]) => {
      const { min, max } = slider(control);
      for (let value = Number(min); value <= Number(max); value += 1) slide(control, value);
    });
    for (let km = 20; km <= 230; km += 5) slide('distance', km);
    RECORD_IDS.forEach((id) => click('record', id));
    for (let unit = 0; unit <= CYCLE; unit += 1) store.getState().setPhase(unit);
    expect(reserved()).toEqual(before);
  });

  it.each(TRIALS)(
    'in %s the slider %s names its picture on the gauge',
    (preset, control, value, key) => {
      mount(preset);
      slide(control, value);
      expect(gauge('clock')).toBe(key === 'shown.ring' ? `15:50 · ${t(key)}` : t(key));
      store.getState().play();
      expect(gauge('clock')).toMatch(/^\d\d:\d\d$/);
      expect(slider(control).getAttribute('aria-valuetext')).toBe(
        slider(control).closest('.range-widget')?.querySelector('output')?.textContent,
      );
    },
  );

  it('moves the ring towards the middle and lets it turn faster', () => {
    mount('spin');
    expect(Number(slider('ring').value)).toBe(Number(slider('ring').min));
    slide('ring', Number(slider('ring').max));
    expect(shown('ringSpeed')).toBe(gauge('wind'));
    expect(shown('ringSpeed')).toBe(about('aboutKmh', '220'));
    expect(shown('ringTurn')).toBe(about('aboutSeconds', shown('ringTurn').replace(/\D/g, '')));
  });

  it('lights the moment that is on the stage, and none for other air', () => {
    mount('funnel');
    SHOWN_MOMENT_IDS.forEach((id) => {
      click('moment', id);
      expect(lit('moment', SHOWN_MOMENT_IDS)).toEqual([id]);
      expect(store.getState().phase).toBe(unitOf(id));
    });
    slide('spread', 14);
    expect(lit('moment', SHOWN_MOMENT_IDS)).toEqual([]);
  });

  it('says in the box of the funnel what the gauge says', () => {
    mount('funnel');
    click('moment', 'windOnly');
    expect([shown('spreadFunnel'), shown('spreadWind')]).toEqual([t('units.none'), gauge('wind')]);
    click('moment', 'cone');
    expect(shown('spreadFunnel')).toBe(t('units.funnel.ground'));
    store.getState().applyPreset('house');
    expect(shown('spreadWind')).toBe(about('sameWind', '220'));
  });

  it('describes El Reno and not the day while El Reno is shown', () => {
    mount('inside');
    click('record', 'elReno');
    expect(shown('swirlWidth')).toBe(t('units.swirl.several.width'));
    click('record', 'goshen');
    expect(shown('swirlWidth')).toBe(t('units.swirl.hollow.width'));
  });

  it('lights either a place or a record, never both', () => {
    mount('inside');
    expect(lit('stand', CHOSEN_STAND_IDS)).toEqual(['inside']);
    expect(lit('record', RECORD_IDS)).toEqual([]);
    RECORD_IDS.forEach((id) => {
      click('record', id);
      expect(lit('record', RECORD_IDS)).toEqual([id]);
      expect(lit('stand', CHOSEN_STAND_IDS)).toEqual([]);
      expect(shown('recordWidth')).toBe(t(`units.record.${id}.width`));
    });
    expect(gauge('clock')).toBe(t('shown.elReno'));
    click('stand', 'outside');
    expect(lit('stand', CHOSEN_STAND_IDS)).toEqual(['outside']);
    expect(lit('record', RECORD_IDS)).toEqual([]);
    expect(gauge('clock')).not.toBe(t('shown.elReno'));
  });

  it('shows the legend of the signal that the radar draws', () => {
    mount('radar');
    const off = () =>
      [...document.querySelectorAll<HTMLElement>('.radar-legend [data-off]')].map(
        ({ dataset }) => dataset.signal,
      );
    expect([lit('signal', SIGNAL_IDS), off()]).toEqual([['rain'], ['wind']]);
    click('signal', 'wind');
    expect([lit('signal', SIGNAL_IDS), off()]).toEqual([['wind'], ['rain']]);
    expect(document.querySelectorAll('.radar-legend [aria-hidden]').length).toBe(1);
  });

  it('moves the wind slider while the house falls apart', () => {
    mount('house');
    const slider = document.querySelector<HTMLInputElement>('[data-control="gust"]');
    click('watch', 'house');
    expect(slider?.value).toBe(String(QUIET_GUST_KMH));
    store.getState().tick(5);
    expect(Number(slider?.value)).toBeGreaterThan(QUIET_GUST_KMH);
    store.getState().tick(60);
    expect(slider?.value).toBe(String(GUST_RANGE.max));
  });

  it('follows the end of the tornado in its own rows', () => {
    mount('end');
    click('watch', 'end');
    expect(store.getState()).toMatchObject({ playing: true, held: false });
    store.getState().setPhase(CYCLE);
    expect([shown('endWidth'), shown('endWind')]).toEqual([gauge('width'), gauge('wind')]);
    expect(shown('endWidth')).toBe(t('units.none'));
  });

  it('has an action for every chip row and rejects values it does not know', () => {
    mount();
    expect(Object.keys(CHAPTER_ACTIONS)).toEqual([...CHAPTER_ACTION_IDS]);
    CHAPTER_ACTION_IDS.forEach((id) =>
      expect(() => CHAPTER_ACTIONS[id].run(store.getState(), 'elsewhere')).toThrow(),
    );
  });

  it('leaves nothing running when the page is taken down', () => {
    mount('end');
    unmount();
    const before = readout('endWidth');
    store.getState().setPhase(50);
    expect(readout('endWidth')).toBe(before);
  });
});
