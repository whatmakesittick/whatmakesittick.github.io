import { describe, expect, it } from 'vitest';
import type { CameraView } from '../ids';
import {
  CYCLE,
  DESCENT_RANGE,
  FILL_RANGE,
  FLIGHT,
  KEPT,
  MOMENTS,
  REAL_PASS,
  massAt,
  placeAt,
  secondsAt,
} from '../model';
import {
  burnSeconds,
  createAssemblyState,
  descentSeconds,
  fillMinutes,
  liveMass,
  livePlace,
  liveRun,
  liveSeconds,
  viewOf,
} from './derived';
import type { ViewSource } from './derived';
import { createArtemisStore } from './store';

const SOURCE: ViewSource = {
  preset: 'cold',
  phase: 0,
  staging: 'drop',
  pass: REAL_PASS,
  framing: 'beside',
  detail: false,
  engine: null,
  view: { path: false, gone: false, labels: true },
};
const GHOSTS = { path: false, gone: true, labels: true } as const;

function viewsAlong(source: Partial<ViewSource>): CameraView[] {
  const views: CameraView[] = [];
  for (let phase = 0; phase <= CYCLE; phase += 0.1) {
    const view = viewOf({ ...SOURCE, ...source, phase });
    if (view !== views.at(-1)) views.push(view);
  }
  return views;
}

describe('the run that is on', () => {
  it('is one object for as long as the choices stay the same', () => {
    expect(liveRun({ staging: 'drop', pass: REAL_PASS })).toBe(FLIGHT);
    expect(liveRun({ staging: 'keep', pass: REAL_PASS })).toBe(KEPT);
    const aimed = liveRun({ staging: 'drop', pass: 5545 });
    expect(aimed).toEqual({ kind: 'aimed', pass: 5545 });
    expect(liveRun({ staging: 'drop', pass: 5545 })).toBe(aimed);
    expect(liveRun({ staging: 'drop', pass: 5045 })).not.toBe(aimed);
  });

  it('gives the readings of its own clock, and reads each moment once', () => {
    const state = { staging: 'keep', pass: REAL_PASS, phase: 60 } as const;
    const seconds = secondsAt(60, KEPT);
    expect(liveSeconds(state)).toBe(seconds);
    expect(livePlace(state)).toEqual(placeAt(seconds, KEPT));
    expect(liveMass(state)).toEqual(massAt(seconds, KEPT));
    expect(liveMass(state)).toBe(liveMass({ ...state }));
    expect(liveMass({ ...state, staging: 'drop' })).not.toBe(liveMass(state));
  });
});

describe('the values behind the sliders', () => {
  const at = (phase: number, staging: 'drop' | 'keep' = 'drop') => ({
    staging,
    pass: REAL_PASS,
    phase,
  });

  it('follow the flight and stop at the ends of their range', () => {
    expect([0, 2.75, 5.5, 60].map((unit) => fillMinutes(at(unit)))).toEqual([
      0,
      FILL_RANGE.max / 2,
      FILL_RANGE.max,
      FILL_RANGE.max,
    ]);
    expect([0, 12, 19, 30, 80].map((unit) => burnSeconds(at(unit)))).toEqual([0, 0, 16, 126, 126]);
    expect([50, 86, 99, 100].map((unit) => descentSeconds(at(unit)))).toEqual([
      0,
      0,
      DESCENT_RANGE.max,
      DESCENT_RANGE.max,
    ]);
  });

  it('know no descent on a run that never comes home', () => {
    expect(descentSeconds(at(95, 'keep'))).toBe(0);
    expect(descentSeconds({ staging: 'drop', pass: 5545, phase: 95 })).toBe(0);
  });
});

describe('the view', () => {
  it('follows the flight from the pad to the sea', () => {
    expect(viewsAlong({})).toEqual([
      'pad',
      'climb',
      'upper',
      'orbit',
      'moon',
      'orbit',
      'capsule',
      'chutes',
      'sea',
    ]);
  });

  it('holds the climb until the core stage has a gap behind it', () => {
    expect([46.9, 47].map((phase) => viewOf({ ...SOURCE, phase }))).toEqual(['climb', 'upper']);
    expect([46.9, 47].map((phase) => viewOf({ ...SOURCE, phase, view: GHOSTS }))).toEqual([
      'climb',
      'whole',
    ]);
  });

  it('stays with the rocket that keeps everything, and with Orion on another path', () => {
    expect(viewsAlong({ staging: 'keep' })).toEqual(['pad', 'climb']);
    expect(viewsAlong({ staging: 'keep', view: GHOSTS })).toEqual(['pad', 'climb']);
    expect(viewsAlong({ pass: 5545 })).toEqual(['pad', 'climb', 'upper', 'orbit', 'moon', 'orbit']);
  });

  it('steps back to the whole rocket when the ghosts are on', () => {
    expect(viewsAlong({ view: GHOSTS })).toEqual(['pad', 'climb', 'whole', 'chutes', 'standing']);
    expect(viewsAlong({ view: GHOSTS, pass: 5545 })).toEqual(['pad', 'climb', 'whole']);
  });

  it('looks inside while the boosters and the core burn, in their chapters', () => {
    expect(viewsAlong({ preset: 'boosters' }).slice(0, 4)).toEqual([
      'pad',
      'booster',
      'climb',
      'upper',
    ]);
    expect(viewsAlong({ preset: 'core' }).slice(0, 4)).toEqual(['pad', 'core', 'climb', 'upper']);
  });

  it('puts the map first, then the close view', () => {
    const close = { detail: true, phase: 36 } as const;
    expect(viewOf({ ...SOURCE, ...close })).toBe('fitting');
    expect(viewOf({ ...SOURCE, ...close, engine: 'e2059' })).toBe('engines');
    expect(viewOf({ ...SOURCE, ...close, framing: 'path' })).toBe('path');
  });
});

describe('the state of the scene', () => {
  it('is drawn from the choices and the clock', () => {
    const store = createArtemisStore({ phase: 72 });
    store.getState().applyPreset('moon');
    store.getState().setPhase(72);
    const state = createAssemblyState(store.getState());
    expect(state).toMatchObject({ view: 'moon', unit: 72, run: FLIGHT, look: 'outside' });
    expect(state.seconds).toBeCloseTo(MOMENTS.closest);
    expect(state.show).toEqual({ path: true, gone: false, labels: true });
  });

  it('holds a map only in the view of the whole path', () => {
    const store = createArtemisStore();
    expect(createAssemblyState(store.getState()).map).toBeNull();
    store.getState().setPass(8045);
    const { map, view } = createAssemblyState(store.getState());
    expect(view).toBe('path');
    expect(map).toMatchObject({ pass: 8045, outcome: 'steep' });
  });
});
