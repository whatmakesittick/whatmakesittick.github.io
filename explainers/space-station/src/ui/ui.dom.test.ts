import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import { click, isFilled, pressed, readout, slide } from '@core/ui/page.testkit';
import type { CHAPTER_PRESET_IDS } from '../ids';
import { createStationStore } from '../state';
import type { StationStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { STATION_CHOICES } from './dock';
import { mountStationUi } from './mountChapters';
import { NEUTRAL_TONE, STATION_READOUTS, WARNING_TONE } from './readouts';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const LIVE_ROWS = ['wingSent', 'wingBack', 'wingNet', 'downIn', 'downOut', 'downA'];
const [LOOP_B, LOOK] = STATION_CHOICES;

describe('space station controls', () => {
  let store: StationStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(preset: (typeof CHAPTER_PRESET_IDS)[number], phase?: number): void {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = createStationStore();
    store.getState().applyPreset(preset);
    if (phase !== undefined) store.getState().setPhase(phase);
    unmount = mountStationUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  }

  function row(id: string) {
    const found = STATION_READOUTS.find((candidate) => candidate.id === id);
    if (!found) throw new Error(`No readout ${id}`);
    return found;
  }

  const gauge = (id: string) => row(id).value(store.getState());
  const kilowatts = (value: string) => t('units.kilowatts', { value });

  it('fills every live row and gauge row through the run', () => {
    mount('flask');
    [0, 10, 48, 53, 60, 72, 80, 93, 100, 121, 126].forEach((phase) => {
      store.getState().setPhase(phase);
      LIVE_ROWS.forEach((id) => expect(isFilled(readout(id)), id).toBe(true));
      STATION_READOUTS.forEach(({ id }) => expect(isFilled(gauge(id)), id).toBe(true));
    });
  });

  it('tells the loop down in the gauge and in the chapter', () => {
    mount('down');
    expect([readout('downIn'), readout('downOut'), readout('downA')]).toEqual([
      kilowatts('60'),
      kilowatts('60'),
      kilowatts('30'),
    ]);
    expect(row('heatOut').tone?.(store.getState())).toBe(NEUTRAL_TONE);
    store.getState().setPhase(54);
    expect(gauge('heatOut')).toBe(kilowatts('30'));
    expect(row('heatOut').tone?.(store.getState())).toBe(WARNING_TONE);
    expect(gauge('radiator')).toBe(t('units.noFlow'));
    expect(gauge('equipment')).toBe(t('units.offSome'));
    store.getState().setPhase(67);
    expect([readout('downIn'), readout('downOut'), readout('downA')]).toEqual([
      kilowatts('35'),
      kilowatts('35'),
      kilowatts('35'),
    ]);
    expect(row('heatOut').tone?.(store.getState())).toBe(NEUTRAL_TONE);
  });

  it('agrees with the gauge at every step of the slider', () => {
    mount('shine', 60);
    slide('radiator-temperature', 0);
    expect(store.getState()).toMatchObject({ radiatorTemperature: 0, phase: 20, playing: false });
    expect(readout('wingSent')).toBe(kilowatts('135'));
    expect(readout('wingBack')).toBe(kilowatts('40'));
    expect(readout('wingNet')).toBe(t('units.theory', { value: '95' }));
    expect(gauge('heatOut')).toBe(t('units.possible', { value: '190' }));
    expect(gauge('radiator')).toBe(t('units.degrees', { value: '0' }));
    expect(row('heatOut').meter?.share(store.getState())).toBe(1);
    slide('radiator-temperature', -60);
    expect(readout('wingNet')).toBe(kilowatts('10'));
    store.getState().play();
    expect(document.querySelector('output')?.textContent).toBe(
      t('units.degrees', { value: '−41' }),
    );
  });

  it('presses the chips that match the picture', () => {
    mount('down');
    click('moment', 'equipmentOff');
    expect(store.getState()).toMatchObject({ phase: 51.5, playing: true });
    expect(pressed('moment', 'equipmentOff')).toBe('true');
    expect(pressed('framing', 'loops')).toBe('true');
    click('framing', 'wall');
    expect(store.getState()).toMatchObject({ preset: 'wallView', look: 'normal', phase: 51.5 });
    expect(pressed('framing', 'wall')).toBe('true');
    expect(pressed('framing', 'loops')).toBe('false');
    click('look', 'infrared');
    expect(LOOK.select(store.getState())).toBe('infrared');
    expect(pressed('look', 'infrared')).toBe('true');
  });

  it('presses no moment while the slider holds the run', () => {
    mount('shine', 3);
    expect(pressed('moment', 'dayPass')).toBe('true');
    slide('radiator-temperature', -20);
    expect(pressed('moment', 'dayPass')).toBe('false');
    click('moment', 'dayPass');
    expect(store.getState()).toMatchObject({ phase: 1, look: 'normal', playing: true });
  });

  it('starts nothing over when a current camera chip is pressed', () => {
    mount('swap');
    const { preset } = store.getState();
    click('framing', 'site');
    expect(store.getState().preset).toBe(preset);
  });

  it('moves the run with the loop choice of the dock', () => {
    mount('flask', 10);
    LOOP_B.apply(store.getState(), 'stopped');
    expect(LOOP_B.select(store.getState())).toBe('stopped');
    LOOP_B.apply(store.getState(), 'running');
    expect(LOOP_B.select(store.getState())).toBe('running');
    expect(store.getState().phase).toBe(8);
  });
});
