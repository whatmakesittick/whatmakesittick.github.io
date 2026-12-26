import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS, VIEW_IDS } from '../ids';
import type { CameraView, PresetId, StageId, ViewId } from '../ids';
import { STAGES, readMessage } from '../model/clock';
import { readPath } from '../model/path';
import { raceTimes } from '../model/race';
import {
  aimOf,
  canShow,
  contextOf,
  createAssemblyState,
  liveLife,
  liveMessage,
  livePath,
  liveRace,
  viewOf,
} from './derived';
import type { ViewSource } from './derived';
import { createStarlinkStore } from './store';

const AT_SEA: ViewSource = { preset: 'laser', trip: false, race: null, route: 'ocean', phase: 0 };

describe('starlink derived state', () => {
  it('reads the path and the message once for each state', () => {
    const path = livePath({ route: 'ocean', sky: 0 });
    expect(livePath({ route: 'ocean', sky: 0 })).toBe(path);
    expect(path).toEqual(readPath('ocean', 0));
    const message = liveMessage({ route: 'ocean', sky: 0, phase: 26 });
    expect(liveMessage({ route: 'ocean', sky: 0, phase: 26 })).toBe(message);
    expect(message).toEqual(readMessage(path, 26));
    expect(livePath({ route: 'near', sky: 0 })).not.toBe(path);
  });

  it('gives the clock the times of the race, not its name', () => {
    const { getState } = createStarlinkStore();
    expect(contextOf(getState())).toMatchObject({ run: 'message', race: null });
    getState().setRace('long');
    expect(contextOf(getState())).toMatchObject({ run: 'race', race: raceTimes('long') });
    getState().applyPreset('life');
    expect(contextOf(getState())).toMatchObject({ run: 'life', race: null });
  });

  it('aims at the first satellite until the reader aims', () => {
    expect(aimOf({ route: 'ocean', sky: 0, aim: null })).toBeCloseTo(34.3, 1);
    expect(aimOf({ route: 'ocean', sky: 0, aim: 0 })).toBe(0);
    expect(aimOf({ route: 'near', sky: 0, aim: null })).toBeCloseTo(
      90 - readPath('near', 0).elevationDeg,
    );
  });

  it('shows each chapter from its own view, and the route while the trip runs', () => {
    const own: Readonly<Record<PresetId, CameraView>> = {
      dish: 'deck',
      low: 'ladder',
      choice: 'sky',
      laser: 'route',
      net: 'globe',
      life: 'stack',
    };
    Object.entries(own).forEach(([id, view]) => {
      const preset = id as PresetId;
      expect(viewOf({ ...AT_SEA, preset })).toBe(view);
      expect(viewOf({ ...AT_SEA, preset, trip: true })).toBe('route');
      expect(viewOf({ ...AT_SEA, preset, trip: true, route: 'near' })).toBe('near');
      expect(viewOf({ ...AT_SEA, preset, trip: true, race: 'long' })).toBe('atlantic');
      expect(viewOf({ ...AT_SEA, preset, race: 'short' })).toBe('route');
    });
    expect(viewOf({ ...AT_SEA, route: 'near' })).toBe('near');
  });

  it('follows a satellite through the stages of its life', () => {
    const views: Readonly<Record<StageId, CameraView>> = {
      launch: 'stack',
      climb: 'column',
      work: 'craft',
      dodge: 'craft',
      fall: 'column',
    };
    Object.entries(views).forEach(([stage, view]) => {
      const phase = STAGES[stage as StageId].still;
      expect(viewOf({ ...AT_SEA, preset: 'life', phase })).toBe(view);
    });
  });

  it('knows which view shows what a toggle changes', () => {
    const blind = (id: ViewId) => CAMERA_VIEW_IDS.filter((view) => !canShow(view, id));
    expect(VIEW_IDS.map(blind)).toEqual([
      ['globe', 'stack', 'column', 'craft'],
      ['deck', 'ladder', 'near', 'stack', 'column', 'craft'],
      ['deck', 'ladder'],
      [],
    ]);
  });

  it('hands the scene the readings of the page', () => {
    const { getState } = createStarlinkStore();
    getState().applyPreset('choice');
    getState().setSky(60);
    const source = getState();
    const state = createAssemblyState(source);
    expect(state).toMatchObject({
      view: 'sky',
      route: 'ocean',
      skySeconds: 60,
      antennas: 'many',
      heightKm: 480,
      net: 'all',
      latitude: 40,
      race: null,
      life: null,
    });
    expect(state.path).toBe(livePath(source));
    expect(state.message).toBe(liveMessage(source));
    expect(state.aimDeg).toBe(aimOf(source));
    expect(state.show).toEqual(source.view);
    getState().setRace('long');
    expect(createAssemblyState(getState()).race).toBe(liveRace(getState()));
    getState().showStage('climb');
    expect(createAssemblyState(getState())).toMatchObject({ race: null, life: null });
    getState().applyPreset('life');
    expect(createAssemblyState(getState()).life).toBe(liveLife(getState()));
    expect(liveLife(getState())?.stage).toBe('launch');
  });
});
