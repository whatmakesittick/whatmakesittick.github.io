import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import { click, isFilled, pressed, readout, slide } from '@core/ui/page.testkit';
import artemis from '..';
import {
  CHAPTER_ACTION_IDS,
  ENGINE_IDS,
  FRAMING_IDS,
  PRESET_IDS,
  SEAL_IDS,
  STAGING_IDS,
} from '../ids';
import type { ChapterActionId, PresetId } from '../ids';
import { BURN_RANGE, DESCENT_RANGE, FILL_RANGE, PASS_RANGE, REAL_PASS } from '../model';
import { viewOf } from '../state';
import type { ArtemisStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { mountArtemisUi } from './mountChapters';
import { ARTEMIS_READOUTS } from './readouts';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const LIVE_ROWS = [
  'fillHydrogen',
  'fillOxygen',
  'fillRocket',
  'burnThrust',
  'burnShare',
  'burnLeft',
  'engineFlights',
  'engineStory',
  'keepMass',
  'keepSpeed',
  'passOutcome',
  'passPush',
  'passBack',
  'descentHeight',
  'descentSpeed',
  'descentBrake',
];
const UNITS = [0, 3, 8, 12, 20, 29.9, 30, 44, 45.5, 57, 62, 71.2, 81, 86, 90, 94, 97, 99, 100];

const about = (unit: string, value: string) => t(`units.${unit}`, { value });
const tank = (value: string, percent: string) => t('units.tank', { value, percent });

describe('artemis controls', () => {
  let store: ArtemisStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(preset: PresetId = 'cold'): void {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = artemis.createStore();
    store.getState().applyPreset(preset);
    const releases = [
      mountArtemisUi(document, store),
      mountActions(document, store, CHAPTER_ACTIONS),
    ];
    unmount = () => releases.forEach((release) => release?.());
  }

  function shown(id: string): string {
    return document.querySelector(`[data-readout="${id}"] > :first-child`)?.textContent ?? '';
  }

  function gauge(id: string): string {
    return ARTEMIS_READOUTS.find((row) => row.id === id)?.value(store.getState()) ?? '';
  }

  function slider(control: string): HTMLInputElement {
    const input = document.querySelector<HTMLInputElement>(`[data-control="${control}"]`);
    if (!input) throw new Error(`No ${control} slider`);
    return input;
  }

  function lit(action: ChapterActionId, values: readonly string[]): string[] {
    return values.filter((value) => pressed(action, value) === 'true');
  }

  function room(id: string): number {
    return document.querySelectorAll(`[data-readout="${id}"] [data-reserve]`).length;
  }

  it('fills every row in every chapter, in all three runs', () => {
    PRESET_IDS.forEach((preset) => {
      mount(preset);
      [
        () => {},
        () => store.getState().setPass(PASS_RANGE.min),
        () => store.getState().setPass(PASS_RANGE.max),
        () => store.getState().setStaging('keep'),
      ].forEach((choose) => {
        choose();
        UNITS.forEach((unit) => {
          store.getState().setPhase(unit);
          LIVE_ROWS.forEach((id) => expect(isFilled(shown(id)), id).toBe(true));
          ARTEMIS_READOUTS.forEach(({ id }) => expect(isFilled(gauge(id)), id).toBe(true));
        });
      });
      unmount();
    });
  });

  it('opens with the numbers that stand in the markup', () => {
    mount();
    expect(LIVE_ROWS.map(shown)).toEqual([
      tank('144', '100'),
      tank('844', '100'),
      about('tonnes', '2,600'),
      about('aboutKilonewtons', '29,400'),
      about('aboutPercent', '80'),
      about('aboutTonnes', '1,250'),
      t('units.engineFlights.none'),
      t('units.engineStory.none'),
      about('aboutTonnes', '184'),
      about('aboutKmh', '28,400'),
      t('units.outcome.home'),
      t('units.push.same'),
      t('units.clock.days', { days: '9', hours: '1' }),
      about('kilometres', '122'),
      about('kmh', '38,400'),
      t('units.brake.none'),
    ]);
  });

  it('keeps the meter of the mass between nothing and the rocket at liftoff', () => {
    mount();
    const meter = ARTEMIS_READOUTS.find(({ id }) => id === 'mass')?.meter;
    const shares = UNITS.map((unit) => {
      store.getState().setPhase(unit);
      return meter?.share(store.getState()) ?? -1;
    });
    shares.forEach((share) => {
      expect(share).toBeGreaterThan(0);
      expect(share).toBeLessThanOrEqual(1);
    });
    expect(shares.at(-1)).toBeLessThan(0.004);
  });

  it('moves the flight with the sliders, and the sliders with the flight', () => {
    mount();
    slide('fill', FILL_RANGE.min);
    expect(store.getState()).toMatchObject({ look: 'cut', playing: false });
    expect(shown('fillHydrogen')).toBe(tank('0', '0'));
    expect(slider('burn').value).toBe('0');

    store.getState().applyPreset('boosters');
    slide('burn', 70);
    expect(slider('burn').getAttribute('aria-valuetext')).toBe(about('seconds', '70'));
    expect(slider('fill').value).toBe(String(FILL_RANGE.max));
    expect(gauge('clock')).toBe(t('units.clock.minutes', { minutes: '1', seconds: '10' }));

    store.getState().applyPreset('home');
    slide('descent', DESCENT_RANGE.max);
    expect(shown('descentBrake')).toBe(t('units.brake.water'));
    expect(slider('burn').value).toBe(String(BURN_RANGE.max));
  });

  it('reads the way down like the gauge, and stands still in the sea', () => {
    mount('home');
    [86, 90, 94, 98.9, 99, 100].forEach((unit) => {
      store.getState().setPhase(unit);
      expect(shown('descentHeight')).toBe(gauge('height'));
      expect(shown('descentSpeed')).toBe(gauge('speed'));
      expect(gauge('speed') === about('kmh', '0')).toBe(unit >= 99);
    });
  });

  it('brings the real flight back for the descent', () => {
    mount('keep');
    click('staging', 'keep');
    slide('descent', 200);
    expect(store.getState()).toMatchObject({ staging: 'drop', pass: REAL_PASS });
    expect(shown('descentSpeed')).toBe(gauge('speed'));
    expect(shown('keepSpeed')).toBe(about('aboutKmh', '28,400'));
  });

  it('shows what keeping everything costs, whatever the clock says', () => {
    mount('keep');
    expect(lit('staging', STAGING_IDS)).toEqual(['drop']);
    click('staging', 'keep');
    expect(lit('staging', STAGING_IDS)).toEqual(['keep']);
    [10, 40, 100].forEach((unit) => {
      store.getState().setPhase(unit);
      expect(shown('keepMass')).toBe(about('aboutTonnes', '382'));
      expect(shown('keepSpeed')).toBe(about('aboutKmh', '19,400'));
    });
    store.getState().applyPreset('moon');
    expect(lit('staging', STAGING_IDS)).toEqual(['drop']);
    expect(shown('keepMass')).toBe(about('aboutTonnes', '184'));
  });

  it('shows where another pass of the Moon leads, on the map', () => {
    mount('moon');
    slide('pass', PASS_RANGE.min);
    expect(lit('framing', FRAMING_IDS)).toEqual(['path']);
    expect(viewOf(store.getState())).toBe('path');
    expect(shown('passOutcome')).toBe(about('outcome.miss', '55,400'));
    slide('pass', PASS_RANGE.max);
    expect(shown('passOutcome')).toBe(about('outcome.steep', '59'));
    expect(slider('pass').getAttribute('aria-valuetext')).toBe(about('kilometres', '11,545'));
    slide('pass', REAL_PASS);
    expect(shown('passOutcome')).toBe(t('units.outcome.home'));
    click('framing', 'beside');
    expect(lit('framing', FRAMING_IDS)).toEqual(['beside']);
    expect(viewOf(store.getState())).toBe('moon');
  });

  it('keeps the room for every outcome and every engine from the start', () => {
    mount();
    const rows = ['passOutcome', 'passPush', 'passBack', 'engineFlights', 'engineStory'];
    const before = rows.map(room);
    for (let pass = PASS_RANGE.min; pass <= PASS_RANGE.max; pass += PASS_RANGE.step) {
      store.getState().setPass(pass);
    }
    ENGINE_IDS.forEach((engine) => click('engine', engine));
    expect(rows.map(room)).toEqual(before);
  });

  it('lights a seal or an engine only while the camera is at it', () => {
    mount();
    expect(lit('seal', SEAL_IDS)).toEqual([]);
    SEAL_IDS.forEach((seal) => {
      click('seal', seal);
      expect(lit('seal', SEAL_IDS)).toEqual([seal]);
      expect(viewOf(store.getState())).toBe('fitting');
    });
    store.getState().applyPreset('core');
    ENGINE_IDS.forEach((engine) => {
      click('engine', engine);
      expect(lit('engine', ENGINE_IDS)).toEqual([engine]);
      expect(lit('seal', SEAL_IDS)).toEqual([]);
      expect(viewOf(store.getState())).toBe('engines');
      expect(shown('engineFlights')).toBe(t(`units.engineFlights.${engine}`));
      expect(shown('engineStory')).toBe(t(`units.engineStory.${engine}`));
    });
    click('engine', 'e2061');
    expect(lit('engine', ENGINE_IDS)).toEqual([]);
    expect(shown('engineStory')).toBe(t('units.engineStory.none'));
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
    const before = readout('fillHydrogen');
    store.getState().setPhase(0);
    expect(readout('fillHydrogen')).toBe(before);
    expect(document.querySelector('[data-stack] svg')).toBeNull();
  });
});
