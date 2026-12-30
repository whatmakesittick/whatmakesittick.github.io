import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Playback } from '@core/explainer';
import { PRESET_IDS } from '../ids';
import {
  COUNTDOWN_RANGE,
  CYCLE,
  MIDDLE_UNIT,
  MONTH_RANGE,
  MOON_RANGE,
  PROBE_RANGE,
  REST_UNITS,
  START_UNITS,
  TARIFA_RUN,
  TRACK_UNITS,
  circumstancesOf,
  countdownUnit,
  runOf,
  secondsAt,
} from '../model';
import { liveUt } from './derived';
import { createEclipseStore } from './store';
import type { EclipseStore, EclipseStoreState } from './store';

function lessMotion(): void {
  vi.stubGlobal('matchMedia', () => ({ matches: true }) as MediaQueryList);
}

describe('the store', () => {
  let store: EclipseStore;
  const act = (change: (state: EclipseStoreState) => void) => {
    change(store.getState());
    return store.getState();
  };
  beforeEach(() => {
    store = createEclipseStore();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens with the shadow at Tarifa, on its way', () => {
    expect(store.getState()).toMatchObject({
      preset: 'shadow',
      sight: 'space',
      event: 'aug2',
      phase: START_UNITS.shadow,
      playing: true,
      view: { track: false, glasses: false, labels: true },
    });
  });

  it('keeps the moment and goes on playing when the sight changes', () => {
    act((state) => state.setPhase(33));
    const ut = liveUt(store.getState());
    (['ground', 'sun', 'space', 'sun', 'ground', 'space'] as const).forEach((sight) => {
      const state = act((current) => current.setSight(sight));
      expect(state).toMatchObject({ sight, playing: true });
      expect(liveUt(state)).toBeCloseTo(ut, 3);
    });
    expect(store.getState().phase).toBeCloseTo(33);
  });

  it('moves the marker without moving the clock again', () => {
    const phases = [0, 500, 1500, 3500, 9000].map(
      (kilometres) => act((state) => state.setProbe(kilometres)).phase,
    );
    expect(new Set(phases)).toEqual(new Set([MIDDLE_UNIT]));
    expect(store.getState()).toMatchObject({ probeKm: PROBE_RANGE.max, playing: false });
  });

  it.each([
    ['a seek', (state: Playback) => state.setPhase(40)],
    ['a step', (state: Playback) => state.step(1)],
    ['a chip of the dock', (state: Playback) => state.jumpToPhase('arabia')],
    ['play', (state: Playback) => state.play()],
    ['the space key', (state: Playback) => state.togglePlaying()],
  ])('puts the marker and the pin away with %s', (_name, move) => {
    act((state) => state.setProbe(500));
    expect(act(move)).toMatchObject({ probeKm: null, pinned: false });
    act((state) => state.setPlace('luxor'));
    expect(store.getState().pinned).toBe(true);
    expect(act(move)).toMatchObject({ probeKm: null, pinned: false, place: 'luxor' });
  });

  it('shows the Moon farther out through the telescope', () => {
    act((state) => state.setPhase(40));
    expect(act((state) => state.setMoon(1))).toMatchObject({
      sight: 'sun',
      moonKm: MOON_RANGE.min,
      phase: MIDDLE_UNIT,
      playing: false,
    });
    expect(act((state) => state.setDate('feb6'))).toMatchObject({
      event: 'feb6',
      place: 'atlantic',
      moonKm: null,
    });
    expect(act((state) => state.setSight('space'))).toMatchObject({
      event: 'feb6',
      place: 'tarifa',
    });
    act((state) => state.setDate('feb6'));
    expect(act((state) => state.setMoon(400_000))).toMatchObject({
      event: 'aug2',
      place: 'luxor',
      moonKm: 400_000,
    });
  });

  it('goes through the months in space', () => {
    const events = Array.from(
      { length: MONTH_RANGE.max + 1 },
      (_, index) => act((state) => state.setMonth(index)).event,
    );
    expect(new Set(events).size).toBe(MONTH_RANGE.max + 1);
    expect(act((state) => state.setMonth(99))).toMatchObject({
      event: events.at(-1),
      playing: false,
    });
  });

  it('puts a place on its deepest moment', () => {
    const state = act((current) => current.setPlace('luxor'));
    const { max } = circumstancesOf('aug2', 'luxor');
    expect(state).toMatchObject({ sight: 'space', pinned: true, playing: false });
    expect(liveUt(state)).toBeCloseTo(max, 0);
    act((current) => current.setTrack('last'));
    expect(act((current) => current.setPlace('madrid'))).toMatchObject({ event: 'last' });
    act((current) => current.setMonth(0));
    expect(act((current) => current.setPlace('madrid'))).toMatchObject({ event: 'aug2' });
  });

  it('plays the other track from its start', () => {
    expect(act((state) => state.setTrack('last'))).toMatchObject({
      event: 'last',
      place: 'leon',
      phase: TRACK_UNITS.last.start,
      playing: true,
    });
    expect(act((state) => state.setTrack('aug2'))).toMatchObject({
      place: 'tarifa',
      phase: TRACK_UNITS.aug2.start,
      playing: true,
    });
  });

  it('counts down to the dark on the ground', () => {
    act((state) => state.setGaze('floor'));
    const steps = [COUNTDOWN_RANGE.min, 50, COUNTDOWN_RANGE.max];
    steps.forEach((step) =>
      expect(act((state) => state.setCountdown(step))).toMatchObject({
        sight: 'ground',
        gaze: 'floor',
        phase: countdownUnit(step),
        playing: false,
      }),
    );
  });

  it('goes back to the crescents only when the dark has taken them', () => {
    act((state) => state.setSight('ground'));
    [
      [24, 24],
      [45, START_UNITS.ground],
      [80, 80],
    ].forEach(([unit, expected]) => {
      act((state) => state.setPhase(unit));
      expect(act((state) => state.setGaze('floor')).phase).toBe(expected);
      expect(act((state) => state.setGaze('sky')).phase).toBe(expected);
    });
  });

  it('exposes the corona only while it is there', () => {
    act((state) => state.setMoment('crown'));
    act((state) => state.setPhase(47));
    expect(act((state) => state.setExposure(2))).toMatchObject({ phase: 47, exposure: 2 });
    act((state) => state.setMoment('beads'));
    expect(act((state) => state.setExposure(99))).toMatchObject({
      phase: MIDDLE_UNIT,
      exposure: 10,
    });
  });

  it('looks up at the Sun with the glasses, and at the ground without them', () => {
    act((state) => state.setGaze('floor'));
    expect(act((state) => state.toggleView('glasses'))).toMatchObject({
      gaze: 'sky',
      view: { glasses: true },
    });
    expect(act((state) => state.setGaze('floor'))).toMatchObject({
      gaze: 'floor',
      view: { glasses: false },
    });
    act((state) => state.setPhase(50));
    expect(act((state) => state.setGlasses('on'))).toMatchObject({
      phase: 50,
      gaze: 'sky',
      view: { glasses: true },
    });
  });

  it('takes the glasses to the ground and the track to space', () => {
    expect(act((state) => state.toggleView('glasses'))).toMatchObject({
      sight: 'ground',
      view: { glasses: true },
    });
    expect(act((state) => state.toggleView('track'))).toMatchObject({
      sight: 'space',
      view: { glasses: false, track: true },
    });
    act((state) => state.setSight('sun'));
    expect(act((state) => state.toggleView('track'))).toMatchObject({
      sight: 'space',
      view: { track: true },
    });
    expect(act((state) => state.toggleView('track')).view.track).toBe(false);
  });

  it('keeps the labels off from chapter to chapter, and nothing else', () => {
    act((state) => state.toggleView('labels'));
    act((state) => state.setMoon(400_000));
    PRESET_IDS.forEach((id) =>
      expect(act((state) => state.applyPreset(id))).toMatchObject({
        moonKm: null,
        probeKm: null,
        view: { labels: false, glasses: false },
      }),
    );
  });

  it('starts again after the end, in the chapter and from the button', () => {
    act((state) => state.setPhase(CYCLE));
    act((state) => state.pause());
    expect(act((state) => state.play())).toMatchObject({ phase: 0, playing: true });
    act((state) => state.setPhase(CYCLE));
    act((state) => state.pause());
    expect(act((state) => state.applyPreset('ground'))).toMatchObject({
      phase: START_UNITS.ground,
      playing: true,
    });
  });

  it('stands still with less motion, each chapter at a picture worth seeing', () => {
    lessMotion();
    store = createEclipseStore();
    expect(store.getState()).toMatchObject({ playing: false, phase: REST_UNITS.shadow });
    PRESET_IDS.forEach((id) =>
      expect(act((state) => state.applyPreset(id))).toMatchObject({
        playing: false,
        phase: REST_UNITS[id],
      }),
    );
    expect(act((state) => state.setTrack('last'))).toMatchObject({
      playing: false,
      phase: TRACK_UNITS.last.rest,
    });
    expect(act((state) => state.play()).playing).toBe(true);
  });

  it('shows Tarifa in the dark in the middle of its own run', () => {
    act((state) => state.setMoment('crown'));
    expect(runOf(store.getState())).toEqual(TARIFA_RUN);
    expect(liveUt(store.getState())).toBe(secondsAt(MIDDLE_UNIT, TARIFA_RUN));
  });
});
