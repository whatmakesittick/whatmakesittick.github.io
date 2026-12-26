import { describe, expect, it } from 'vitest';
import { LINK_IDS, PRESET_IDS } from '../ids';
import type { CameraView, PlaceId } from '../ids';
import {
  createAssemblyState,
  createOceanReader,
  extrasOf,
  highlightOf,
  liveOcean,
  shownYear,
  sliderWind,
  viewOf,
  writeAssemblyState,
} from './derived';
import { PRESETS } from './presets';
import { createElNinoStore } from './store';

const EVENT = { year: 'el-nino', waves: 'series', wind: null } as const;

describe('el nino derived state', () => {
  it('reads the ocean once for each state', () => {
    const read = createOceanReader();
    const reading = read({ phase: 10.5, ...EVENT });
    const { anomalyC } = reading;
    reading.anomalyC = 99;
    expect(read({ phase: 10.5, ...EVENT }).anomalyC).toBe(99);
    expect(read({ phase: 11, ...EVENT }).anomalyC).not.toBe(99);
    expect(read({ phase: 10.5, ...EVENT }).anomalyC).toBe(anomalyC);
    expect(read({ phase: 10.5, ...EVENT, year: 'normal' }).run).toBe('normal');
    expect(read({ phase: 10.5, ...EVENT, waves: 'one' }).run).toBe('oneWave');
    expect(read({ phase: 10.5, ...EVENT, wind: 2 }).run).toBe('wind');
  });

  it('hands the scene the same ocean as the page, in arrays of its own', () => {
    const store = createElNinoStore();
    const target = createAssemblyState(store.getState());
    store.getState().applyPreset('ending');
    store.getState().setPhase(17.5);
    const state = store.getState();
    expect(writeAssemblyState(target, state)).toBe(target);
    expect(target.ocean).toEqual(liveOcean(state));
    expect(target.ocean).not.toBe(liveOcean(state));
    expect(target.ocean.depthM).not.toBe(liveOcean(state).depthM);
    expect(target).toEqual(createAssemblyState(state));
    expect(target).toMatchObject({ extras: { kit: true, floats: false }, view: state.view });
    expect(target.view).not.toBe(state.view);
  });

  it('puts the slider on the wind of the month until the reader moves it', () => {
    expect(sliderWind({ phase: 0.5, ...EVENT })).toBe(5.5);
    expect(sliderWind({ phase: 10.5, ...EVENT })).toBe(2);
    expect(sliderWind({ phase: 10.5, ...EVENT, wind: 6.5 })).toBe(6.5);
  });

  it('names no year while a wave or a wind of its own runs', () => {
    expect(shownYear(EVENT)).toBe('el-nino');
    expect(shownYear({ ...EVENT, year: 'la-nina' })).toBe('la-nina');
    expect(shownYear({ ...EVENT, waves: 'one' })).toBeNull();
    expect(shownYear({ ...EVENT, wind: 0 })).toBeNull();
  });

  it('brings the extras of each chapter', () => {
    const shown = PRESET_IDS.map((id) =>
      Object.entries(extrasOf(id)).flatMap(([extra, on]) => (on ? [extra] : [])),
    );
    expect(shown).toEqual([
      [],
      [],
      ['floats'],
      ['thermometer', 'airLoop'],
      ['thermometer', 'airLoop'],
      ['thermometer', 'kit'],
    ]);
  });

  it('frames the sheet first, then the place, then the chapter', () => {
    const { view } = createElNinoStore().getState();
    const places: Readonly<Record<PlaceId, CameraView>> = {
      piura: 'coast',
      indonesia: 'west',
      atlantic: 'storms',
      world: 'tank',
    };
    PRESET_IDS.forEach((preset) => {
      expect(viewOf({ preset, place: null, view })).toBe(PRESETS[preset].camera);
      expect(viewOf({ preset, place: 'piura', view: { ...view, trueShape: true } })).toBe('sheet');
    });
    Object.entries(places).forEach(([place, camera]) =>
      expect(viewOf({ preset: 'storms', place: place as PlaceId, view })).toBe(camera),
    );
  });

  it('lights the parts of a link and nothing in particular without one', () => {
    expect(highlightOf({ link: null })).toEqual([]);
    expect(LINK_IDS.map((link) => highlightOf({ link }))).toEqual([
      ['tradeWind', 'windBurst'],
      ['upwelling', 'coldWater', 'thermocline'],
      ['seaSurface', 'warmLayer', 'thermometer'],
      ['stormClouds', 'airLoop'],
    ]);
  });
});
