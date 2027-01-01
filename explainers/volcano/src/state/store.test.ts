import { afterEach, describe, expect, it, vi } from 'vitest';
import volcano from '..';
import { PHASE_IDS, PRESET_IDS, RECORD_IDS } from '../ids';
import type { PresetId } from '../ids';
import {
  CYCLE,
  LAUNCH_RANGE,
  PIECE_RANGE,
  RECORDS,
  REST_UNITS,
  RIDE_FROM,
  WATCHES,
  depthOf,
  isFountaining,
  isWithin,
  unitOf,
  viewOf,
} from '../model';
import { formatPhase, otherPictureKey } from '../timeline';
import { createAssemblyState, dayNow, followsClock, liveMinutes, southFountainM } from './derived';
import { PRESETS } from './presets';
import { createVolcanoStore } from './store';
import type { VolcanoStoreState } from './store';

const FRAME_S = 0.05;

type Store = ReturnType<typeof volcano.createStore>;
type Act = readonly [name: string, act: (state: VolcanoStoreState) => void];

function storeOn(preset: PresetId): Store {
  const store = volcano.createStore();
  store.getState().applyPreset(preset);
  return store;
}

function describedBy(store: Store): string {
  const state = store.getState();
  return formatPhase(state.phase, state);
}

function askForLessMotion(): void {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
}

function run(store: Store, seconds: number): void {
  for (let passed = 0; passed < seconds; passed += FRAME_S) store.getState().tick(FRAME_S);
}

function expectAgreement(store: Store): void {
  const state = store.getState();
  const shown = createAssemblyState(state);
  const { launchMs, volcano: chosen, watch, phase, playing, preset } = state;
  expect(shown.unit).toBe(phase);
  expect(shown.view).toBe(viewOf(state, phase));
  expect(shown.froth !== null).toBe(shown.view === 'pipe');
  expect(shown.column !== null).toBe(chosen !== 'kilauea');
  expect(volcano.timeline.formatInputs?.()).toEqual([otherPictureKey(state)]);
  if (playing) expect([launchMs, chosen]).toEqual([null, 'kilauea']);
  if (watch) expect(isWithin(WATCHES[watch].span, phase)).toBe(true);
  if (preset === 'fallout' && isFountaining(phase)) expect(shown.piece).not.toBeNull();
}

const CONTROLS: readonly Act[] = [
  ['the look', (state) => state.setLook('cut')],
  ['the first day', (state) => state.setDay(0)],
  ['the last day', (state) => state.setDay(22)],
  ['the depth', (state) => state.setDepth(20)],
  ['the froth', (state) => state.showWatch('froth')],
  ['an overflow', (state) => state.showWatch('overflow')],
  ['the stop', (state) => state.showWatch('stop')],
  ['a ride', (state) => state.showWatch('ride')],
  ['a launch speed', (state) => state.setLaunch(60)],
  ['a record', (state) => state.showRecord('iki1959')],
  ['the other wind', (state) => state.setWind('southwest')],
  ['a piece', (state) => state.setPiece(95)],
  ['another volcano', (state) => state.setVolcano('pinatubo')],
  ['the real volcano', (state) => state.setVolcano('kilauea')],
];

const CLOCK: readonly Act[] = [
  ['play', (state) => state.play()],
  ['the play button', (state) => state.togglePlaying()],
  ['scrubbing back', (state) => state.setPhase(3)],
  ['scrubbing to the end', (state) => state.setPhase(CYCLE)],
  ['a step', (state) => state.step(-0.5)],
  ...PHASE_IDS.map((id): Act => [`a jump to ${id}`, (state) => state.jumpToPhase(id)]),
  ...PRESET_IDS.map((id): Act => [`chapter ${id}`, (state) => state.applyPreset(id)]),
];

describe('the store', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens with a ride that lands at dusk before the open block', () => {
    expect(createVolcanoStore().getState()).toMatchObject({
      ...PRESETS.reservoir.setup,
      preset: 'reservoir',
      phase: RIDE_FROM,
      playing: true,
      pausedByPreset: false,
      speed: 1,
      view: { ground: true, cloud: true, labels: true },
    });
  });

  it('opens still when the reader prefers less motion', () => {
    askForLessMotion();
    expect(createVolcanoStore().getState()).toMatchObject({
      phase: REST_UNITS.reservoir,
      playing: false,
    });
  });

  it('puts every choice back on a chapter change, but not the labels', () => {
    PRESET_IDS.forEach((id) => {
      const store = volcano.createStore();
      const state = store.getState();
      state.toggleView('labels');
      state.setWind('southwest');
      state.setPiece(95);
      state.setVolcano('pinatubo');
      state.setLaunch(50);
      state.applyPreset(id);
      const { setup, view, speed } = PRESETS[id];
      expect(store.getState()).toMatchObject({
        ...setup,
        speed,
        view: { ...view, labels: false },
      });
      expectAgreement(store);
    });
  });

  it('writes its own times when a second volcano stands on the same page', () => {
    const stores = [storeOn('others'), storeOn('height')];
    const said = stores.map((store) => {
      let text = '';
      store.subscribe(({ phase }) => (text = volcano.timeline.formatPhase(phase)));
      return () => text;
    });
    stores[0].getState().setVolcano('pinatubo');
    stores[1].getState().setPhase(60);
    expect(said[0]()).toBe(describedBy(stores[0]));
    expect(said[1]()).toBe(describedBy(stores[1]));
    stores[0].getState().setVolcano('helens');
    expect(said[0]()).toBe(describedBy(stores[0]));
  });

  it('goes round and round', () => {
    const store = volcano.createStore();
    store.getState().setPhase(99);
    store.getState().play();
    run(store, 2);
    expect(store.getState().playing).toBe(true);
    expect(store.getState().phase).toBeLessThan(5);
    expectAgreement(store);
  });

  it('rests on the best moment of each chapter with less motion', () => {
    askForLessMotion();
    PRESET_IDS.forEach((id) => {
      const store = storeOn(id);
      expect(store.getState()).toMatchObject({ phase: REST_UNITS[id], playing: false });
      expectAgreement(store);
    });
  });

  it('shows one good moment instead of a run with less motion', () => {
    askForLessMotion();
    const store = storeOn('gas');
    store.getState().showWatch('overflow');
    expect(store.getState()).toMatchObject({ phase: WATCHES.overflow.still, playing: false });
    expect(viewOf(store.getState(), store.getState().phase)).toBe('vents');
    store.getState().showWatch('stop');
    expect(store.getState()).toMatchObject({ phase: WATCHES.stop.still, playing: false });
    store.getState().showWatch('ride');
    expect(store.getState()).toMatchObject({ rides: 0, playing: false });
    expect(isFountaining(store.getState().phase)).toBe(true);
  });
});

describe('the sliders', () => {
  it('put the clock on a day of the pause and read it back', () => {
    const store = storeOn('reservoir');
    [0, 0.4, 7, 12.6, 22].forEach((day) => {
      store.getState().setDay(day);
      expect(store.getState()).toMatchObject({ playing: false, pausedByPreset: true });
      expect(dayNow(liveMinutes(store.getState()))).toBeCloseTo(day);
    });
    store.getState().play();
    run(store, 1);
    expect(store.getState().phase).toBeGreaterThan(48);
  });

  it('look into the pipe at any depth, while the fountain runs', () => {
    const store = storeOn('gas');
    store.getState().setPhase(10);
    store.getState().setLook('whole');
    store.getState().setDepth(40);
    expect(store.getState()).toMatchObject({ depthM: depthOf(40), look: 'cut', playing: false });
    expect(createAssemblyState(store.getState())).toMatchObject({
      view: 'pipe',
      froth: { depthM: depthOf(40) },
    });
    store.getState().setPhase(60);
    store.getState().setDepth(50);
    expect(store.getState().phase).toBe(60);
  });

  it('throw the lava at any speed within the range, and play goes back to the real one', () => {
    const store = storeOn('height');
    store.getState().setLaunch(500);
    expect(store.getState().launchMs).toBe(LAUNCH_RANGE.max);
    store.getState().setLaunch(44);
    expect(southFountainM(store.getState())).toBeCloseTo(99, 0);
    store.getState().play();
    expect(store.getState()).toMatchObject({ launchMs: null, playing: true });
    expect(southFountainM(store.getState())).toBeCloseTo(395, -1);
  });

  it('let a piece fall from the cloud and keep it in the other wind', () => {
    const store = storeOn('fallout');
    store.getState().setPhase(5);
    store.getState().setPiece(400);
    expect(store.getState()).toMatchObject({ piece: PIECE_RANGE.max, phase: unitOf('peak') });
    store.getState().setPiece(50);
    const before = createAssemblyState(store.getState());
    store.getState().setWind('southwest');
    const after = createAssemblyState(store.getState());
    expect([before.view, after.view]).toEqual(['downwindSw', 'downwindNe']);
    expect(after.piece?.sizeM).toBe(before.piece?.sizeM);
    expect(after.piece?.landsM).toBeLessThan(before.piece?.landsM ?? 0);
  });
});

describe('the chips', () => {
  it('play an overflow beside the vents and then let go of the camera', () => {
    const store = storeOn('gas');
    store.getState().showWatch('overflow');
    expect(store.getState()).toMatchObject({ phase: WATCHES.overflow.from, playing: true });
    expect(createAssemblyState(store.getState()).view).toBe('vents');
    run(store, 2 * (WATCHES.overflow.span[1] - WATCHES.overflow.from) + 1);
    expect(store.getState().watch).toBeNull();
    expect(createAssemblyState(store.getState()).view).not.toBe('vents');
    expectAgreement(store);
  });

  it('set off on a ride from any chapter and land in its own look', () => {
    (['gas', 'height'] as const).forEach((id) => {
      const store = storeOn(id);
      store.getState().setLaunch(50);
      store.getState().setLook(id === 'gas' ? 'whole' : 'cut');
      [1, 2].forEach((rides) => {
        store.getState().showWatch('ride');
        expect(store.getState()).toMatchObject({
          ...{ rides, launchMs: null, look: PRESETS[id].setup.look },
          ...{ phase: RIDE_FROM, playing: true },
        });
      });
    });
  });

  it('come back to the froth from an overflow, wherever the magma was', () => {
    const store = storeOn('gas');
    store.getState().setDepth(0);
    store.getState().showWatch('overflow');
    store.getState().showWatch('froth');
    expect(store.getState()).toMatchObject({ watch: null, look: 'cut', playing: false });
    const { view, froth } = createAssemblyState(store.getState());
    expect(view).toBe('pipe');
    expect(froth).toMatchObject({ torn: false });
    expect(froth?.share).toBeGreaterThan(0.5);
  });

  it('play the end of the fountain, again and again', () => {
    const store = storeOn('forecast');
    [0, 3].forEach((seconds) => {
      run(store, seconds);
      store.getState().showWatch('stop');
      expect(store.getState()).toMatchObject({ phase: WATCHES.stop.from, playing: true });
    });
  });

  it('show each record at its height', () => {
    const store = storeOn('height');
    RECORD_IDS.forEach((id) => {
      store.getState().showRecord(id);
      expect(southFountainM(store.getState())).toBeCloseTo(RECORDS[id], 6);
      expect(followsClock(store.getState())).toBe(id === 'episode42');
    });
  });

  it('put another volcano over the block until the clock moves', () => {
    const store = storeOn('others');
    store.getState().setVolcano('pinatubo');
    expect(createAssemblyState(store.getState())).toMatchObject({
      view: 'pinatubo',
      column: 'pinatubo',
    });
    store.getState().setPhase(60);
    expect(store.getState().volcano).toBe('kilauea');
    store.getState().setVolcano('helens');
    store.getState().togglePlaying();
    expect(store.getState()).toMatchObject({ volcano: 'kilauea', playing: true });
  });

  it('let the night of Kilauea go by until three in the morning', () => {
    const store = storeOn('others');
    store.getState().setVolcano('kilauea');
    expect(store.getState()).toMatchObject({ phase: unitOf('dusk'), playing: false });
    store.getState().play();
    expect(store.getState().speed).toBe(1);
    run(store, CYCLE - unitOf('dusk') - 1);
    expect(store.getState().phase).toBeGreaterThan(98);
    expect(createAssemblyState(store.getState())).toMatchObject({ view: 'vents', phase: 'stop' });
  });
});

describe('scrubber, chips, gauge and camera', () => {
  it.each(CONTROLS)('agree after %s, whatever comes next', (_name, control) => {
    [...CONTROLS, ...CLOCK].forEach(([, next]) =>
      PRESET_IDS.forEach((preset) => {
        const store = storeOn(preset);
        control(store.getState());
        expectAgreement(store);
        next(store.getState());
        expectAgreement(store);
        run(store, 1);
        expectAgreement(store);
      }),
    );
  });
});
