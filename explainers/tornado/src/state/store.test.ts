import { afterEach, describe, expect, it, vi } from 'vitest';
import * as reducedMotion from '@core/reducedMotion';
import { PRESET_IDS } from '../ids';
import { shownOf } from '../model/assemblyState';
import { CYCLE, END_FROM, REST_UNITS, unitOf } from '../model/clock';
import { PRESETS, createTornadoStore } from '.';
import type { TornadoStore, TornadoStoreState } from '.';

type Act = (state: TornadoStoreState) => void;

const TRIALS: readonly (readonly [string, Act])[] = [
  ['shear', (state) => state.setShear(8)],
  ['ring', (state) => state.setRing(300)],
  ['spread', (state) => state.setSpread(14)],
  ['swirl', (state) => state.setSwirl(90)],
  ['gust', (state) => state.setGust(250)],
  ['record', (state) => state.setRecord('elReno')],
];
const CLOCK: readonly (readonly [string, Act])[] = [
  ['play', (state) => state.play()],
  ['setPhase', (state) => state.setPhase(50)],
  ['step', (state) => state.step(1)],
  ['jumpToPhase', (state) => state.jumpToPhase('rope')],
];

function storeIn(preset: (typeof PRESET_IDS)[number]): TornadoStore {
  const store = createTornadoStore();
  store.getState().applyPreset(preset);
  return store;
}

function setReducedMotion(on: boolean): void {
  vi.spyOn(reducedMotion, 'prefersReducedMotion').mockReturnValue(on);
}

describe('the store', () => {
  afterEach(() => vi.restoreAllMocks());

  it('opens on chapter one, held and alive', () => {
    const { preset, held, playing, phase, rides, view } = createTornadoStore().getState();
    expect({ preset, held, playing, phase, rides }).toEqual({
      preset: 'storm',
      held: true,
      playing: true,
      phase: REST_UNITS.storm,
      rides: 0,
    });
    expect(view).toEqual({ clouds: true, air: false, radar: false, labels: true });
  });

  it('keeps the time of day while a chapter holds it', () => {
    const store = storeIn('storm');
    store.getState().tick(5);
    expect(store.getState().phase).toBe(REST_UNITS.storm);
  });

  it('applies every chapter whole, whatever was tried before', () => {
    TRIALS.forEach(([, act]) => {
      PRESET_IDS.forEach((id) => {
        const store = storeIn('house');
        act(store.getState());
        store.getState().applyPreset(id);
        expect(store.getState()).toMatchObject({ ...PRESETS[id].setup, preset: id });
      });
    });
  });

  it.each(TRIALS)('%s holds the day and shows its own picture', (_, act) => {
    PRESET_IDS.filter((id) => id !== 'end').forEach((id) => {
      const store = storeIn(id);
      store.getState().setPhase(50);
      act(store.getState());
      expect(store.getState().held, id).toBe(true);
      expect(store.getState().phase, id).toBe(REST_UNITS[id]);
    });
  });

  it.each(CLOCK)('%s lets the day run again and forgets the trial', (_, act) => {
    TRIALS.forEach(([name, tryOut]) => {
      const store = storeIn('inside');
      tryOut(store.getState());
      act(store.getState());
      expect(store.getState().held).toBe(false);
      expect(shownOf(store.getState()), name).toBe('clock');
    });
  });

  it('keeps the place of the reader when the day runs, unless it was the comparison', () => {
    const store = storeIn('inside');
    store.getState().play();
    expect(store.getState().stand).toBe('inside');
    store.getState().setRecord('elReno');
    store.getState().play();
    expect(store.getState()).toMatchObject({ stand: 'outside', record: 'goshen' });
  });

  it('leaves a comparison for the place beside the tornado when the vortex is changed', () => {
    const store = storeIn('inside');
    store.getState().setRecord('elReno');
    store.getState().setSwirl(80);
    expect(store.getState()).toMatchObject({ stand: 'outside', record: 'goshen', swirl: 80 });
  });

  it('keeps every slider inside its range', () => {
    const state = storeIn('storm').getState();
    [state.setShear, state.setSpread, state.setSwirl, state.setGust, state.setRadarKm].forEach(
      (set) => {
        set(-1e6);
        set(1e6);
      },
    );
    const store = storeIn('storm');
    store.getState().setShear(99);
    store.getState().setGust(0);
    store.getState().setRadarKm(999);
    expect(store.getState()).toMatchObject({ shearMs: 35, gustKmh: 90, radarKm: 230 });
  });

  it('runs to the end once and stays there', () => {
    const store = storeIn('end');
    store.getState().showWatch('end');
    expect(store.getState()).toMatchObject({ phase: END_FROM, playing: true, held: false });
    for (let second = 0; second < CYCLE; second += 1) store.getState().tick(1);
    expect(store.getState()).toMatchObject({ phase: CYCLE, playing: false });
  });

  it('is alive again in the next chapter after the run has ended', () => {
    const store = storeIn('end');
    store.getState().setPhase(CYCLE - 1);
    store.getState().play();
    store.getState().tick(5);
    store.getState().applyPreset('storm');
    expect(store.getState().playing).toBe(true);
  });

  it('stays paused in the next chapter when the reader paused it', () => {
    const store = storeIn('end');
    store.getState().pause();
    store.getState().applyPreset('storm');
    expect(store.getState().playing).toBe(false);
  });

  it('starts the ride with the picture of chapter one', () => {
    const store = storeIn('storm');
    store.getState().setShear(8);
    store.getState().pause();
    store.getState().showWatch('ride');
    expect(store.getState()).toMatchObject({ ...PRESETS.storm.setup, rides: 1, playing: true });
  });

  it('opens paused and never rides with reduced motion', () => {
    setReducedMotion(true);
    const store = createTornadoStore();
    expect(store.getState().playing).toBe(false);
    store.getState().showWatch('ride');
    expect(store.getState()).toMatchObject({ rides: 0, playing: false });
    store.getState().applyPreset('end');
    expect(store.getState()).toMatchObject({ phase: unitOf('rope'), playing: false });
    store.getState().showWatch('end');
    expect(store.getState()).toMatchObject({ phase: unitOf('rope'), playing: false });
  });
});
