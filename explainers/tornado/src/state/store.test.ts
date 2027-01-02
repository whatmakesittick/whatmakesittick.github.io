import { afterEach, describe, expect, it, vi } from 'vitest';
import * as reducedMotion from '@core/reducedMotion';
import { PRESET_IDS } from '../ids';
import type { PresetId } from '../ids';
import { shownOf } from '../model/assemblyState';
import { CYCLE, REST_UNITS, unitOf } from '../model/clock';
import { GUST_RANGE, QUIET_GUST_KMH, WRECKED_GUST_KMH } from '../model/damage';
import { PRESETS, createTornadoStore } from '.';
import type { TornadoStore, TornadoStoreState } from '.';

type Act = (state: TornadoStoreState) => void;

const TRIALS: readonly (readonly [string, PresetId, Act])[] = [
  ['shear', 'storm', (state) => state.setShear(8)],
  ['ring', 'spin', (state) => state.setRing(300)],
  ['spread', 'funnel', (state) => state.setSpread(14)],
  ['swirl', 'inside', (state) => state.setSwirl(90)],
  ['gust', 'house', (state) => state.setGust(250)],
  ['record', 'inside', (state) => state.setRecord('elReno')],
];
const CLOCK: readonly (readonly [string, Act])[] = [
  ['play', (state) => state.play()],
  ['setPhase', (state) => state.setPhase(50)],
  ['step', (state) => state.step(1)],
  ['jumpToPhase', (state) => state.jumpToPhase('rope')],
];

function storeIn(preset: PresetId): TornadoStore {
  const store = createTornadoStore();
  store.getState().applyPreset(preset);
  return store;
}

function setReducedMotion(on: boolean): void {
  vi.spyOn(reducedMotion, 'prefersReducedMotion').mockReturnValue(on);
}

describe('the store', () => {
  afterEach(() => vi.restoreAllMocks());

  it('opens on chapter one, held, with the air alive', () => {
    const { preset, held, playing, phase, rides, airClock, view } = createTornadoStore().getState();
    expect({ preset, held, playing, phase, rides, airClock }).toEqual({
      preset: 'storm',
      held: true,
      playing: false,
      phase: REST_UNITS.storm,
      rides: 0,
      airClock: 'moving',
    });
    expect(view).toEqual({ clouds: true, air: false, radar: false, labels: true });
  });

  it('keeps the time of day while a chapter holds it', () => {
    const store = storeIn('storm');
    store.getState().tick(5);
    expect(store.getState().phase).toBe(REST_UNITS.storm);
  });

  it('applies every chapter whole, whatever was tried before', () => {
    TRIALS.forEach(([, , act]) => {
      PRESET_IDS.forEach((id) => {
        const store = storeIn('house');
        act(store.getState());
        store.getState().applyPreset(id);
        expect(store.getState()).toMatchObject({ ...PRESETS[id].setup, preset: id });
      });
    });
  });

  it.each(TRIALS)('%s holds the day and brings back its own chapter', (_, home, act) => {
    PRESET_IDS.forEach((id) => {
      const store = storeIn(id);
      store.getState().setPhase(50);
      act(store.getState());
      const { view, pauseAt } = PRESETS[home];
      expect(store.getState(), id).toMatchObject({ preset: home, held: true, phase: pauseAt });
      if (id !== home) expect(store.getState().view, id).toMatchObject(view);
    });
  });

  it.each(CLOCK)('%s lets the day run again and forgets the trial', (_, act) => {
    TRIALS.forEach(([name, , tryOut]) => {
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

  it('takes the radar off the ground when the reader goes inside', () => {
    const store = storeIn('inside');
    store.getState().setStand('outside');
    store.getState().toggleView('radar');
    store.getState().setStand('inside');
    expect(store.getState().view.radar).toBe(false);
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
    expect(store.getState().shearMs).toBe(35);
    store.getState().setGust(0);
    expect(store.getState().gustKmh).toBe(90);
    store.getState().setRadarKm(999);
    expect(store.getState().radarKm).toBe(230);
  });

  it('runs the end once and stays there', () => {
    const store = storeIn('storm');
    store.getState().showWatch('end');
    expect(store.getState()).toMatchObject({ preset: 'end', playing: true, held: false });
    expect(store.getState().phase).toBe(REST_UNITS.end);
    for (let second = 0; second < CYCLE; second += 1) store.getState().tick(1);
    expect(store.getState()).toMatchObject({ phase: CYCLE, playing: false });
  });

  it('runs the day with one press in every chapter, and rests again in the next one', () => {
    PRESET_IDS.forEach((id) => {
      const store = storeIn(id);
      expect(store.getState().playing).toBe(false);
      store.getState().togglePlaying();
      expect(store.getState()).toMatchObject({ playing: true, held: false });
      store.getState().applyPreset('radar');
      expect(store.getState()).toMatchObject({ playing: false, held: true, airClock: 'moving' });
    });
  });

  it('stops the air with the pause button until the reader plays again', () => {
    const store = storeIn('storm');
    store.getState().togglePlaying();
    store.getState().togglePlaying();
    expect(store.getState()).toMatchObject({ playing: false, airClock: 'stopped' });
    store.getState().applyPreset('spin');
    store.getState().pause();
    store.getState().setPhase(20);
    expect(store.getState().airClock).toBe('stopped');
    store.getState().togglePlaying();
    expect(store.getState()).toMatchObject({ playing: true, airClock: 'moving' });
  });

  it('lets the air go on once a scrub has moved the day', () => {
    const store = storeIn('funnel');
    store.getState().pause();
    expect(store.getState().airClock).toBe('halted');
    store.getState().pause();
    store.getState().setPhase(50);
    expect(store.getState()).toMatchObject({ playing: false, airClock: 'moving' });
  });

  it('brings back the picture of the chapter with a reset', () => {
    const store = storeIn('funnel');
    store.getState().setSpread(14);
    store.getState().toggleView('air');
    store.getState().play();
    const { cameraResetToken } = store.getState();
    store.getState().resetCamera();
    const { setup, view, pauseAt } = PRESETS.funnel;
    expect(store.getState()).toMatchObject({ ...setup, view, phase: pauseAt, playing: false });
    expect(store.getState().cameraResetToken).toBe(cameraResetToken + 1);
  });

  it('starts the ride with the picture of chapter one', () => {
    const store = storeIn('radar');
    store.getState().pause();
    store.getState().showWatch('ride');
    expect(store.getState()).toMatchObject({
      ...PRESETS.storm.setup,
      preset: 'storm',
      rides: 1,
      playing: false,
      airClock: 'moving',
    });
  });

  it('lets the wind rise by itself until only the slab is left', () => {
    const store = storeIn('storm');
    store.getState().showWatch('house');
    expect(store.getState()).toMatchObject({ preset: 'house', held: true, gusting: true });
    expect(store.getState().gustKmh).toBe(QUIET_GUST_KMH);
    store.getState().tick(1);
    const { gustKmh } = store.getState();
    expect(gustKmh).toBeGreaterThan(QUIET_GUST_KMH);
    for (let second = 0; second < 20; second += 1) store.getState().tick(1);
    expect(store.getState()).toMatchObject({ gustKmh: GUST_RANGE.max, gusting: false });
  });

  it('leaves the wind to the reader, the clock or the next chapter', () => {
    const stops: readonly Act[] = [
      (state) => state.setGust(150),
      (state) => state.pause(),
      (state) => state.play(),
      (state) => state.setPhase(50),
      (state) => state.applyPreset('end'),
    ];
    stops.forEach((act) => {
      const store = storeIn('house');
      store.getState().showWatch('house');
      store.getState().tick(1);
      act(store.getState());
      const { gustKmh, gusting } = store.getState();
      store.getState().tick(1);
      expect([gusting, store.getState().gustKmh]).toEqual([false, gustKmh]);
    });
  });

  it('shows the broken house at once with reduced motion', () => {
    setReducedMotion(true);
    const store = storeIn('house');
    store.getState().showWatch('house');
    expect(store.getState()).toMatchObject({ gustKmh: WRECKED_GUST_KMH, gusting: false });
  });

  it('steps to the rope instead of running with reduced motion', () => {
    setReducedMotion(true);
    const store = storeIn('end');
    expect(store.getState().phase).toBe(REST_UNITS.end);
    store.getState().showWatch('end');
    expect(store.getState()).toMatchObject({ phase: unitOf('rope'), playing: false });
  });
});
