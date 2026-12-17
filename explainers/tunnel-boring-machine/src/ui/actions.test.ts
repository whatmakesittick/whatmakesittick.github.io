import { describe, expect, it } from 'vitest';
import { MOMENT_IDS, SOIL_IDS } from '../ids';
import type { PresetId } from '../ids';
import { MOMENTS, PRESSURE_SHARES } from '../model';
import { createTunnelStore, liveReading } from '../state';
import type { TunnelStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { TUNNEL_CHOICES, VIEW_TOGGLES } from './dock';

const [soilChoice] = TUNNEL_CHOICES;
const CLIMB_PHASE = 80;
const NEAR_MOMENT_S = 0.03;
const OFF_MOMENT_S = 0.2;

function pausedIn(preset: PresetId): TunnelStore {
  const store = createTunnelStore();
  store.getState().applyPreset(preset);
  store.getState().pause();
  return store;
}

function act(store: TunnelStore, id: keyof typeof CHAPTER_ACTIONS, value: string): void {
  CHAPTER_ACTIONS[id].run(store.getState(), value);
}

function current(store: TunnelStore, id: keyof typeof CHAPTER_ACTIONS): string | undefined {
  return CHAPTER_ACTIONS[id].current?.(store.getState());
}

describe('tunnel boring machine actions and dock', () => {
  it('offers the soil in the dock and the four view toggles with their keys', () => {
    expect(soilChoice).toMatchObject({ id: 'soil', labelKey: 'controls.soil', shortcut: 'O' });
    expect(soilChoice.options.map((option) => option.labelKey)).toEqual(
      SOIL_IDS.map((id) => `controls.soilOptions.${id}`),
    );
    expect(VIEW_TOGGLES.map(({ view, shortcut }) => [view, shortcut])).toEqual([
      ['ground', 'G'],
      ['flow', 'S'],
      ['forces', 'F'],
      ['labels', 'L'],
    ]);
  });

  it('keeps the soil from the dock or the chips across chapters', () => {
    const store = pausedIn('pressure');
    soilChoice.apply(store.getState(), 'clay');
    expect(soilChoice.select(store.getState())).toBe('clay');
    act(store, 'soil', 'silt');
    expect(current(store, 'soil')).toBe('silt');
    store.getState().applyPreset('breakthrough');
    expect(store.getState().soil).toBe('silt');
    expect(liveReading(store.getState()).faceSoil).toBe('silt');
  });

  it('pauses on every moment and marks it current only there', () => {
    const store = createTunnelStore();
    MOMENT_IDS.forEach((moment) => {
      store.getState().play();
      act(store, 'moment', moment);
      expect(store.getState()).toMatchObject({ phase: MOMENTS[moment], playing: false });
      expect(current(store, 'moment')).toBe(moment);
      store.getState().setPhase(MOMENTS[moment] + NEAR_MOMENT_S);
      expect(current(store, 'moment')).toBe(moment);
      store.getState().setPhase(MOMENTS[moment] + OFF_MOMENT_S);
      expect(current(store, 'moment')).toBe('');
    });
  });

  it('switches the framing without moving the scrubber', () => {
    const store = pausedIn('tail');
    store.getState().setPhase(CLIMB_PHASE);
    act(store, 'framing', 'long');
    expect(store.getState()).toMatchObject({ preset: 'long', phase: CLIMB_PHASE });
    expect(current(store, 'framing')).toBe('long');
    act(store, 'framing', 'tail');
    expect(store.getState()).toMatchObject({ preset: 'tail', phase: CLIMB_PHASE });
    act(store, 'framing', 'tail');
    expect(store.getState().phase).toBe(CLIMB_PHASE);
  });

  it('sets the slurry pressure from the chips and reads which side of the window it is on', () => {
    const store = pausedIn('pressure');
    expect(current(store, 'pressure')).toBe('right');
    act(store, 'pressure', 'low');
    expect(store.getState().supportShare).toBeCloseTo(PRESSURE_SHARES.low, 9);
    expect(current(store, 'pressure')).toBe('low');
    expect(liveReading(store.getState()).pressure.state).toBe('low');
    act(store, 'pressure', 'high');
    expect(current(store, 'pressure')).toBe('high');
    expect(liveReading(store.getState()).pressure.state).toBe('high');
    act(store, 'pressure', 'right');
    expect(current(store, 'pressure')).toBe('right');
    expect(liveReading(store.getState()).pressure.state).toBe('inside');
  });

  it('puts the slurry back to the working pressure on leaving the chapter', () => {
    const store = pausedIn('pressure');
    act(store, 'pressure', 'high');
    store.getState().applyPreset('push');
    expect(store.getState().supportShare).toBe(PRESSURE_SHARES.right);
    expect(current(store, 'pressure')).toBe('right');
  });
});
