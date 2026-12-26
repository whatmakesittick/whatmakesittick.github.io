import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import { click, isFilled, pressed, readout, slide } from '@core/ui/page.testkit';
import starlink from '..';
import {
  ANTENNAS_IDS,
  CHAPTER_ACTION_IDS,
  HEIGHT_IDS,
  NET_IDS,
  PRESET_IDS,
  RACE_IDS,
  STAGE_IDS,
} from '../ids';
import type { ChapterActionId, PresetId } from '../ids';
import { HEIGHTS } from '../model/coverage';
import { STAGES } from '../model/clock';
import type { StarlinkStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { mountStarlinkUi } from './mountChapters';
import { STARLINK_READOUTS } from './readouts';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const LIVE_ROWS = [
  'aimDelay',
  'aimWidth',
  'aimStrength',
  'heightTrip',
  'heightAcross',
  'heightFewest',
  'skyDistance',
  'skyElevation',
  'skyChanges',
  'skyTrip',
  'raceSpace',
  'raceGlass',
  'netCount',
  'netInView',
  'stageWhen',
  'stageFact',
];

describe('starlink controls', () => {
  let store: StarlinkStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(preset: PresetId = 'dish'): void {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = starlink.createStore();
    store.getState().applyPreset(preset);
    unmount = mountStarlinkUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  }

  function gauge(id: string): string {
    return STARLINK_READOUTS.find((row) => row.id === id)?.value(store.getState()) ?? '';
  }

  function meter(): number {
    return STARLINK_READOUTS[0].meter?.share(store.getState()) ?? -1;
  }

  function sliderOf(control: string): HTMLInputElement {
    const input = document.querySelector<HTMLInputElement>(`[data-control="${control}"]`);
    if (!input) throw new Error(`No ${control} slider`);
    return input;
  }

  function lit(action: ChapterActionId, values: readonly string[]): string[] {
    return values.filter((value) => pressed(action, value) === 'true');
  }

  it('fills every row in every chapter', () => {
    PRESET_IDS.forEach((preset) => {
      mount(preset);
      LIVE_ROWS.forEach((id) => expect(isFilled(readout(id)), id).toBe(true));
      STARLINK_READOUTS.forEach(({ id }) => expect(isFilled(gauge(id)), id).toBe(true));
      unmount();
    });
  });

  it('opens with the numbers that stand in the markup', () => {
    mount();
    expect(sliderOf('aim').value).toBe('35');
    expect(sliderOf('aim').getAttribute('aria-valuetext')).toBe(
      t('units.degrees', { value: '34' }),
    );
    expect(LIVE_ROWS.map(readout)).toEqual([
      t('units.trillionths', { value: '24' }),
      t('units.aboutDegrees', { value: '2.7' }),
      t('units.aboutPercent', { value: '85' }),
      t('units.ms', { value: '3.2' }),
      t('units.aboutKilometres', { value: '1,700' }),
      t('units.atLeast', { value: '230' }),
      t('units.aboutKilometres', { value: '570' }),
      t('units.degrees', { value: '56' }),
      t('units.changes', { changed: '0', total: '0' }),
      t('units.aboutMs', { value: '50' }),
      t('units.pickRace'),
      t('units.pickRace'),
      t('units.netCount.all'),
      t('units.about', { value: '70' }),
      t('units.stageWhen.launch'),
      t('units.stageFact.launch'),
    ]);
  });

  it('leans the beam both ways with the same numbers', () => {
    mount();
    slide('aim', 55);
    expect(store.getState().aim).toBe(55);
    const right = ['aimDelay', 'aimWidth', 'aimStrength'].map(readout);
    expect(right).toEqual([
      t('units.trillionths', { value: '35' }),
      t('units.aboutDegrees', { value: '3.8' }),
      t('units.aboutPercent', { value: '55' }),
    ]);
    slide('aim', -55);
    expect(['aimDelay', 'aimWidth', 'aimStrength'].map(readout)).toEqual(right);
    expect(sliderOf('aim').getAttribute('aria-valuetext')).toBe(
      t('units.degrees', { value: '55' }),
    );
  });

  it('lights the height it stands on, also when the slider brings it there', () => {
    mount('low');
    expect(lit('height', HEIGHT_IDS)).toEqual(['low']);
    slide('height', 50);
    expect(store.getState().height).toBe(4150);
    expect(lit('height', HEIGHT_IDS)).toEqual([]);
    slide('height', 100);
    expect(lit('height', HEIGHT_IDS)).toEqual(['far']);
    expect(readout('heightTrip')).toBe(t('units.ms', { value: '239' }));
    expect(readout('heightFewest')).toBe(t('units.atLeast', { value: '5' }));
    HEIGHT_IDS.forEach((id) => {
      click('height', id);
      expect(store.getState().height).toBe(HEIGHTS[id]);
      expect(lit('height', HEIGHT_IDS)).toEqual([id]);
    });
  });

  it('follows the satellites through four minutes, on both routes', () => {
    mount('choice');
    slide('sky', 240);
    expect(readout('skyChanges')).toBe(t('units.changes', { changed: '4', total: '16' }));
    expect(readout('skyDistance')).toBe(t('units.aboutKilometres', { value: '480' }));
    store.setState({ route: 'near' });
    expect(readout('skyChanges')).toBe(t('units.changes', { changed: '6', total: '16' }));
    expect(readout('skyTrip')).toBe(t('units.aboutMs', { value: '35' }));
  });

  it('races on a press and stops on the next', () => {
    mount('laser');
    click('race', 'long');
    expect(lit('race', RACE_IDS)).toEqual(['long']);
    expect(readout('raceSpace')).toBe(t('units.ms', { value: '23.2' }));
    expect(readout('raceGlass')).toBe(t('units.ms', { value: '27.3' }));
    expect(gauge('where')).toBe(t('units.where.race'));
    store.getState().setPhase(99.9);
    expect(gauge('clock')).toBe(t('units.ms', { value: '27.3' }));
    expect(gauge('distance')).toBe(t('units.kilometres', { value: '7,000' }));
    expect(meter()).toBe(1);
    click('race', 'middle');
    expect(readout('raceSpace')).toBe(readout('raceGlass'));
    click('race', 'middle');
    expect(lit('race', RACE_IDS)).toEqual([]);
    expect(readout('raceGlass')).toBe(t('units.pickRace'));
  });

  it('counts the net and what of it is in view', () => {
    mount('net');
    NET_IDS.forEach((id) => {
      click('net', id);
      expect(lit('net', NET_IDS)).toEqual([id]);
      expect(readout('netCount')).toBe(t(`units.netCount.${id}`));
    });
    slide('latitude', 0);
    expect(readout('netInView')).toBe(t('units.about', { value: '35' }));
    click('net', 'orbit');
    expect(readout('netInView')).toBe(t('units.mostlyNone'));
    slide('latitude', 75);
    expect(readout('netInView')).toBe(t('units.never'));
  });

  it('tells the stage of a life, and lights none while the message travels', () => {
    mount('life');
    STAGE_IDS.forEach((stage) => {
      click('stage', stage);
      store.getState().setPhase(STAGES[stage].still);
      expect(lit('stage', STAGE_IDS)).toEqual([stage]);
      expect(readout('stageWhen')).toBe(t(`units.stageWhen.${stage}`));
      expect(readout('stageFact')).toBe(t(`units.stageFact.${stage}`));
      expect(gauge('clock')).toBe(t(`units.age.${stage}`));
      expect(gauge('where')).toBe(t(`units.where.${stage}`));
    });
    expect(gauge('distance')).toBe(t('units.up', { value: '100' }));
    store.getState().jumpToPhase('back');
    expect(lit('stage', STAGE_IDS)).toEqual([]);
    expect(readout('stageWhen')).toBe(t('units.stageWhen.launch'));
  });

  it('counts the way of the message in the gauge', () => {
    mount('laser');
    expect([gauge('clock'), gauge('distance'), gauge('where')]).toEqual([
      t('units.clock', { now: '7.5', total: '50' }),
      t('units.kilometres', { value: '0' }),
      t('units.where.up'),
    ]);
    expect(meter()).toBeCloseTo(0.15);
    store.getState().setPhase(99.9);
    expect(gauge('distance')).toBe(t('units.kilometres', { value: '7,200' }));
    expect(meter()).toBeCloseTo(1, 2);
  });

  it('has an action for every chip row and rejects values it does not know', () => {
    mount();
    expect(Object.keys(CHAPTER_ACTIONS)).toEqual([...CHAPTER_ACTION_IDS]);
    ANTENNAS_IDS.forEach((id) => {
      click('antennas', id);
      expect(lit('antennas', ANTENNAS_IDS)).toEqual([id]);
    });
    CHAPTER_ACTION_IDS.forEach((id) =>
      expect(() => CHAPTER_ACTIONS[id].run(store.getState(), 'elsewhere')).toThrow(),
    );
  });
});
