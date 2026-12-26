import { afterEach, describe, expect, it, vi } from 'vitest';
import { PHASE_IDS, PRESET_IDS, STAGE_IDS } from '../ids';
import type { PresetId } from '../ids';
import { PHASES, STAGES, phaseToMs, runOf } from '../model/clock';
import { readRace } from '../model/race';
import starlink from '..';
import { livePath, viewOf } from './derived';
import { PRESETS } from './presets';
import { createStarlinkStore } from './store';

const FRAME_S = 0.05;
const TRIP_CHAPTERS = PRESET_IDS.filter((id) => id !== 'life');

type Store = ReturnType<typeof starlink.createStore>;
type Act = readonly [name: string, act: (store: Store) => void];

function storeOn(preset: PresetId): Store {
  const store = starlink.createStore();
  store.getState().applyPreset(preset);
  return store;
}

function askForLessMotion(): void {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
}

const CLOCK_ACTS: readonly Act[] = [
  ['play', (store) => store.getState().play()],
  ['the play button', (store) => store.getState().togglePlaying()],
  ['scrubbing', (store) => store.getState().setPhase(30)],
  ['a step', (store) => store.getState().step(1)],
];

const CONTROLS: readonly (readonly [string, (store: Store) => void, object])[] = [
  ['the aim', (store) => store.getState().setAim(-20), { aim: -20 }],
  ['the antennas', (store) => store.getState().setAntennas('one'), { antennas: 'one' }],
  ['the height', (store) => store.getState().setHeight(1200), { height: 1200 }],
  ['the sky', (store) => store.getState().setSky(90), { sky: 90 }],
  ['the net', (store) => store.getState().setNet('orbit'), { net: 'orbit' }],
  ['the latitude', (store) => store.getState().setLatitude(53), { latitude: 53 }],
];

describe('starlink store', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens on deck, still, and hands playback on', () => {
    const store = createStarlinkStore();
    expect(store.getState()).toMatchObject({
      ...PRESETS.dish.setup,
      preset: 'dish',
      phase: 0,
      playing: false,
      pausedByPreset: true,
      speed: 1,
      view: { beams: true, lasers: true, net: true, labels: true },
    });
    store.getState().applyPreset('low');
    expect(store.getState()).toMatchObject({ phase: 0, playing: false });
    store.getState().applyPreset('laser');
    expect(store.getState()).toMatchObject({ phase: 15, playing: true });
  });

  it('puts every choice back on a chapter change, but not the labels', () => {
    PRESET_IDS.forEach((id) => {
      const store = starlink.createStore();
      store.setState({
        route: 'near',
        aim: 10,
        antennas: 'one',
        height: 1200,
        sky: 60,
        race: 'long',
        net: 'one',
        latitude: 0,
        trip: true,
        view: { beams: false, lasers: false, net: false, labels: false },
      });
      store.getState().applyPreset(id);
      const { setup, pauseAt, startAt } = PRESETS[id];
      expect(store.getState()).toMatchObject({
        ...setup,
        phase: pauseAt ?? startAt,
        view: { beams: true, lasers: true, net: true, labels: false },
      });
    });
  });

  describe('the clock', () => {
    it.each(CLOCK_ACTS)('shows the trip on %s', (_name, act) => {
      TRIP_CHAPTERS.forEach((preset) => {
        const store = storeOn(preset);
        store.getState().pause();
        act(store);
        expect(store.getState().trip).toBe(true);
        expect(viewOf(store.getState())).toBe('route');
      });
    });

    it.each(CLOCK_ACTS)('moves through the life of a satellite on %s', (_name, act) => {
      const store = storeOn('life');
      store.getState().pause();
      act(store);
      expect(store.getState().trip).toBe(false);
      expect(runOf(store.getState())).toBe('life');
    });

    it.each(CLOCK_ACTS)('belongs to the race on %s', (_name, act) => {
      const store = storeOn('laser');
      store.getState().setRace('long');
      store.getState().pause();
      act(store);
      expect(store.getState()).toMatchObject({ race: 'long', trip: false });
    });

    it('stays on the page it is on when it stops', () => {
      const store = storeOn('laser');
      store.setState({ playing: true });
      store.getState().togglePlaying();
      expect(store.getState()).toMatchObject({ playing: false, trip: false });
    });

    it('walks in milliseconds, through a phase as short as the space near Ireland', () => {
      const store = storeOn('laser');
      store.getState().setRoute('near');
      store.getState().setPhase(18);
      const before = phaseToMs(livePath(store.getState()), 18);
      store.getState().tick(0.4);
      const { phase } = store.getState();
      expect(phaseToMs(livePath(store.getState()), phase)).toBeCloseTo(before + 1);
      store.getState().setSpeed(2);
      store.getState().tick(0.4);
      const after = phaseToMs(livePath(store.getState()), store.getState().phase);
      expect(after).toBeCloseTo(before + 3);
    });

    it('plays each run over and over', () => {
      const store = storeOn('life');
      store.setState({ playing: true });
      const seen = new Set<string>();
      for (let second = 0; second < 42; second += FRAME_S) {
        store.getState().tick(FRAME_S);
        seen.add(viewOf(store.getState()));
      }
      expect([...seen]).toEqual(['stack', 'column', 'craft']);
      expect(store.getState().playing).toBe(true);
      const { phase } = store.getState();
      expect(Math.min(phase, 100 - phase)).toBeLessThan(1);
    });

    it('rests while it is paused', () => {
      const store = storeOn('dish');
      store.getState().tick(1);
      expect(store.getState().phase).toBe(0);
    });
  });

  describe('the chapter controls', () => {
    it.each(CONTROLS)('show their own view and pause on %s', (_name, act, change) => {
      const store = storeOn('laser');
      store.getState().setRace('middle');
      store.getState().setPhase(40);
      store.setState({ trip: true });
      act(store);
      expect(store.getState()).toMatchObject({
        ...change,
        race: null,
        trip: false,
        phase: 40,
        playing: false,
        pausedByPreset: true,
      });
      store.getState().applyPreset('life');
      expect(store.getState().playing).toBe(true);
    });

    it('keep a pause the reader chose', () => {
      const store = storeOn('laser');
      store.getState().pause();
      store.getState().setSky(30);
      store.getState().applyPreset('life');
      expect(store.getState().playing).toBe(false);
    });

    it('stay inside their ranges', () => {
      const store = storeOn('dish');
      const { setAim, setHeight, setSky, setLatitude } = store.getState();
      [setAim, setHeight, setSky, setLatitude].forEach((set) => set(1e6));
      expect(store.getState()).toMatchObject({ aim: 55, height: 35786, sky: 240, latitude: 75 });
      [setAim, setHeight, setSky, setLatitude].forEach((set) => set(-1e6));
      expect(store.getState()).toMatchObject({ aim: -55, height: 480, sky: 0, latitude: 0 });
    });
  });

  it('plays the trip from the start on a route, also on the same one', () => {
    PRESET_IDS.forEach((preset) => {
      const store = storeOn(preset);
      (['near', 'near', 'ocean'] as const).forEach((route) => {
        store.setState({ phase: 50, race: 'long' });
        store.getState().setRoute(route);
        expect(store.getState()).toMatchObject({
          route,
          race: null,
          trip: true,
          phase: 0,
          playing: true,
        });
        expect(runOf(store.getState())).toBe('message');
      });
    });
  });

  describe('the race', () => {
    it('starts over the ocean and stops on a second press', () => {
      const store = storeOn('laser');
      store.getState().setRoute('near');
      store.getState().setRace('long');
      expect(store.getState()).toMatchObject({
        race: 'long',
        route: 'ocean',
        trip: false,
        phase: 0,
        playing: true,
      });
      store.getState().setRace('short');
      expect(store.getState()).toMatchObject({ race: 'short', phase: 0 });
      store.getState().pause();
      store.getState().setRace('short');
      expect(store.getState()).toMatchObject({ race: null, phase: 15, playing: false });
      expect(viewOf(store.getState())).toBe('route');
    });
  });

  describe('a jump', () => {
    it('to a phase brings the message on from every run', () => {
      PRESET_IDS.forEach((preset) => {
        [null, 'long' as const].forEach((race) => {
          PHASE_IDS.forEach((id) => {
            const store = storeOn(preset);
            if (race) store.getState().setRace(race);
            store.getState().jumpToPhase(id);
            expect(store.getState()).toMatchObject({
              preset,
              race: null,
              trip: true,
              phase: PHASES[id].start,
              playing: false,
            });
            expect(runOf(store.getState())).toBe('message');
          });
        });
      });
    });

    it('to a stage brings the chapter of the satellite on from every run', () => {
      PRESET_IDS.forEach((preset) => {
        STAGE_IDS.forEach((id) => {
          const store = storeOn(preset);
          store.getState().setRace('long');
          store.getState().jumpToPhase(id);
          expect(store.getState()).toMatchObject({
            preset: 'life',
            race: null,
            trip: false,
            phase: STAGES[id].start,
            playing: false,
          });
        });
      });
      const store = storeOn('life');
      store.getState().jumpToPhase('back');
      store.getState().jumpToPhase('fall');
      expect(runOf(store.getState())).toBe('life');
    });

    it('goes to the start of a race that is on, and nowhere without one', () => {
      const store = storeOn('laser');
      store.getState().setRace('long');
      store.getState().setPhase(50);
      store.getState().jumpToPhase('race');
      expect(store.getState()).toMatchObject({ race: 'long', phase: 0, playing: false });
      store.getState().setRace('long');
      expect(() => store.getState().jumpToPhase('race')).toThrow();
    });
  });

  it('plays a stage in the last chapter and leaves the chapter alone elsewhere', () => {
    STAGE_IDS.forEach((stage) => {
      const store = storeOn('life');
      store.getState().jumpToPhase('up');
      store.getState().showStage(stage);
      expect(store.getState()).toMatchObject({
        trip: false,
        race: null,
        phase: STAGES[stage].start,
        playing: true,
      });
    });
    const store = storeOn('net');
    store.getState().showStage('climb');
    expect(store.getState().preset).toBe('net');
  });

  describe('a toggle', () => {
    it('brings the route when the view cannot show the change', () => {
      const store = storeOn('dish');
      store.getState().toggleView('beams');
      expect(store.getState()).toMatchObject({ trip: false, view: { beams: false } });
      store.getState().toggleView('lasers');
      expect(store.getState()).toMatchObject({
        trip: true,
        playing: false,
        view: { lasers: false },
      });
    });

    it('brings the route with the lasers when the lasers are switched near Ireland', () => {
      const store = storeOn('laser');
      store.getState().setRoute('near');
      store.getState().toggleView('beams');
      expect(store.getState().route).toBe('near');
      store.getState().toggleView('lasers');
      expect(store.getState()).toMatchObject({ route: 'ocean', view: { lasers: false } });
    });

    it('stays in the last chapter for the labels and the net', () => {
      const store = storeOn('life');
      (['labels', 'net'] as const).forEach((id) => store.getState().toggleView(id));
      expect(store.getState()).toMatchObject({ trip: false, view: { labels: false, net: false } });
      store.getState().toggleView('beams');
      expect(store.getState().trip).toBe(true);
      expect(() => store.getState().toggleView('fog')).toThrow();
    });
  });

  describe('for a reader who asked for less motion', () => {
    it('never plays by itself and rests on the moving chapters', () => {
      askForLessMotion();
      const store = starlink.createStore();
      expect(store.getState()).toMatchObject({ playing: false, pausedByPreset: false });
      const phases = PRESET_IDS.map((id) => {
        store.getState().applyPreset(id);
        expect(store.getState().playing).toBe(false);
        return store.getState().phase;
      });
      expect(phases).toEqual([0, 0, 17, 26, 0, 11.3]);
    });

    it('rests on the route, the arrival and the still of a stage', () => {
      askForLessMotion();
      const store = storeOn('laser');
      store.getState().setRoute('near');
      expect(store.getState()).toMatchObject({ phase: 26, playing: false });
      store.getState().setRace('long');
      expect(store.getState().playing).toBe(false);
      const { spaceShare, glassShare } = readRace('long', store.getState().phase);
      expect(spaceShare).toBeCloseTo(1);
      expect(glassShare).toBeLessThan(1);
      store.getState().applyPreset('life');
      STAGE_IDS.forEach((stage) => {
        store.getState().showStage(stage);
        expect(store.getState()).toMatchObject({ phase: STAGES[stage].still, playing: false });
      });
    });

    it('starts a chapter at its beginning when the reader pressed play', () => {
      askForLessMotion();
      const store = storeOn('dish');
      store.getState().play();
      store.getState().applyPreset('laser');
      expect(store.getState()).toMatchObject({ phase: 15, playing: true });
    });
  });
});
