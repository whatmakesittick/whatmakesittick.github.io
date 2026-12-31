import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FILTER_IDS, PHASE_IDS, PRESET_IDS, SIGHT_IDS } from '../ids';
import {
  CYCLE,
  ENERGY_RANGE,
  EXPOSURE_RANGE,
  KP_RANGE,
  MOMENT_UNITS,
  REST_UNITS,
  STAND_RANGE,
  START_UNITS,
  STORM_KP,
  WIND_RANGE,
} from '../model';
import { PRESETS } from './presets';
import { createAuroraStore } from './store';
import type { AuroraStore, AuroraStoreState } from './store';

function lessMotion(): void {
  vi.stubGlobal('matchMedia', () => ({ matches: true }) as MediaQueryList);
}

describe('the store', () => {
  let store: AuroraStore;
  const act = (change: (state: AuroraStoreState) => void) => {
    change(store.getState());
    return store.getState();
  };
  beforeEach(() => {
    store = createAuroraStore();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens on the ground, just after the breakup, on its way', () => {
    expect(store.getState()).toMatchObject({
      preset: 'curtains',
      sight: 'ground',
      phase: START_UNITS.curtains,
      playing: true,
      view: { lines: false, labels: true },
    });
  });

  it('keeps the moment and goes on playing when the place changes', () => {
    act((state) => state.setPhase(33));
    [...SIGHT_IDS, ...SIGHT_IDS].forEach((sight) =>
      expect(act((state) => state.setSight(sight))).toMatchObject({
        sight,
        phase: 33,
        playing: true,
        view: { lines: sight === 'field' },
      }),
    );
  });

  it('turns the wind in the field, on the same clock', () => {
    const { phase } = store.getState();
    expect(act((state) => state.setImf('north'))).toMatchObject({
      sight: 'field',
      imf: 'north',
      phase,
      playing: true,
    });
    expect(act((state) => state.setWind(5000))).toMatchObject({
      windKms: WIND_RANGE.max,
      imf: 'north',
      phase,
    });
  });

  it('jumps to a moment of the night, and rests there in the same place', () => {
    act((state) => state.setImf('north'));
    act((state) => state.setSight('orbit'));
    (['snap', 'firstLight', 'breakup'] as const).forEach((moment) =>
      expect(act((state) => state.setMoment(moment))).toMatchObject({
        sight: 'orbit',
        imf: 'south',
        phase: MOMENT_UNITS[moment],
        playing: false,
        pausedByPreset: true,
      }),
    );
  });

  it('has a snap to jump to with every chip of the dock', () => {
    PHASE_IDS.forEach((id) => {
      act((state) => state.setImf('north'));
      expect(act((state) => state.jumpToPhase(id)).imf).toBe('south');
    });
  });

  it('widens the ring and turns to a city, at rest', () => {
    expect(act((state) => state.setKp(99))).toMatchObject({
      sight: 'orbit',
      kp: KP_RANGE.max,
      playing: false,
    });
    expect(act((state) => state.setCity('kyiv'))).toMatchObject({
      kp: KP_RANGE.max,
      city: 'kyiv',
      turned: true,
    });
    expect(act((state) => state.setStorm('night')).kp).toBeNull();
    expect(act((state) => state.setStorm('may2024')).kp).toBe(STORM_KP);
  });

  it.each([
    ['a seek', (state: AuroraStoreState) => state.setPhase(40)],
    ['a step', (state: AuroraStoreState) => state.step(1)],
    ['a chip of the dock', (state: AuroraStoreState) => state.jumpToPhase('breakup')],
    ['play', (state: AuroraStoreState) => state.play()],
    ['the space key', (state: AuroraStoreState) => state.togglePlaying()],
  ])('gives the ring back to the night with %s', (_name, move) => {
    act((state) => state.setKp(7));
    act((state) => state.setCity('berlin'));
    expect(act(move)).toMatchObject({ kp: null, turned: false, city: 'berlin' });
  });

  it('shows one experiment at a time in orbit', () => {
    act((state) => state.setKp(7));
    act((state) => state.setCity('berlin'));
    expect(act((state) => state.setEnergy(99))).toMatchObject({
      sight: 'orbit',
      energyStep: ENERGY_RANGE.max,
      phase: START_UNITS.colours,
      kp: null,
      turned: false,
      playing: false,
    });
    act((state) => state.setFilter('red'));
    expect(act((state) => state.setCity('tokyo'))).toMatchObject({
      energyStep: null,
      filter: 'all',
    });
  });

  it('keeps the energy and the filter while the clock runs', () => {
    act((state) => state.setEnergy(3));
    act((state) => state.setFilter('green'));
    act((state) => state.play());
    expect(act((state) => state.setSight('ground'))).toMatchObject({
      energyStep: 3,
      filter: 'green',
      playing: true,
    });
  });

  it('takes every filter in every chapter', () => {
    PRESET_IDS.forEach((preset) => {
      act((state) => state.applyPreset(preset));
      FILTER_IDS.forEach((filter) =>
        expect(act((state) => state.setFilter(filter))).toMatchObject({ sight: 'orbit', filter }),
      );
    });
  });

  it('walks away from the arc while there is something to see', () => {
    act((state) => state.setPhase(20));
    expect(act((state) => state.setStand(2000))).toMatchObject({
      sight: 'ground',
      standKm: STAND_RANGE.max,
      phase: 56,
      playing: true,
    });
    act((state) => state.setPhase(70));
    expect(act((state) => state.setStand(300))).toMatchObject({ standKm: 300, phase: 70 });
  });

  it('compares the eye with the camera while the light moves', () => {
    act((state) => state.setPhase(20));
    expect(act((state) => state.setCapture('eye'))).toMatchObject({ capture: 'eye', phase: 86 });
    expect(act((state) => state.setExposure(99))).toMatchObject({
      capture: 'camera',
      exposureStep: EXPOSURE_RANGE.max,
      phase: 86,
      playing: true,
    });
  });

  it('draws the lines on the ground', () => {
    act((state) => state.setSight('field'));
    expect(act((state) => state.setLines('on'))).toMatchObject({
      sight: 'ground',
      view: { lines: true },
    });
    expect(act((state) => state.setLines('off')).view.lines).toBe(false);
  });

  it('puts everything back with every chapter, except the labels', () => {
    PRESET_IDS.forEach((preset) => {
      act((state) => state.setStorm('may2024'));
      act((state) => state.setEnergy(3));
      act((state) => state.setImf('north'));
      store.setState({ view: { ...store.getState().view, labels: false } });
      const { setup, view } = PRESETS[preset];
      expect(act((state) => state.applyPreset(preset))).toMatchObject({
        ...setup,
        preset,
        phase: START_UNITS[preset],
        view: { ...view, labels: false },
      });
      act((state) => state.toggleView('labels'));
    });
  });

  it('goes on in the next chapter after the end and after a rest', () => {
    store.setState({ playing: false, phase: CYCLE });
    expect(act((state) => state.applyPreset('wind')).playing).toBe(true);
    act((state) => state.setKp(5));
    expect(act((state) => state.applyPreset('watch')).playing).toBe(true);
    act((state) => state.pause());
    expect(act((state) => state.applyPreset('tail')).playing).toBe(false);
  });

  it('starts again from the start after the end', () => {
    store.setState({ playing: false, phase: CYCLE });
    expect(act((state) => state.play())).toMatchObject({ playing: true, phase: 0 });
  });

  it('rests on a good moment of every chapter for who wants less motion', () => {
    lessMotion();
    store = createAuroraStore();
    expect(store.getState()).toMatchObject({ playing: false, phase: REST_UNITS.curtains });
    PRESET_IDS.forEach((preset) =>
      expect(act((state) => state.applyPreset(preset))).toMatchObject({
        playing: false,
        phase: REST_UNITS[preset],
      }),
    );
  });
});
