import { describe, expect, it } from 'vitest';
import { MOMENT_IDS } from '../ids';
import type { ChapterActionId, PresetId } from '../ids';
import { MOMENTS } from '../model';
import { createAirTaxiStore } from '../state';
import type { AirTaxiStore } from '../state';
import { CHAPTER_ACTIONS, momentAt } from './actions';
import { AIR_TAXI_CHOICES, VIEW_TOGGLES } from './dock';

const [propellerChoice] = AIR_TAXI_CHOICES;
const CLIMB_S = 41.3;

function pausedIn(preset: PresetId): AirTaxiStore {
  const store = createAirTaxiStore();
  store.getState().applyPreset(preset);
  store.getState().pause();
  return store;
}

function act(store: AirTaxiStore, id: ChapterActionId, value: string): void {
  CHAPTER_ACTIONS[id].run(store.getState(), value);
}

function current(store: AirTaxiStore, id: ChapterActionId): string | undefined {
  return CHAPTER_ACTIONS[id].current?.(store.getState());
}

describe('air taxi dock', () => {
  it('switches the propellers anywhere without moving the scrubber or the play state', () => {
    const store = pausedIn('wing');
    store.getState().setPhase(CLIMB_S);
    expect(propellerChoice.select(store.getState())).toBe('allSix');
    propellerChoice.apply(store.getState(), 'twoStopped');
    expect(store.getState()).toMatchObject({
      propellers: 'twoStopped',
      phase: CLIMB_S,
      playing: false,
    });
    expect(propellerChoice.select(store.getState())).toBe('twoStopped');
    expect(propellerChoice.shortcut).toBe('P');
  });

  it('toggles forces, airflow, cutaway and labels with their own keys and icons', () => {
    expect(VIEW_TOGGLES.map(({ view, shortcut }) => `${view}:${shortcut}`)).toEqual([
      'forces:F',
      'airflow:A',
      'cutaway:C',
      'labels:L',
    ]);
    expect(new Set(VIEW_TOGGLES.map(({ icon }) => icon)).size).toBe(VIEW_TOGGLES.length);
  });
});

describe('air taxi chapter actions', () => {
  it('pauses on a moment and marks it current only there', () => {
    const store = createAirTaxiStore();
    MOMENT_IDS.forEach((moment) => {
      act(store, 'moment', moment);
      expect(store.getState()).toMatchObject({ playing: false, phase: MOMENTS[moment] });
      expect(current(store, 'moment')).toBe(moment);
    });
    store.getState().setPhase(MOMENTS.halfOnWing + 0.04);
    expect(momentAt(store.getState().phase)).toBe('halfOnWing');
    store.getState().setPhase(MOMENTS.halfOnWing + 0.2);
    expect(current(store, 'moment')).toBe('');
  });

  it('changes the framing without moving the scrubber', () => {
    const store = pausedIn('tilt');
    store.getState().setPhase(CLIMB_S);
    expect(current(store, 'framing')).toBe('side');
    act(store, 'framing', 'linkage');
    expect(store.getState()).toMatchObject({ preset: 'linkageClose', phase: CLIMB_S });
    expect(current(store, 'framing')).toBe('linkage');
    act(store, 'framing', 'pod');
    expect(store.getState()).toMatchObject({ preset: 'podClose', phase: CLIMB_S });
    expect(current(store, 'framing')).toBe('pod');
    act(store, 'framing', 'side');
    expect(store.getState()).toMatchObject({ preset: 'tilt', phase: CLIMB_S });
    act(store, 'framing', 'chase');
    expect(store.getState()).toMatchObject({ preset: 'wing', phase: CLIMB_S });
    expect(current(store, 'framing')).toBe('chase');
  });

  it('has no framing current in a chapter without a framing chip', () => {
    expect(current(pausedIn('hover'), 'framing')).toBe('');
    expect(current(pausedIn('failure'), 'framing')).toBe('');
  });

  it('stops two propellers from the chapter chip and restores all six', () => {
    const store = pausedIn('failure');
    expect(current(store, 'propellers')).toBe('twoStopped');
    act(store, 'propellers', 'allSix');
    expect(store.getState().propellers).toBe('allSix');
    expect(current(store, 'propellers')).toBe('allSix');
  });
});
