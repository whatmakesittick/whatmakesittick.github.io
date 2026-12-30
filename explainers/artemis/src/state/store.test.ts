import { afterEach, describe, expect, it, vi } from 'vitest';
import artemis from '..';
import { PHASE_IDS, PRESET_IDS } from '../ids';
import type { PhaseId, PresetId } from '../ids';
import {
  CYCLE,
  KEPT,
  MOMENTS,
  REAL_PASS,
  REST_UNITS,
  aimedRun,
  burnUnit,
  descentUnit,
  fillUnit,
  phaseAt,
} from '../model';
import {
  burnSeconds,
  createAssemblyState,
  descentSeconds,
  fillMinutes,
  liveMass,
  livePlace,
  liveRun,
  viewOf,
} from './derived';
import { PRESETS } from './presets';
import { createArtemisStore } from './store';

const FRAME_S = 0.05;
const LONGEST_FLIGHT_S = 220;

type Store = ReturnType<typeof artemis.createStore>;
type Act = readonly [name: string, act: (store: Store) => void];

function storeOn(preset: PresetId): Store {
  const store = artemis.createStore();
  store.getState().applyPreset(preset);
  return store;
}

function askForLessMotion(): void {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
}

function run(store: Store, seconds: number): void {
  for (let passed = 0; passed < seconds; passed += FRAME_S) store.getState().tick(FRAME_S);
}

function chips(): string[] {
  return artemis.timeline.phases.map(({ id }) => id);
}

function expectAgreement(store: Store): void {
  const state = store.getState();
  const shown = createAssemblyState(state);
  const current = liveRun(state);
  expect(chips()).toContain(phaseAt(state.phase, current));
  expect(artemis.timeline.formatInputs?.()).toEqual([current.kind, current.pass]);
  expect(shown.run).toBe(current);
  expect(shown.unit).toBe(state.phase);
  expect(shown.mass).toEqual(liveMass(state));
  expect(shown.place).toEqual(livePlace(state));
  expect(shown.view).toBe(viewOf(state));
  expect(shown.map !== null).toBe(shown.view === 'path');
  if (state.playing) expect(state.detail).toBe(false);
  if (state.framing === 'path') {
    expect(state.staging).toBe('drop');
    expect(state.phase).toBeGreaterThanOrEqual(54.5);
  }
}

const CONTROLS: readonly Act[] = [
  ['filling', (store) => store.getState().setFill(120)],
  ['one seal', (store) => store.getState().setSeal('one')],
  ['two seals', (store) => store.getState().setSeal('two')],
  ['the burn', (store) => store.getState().setBurn(60)],
  ['an engine', (store) => store.getState().setEngine('e2059')],
  ['dropping the parts', (store) => store.getState().setStaging('drop')],
  ['keeping everything', (store) => store.getState().setStaging('keep')],
  ['a closer pass', (store) => store.getState().setPass(3045)],
  ['the real pass', (store) => store.getState().setPass(REAL_PASS)],
  ['a wider pass', (store) => store.getState().setPass(9545)],
  ['beside Orion', (store) => store.getState().setFraming('beside')],
  ['the whole path', (store) => store.getState().setFraming('path')],
  ['the descent', (store) => store.getState().setDescent(300)],
  ['the look', (store) => store.getState().setLook('cut')],
];

const CLOCK: readonly Act[] = [
  ['play', (store) => store.getState().play()],
  ['the play button', (store) => store.getState().togglePlaying()],
  ['scrubbing to the pad', (store) => store.getState().setPhase(3)],
  ['scrubbing to the Moon', (store) => store.getState().setPhase(72)],
  ['scrubbing to the end', (store) => store.getState().setPhase(CYCLE)],
  ['a step back', (store) => store.getState().step(-20)],
  ...PHASE_IDS.map((id): Act => [`a jump to ${id}`, (store) => store.getState().jumpToPhase(id)]),
  ...PRESET_IDS.map((id): Act => [`chapter ${id}`, (store) => store.getState().applyPreset(id)]),
];

describe('the store', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens on the pad in the afternoon and plays', () => {
    expect(createArtemisStore().getState()).toMatchObject({
      ...PRESETS.cold.setup,
      preset: 'cold',
      phase: 8,
      playing: true,
      pausedByPreset: false,
      speed: 1,
      view: { path: false, gone: false, labels: true },
    });
  });

  it('opens still when the reader prefers less motion', () => {
    askForLessMotion();
    expect(createArtemisStore().getState()).toMatchObject({
      phase: REST_UNITS.cold,
      playing: false,
      pausedByPreset: false,
    });
  });

  it('puts every choice back on a chapter change, but not the labels', () => {
    PRESET_IDS.forEach((id) => {
      const store = artemis.createStore();
      store.getState().toggleView('labels');
      store.getState().setStaging('keep');
      store.getState().setPass(3045);
      store.getState().setEngine('e2061');
      store.getState().applyPreset(id);
      const { setup, startAt, view, speed } = PRESETS[id];
      expect(store.getState()).toMatchObject({
        ...setup,
        phase: startAt,
        speed,
        playing: true,
        view: { ...view, labels: false },
      });
      expectAgreement(store);
    });
  });

  it('plays the whole flight once and stops in the sea', () => {
    const store = artemis.createStore();
    run(store, CYCLE);
    expect(store.getState()).toMatchObject({ phase: CYCLE, playing: false });
    expectAgreement(store);
    store.getState().play();
    expect(store.getState()).toMatchObject({ phase: 0, playing: true });
  });

  it('plays the next chapter after the flight has ended, however the reader got on', () => {
    const store = artemis.createStore();
    run(store, CYCLE);
    store.getState().applyPreset('boosters');
    expect(store.getState()).toMatchObject({ phase: 12, playing: true });
    store.getState().setPhase(CYCLE);
    run(store, 1);
    store.getState().setSeal('two');
    store.getState().applyPreset('core');
    expect(store.getState()).toMatchObject({ phase: 30, playing: true });
  });

  it('stays paused through the chapters when the reader has paused it', () => {
    const store = artemis.createStore();
    store.getState().pause();
    store.getState().applyPreset('boosters');
    store.getState().setBurn(60);
    store.getState().applyPreset('core');
    expect(store.getState()).toMatchObject({ phase: 30, playing: false });
  });

  it('rests on the best moment of each chapter with less motion', () => {
    askForLessMotion();
    PRESET_IDS.forEach((id) => {
      const store = storeOn(id);
      expect(store.getState()).toMatchObject({ phase: REST_UNITS[id], playing: false });
      expectAgreement(store);
    });
    const store = storeOn('keep');
    store.getState().setStaging('keep');
    expect(store.getState()).toMatchObject({ phase: 43.6, playing: false, staging: 'keep' });
    store.getState().setPhase(10);
    store.getState().setFraming('beside');
    expect(store.getState()).toMatchObject({ phase: 71.2, playing: false });
    store.getState().applyPreset('home');
    expect(store.getState().playing).toBe(false);
  });
});

describe('the sliders that move the flight', () => {
  it('set the clock, pause, and read back what they set', () => {
    const store = storeOn('cold');
    store.getState().setFill(100);
    expect(store.getState()).toMatchObject({
      phase: fillUnit(100),
      look: 'cut',
      playing: false,
      pausedByPreset: true,
    });
    expect(fillMinutes(store.getState())).toBeCloseTo(100);
    store.getState().setBurn(88);
    expect(store.getState().phase).toBe(burnUnit(88));
    expect(burnSeconds(store.getState())).toBeCloseTo(88);
    store.getState().setDescent(600);
    expect(store.getState().phase).toBe(descentUnit(600));
    expect(descentSeconds(store.getState())).toBeCloseTo(600);
  });

  it('go on from there when the reader presses play', () => {
    const store = storeOn('cold');
    store.getState().setFill(100);
    store.getState().play();
    run(store, 1);
    expect(store.getState().phase).toBeCloseTo(fillUnit(100) + 1);
    expect(fillMinutes(store.getState())).toBeGreaterThan(100);
  });

  it('bring the real flight for the descent', () => {
    const store = storeOn('moon');
    store.getState().setPass(3045);
    store.getState().setDescent(420);
    expect(store.getState()).toMatchObject({ staging: 'drop', pass: REAL_PASS });
    expect(viewOf({ ...store.getState(), framing: 'beside' })).toBe('capsule');
    expectAgreement(store);
  });
});

describe('the close views', () => {
  it('show the seals at a moment when the pipe is there', () => {
    const store = storeOn('cold');
    store.getState().setSeal('two');
    expect(store.getState()).toMatchObject({ seal: 'two', detail: true, phase: 8, playing: false });
    expect(viewOf(store.getState())).toBe('fitting');
    store.getState().setPhase(50);
    expect(viewOf(store.getState())).toBe('upper');
    store.getState().setSeal('one');
    expect(store.getState()).toMatchObject({ phase: 3, detail: true });
  });

  it('show an engine while it burns, and let go when it is pressed again', () => {
    const store = storeOn('core');
    store.getState().setPhase(80);
    store.getState().setEngine('e2062');
    expect(store.getState()).toMatchObject({ engine: 'e2062', detail: true, phase: 36 });
    expect(viewOf(store.getState())).toBe('engines');
    store.getState().setEngine('e2047');
    expect(store.getState()).toMatchObject({ engine: 'e2047', detail: true, phase: 36 });
    store.getState().setEngine('e2047');
    expect(store.getState()).toMatchObject({ engine: null, detail: false });
    expect(viewOf(store.getState())).toBe('core');
  });

  it('leave the close view as soon as the clock starts', () => {
    const store = storeOn('core');
    store.getState().setEngine('e2062');
    store.getState().play();
    expect(store.getState()).toMatchObject({ engine: 'e2062', detail: false, playing: true });
    expect(viewOf(store.getState())).toBe('core');
  });
});

describe('keeping everything', () => {
  it('plays the climb again with every part on, to the fall', () => {
    const store = storeOn('keep');
    store.getState().setStaging('keep');
    expect(store.getState()).toMatchObject({ staging: 'keep', phase: 30, playing: true });
    expect(chips()).toEqual(['fuel', 'boost', 'climb', 'fall']);
    expectAgreement(store);
    run(store, LONGEST_FLIGHT_S);
    expect(store.getState()).toMatchObject({ phase: CYCLE, playing: false, staging: 'keep' });
    expect(liveRun(store.getState())).toBe(KEPT);
    expect(liveMass(store.getState()).total).toBeCloseTo(382, -1);
    expectAgreement(store);
  });

  it('replays the run when the same chip is pressed again', () => {
    const store = storeOn('keep');
    store.getState().setStaging('keep');
    run(store, 20);
    store.getState().setStaging('keep');
    expect(store.getState()).toMatchObject({ staging: 'keep', phase: 30, playing: true });
  });

  it('goes back to the real flight at the same place of the climb', () => {
    const store = storeOn('keep');
    store.getState().setStaging('keep');
    store.getState().jumpToPhase('fall');
    expect(store.getState()).toMatchObject({ staging: 'keep', phase: 45, playing: false });
    store.getState().setStaging('drop');
    expect(store.getState()).toMatchObject({ staging: 'drop', phase: 30, playing: true });
    expect(chips()).toEqual(['fuel', 'boost', 'climb', 'orbit', 'moon', 'home']);
    expectAgreement(store);
  });
});

describe('another pass of the Moon', () => {
  it('stands at the closest point, on the map', () => {
    const store = storeOn('moon');
    store.getState().setPass(3045);
    expect(store.getState()).toMatchObject({ pass: 3045, framing: 'path', playing: false });
    expect(store.getState().phase).toBeCloseTo(72);
    expect(chips()).toEqual(['fuel', 'boost', 'climb', 'orbit', 'moon', 'arrival']);
    expectAgreement(store);
  });

  it('follows the chosen path to its end when the reader presses play', () => {
    const store = storeOn('moon');
    store.getState().setPass(9545);
    store.getState().play();
    run(store, LONGEST_FLIGHT_S);
    expect(store.getState()).toMatchObject({ phase: CYCLE, playing: false, framing: 'path' });
    expect(liveRun(store.getState())).toEqual(aimedRun(9545));
    expectAgreement(store);
    store.getState().play();
    expect(store.getState()).toMatchObject({ phase: 0, framing: 'beside', pass: 9545 });
    expectAgreement(store);
  });

  it('keeps the slider inside its range and the real pass real', () => {
    const store = storeOn('moon');
    store.getState().setPass(99_000);
    expect(store.getState().pass).toBe(11_545);
    store.getState().setPass(REAL_PASS);
    expect(liveRun(store.getState()).kind).toBe('flight');
    expect(chips()).toContain('home');
  });

  it('leaves the map when the clock leaves the trip', () => {
    const store = storeOn('moon');
    store.getState().setFraming('path');
    expect(viewOf(store.getState())).toBe('path');
    store.getState().setPhase(20);
    expect(store.getState().framing).toBe('beside');
    store.getState().setFraming('path');
    expect(store.getState()).toMatchObject({ framing: 'path', phase: 63 });
    store.getState().setFraming('beside');
    expect(store.getState()).toMatchObject({ framing: 'beside', phase: 70, playing: true });
  });

  it('shows the Earth sink behind the Moon beside Orion, also straight from the slider', () => {
    const store = storeOn('moon');
    store.getState().setPass(REAL_PASS);
    store.getState().setFraming('beside');
    expect(store.getState()).toMatchObject({ framing: 'beside', phase: 70, playing: true });
    store.getState().pause();
    store.getState().setPhase(68);
    store.getState().setFraming('beside');
    expect(store.getState()).toMatchObject({ framing: 'beside', phase: 68, playing: true });
    store.getState().setPhase(71);
    store.getState().setFraming('beside');
    expect(store.getState()).toMatchObject({ framing: 'beside', phase: 70, playing: true });
  });
});

describe('a jump to a part of another run', () => {
  const RUN_OF: Readonly<Record<PhaseId, string>> = {
    fuel: 'kept',
    boost: 'kept',
    climb: 'kept',
    orbit: 'flight',
    moon: 'flight',
    home: 'flight',
    fall: 'kept',
    arrival: 'aimed',
  };

  it('brings the run that has it', () => {
    PHASE_IDS.forEach((id) => {
      const store = storeOn('keep');
      store.getState().setStaging('keep');
      store.getState().jumpToPhase(id);
      expect(liveRun(store.getState()).kind).toBe(RUN_OF[id]);
      expect(phaseAt(store.getState().phase, liveRun(store.getState()))).toBe(id);
      expect(store.getState().playing).toBe(false);
      expectAgreement(store);
    });
  });

  it('keeps another pass for the parts that it has', () => {
    const store = storeOn('moon');
    store.getState().setPass(3045);
    store.getState().jumpToPhase('orbit');
    expect(store.getState().pass).toBe(3045);
    store.getState().jumpToPhase('home');
    expect(store.getState().pass).toBe(REAL_PASS);
  });
});

describe('scrubber, chips, gauge, drawing and camera', () => {
  it.each(CONTROLS)('agree after %s, whatever comes next', (_name, control) => {
    CLOCK.forEach(([, next]) => {
      const store = artemis.createStore();
      control(store);
      expectAgreement(store);
      next(store);
      expectAgreement(store);
      run(store, 1);
      expectAgreement(store);
    });
  });

  it.each(CONTROLS)('agree when %s comes after every other control', (_name, control) => {
    CONTROLS.forEach(([, first]) => {
      const store = artemis.createStore();
      first(store);
      control(store);
      expectAgreement(store);
      store.getState().play();
      run(store, 3);
      expectAgreement(store);
    });
  });

  it('never tell the scene of a state in between', () => {
    [...CONTROLS, ...CLOCK].forEach(([, act]) => {
      const store = artemis.createStore();
      store.getState().setStaging('keep');
      store.getState().setPhase(80);
      const seen: boolean[] = [];
      store.subscribe((state) => {
        const { map, view, unit } = createAssemblyState(state);
        seen.push((map !== null) === (view === 'path') && unit === state.phase);
      });
      act(store);
      expect(seen.every(Boolean)).toBe(true);
    });
  });

  it('show the end of the real flight at the real time', () => {
    const store = artemis.createStore();
    store.getState().setPhase(CYCLE);
    expect(createAssemblyState(store.getState()).seconds).toBe(MOMENTS.end);
  });
});
