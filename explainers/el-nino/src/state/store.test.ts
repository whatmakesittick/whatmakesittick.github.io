import { afterEach, describe, expect, it, vi } from 'vitest';
import { PHASE_IDS, PLACE_IDS, PRESET_IDS } from '../ids';
import type { PresetId } from '../ids';
import { MOMENTS, PHASES } from '../model/calendar';
import { runOf } from '../model/ocean';
import { ONE_WAVE_SPAN } from '../model/waves';
import elNino from '..';
import { liveOcean } from './derived';
import { PRESETS } from './presets';
import { PLACE_MONTHS, createElNinoStore } from './store';

const END = 24;
const LONG_TICK_S = 1000;

function storeOn(preset: PresetId) {
  const store = elNino.createStore();
  store.getState().applyPreset(preset);
  return store;
}

function askForLessMotion(): void {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
}

type Store = ReturnType<typeof storeOn>;

const AWAY: readonly (readonly [string, (store: Store) => void])[] = [
  ['scrubbing', (store) => store.getState().setPhase(6)],
  ['a step', (store) => store.getState().step(0.25)],
  ['a jump', (store) => store.getState().jumpToPhase('peak')],
  ['playing', (store) => store.getState().play()],
  ['the play button', (store) => store.getState().togglePlaying()],
];

describe('el nino store', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens on a still of January 1997 that hands playback on', () => {
    const store = createElNinoStore();
    expect(store.getState()).toMatchObject({
      phase: 0.5,
      playing: false,
      pausedByPreset: true,
      preset: 'tilt',
      speed: 1,
      year: 'el-nino',
      waves: 'series',
      wind: null,
      link: null,
      place: null,
      view: { wind: true, clouds: true, temperature: true, trueShape: false, labels: true },
    });
    store.getState().applyPreset('cold');
    expect(store.getState()).toMatchObject({ phase: 10.5, playing: false, year: 'normal' });
    store.getState().applyPreset('wave');
    expect(store.getState()).toMatchObject({ phase: 1.9, playing: true, year: 'el-nino' });
  });

  it('puts every choice back on a chapter change, but not the labels', () => {
    PRESET_IDS.forEach((id) => {
      const store = elNino.createStore();
      const { view } = store.getState();
      store.setState({
        year: 'la-nina',
        waves: 'one',
        wind: 2,
        link: 'trades',
        place: 'piura',
        view: { ...view, trueShape: true, clouds: false, labels: false },
      });
      store.getState().applyPreset(id);
      const { setup, pauseAt, startAt, speed } = PRESETS[id];
      expect(store.getState()).toMatchObject({
        ...setup,
        phase: pauseAt ?? startAt,
        speed,
        view: { ...PRESETS[id].view, labels: false },
      });
    });
  });

  describe('the wind slider', () => {
    it('stops the clock, clamps the wind and lets the next chapter play', () => {
      const store = storeOn('loop');
      store.getState().play();
      store.getState().setWind(3);
      expect(store.getState()).toMatchObject({ wind: 3, phase: 4, playing: false });
      expect(liveOcean(store.getState())).toMatchObject({ run: 'wind', tradeMs: 3 });
      store.getState().setWind(40);
      expect(store.getState().wind).toBe(7);
      store.getState().setWind(-1);
      expect(store.getState().wind).toBe(0);
      store.getState().applyPreset('storms');
      expect(store.getState()).toMatchObject({ playing: true, wind: null });
    });

    it('keeps a pause the reader chose', () => {
      const store = storeOn('loop');
      store.getState().pause();
      store.getState().setWind(3);
      store.getState().applyPreset('storms');
      expect(store.getState().playing).toBe(false);
    });

    it.each(AWAY)('hands the wind back to the calendar on %s', (_name, act) => {
      const store = storeOn('tilt');
      store.getState().setWind(0);
      act(store);
      expect(store.getState().wind).toBeNull();
      expect(liveOcean(store.getState()).run).toBe('event');
    });

    it('plays on from the month it stopped at', () => {
      const store = storeOn('tilt');
      store.getState().setWind(2);
      store.getState().togglePlaying();
      expect(store.getState()).toMatchObject({ phase: 0.5, playing: true, wind: null });
    });

    it('gives way to a year, the waves, a place and a moment', () => {
      const store = storeOn('tilt');
      const { setYear, setWaves, showPlace, showMoment } = store.getState();
      [
        () => setYear('normal'),
        () => setWaves('one'),
        () => showPlace('piura'),
        () => showMoment('peak'),
      ].forEach((act) => {
        store.getState().setWind(1);
        act();
        expect(store.getState().wind).toBeNull();
      });
    });
  });

  describe('the year', () => {
    it.each([true, false])(
      'changes in place and leaves playback alone (playing: %s)',
      (playing) => {
        const store = storeOn('loop');
        store.setState({ playing, phase: 7, place: 'world', waves: 'one' });
        store.getState().setYear('la-nina');
        expect(store.getState()).toMatchObject({
          year: 'la-nina',
          waves: 'series',
          place: null,
          phase: 7,
          playing,
        });
      },
    );

    it('goes back to the event for a jump to one of its phases', () => {
      const store = storeOn('cold');
      PHASE_IDS.forEach((id, index) => {
        store.getState().setYear('normal');
        store.getState().jumpToPhase(id);
        expect(runOf(store.getState())).toBe('event');
        expect(store.getState()).toMatchObject({ phase: PHASES[index].start, playing: false });
      });
      store.getState().setWaves('one');
      store.getState().jumpToPhase('draining');
      expect(store.getState()).toMatchObject({ waves: 'series', phase: 13 });
    });

    it('keeps the year while the reader scrubs through it', () => {
      const store = storeOn('cold');
      store.getState().setPhase(4);
      expect(store.getState()).toMatchObject({ year: 'normal', phase: 4 });
    });
  });

  describe('the waves', () => {
    it('plays one wave from its burst, pauses after it and hands playback on', () => {
      const store = storeOn('wave');
      store.getState().setWaves('one');
      expect(store.getState()).toMatchObject({
        waves: 'one',
        phase: ONE_WAVE_SPAN.start,
        playing: true,
      });
      store.getState().tick(1);
      expect(store.getState()).toMatchObject({ phase: 2.15, playing: true });
      store.getState().tick(LONG_TICK_S);
      expect(store.getState()).toMatchObject({
        phase: ONE_WAVE_SPAN.end,
        playing: false,
        pausedByPreset: true,
      });
      store.getState().applyPreset('loop');
      expect(store.getState()).toMatchObject({ playing: true, waves: 'series' });
    });

    it('starts the wave again from play, the play button and its own chip', () => {
      const store = storeOn('wave');
      const { play, togglePlaying, setWaves } = store.getState();
      [play, togglePlaying, () => setWaves('one')].forEach((again) => {
        setWaves('one');
        store.getState().tick(LONG_TICK_S);
        again();
        expect(store.getState()).toMatchObject({ phase: 1.9, playing: true, waves: 'one' });
      });
    });

    it('starts the wave again when the wind is let go after it', () => {
      const store = storeOn('wave');
      store.getState().setWaves('one');
      store.getState().tick(LONG_TICK_S);
      store.getState().setWind(2);
      store.getState().play();
      expect(store.getState()).toMatchObject({ phase: 1.9, playing: true, wind: null });
    });

    it('plays on from a pause within the wave', () => {
      const store = storeOn('wave');
      store.getState().setWaves('one');
      store.getState().setPhase(3);
      store.getState().togglePlaying();
      expect(store.getState()).toMatchObject({ phase: 3, playing: false });
      store.getState().togglePlaying();
      expect(store.getState()).toMatchObject({ phase: 3, playing: true });
    });

    it('stays where the reader scrubbed to after the wave', () => {
      const store = storeOn('wave');
      store.getState().setWaves('one');
      store.getState().setPhase(9);
      store.getState().tick(0.1);
      expect(store.getState()).toMatchObject({ phase: 9, playing: false });
    });

    it('lets the series run past the end of the first wave', () => {
      const store = storeOn('wave');
      store.getState().setWaves('one');
      store.getState().setWaves('series');
      expect(store.getState()).toMatchObject({ waves: 'series', phase: 1.9, playing: true });
      store.getState().tick(12);
      expect(store.getState().phase).toBeCloseTo(4.9);
      expect(store.getState().playing).toBe(true);
    });
  });

  it('lights one link at a time and lets go of it on a second press', () => {
    const store = storeOn('loop');
    const { setLink } = store.getState();
    setLink('trades');
    setLink('storms');
    expect(store.getState()).toMatchObject({ link: 'storms', phase: 4, playing: true });
    setLink('storms');
    expect(store.getState().link).toBeNull();
  });

  describe('the places', () => {
    it('rests on the month of a place, in the stretched picture of the event', () => {
      const store = storeOn('storms');
      PLACE_IDS.forEach((place) => {
        store.getState().setYear('normal');
        store.getState().setView({ trueShape: true });
        store.getState().play();
        store.getState().showPlace(place);
        expect(store.getState()).toMatchObject({
          place,
          year: 'el-nino',
          phase: PLACE_MONTHS[place],
          playing: false,
          pausedByPreset: true,
          view: { trueShape: false },
        });
      });
      store.getState().applyPreset('ending');
      expect(store.getState()).toMatchObject({ playing: true, place: null });
    });

    it('goes back to the view of the chapter on a second press, in place', () => {
      const store = storeOn('storms');
      store.getState().showPlace('indonesia');
      store.getState().showPlace('indonesia');
      expect(store.getState()).toMatchObject({ place: null, phase: 8.5, playing: false });
    });

    it.each(AWAY)('leaves the place with its month on %s', (_name, act) => {
      const store = storeOn('storms');
      PLACE_IDS.forEach((place) => {
        store.getState().showPlace(place);
        act(store);
        expect(store.getState().place).toBeNull();
      });
    });
  });

  describe('the moments', () => {
    it('rests on three moments and plays on from the return of the trades', () => {
      const store = storeOn('ending');
      (['peak', 'layerThin', 'laNina'] as const).forEach((moment) => {
        store.getState().setYear('la-nina');
        store.getState().showMoment(moment);
        expect(store.getState()).toMatchObject({
          year: 'el-nino',
          phase: MOMENTS[moment],
          playing: false,
        });
      });
      store.getState().showMoment('tradesReturn');
      expect(store.getState()).toMatchObject({ phase: 16.5, playing: true });
    });
  });

  it('draws the ocean in its real proportions and back', () => {
    const store = storeOn('tilt');
    store.getState().setShape('real');
    expect(store.getState().view).toMatchObject({ trueShape: true, labels: true });
    store.getState().setShape('stretched');
    expect(store.getState().view.trueShape).toBe(false);
  });

  describe('after the end of the two years', () => {
    it('plays the next moving chapter, also past a still one', () => {
      const store = storeOn('ending');
      store.getState().play();
      store.getState().tick(LONG_TICK_S);
      expect(store.getState()).toMatchObject({ phase: END, playing: false });
      store.getState().applyPreset('storms');
      expect(store.getState()).toMatchObject({ phase: 9, playing: true });
      store.getState().tick(LONG_TICK_S);
      store.getState().applyPreset('cold');
      expect(store.getState()).toMatchObject({ phase: 10.5, playing: false });
      store.getState().applyPreset('wave');
      expect(store.getState()).toMatchObject({ phase: 1.9, playing: true });
    });

    it('starts over from January 1997', () => {
      const store = storeOn('ending');
      store.getState().setPhase(END);
      store.getState().play();
      expect(store.getState()).toMatchObject({ phase: 0, playing: true });
    });
  });

  describe('for a reader who asked for less motion', () => {
    it('never plays by itself', () => {
      askForLessMotion();
      const store = elNino.createStore();
      expect(store.getState()).toMatchObject({ playing: false, pausedByPreset: false });
      PRESET_IDS.forEach((id) => {
        store.getState().applyPreset(id);
        expect(store.getState().playing).toBe(false);
      });
    });

    it('rests with the wave in the picture', () => {
      askForLessMotion();
      const store = storeOn('wave');
      expect(store.getState().phase).toBe(3.7);
      store.getState().setWaves('one');
      expect(store.getState()).toMatchObject({ phase: 3.2, playing: false, waves: 'one' });
      store.getState().setWaves('series');
      expect(store.getState()).toMatchObject({ phase: 3.7, playing: false });
    });

    it('rests on every moment, with the trades already back', () => {
      askForLessMotion();
      const store = storeOn('ending');
      store.getState().showMoment('tradesReturn');
      expect(store.getState()).toMatchObject({ phase: 17.5, playing: false });
      store.getState().showMoment('peak');
      expect(store.getState()).toMatchObject({ phase: 10.5, playing: false });
    });

    it('rests again after a run the reader started', () => {
      askForLessMotion();
      const store = storeOn('wave');
      store.getState().setWaves('one');
      store.getState().play();
      store.getState().tick(LONG_TICK_S);
      expect(store.getState()).toMatchObject({ playing: false, pausedByPreset: false });
      store.getState().applyPreset('loop');
      expect(store.getState().playing).toBe(false);
      store.getState().play();
      store.getState().tick(LONG_TICK_S);
      store.getState().applyPreset('storms');
      expect(store.getState().playing).toBe(false);
    });
  });
});
